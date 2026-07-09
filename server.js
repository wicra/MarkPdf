'use strict';
const express = require('express');
const puppeteer = require('puppeteer');
const { marked } = require('marked');
const path = require('path');
const fs = require('fs'); // Ajout pour sauvegarder le PDF temporairement
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── PDF styles ─────────────────────────────────────────────────────────────
const PDF_STYLE = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@400;600&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
    font-size: 13px;
    line-height: 1.7;
    color: #1a1a2e;
    max-width: 920px;
    margin: 0 auto;
    padding: 20px 36px;
}
h1 { font-size: 24px; border-bottom: 3px solid #4a90d9; padding-bottom: 10px; margin-bottom: 20px; color: #0f172a; }
h2 { font-size: 19px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 36px; margin-bottom: 14px; color: #1e293b; }
h3 { font-size: 15px; color: #334155; margin-top: 22px; margin-bottom: 10px; }
h4 { font-size: 13px; color: #475569; margin-top: 16px; margin-bottom: 8px; }
p { margin-bottom: 12px; }
table {
    border-collapse: collapse;
    width: 100%;
    margin: 16px 0;
    font-size: 12px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; }
th, td { border: 1px solid #dde3ea; padding: 8px 12px; text-align: left; }
th { background: #f0f4f8; font-weight: 600; }
tr:nth-child(even) td { background: #fafbfc; }
code {
    font-family: 'JetBrains Mono', 'Courier New', monospace;
    font-size: 11px;
    background: #f3f4f6;
    padding: 2px 5px;
    border-radius: 3px;
    color: #be123c;
}
pre {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 14px 16px;
    overflow: auto;
    font-size: 11px;
    margin: 14px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #334155; padding: 0; }
blockquote {
    border-left: 4px solid #6366f1;
    margin: 14px 0;
    padding: 8px 16px;
    background: #f5f3ff;
    color: #4b5563;
    border-radius: 0 4px 4px 0;
}
ul, ol { padding-left: 22px; margin-bottom: 12px; }
li { margin-bottom: 4px; }
hr { border: none; border-top: 2px solid #e2e8f0; margin: 28px 0; }
a { color: #2563eb; text-decoration: underline; text-decoration-color: #93c5fd; text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
/* Mermaid : border sur le SVG, pas sur le conteneur pour éviter les cadres vides */
.mermaid {
    display: flex;
    justify-content: center;
    align-items: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
    overflow: visible;
}
.mermaid svg {
    max-width: 100%;
    max-height: 240mm;
    width: auto;
    height: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #fafafa;
    padding: 10px;
    box-sizing: border-box;
    display: block;
    margin-left: auto;
    margin-right: auto;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Détecte et restructure la page de garde et le sommaire.
 *
 * Règles :
 * 1. Si le document a un <h1> ET au moins un <h2>, le contenu avant le 1er <h2>
 *    (= h1 + éventuels sous-titres/paragraphes courts + éventuel hr) constitue
 *    la page de garde → séparée par un saut de page.
 * 2. Si, juste après la page de garde (ou juste après le premier <h2>), on trouve
 *    un bloc qui ressemble à un sommaire (ul/ol dont les items contiennent
 *    principalement des liens <a href="#...">), ce sommaire est isolé sur sa propre
 *    page également → le contenu réel commence après.
 *
 * Retourne le HTML body restructuré avec les classes pdf-cover-page,
 * pdf-toc-page (optionnel) et pdf-body-start.
 */
function injectCoverPage(bodyHtml) {
    const hasH1 = /<h1[\s>]/i.test(bodyHtml);
    const hasH2 = /<h2[\s>]/i.test(bodyHtml);

    if (!hasH1 || !hasH2) {
        // Pas de structure titre + contenu → pas de page de garde
        return bodyHtml;
    }

    // ── Étape 1 : isoler le bloc de couverture (avant le 1er <h2>) ───────────
    const firstH2Match = bodyHtml.match(/<h2[\s>]/i);
    if (!firstH2Match) return bodyHtml;

    const h2Idx      = bodyHtml.indexOf(firstH2Match[0]);
    const coverBlock = bodyHtml.slice(0, h2Idx).trimEnd();
    let   remainder  = bodyHtml.slice(h2Idx);

    if (!coverBlock.trim()) return bodyHtml;

    // ── Étape 2 : détecter un sommaire au début du reste ─────────────────────
    // Un sommaire est : un <h2> dont le texte ressemble à "Sommaire", "Table des matières",
    // "Contents", "Index" (insensible à la casse), suivi d'un <ul> ou <ol>
    // OU : directement un <ul>/<ol> dont au moins 60% des <li> contiennent <a href="#.
    let tocBlock = '';
    let bodyBlock = remainder;

    // Cas A : h2 de type "Sommaire / Table des matières / Contents" suivi d'une liste
    const tocHeadingPattern = /<h2[^>]*>[\s\S]*?(sommaire|table\s+des\s+mati[eè]res|contents?|index|toc)[\s\S]*?<\/h2>\s*(<[uo]l[\s>][\s\S]*?<\/[uo]l>)/i;
    const tocHeadingMatch = remainder.match(tocHeadingPattern);

    if (tocHeadingMatch && remainder.indexOf(tocHeadingMatch[0]) < 400) {
        // Le sommaire est au tout début du reste → on l'isole sur sa propre page
        const tocEnd = remainder.indexOf(tocHeadingMatch[0]) + tocHeadingMatch[0].length;
        tocBlock  = remainder.slice(0, tocEnd).trimEnd();
        bodyBlock = remainder.slice(tocEnd);
    } else {
        // Cas B : ul/ol au tout début du reste (avant tout h2 de contenu substantiel)
        // contenant au moins 60% de liens internes (#ancre)
        const earlyListMatch = remainder.match(/^(\s*<[uo]l[\s>][\s\S]*?<\/[uo]l>)/i);
        if (earlyListMatch) {
            const listHtml = earlyListMatch[1];
            const totalItems = (listHtml.match(/<li[\s>]/gi) || []).length;
            const anchorItems = (listHtml.match(/<a\s[^>]*href=["']#/gi) || []).length;
            if (totalItems > 0 && anchorItems / totalItems >= 0.6) {
                tocBlock  = listHtml.trimEnd();
                bodyBlock = remainder.slice(earlyListMatch[0].length);
            }
        }
    }

    // ── Étape 3 : assembler avec les classes appropriées ─────────────────────
    if (tocBlock) {
        return [
            `<div class="pdf-cover-page">${coverBlock}</div>`,
            `<div class="pdf-toc-page">${tocBlock}</div>`,
            `<div class="pdf-body-start">${bodyBlock}</div>`,
        ].join('\n');
    }

    return [
        `<div class="pdf-cover-page">${coverBlock}</div>`,
        `<div class="pdf-body-start">${remainder}</div>`,
    ].join('\n');
}

/**
 * CSS additionnel pour la page de garde, le sommaire et les sauts de page intelligents.
 * Injecté systématiquement dans le PDF (pas dans l'aperçu).
 */
const COVER_PAGE_CSS = `
/* ── Page de garde ─────────────────────────────────────────────────── */
.pdf-cover-page {
    break-after: page;
    page-break-after: always;
    min-height: 60vh;
    display: flex;
    flex-direction: column;
    justify-content: center;
}
.pdf-cover-page h1 {
    margin-top: 0;
}

/* ── Sommaire isolé sur sa propre page ──────────────────────────────── */
.pdf-toc-page {
    break-after: page;
    page-break-after: always;
    break-before: auto;
    page-break-before: auto;
}

.pdf-body-start {
    break-before: auto;
    page-break-before: auto;
}

/* ── Sauts de page intelligents pour les schémas ───────────────────── */
/*
 * Par défaut : pas de saut forcé avant les schémas.
 * Le script JS inline mesure l'espace disponible APRÈS rendu Mermaid
 * et n'ajoute force-new-page QUE si le schéma ne tient vraiment pas.
 */
.mermaid {
    break-before: auto !important;
    page-break-before: auto !important;
    break-inside: avoid;
    page-break-inside: avoid;
}
/*
 * Ajouté dynamiquement par JS : le schéma ne tient pas sur la page courante
 * mais tiendrait sur une page entière → saut justifié.
 */
.mermaid.force-new-page {
    break-before: always !important;
    page-break-before: always !important;
}
`;

function buildHtml(bodyHtml, title, templateCss, customCss, mermaidTheme = 'default', mermaidThemeVariables = null, mermaidVersion = '11') {
    const activeTemplateCss = templateCss || PDF_STYLE;
    const themeVarsString = mermaidThemeVariables ? JSON.stringify(mermaidThemeVariables) : 'null';

    // Restructuration pour page de garde si h1 + h2 détectés
    const structuredBodyHtml = injectCoverPage(bodyHtml);

    return `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <style>${activeTemplateCss}</style>
    <style>${customCss || ''}</style>
    <style>${COVER_PAGE_CSS}</style>
</head>
<body>
${structuredBodyHtml}
<script src="https://cdn.jsdelivr.net/npm/mermaid@${mermaidVersion}/dist/mermaid.min.js"></script>
<script>
    // ── 1. Convertir les blocs pre>code.language-mermaid en div.mermaid ──
    document.querySelectorAll('pre code.language-mermaid').forEach(function(el) {
        var div = document.createElement('div');
        div.className = 'mermaid';
        div.textContent = el.textContent;
        el.closest('pre').replaceWith(div);
    });

    // ── 2. Initialiser Mermaid ────────────────────────────────────────────
    const mermaidConfig = {
        startOnLoad: false,
        theme: '${mermaidTheme}',
        securityLevel: 'loose',
        flowchart: { useMaxWidth: true, htmlLabels: true },
        sequence: { useMaxWidth: true },
    };
    const themeVars = ${themeVarsString};
    if (themeVars) {
        mermaidConfig.themeVariables = themeVars;
    }
    mermaid.initialize(mermaidConfig);

    // ── 3. Après rendu Mermaid : sauts de page intelligents ───────────────
    //
    // Problème historique : l'ancienne implémentation utilisait
    // getBoundingClientRect().top, qui est RELATIF AU VIEWPORT (≤ 800px dans
    // Puppeteer headless). Pour un document long, cette valeur oscille entre
    // 0 et ~800px et ne reflète PAS la position absolue dans la page imprimée.
    // Résultat : un schéma qui tenait sur la page courante était quand même
    // repoussé car posInPage était calculé de façon erronée.
    //
    // Fix : on utilise el.offsetTop (position absolue depuis le haut du document)
    // combiné avec la hauteur de page CSS en pixels pour calculer correctement
    // la position dans la page imprimée.
    //
    // Hauteur de page utile A4 à 96dpi :
    //   (297mm - 20mm haut - 20mm bas) * (96px / 25.4mm) = 257mm * 3.78 ≈ 971px
    // On ajoute une marge de sécurité pour header/footer Puppeteer.
    const PAGE_HEIGHT_PX   = 971;
    const SAFETY_MARGIN_PX = 80; // marge confortable (header+footer+blanc)

    mermaid.run({ querySelector: '.mermaid' }).then(function() {
        var diagrams = document.querySelectorAll('.mermaid');
        diagrams.forEach(function(el) {
            // offsetTop = position absolue du haut de l'élément dans le document entier
            var elTop    = el.offsetTop;
            var elHeight = el.offsetHeight;

            // Position du bas de l'élément dans sa page imprimée
            var posInPage  = elTop % PAGE_HEIGHT_PX;      // position du HAUT dans la page
            var bottomInPage = posInPage + elHeight;      // position du BAS dans la page

            // Espace restant sur la page courante (sous le haut du schéma)
            var spaceLeft = PAGE_HEIGHT_PX - posInPage - SAFETY_MARGIN_PX;

            console.log('[SmartBreak] diagram offsetTop=' + Math.round(elTop) +
                'px, h=' + Math.round(elHeight) +
                'px, posInPage=' + Math.round(posInPage) +
                'px, spaceLeft=' + Math.round(spaceLeft) + 'px');

            if (elHeight > spaceLeft && elHeight <= PAGE_HEIGHT_PX - SAFETY_MARGIN_PX) {
                // Le schéma ne tient PAS dans l'espace restant, MAIS tiendrait sur
                // une page entière → saut de page justifié, on évite le grand blanc.
                el.classList.add('force-new-page');
                console.log('[SmartBreak] → force-new-page (ne tient pas, h=' +
                    Math.round(elHeight) + ' > spaceLeft=' + Math.round(spaceLeft) + ')');
            } else {
                // Soit le schéma tient dans l'espace restant → on le laisse en place.
                // Soit il est trop grand pour tenir même sur une page entière
                // → break-inside:avoid gère la coupure au mieux.
                el.classList.remove('force-new-page');
                if (elHeight <= spaceLeft) {
                    console.log('[SmartBreak] → tient sur la page courante, laissé en place');
                } else {
                    console.log('[SmartBreak] → schéma trop grand pour une page, break-inside gérera');
                }
            }
        });
    }).catch(function(e) {
        console.warn('[SmartBreak] mermaid.run error:', e);
    });
</script>
</body>
</html>`;
}

// ─── Helpers & Memory logging ────────────────────────────────────────────────
function logMemory(step) {
    const mem = process.memoryUsage();
    const toMB = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    console.log(`[Memory Tracker] Step: ${step} | RSS: ${toMB(mem.rss)} | Heap: ${toMB(mem.heapUsed)} / ${toMB(mem.heapTotal)} | External: ${toMB(mem.external)}`);
}

// ─── Puppeteer Singleton & Lifecycle ─────────────────────────────────────────
let browserInstance;
let browserPromise;
let browserUsageCount = 0;
const MAX_BROWSER_USAGE = 50;

async function getBrowser() {
    if (browserInstance && browserUsageCount < MAX_BROWSER_USAGE) {
        try {
            await browserInstance.version();
            return browserInstance;
        } catch (e) {
            console.log('Instance Puppeteer inactive ou fermée, recréation...');
            await closeBrowser();
        }
    }

    if (!browserPromise) {
        console.log('Lancement d\'une nouvelle instance Puppeteer...');
        logMemory('Before Puppeteer Launch');
        browserPromise = puppeteer.launch({
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-accelerated-2d-canvas',
                '--no-zygote',
                '--disable-extensions',
                '--disable-background-networking',
                '--disable-background-timer-throttling',
                '--disable-backgrounding-occluded-windows',
                '--disable-breakpad',
                '--disable-client-side-phishing-detection',
                '--disable-default-apps',
                '--disable-hang-monitor',
                '--disable-popup-blocking',
                '--disable-prompt-on-repost',
                '--disable-sync',
                '--metrics-recording-only',
                '--mute-audio',
            ],
            headless: true,
        }).then(b => {
            browserInstance = b;
            logMemory('After Puppeteer Launch');
            return b;
        }).catch(err => {
            browserPromise = null;
            throw err;
        });
    }

    return browserPromise;
}

async function closeBrowser() {
    if (browserInstance) {
        try {
            await browserInstance.close();
        } catch (e) {}
        browserInstance = null;
    }
    browserPromise = null;
}

// ─── Concurrency Queue ───────────────────────────────────────────────────────
const queue = [];
let activeGenerations = 0;
const MAX_CONCURRENT_GENERATIONS = 3;

function enqueuePdfGeneration(task) {
    return new Promise((resolve, reject) => {
        queue.push({ task, resolve, reject });
        console.log(`Demande ajoutée à la file d'attente. Taille: ${queue.length}, Actives: ${activeGenerations}`);
        processQueue();
    });
}

function processQueue() {
    if (activeGenerations >= MAX_CONCURRENT_GENERATIONS || queue.length === 0) {
        return;
    }
    const { task, resolve, reject } = queue.shift();
    activeGenerations++;
    console.log(`Démarrage d'une génération. Actives: ${activeGenerations}, En attente: ${queue.length}`);
    task()
        .then(resolve)
        .catch(reject)
        .finally(() => {
            activeGenerations--;
            console.log(`Génération terminée. Actives: ${activeGenerations}`);
            processQueue();
        });
}

// ─── PDF Preview Store ────────────────────────────────────────────────────────
// Stocke temporairement les PDFs générés en mémoire pour les servir via une URL
// HTTP avec Content-Disposition:inline (nécessaire pour les liens cliquables dans
// le viewer PDF de Chrome — les liens sont bloqués dans les PDFs file:// et blob:)
const pdfPreviewStore = new Map(); // id → { buffer, filename, expiresAt }
const PDF_PREVIEW_TTL_MS = 5 * 60 * 1000; // 5 minutes

function storePdfPreview(pdfBuffer, filename) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const expiresAt = Date.now() + PDF_PREVIEW_TTL_MS;
    pdfPreviewStore.set(id, { buffer: pdfBuffer, filename, expiresAt });
    // Nettoyage des entrées expirées
    for (const [k, v] of pdfPreviewStore) {
        if (v.expiresAt < Date.now()) pdfPreviewStore.delete(k);
    }
    return id;
}

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// Sert le PDF inline (liens cliquables dans le viewer Chrome)
app.get('/api/pdf-preview/:id', (req, res) => {
    const entry = pdfPreviewStore.get(req.params.id);
    if (!entry || entry.expiresAt < Date.now()) {
        pdfPreviewStore.delete(req.params.id);
        return res.status(404).json({ error: 'PDF expiré ou introuvable. Régénérez le document.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    // inline = le navigateur l'affiche dans le viewer PDF avec liens actifs
    res.setHeader('Content-Disposition', `inline; filename="${entry.filename}.pdf"`);
    res.setHeader('Content-Length', entry.buffer.length);
    res.setHeader('Cache-Control', 'no-store');
    res.send(entry.buffer);
});
app.get('/api/ai-status', (_req, res) => res.json({ available: !!process.env.OPENROUTER_API_KEY }));

// ─── AI Layout Optimizer — proxy OpenRouter (modèles gratuits) ───────────────
const FREE_MODELS = [
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-r1:free',
    'microsoft/phi-4-reasoning-plus:free',
];

const AI_LAYOUT_PROMPT = [
    'Tu es un expert en syntaxe Mermaid specialise dans l\'optimisation de schemas pour un rendu PAPIER/DOCUMENT (A4 ou A4 paysage, dossier technique). L\'objectif n\'est PAS de tout mettre sur une seule ligne ou une seule colonne, mais de repartir le diagramme dans l\'espace disponible pour qu\'il reste LISIBLE et COMPACT une fois imprime.',
    '',
    'CONTEXTE DU PROBLEME :',
    'Un diagramme avec une seule direction (TB ou LR) et beaucoup de noeuds devient soit tres haut, soit tres large, et devient illisible une fois redimensionne dans un document. Il faut donc exploiter la largeur ET la hauteur disponibles en repartissant les noeuds en plusieurs rangees/colonnes logiques, comme du texte qui "wrap".',
    '',
    'STRATEGIE A APPLIQUER (dans cet ordre de preference) :',
    '0. CAS PRIORITAIRE - Le diagramme contient DEJA des subgraph mais reste illisible (largeur ou hauteur excessive) : c\'est le cas le PLUS FREQUENT, ne pas le confondre avec "deja bien reparti". Symptomes typiques : plusieurs subgraph alignes les uns a cote des autres sur une seule ligne (toute la racine en "graph LR" ou "flowchart LR"), et/ou des acteurs/noeuds racine isoles qui envoient des dizaines de fleches eparpillees vers plusieurs subgraph a la fois. Dans ce cas, appliquer SYSTEMATIQUEMENT ces deux transformations :',
    '   a) Passer la direction RACINE en TB (les subgraph s\'empilent verticalement au lieu de s\'aligner en largeur), et ajouter "direction LR" a L\'INTERIEUR de chaque subgraph existant (les noeuds a l\'interieur d\'un meme subgraph restent groupes horizontalement, lisibles en bloc). Ne jamais laisser un diagramme avec de nombreux subgraph dans une direction racine LR : c\'est la cause numero un d\'un schema trop large.',
    '   b) Si plusieurs acteurs/noeuds racine (hors subgraph) envoient chacun des fleches vers de nombreux noeuds eparpilles dans plusieurs subgraph differents, les regrouper dans leur propre subgraph dedie (ex: subgraph "Acteurs" avec direction LR, sans bordure visible si possible via un id neutre) plutot que de les laisser comme noeuds racine isoles. Cela evite que le moteur de layout les etale sur toute la largeur du schema pour faire de la place a leurs nombreuses fleches.',
    '1. Identifier les branches paralleles ou independantes (noeuds qui ne dependent pas lineairement les uns des autres) et les regrouper avec des "subgraph" pour qu\'elles se positionnent cote a cote au lieu de s\'empiler en une seule chaine.',
    '2. Pour un flowchart/graph/stateDiagram avec une longue chaine lineaire (6+ noeuds en cascade A-->B-->C-->D-->E-->F), la decouper en 2 ou 3 subgraph representant des etapes logiques (ex: "Entree", "Traitement", "Sortie"), avec une direction TB pour l\'ensemble des subgraph et LR a l\'interieur de chaque subgraph (ou inversement), afin que le rendu final forme une grille compacte plutot qu\'une ligne ou colonne demesuree.',
    '3. Pour classDiagram et erDiagram : reorganiser uniquement l\'ORDRE de declaration des classes/entites et relations (sans rien changer au contenu) pour regrouper celles qui sont fortement liees, ce qui aide le moteur de layout de Mermaid a les positionner proches les unes des autres au lieu de les etaler.',
    '4. Pour stateDiagram avec de nombreux etats : utiliser des etats composites (state X { ... }) si cela permet de regrouper logiquement un sous-ensemble d\'etats deja lies entre eux, reduisant la largeur ou hauteur totale.',
    '5. sequenceDiagram et gitGraph : retourner tel quel, ces types n\'ont pas de notion de subgraph/grille exploitable.',
    '6. Ne retourner le code tel quel QUE si le diagramme est deja petit (moins de 6 noeuds/classes/etats au total) ET que la direction racine est deja TB/BT lorsque plusieurs subgraph sont presents. Ne jamais invoquer "deja bien reparti" comme excuse si la regle 0 ci-dessus s\'applique : la presence de subgraph ne signifie pas que l\'agencement global est optimal.',
    '',
    'REGLES ABSOLUES :',
    '1. Retourner UNIQUEMENT le code Mermaid brut. Zero texte explicatif. Zero balises markdown (pas de ```).',
    '2. Ne JAMAIS modifier la logique metier : entites, relations, cardinalites, labels, classDef, styles doivent rester strictement identiques au fond.',
    '3. Tu peux ajouter des blocs "subgraph ... end" (avec un id et un titre court) UNIQUEMENT pour grouper visuellement des noeuds deja existants, jamais pour ajouter de nouveaux noeuds ou de nouvelles relations.',
    '4. Tu peux modifier l\'ordre des declarations de noeuds/relations/classes, la direction racine (TB/LR), et ajouter/modifier une directive "direction" A L\'INTERIEUR d\'un subgraph existant (ces directions internes sont independantes de la direction racine et n\'affectent jamais la logique du diagramme), mais jamais le contenu des labels ou les types de fleches/relations.',
    '5. Le code doit rester syntaxiquement valide pour la version Mermaid utilisee (ne pas utiliser de fonctionnalites trop recentes ou obscures).',
    '6. Respecter une indentation propre et coherente (2 espaces).',
    '7. Si tu groupes en subgraph, donne des titres courts et neutres en francais (ex: "Etape 1", "Traitement", "Resultats") sauf si le diagramme suggere des noms plus pertinents bases sur son contenu existant.',
    '8. L\'objectif final : un rendu qui tient dans un ratio proche de 4:3 a 16:9 plutot qu\'une bande tres longue et tres fine dans un sens ou l\'autre.',
    '9. La regle 0 de la section STRATEGIE est prioritaire sur toute hesitation a modifier un diagramme qui contient deja des subgraph : la presence de subgraph existants est precisement le signal qu\'il faut verifier leur agencement (direction racine, regroupement des acteurs), pas une raison de s\'abstenir.',
].join('\n');

app.post('/api/ai-optimize', async (req, res) => {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        return res.status(503).json({
            error: 'IA non configuree. Ajoutez OPENROUTER_API_KEY dans les variables Railway.',
            configured: false
        });
    }

    const { code } = req.body;
    if (!code || typeof code !== 'string' || code.trim().length === 0) {
        return res.status(400).json({ error: 'Le code Mermaid est vide.' });
    }
    if (code.length > 20000) {
        return res.status(400).json({ error: 'Diagramme trop volumineux (max 20 000 car.).' });
    }

    let lastError = null;
    for (const model of FREE_MODELS) {
        try {
            const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + apiKey,
                    'HTTP-Referer': 'https://markpdf.app',
                    'X-Title': 'MarkPDF Mermaid Optimizer',
                },
                body: JSON.stringify({
                    model,
                    max_tokens: 2000,
                    temperature: 0.1,
                    messages: [
                        { role: 'system', content: AI_LAYOUT_PROMPT },
                        { role: 'user',   content: code }
                    ]
                })
            });

            if (!orRes.ok) {
                const err = await orRes.json().catch(() => ({}));
                lastError = err.error?.message || 'HTTP ' + orRes.status;
                console.warn('[AI] Model', model, 'failed:', lastError);
                continue;
            }

            const data = await orRes.json();
            const raw  = data.choices?.[0]?.message?.content || '';
            const optimized = raw
                .replace(/^[\s\S]*?```(?:mermaid)?\s*/m, (m) => m.includes('```') ? '' : m)
                .replace(/\s*```\s*$/m, '')
                .trim();

            console.log('[AI] OK with:', model);
            return res.json({ optimized, model });

        } catch (err) {
            lastError = err.message;
            console.warn('[AI] Model', model, 'error:', err.message);
        }
    }

    res.status(502).json({ error: 'Tous les modeles IA sont temporairement indisponibles. Reessayez.' });
});

app.post('/api/generate', async (req, res) => {
    console.log('Requête reçue pour générer un PDF');
    logMemory('Start Generation Request');

    const { markdown, filename = 'document', includeHeaderFooter = true, templateCss = '', customCss = '', footerTemplate = '', headerTemplate = '', mermaidTheme = 'default', mermaidThemeVariables = null, mermaidVersion = '11' } = req.body;
    console.log('Contenu Markdown reçu, taille:', markdown ? markdown.length : 0);

    if (!markdown || typeof markdown !== 'string' || markdown.trim().length === 0) {
        console.log('Contenu Markdown vide ou invalide');
        return res.status(400).json({ error: 'Le contenu Markdown est vide.' });
    }

    // Validate mermaidVersion — only allow known safe versions
    const ALLOWED_MERMAID_VERSIONS = ['9', '10', '11'];
    const safeMermaidVersion = ALLOWED_MERMAID_VERSIONS.includes(String(mermaidVersion)) ? String(mermaidVersion) : '11';

    if (markdown.length > 5_000_000) {
        console.log('Contenu Markdown trop volumineux');
        return res.status(400).json({ error: 'Document trop volumineux (max 5 Mo de texte).' });
    }

    // Wrap la logique de génération dans une tâche pour la file d'attente
    const generationTask = async () => {
        let page;
        try {
            const safeFilename = filename
                .replace(/\.md$/i, '')
                .replace(/[^a-zA-Z0-9\-_. ]/g, '_')
                .trim() || 'document';

            console.log('Conversion du Markdown en HTML...');
            const bodyHtml = marked.parse(markdown);
            const fullHtml = buildHtml(bodyHtml, safeFilename, templateCss, customCss, mermaidTheme, mermaidThemeVariables, safeMermaidVersion);

            const browser = await getBrowser();
            browserUsageCount++;

            console.log('Ouverture d\'un nouvel onglet...');
            page = await browser.newPage();
            page.on('console', msg => {
                if (msg.type() === 'error') console.warn('[page]', msg.text());
            });

            console.log('Chargement du contenu HTML dans la page...');
            try {
                await page.setContent(fullHtml, { waitUntil: 'networkidle0', timeout: 45_000 });
            } catch (navErr) {
                console.warn('Timeout networkidle0, repli sur load:', navErr.message);
                await page.setContent(fullHtml, { waitUntil: 'load', timeout: 20_000 });
            }

            logMemory('HTML Content Set');

            console.log('Attente du rendu des diagrammes Mermaid...');
            try {
                // Attend que tous les div.mermaid aient leur SVG (rendu Mermaid terminé)
                await page.waitForFunction(
                    () => {
                        const all = document.querySelectorAll('div.mermaid');
                        if (all.length === 0) return true;
                        return document.querySelectorAll('div.mermaid svg').length >= all.length;
                    },
                    { timeout: 25_000, polling: 500 },
                );
            } catch (mermaidErr) {
                console.warn('Timeout lors du rendu Mermaid, poursuite de la génération:', mermaidErr.message);
            }

            // Délai supplémentaire pour laisser le script smart-break (mermaid.run().then(...))
            // terminer ses mesures et appliquer les classes force-new-page avant la capture PDF.
            // 600ms → 1200ms pour couvrir les documents avec nombreux schémas.
            await new Promise(r => setTimeout(r, 1200));
            logMemory('Before PDF Generation');

            console.log('Génération du PDF...');
            const pdfUint8Array = await page.pdf({
                format: 'A4',
                printBackground: true,
                tagged: true,   // Active les liens cliquables (<a href>) dans le PDF généré
                margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
                displayHeaderFooter: !!includeHeaderFooter,
                headerTemplate: headerTemplate || `<div style="font-size:9px;color:#999;width:100%;text-align:center;padding-top:4px;font-family:sans-serif;">${safeFilename}</div>`,
                footerTemplate: footerTemplate || `<div style="font-size:9px;color:#999;width:100%;text-align:center;padding-bottom:4px;font-family:sans-serif;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
            });

            // Convertir Uint8Array en Buffer Node.js
            const pdfBuffer = Buffer.from(pdfUint8Array);
            console.log('Taille du PDF généré:', pdfBuffer.length, 'octets');

            // Garde-fou
            const isValidPdf = Buffer.isBuffer(pdfBuffer) &&
                pdfBuffer.length > 100 &&
                pdfBuffer.subarray(0, 5).toString('latin1') === '%PDF-';

            if (!isValidPdf) {
                throw new Error('Le buffer généré par Puppeteer ne correspond pas à un PDF valide (génération corrompue).');
            }

            // Sauvegarder temporairement
            const tempPdfPath = `/tmp/${safeFilename}.pdf`;
            try {
                fs.writeFileSync(tempPdfPath, pdfBuffer);
                console.log('PDF sauvegardé temporairement:', tempPdfPath);
            } catch (fsErr) {}

            return { pdfBuffer, safeFilename };
        } finally {
            if (page) {
                console.log('Fermeture de l\'onglet...');
                await page.close().catch(() => {});
            }
        }
    };

    // Lancer la tâche via la file d'attente
    enqueuePdfGeneration(generationTask)
        .then(({ pdfBuffer, safeFilename }) => {
            // Stocker pour la route /api/pdf-preview/:id (liens actifs dans Chrome)
            const previewId = storePdfPreview(pdfBuffer, safeFilename);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);
            res.setHeader('Content-Length', pdfBuffer.length);
            res.setHeader('X-PDF-Preview-Id', previewId); // ID pour l'ouverture inline
            console.log('Envoi du PDF au client, previewId:', previewId);
            res.send(pdfBuffer);
        })
        .catch((err) => {
            console.error('Erreur lors de la génération du PDF:', err);
            res.status(500).json({ error: 'Erreur lors de la génération du PDF : ' + err.message });
        });
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM reçu. Fermeture de Puppeteer...');
    await closeBrowser();
    process.exit(0);
});
process.on('SIGINT', async () => {
    console.log('SIGINT reçu. Fermeture de Puppeteer...');
    await closeBrowser();
    process.exit(0);
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`MarkPDF running on http://localhost:${PORT}`);
});
