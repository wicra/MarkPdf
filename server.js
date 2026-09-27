'use strict';
const express = require('express');
const puppeteer = require('puppeteer');
const { marked } = require('marked');
const path = require('path');
const fs = require('fs'); // Ajout pour sauvegarder le PDF temporairement
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./openapi.json');
// Presets de style Mermaid — source unique partagée avec l'UI (public/mermaid-styles.js),
// pour que l'API offre les mêmes styles nommés que le sélecteur de l'interface.
const MERMAID_STYLE_PRESETS = require('./public/mermaid-styles.js');
// Templates PDF nommés — même principe (public/pdf-templates.js), pour que
// /api/generate puisse offrir les mêmes templates que le menu de l'interface.
const { PDF_TEMPLATES, PDF_TEMPLATE_META } = require('./public/pdf-templates.js');
const ALLOWED_PDF_TEMPLATES = Object.keys(PDF_TEMPLATES);
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Documentation API (Swagger UI) ──────────────────────────────────────────
app.get('/api/openapi.json', (_req, res) => res.json(openapiSpec));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec, {
    customSiteTitle: 'MarkPDF — Documentation API',
}));

// ─── API: CORS + clé optionnelle ─────────────────────────────────────────────
// Permet d'appeler l'API depuis un autre outil/domaine (agents IA, scripts).
// N'affecte pas les appels same-origin de l'UI (pas de credentials utilisés).
const MERMAID_API_KEY = process.env.MERMAID_API_KEY || null;
app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});
// La clé (si configurée) ne protège que l'endpoint destiné aux appels externes,
// pas les routes déjà utilisées en interne par l'UI (generate, pdf-preview, ai-*).
function requireApiKey(req, res, next) {
    if (!MERMAID_API_KEY) return next();
    const provided = req.header('X-API-Key') || req.query.apiKey;
    if (provided !== MERMAID_API_KEY) {
        return res.status(401).json({ error: 'Clé API invalide ou manquante. Fournissez-la via le header X-API-Key.' });
    }
    next();
}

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
const ALLOWED_MERMAID_VERSIONS = ['9', '10', '11'];
const MERMAID_THEME_BG = {
    default: '#ffffff',
    neutral: '#ffffff',
    forest: '#ffffff',
    base: '#ffffff',
    dark: '#1f2020',
};
const ALLOWED_MERMAID_THEMES = Object.keys(MERMAID_THEME_BG);
const SAFE_CSS_COLOR_RE = /^#[0-9a-fA-F]{3,8}$|^[a-zA-Z]{3,20}$/; // #rrggbb ou nom CSS (white, transparent...)

function sanitizeMermaidVersion(v) {
    return ALLOWED_MERMAID_VERSIONS.includes(String(v)) ? String(v) : '11';
}

// Config Mermaid partagée par tous les points de rendu serveur (PDF + endpoint
// image standalone). useMaxWidth:false — sinon Mermaid contraint le SVG à la
// largeur du viewport Puppeteer et rogne le texte/titres qui dépassent (même
// cause que le bug d'export PNG côté client, cf. commit bb35048). Le SVG est
// généré à sa taille réelle puis mis à l'échelle par la CSS (max-width:100%)
// sans perte de contenu.
function buildMermaidConfig(theme, themeVariables) {
    const config = {
        startOnLoad: false,
        theme,
        securityLevel: 'loose',
        flowchart: { useMaxWidth: false, htmlLabels: true },
        sequence: { useMaxWidth: false },
        classDiagram: { useMaxWidth: false },
        class: { useMaxWidth: false },
        state: { useMaxWidth: false },
        er: { useMaxWidth: false },
        journey: { useMaxWidth: false },
        gantt: { useMaxWidth: false },
    };
    if (themeVariables) config.themeVariables = themeVariables;
    return config;
}

function mermaidCdnUrl(version) {
    return `https://cdn.jsdelivr.net/npm/mermaid@${version}/dist/mermaid.min.js`;
}

// Charge Mermaid puis convertit les blocs ```mermaid et les rend, sur une page
// déjà chargée via page.setContent(). NE PAS injecter mermaid.min.js comme
// <script src> dans le HTML passé à setContent() : Chrome bloque silencieusement
// les scripts cross-origin "parser-blocking" injectés via document.write (ce
// que fait setContent en interne), ce qui laissait des diagrammes non rendus
// ou incomplets sans la moindre erreur. page.addScriptTag() charge le script
// comme un vrai <script> DOM et n'est pas concerné par cette restriction.
async function renderMermaidDiagramsOnPage(page, { theme, themeVariables, mermaidVersion }) {
    await page.addScriptTag({ url: mermaidCdnUrl(mermaidVersion) });
    await page.evaluate((config) => {
        document.querySelectorAll('pre code.language-mermaid').forEach(function (el) {
            var div = document.createElement('div');
            div.className = 'mermaid';
            div.textContent = el.textContent;
            el.closest('pre').replaceWith(div);
        });
        window.mermaid.initialize(config);
        return window.mermaid.run();
    }, buildMermaidConfig(theme, themeVariables));
}

function buildHtml(bodyHtml, title, templateCss, customCss) {
    const activeTemplateCss = templateCss || PDF_STYLE;

    return `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <style>${activeTemplateCss}</style>
    <style>${customCss || ''}</style>
</head>
<body>
${bodyHtml}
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

// ─── Mermaid → Image (standalone, pour usage API / agents) ──────────────────
// Rend un diagramme Mermaid seul en PNG/SVG via Puppeteer, à sa taille réelle
// (useMaxWidth:false — même correctif que le crop PDF/PNG, cf. buildHtml et
// downloadMermaidPng côté client) afin qu'aucun texte ne soit rogné.
async function renderMermaidToImage({ code, theme, themeVariables, format, background, scale, mermaidVersion }) {
    let page;
    try {
        const browser = await getBrowser();
        browserUsageCount++;
        page = await browser.newPage();
        page.on('console', msg => { if (msg.type() === 'error') console.warn('[mermaid-render]', msg.text()); });

        const shellHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>html,body{margin:0;padding:0;}</style>
</head><body>
<div class="mermaid" id="target"></div>
</body></html>`;

        await page.setContent(shellHtml, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        // addScriptTag (pas de <script src> inline dans setContent — voir le
        // commentaire de renderMermaidDiagramsOnPage : bloqué silencieusement
        // par l'intervention "document.write" de Chrome sur les scripts
        // cross-origin injectés via setContent).
        await page.addScriptTag({ url: mermaidCdnUrl(mermaidVersion) });

        const renderResult = await page.evaluate(async (code, config) => {
            const target = document.getElementById('target');
            target.textContent = code;
            window.mermaid.initialize(config);
            try {
                await window.mermaid.run({ nodes: [target] });
            } catch (e) {
                return { error: e.message || String(e) };
            }
            return { ok: !!target.querySelector('svg') };
        }, code, buildMermaidConfig(theme, themeVariables));

        if (renderResult.error) throw new Error(renderResult.error);
        if (!renderResult.ok) throw new Error('Rendu Mermaid échoué — SVG non généré (syntaxe invalide ?).');

        const dims = await page.evaluate(() => {
            const svg = document.querySelector('#target svg');
            const vb = svg.viewBox && svg.viewBox.baseVal;
            const rect = svg.getBoundingClientRect();
            const width = (vb && vb.width > 0) ? vb.width : (rect.width || 800);
            const height = (vb && vb.height > 0) ? vb.height : (rect.height || 600);
            return { width: Math.ceil(width), height: Math.ceil(height) };
        });

        if (!dims.width || !dims.height) throw new Error('Dimensions du diagramme invalides.');
        if (dims.width > 10000 || dims.height > 10000) {
            throw new Error('Diagramme trop volumineux pour être exporté (max 10000px par dimension).');
        }

        if (format === 'svg') {
            const svgString = await page.evaluate((bgColor) => {
                const svg = document.querySelector('#target svg');
                let s = new XMLSerializer().serializeToString(svg);
                if (!s.includes('xmlns=')) s = s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
                if (!s.includes('xmlns:xlink')) s = s.replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ');
                s = s.replace(/@font-face\s*\{[^}]*\}/g, '');
                if (bgColor) s = s.replace(/<svg([^>]*)>/, `<svg$1 style="background:${bgColor}">`);
                return s;
            }, background);
            return { buffer: Buffer.from(svgString, 'utf-8'), mimeType: 'image/svg+xml', width: dims.width, height: dims.height };
        }

        // PNG — capture l'élément SVG au format réel, à l'échelle demandée
        const safeScale = Math.min(Math.max(Number(scale) || 3, 1), 4);
        await page.setViewport({
            width: dims.width + 4,
            height: dims.height + 4,
            deviceScaleFactor: safeScale,
        });
        await page.evaluate((bgColor) => {
            document.documentElement.style.background = bgColor || 'transparent';
            document.body.style.background = bgColor || 'transparent';
            document.body.style.margin = '0';
        }, background);

        const svgHandle = await page.$('#target svg');
        const imgBuffer = await svgHandle.screenshot({ type: 'png', omitBackground: !background });

        return { buffer: imgBuffer, mimeType: 'image/png', width: dims.width, height: dims.height };
    } finally {
        if (page) await page.close().catch(() => {});
    }
}

async function mermaidRenderHandler(req, res) {
    const src = req.method === 'GET' ? req.query : (req.body || {});
    let code = typeof src.code === 'string' ? src.code : '';
    // Nettoyer d'éventuelles balises ```mermaid ... ``` collées par erreur
    code = code
        .replace(/^[\s\S]*?```(?:mermaid)?[^\S\n]*\n/, '')
        .replace(/\n[^\S\n]*```[^\S\n]*$/, '')
        .trim();

    if (!code) {
        return res.status(400).json({ error: 'Le paramètre "code" (source Mermaid) est requis et ne peut pas être vide.' });
    }
    if (code.length > 20000) {
        return res.status(400).json({ error: 'Diagramme trop volumineux (max 20 000 caractères).' });
    }

    // "style" reprend les presets nommés du sélecteur de l'interface (mêmes
    // couleurs/thème/fond que dans l'UI). "theme"/"themeVariables" restent
    // disponibles pour un contrôle plus fin ou pour surcharger un preset.
    const styleKey = typeof src.style === 'string' && src.style ? src.style : null;
    const preset = styleKey ? MERMAID_STYLE_PRESETS[styleKey] : null;
    if (styleKey && !preset) {
        return res.status(400).json({ error: `Style "${styleKey}" inconnu. Styles disponibles : ${Object.keys(MERMAID_STYLE_PRESETS).join(', ')}. Voir GET /api/mermaid/styles.` });
    }

    const theme = preset
        ? preset.theme
        : (ALLOWED_MERMAID_THEMES.includes(String(src.theme)) ? String(src.theme) : 'default');
    const mermaidVersion = sanitizeMermaidVersion(src.mermaidVersion);
    const format = String(src.format || 'png').toLowerCase() === 'svg' ? 'svg' : 'png';
    const scale = Number(src.scale) || 3;

    let themeVariables = preset && preset.themeVariables ? preset.themeVariables : null;
    if (src.themeVariables) {
        try {
            const parsed = typeof src.themeVariables === 'string' ? JSON.parse(src.themeVariables) : src.themeVariables;
            if (typeof parsed === 'object' && parsed && !Array.isArray(parsed)) {
                // Fusionne par-dessus le preset s'il y en a un, pour permettre de
                // surcharger juste quelques couleurs sans perdre le reste du style.
                themeVariables = themeVariables ? { ...themeVariables, ...parsed } : parsed;
            }
        } catch (e) {
            return res.status(400).json({ error: 'Le paramètre "themeVariables" doit être un JSON valide.' });
        }
    }

    const presetBg = preset ? preset.bg : MERMAID_THEME_BG[theme];
    // Sans "background" explicite, un style nommé impose son propre fond
    // (comme dans l'UI) ; sinon on garde le blanc par défaut historique.
    const bgInput = src.background != null ? String(src.background) : (preset ? 'theme' : 'white');
    let background;
    if (bgInput === 'transparent') {
        background = null;
    } else if (bgInput === 'theme') {
        background = presetBg || '#ffffff';
    } else if (bgInput === 'white') {
        background = '#ffffff';
    } else if (SAFE_CSS_COLOR_RE.test(bgInput)) {
        background = bgInput;
    } else {
        return res.status(400).json({ error: 'Paramètre "background" invalide. Utilisez "white", "transparent", "theme" ou une couleur CSS (#rrggbb ou nom).' });
    }

    const encoding = String(src.encoding || '').toLowerCase();

    // Nom de fichier proposé au téléchargement — même logique de sanitation que /api/generate.
    const rawFilename = typeof src.filename === 'string' && src.filename.trim() ? src.filename : 'diagram';
    const safeFilename = rawFilename
        .replace(/\.(png|svg)$/i, '')
        .replace(/[^a-zA-Z0-9\-_. ]/g, '_')
        .trim() || 'diagram';

    try {
        const result = await enqueuePdfGeneration(() =>
            renderMermaidToImage({ code, theme, themeVariables, format, background, scale, mermaidVersion })
        );

        if (encoding === 'base64') {
            return res.json({
                image: `data:${result.mimeType};base64,${result.buffer.toString('base64')}`,
                mimeType: result.mimeType,
                width: result.width,
                height: result.height,
            });
        }

        res.setHeader('Content-Type', result.mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${safeFilename}.${format}"`);
        res.setHeader('Content-Length', result.buffer.length);
        res.setHeader('Cache-Control', 'no-store');
        res.send(result.buffer);
    } catch (err) {
        console.error('[mermaid-render] Erreur:', err);
        res.status(422).json({ error: 'Erreur de rendu Mermaid : ' + (err.message || String(err)) });
    }
}

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/ai-status', (_req, res) => res.json({ available: !!process.env.OPENROUTER_API_KEY }));

// ─── AI Layout Optimizer — proxy OpenRouter (modèles gratuits) ───────────────
const FREE_MODELS = [
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-r1:free',
    'microsoft/phi-4-reasoning-plus:free',
];

const AI_LAYOUT_PROMPT = [
    'Tu es un expert en syntaxe Mermaid. Optimise le layout de ce diagramme pour un affichage HORIZONTAL (A4 paysage, slides, dossier technique).',
    '',
    'REGLES ABSOLUES :',
    '1. Retourner UNIQUEMENT le code Mermaid brut. Zero texte. Zero balises markdown.',
    '2. Ne JAMAIS modifier la logique : entites, relations, cardinalites, labels, classDef, styles.',
    '3. Modifier UNIQUEMENT la directive direction et si necessaire l\'ordre des declarations.',
    '4. classDiagram avec 4+ classes -> direction LR. Avec 1-3 classes -> garder l\'existant.',
    '5. graph/flowchart avec 5+ noeuds -> LR. Moins -> garder l\'existant.',
    '6. stateDiagram avec 4+ etats -> direction LR.',
    '7. erDiagram, sequenceDiagram, gitGraph -> retourner tel quel sans modification.',
    '8. Si deja en LR ou deja optimal -> retourner tel quel.',
    '9. Respecter EXACTEMENT la meme indentation.',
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

// ─── Mermaid → Image : endpoint public pensé pour les intégrations externes ──
// (agents IA, scripts, outils tiers). GET pratique pour un embed markdown/HTML
// direct (`![diagram](.../api/mermaid/render?code=...)`), POST pour du code
// long ou des caractères spéciaux. Protégé par MERMAID_API_KEY si défini.
app.get('/api/mermaid/render', requireApiKey, mermaidRenderHandler);
app.post('/api/mermaid/render', requireApiKey, mermaidRenderHandler);

// Liste les styles nommés utilisables via ?style=... (mêmes presets que le
// sélecteur de style de l'interface), pour qu'un agent puisse les découvrir.
app.get('/api/mermaid/styles', (_req, res) => {
    const styles = Object.entries(MERMAID_STYLE_PRESETS).map(([id, s]) => ({
        id,
        name: s.name,
        theme: s.theme,
        background: s.bg,
    }));
    res.json({ styles });
});

// Liste les templates PDF nommés utilisables via ?template=... dans /api/generate
// (mêmes presets que le sélecteur de template de l'interface).
app.get('/api/pdf-templates', (_req, res) => {
    const templates = ALLOWED_PDF_TEMPLATES.map((id) => ({
        id,
        name: (PDF_TEMPLATE_META[id] && PDF_TEMPLATE_META[id].name) || id,
        description: (PDF_TEMPLATE_META[id] && PDF_TEMPLATE_META[id].description) || '',
    }));
    res.json({ templates });
});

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

    const { markdown, filename = 'document', includeHeaderFooter = true, template = '', templateCss = '', customCss = '', footerTemplate = '', headerTemplate = '', mermaidTheme = 'default', mermaidThemeVariables = null, mermaidVersion = '11' } = req.body;
    console.log('Contenu Markdown reçu, taille:', markdown ? markdown.length : 0);

    if (!markdown || typeof markdown !== 'string' || markdown.trim().length === 0) {
        console.log('Contenu Markdown vide ou invalide');
        return res.status(400).json({ error: 'Le contenu Markdown est vide.' });
    }

    // Validate mermaidVersion — only allow known safe versions
    const safeMermaidVersion = sanitizeMermaidVersion(mermaidVersion);

    if (template && !ALLOWED_PDF_TEMPLATES.includes(template)) {
        return res.status(400).json({ error: `Template "${template}" inconnu. Templates disponibles : ${ALLOWED_PDF_TEMPLATES.join(', ')}. Voir GET /api/pdf-templates.` });
    }
    // templateCss (CSS brut) reste prioritaire s'il est fourni explicitement ;
    // sinon "template" sélectionne un des presets nommés de l'interface.
    const resolvedTemplateCss = templateCss || (template ? PDF_TEMPLATES[template] : '');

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
            const fullHtml = buildHtml(bodyHtml, safeFilename, resolvedTemplateCss, customCss);

            const browser = await getBrowser();
            browserUsageCount++;

            console.log('Ouverture d\'un nouvel onglet...');
            page = await browser.newPage();
            page.on('console', msg => {
                if (msg.type() === 'error') console.warn('[page]', msg.text());
            });

            console.log('Chargement du contenu HTML dans la page...');
            // 'domcontentloaded' plutôt que 'networkidle0' : ce dernier attend qu'il
            // n'y ait plus AUCUNE requête réseau pendant 500ms, ce qui peut ne jamais
            // arriver (polices Google Fonts...) et forçait un retry qui ré-injectait
            // tout le HTML depuis zéro — remettant à zéro le rendu Mermaid en cours.
            await page.setContent(fullHtml, { waitUntil: 'domcontentloaded', timeout: 30_000 });
            logMemory('HTML Content Set');

            console.log('Chargement et rendu de Mermaid...');
            await renderMermaidDiagramsOnPage(page, {
                theme: mermaidTheme,
                themeVariables: mermaidThemeVariables,
                mermaidVersion: safeMermaidVersion,
            });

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

            await new Promise(r => setTimeout(r, 600));
            logMemory('Before PDF Generation');

            console.log('Génération du PDF...');
            const pdfUint8Array = await page.pdf({
                format: 'A4',
                printBackground: true,
                tagged: true,   // Active les liens cliquables (<a href>) dans le PDF généré
                margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
                displayHeaderFooter: !!includeHeaderFooter,
                headerTemplate: headerTemplate || `<div style="font-size:9px;color:#999;width:100%;text-align:center;padding-top:4px;font-family:sans-serif;">${safeFilename}</div>`,
                // Le template "wicra" a son propre pied de page dans l'UI (aligné à
                // droite, filet fin) — reproduit ici pour que template:"wicra" via
                // l'API donne le même rendu qu'un export fait depuis l'interface.
                footerTemplate: footerTemplate || (template === 'wicra'
                    ? `<div style="font-size:8px;color:#444444;width:100%;font-family:sans-serif;display:flex;flex-direction:column;align-items:flex-end;padding:0 15mm;box-sizing:border-box;"><div style="width:100%;border-top:0.5px solid #dddddd;margin-bottom:6px;"></div><div>Page <span class="pageNumber"></span></div></div>`
                    : `<div style="font-size:9px;color:#999;width:100%;text-align:center;padding-bottom:4px;font-family:sans-serif;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`),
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
