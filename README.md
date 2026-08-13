# MarkPDF

Convertisseur **Markdown + Mermaid → PDF** hébergeable gratuitement sur [Render](https://render.com).

Collez du Markdown dans l'éditeur (ou ouvrez un fichier `.md`), visualisez le rendu en temps réel côté droit, et téléchargez le PDF A4 en un clic.

---

## Fonctionnalités

- Aperçu Markdown en temps réel avec rendu Mermaid (flowchart, séquence, classes, etc.)
- Export PDF A4 : numérotation des pages, header/footer, tableaux coupés proprement
- Glisser-déposer d'un fichier `.md` sur l'éditeur
- 100 % open source, déployable en quelques minutes

---

## Déploiement sur Render (gratuit)

1. Forkez / clonez ce dépôt sur votre compte GitHub
2. Connectez-vous sur [render.com](https://render.com) et créez un **New Web Service**
3. Sélectionnez votre dépôt GitHub
4. Render détecte automatiquement le `Dockerfile` et le `render.yaml`
5. Plan : **Free** — cliquez **Deploy**

Le premier démarrage prend ~3 minutes (build de l'image Docker avec Chromium).  
L'instance se met en veille après 15 minutes d'inactivité (plan gratuit) et se réveille en ~30 secondes.

---

## Développement local

```bash
npm install
npm start
# Ouvrir http://localhost:3000
```

> Puppeteer télécharge Chromium automatiquement lors du premier `npm install` (~300 Mo).

---

## API

MarkPDF expose une API HTTP utilisable depuis n'importe quel outil ou agent IA (script, backend, agent Claude, etc.) — pas seulement depuis l'interface web.

Documentation interactive (Swagger UI) : ouvrez **`/api-docs`** sur votre instance (bouton `</>` dans l'en-tête de l'app), ou récupérez le spec brut sur `/api/openapi.json`.

### Générer l'image d'un diagramme Mermaid seul

L'endpoint le plus utile pour un agent qui rédige un rapport et veut y insérer un schéma :

```bash
curl -X POST https://votre-instance/api/mermaid/render \
  -H "Content-Type: application/json" \
  -d '{
    "code": "flowchart LR\n  A[Début] --> B{Décision} -->|Oui| C[Fin]",
    "theme": "default",
    "format": "png",
    "background": "white"
  }' \
  -o diagramme.png
```

Ça renvoie l'image PNG directement (mêmes réglages que le bouton *Télécharger le PNG* de l'interface). `format: "svg"` renvoie du SVG à la place.

Pour un embed direct dans du Markdown (pratique quand un agent rédige un rapport) :

```markdown
![Architecture](https://votre-instance/api/mermaid/render?code=flowchart%20LR%0AA-->B&theme=default)
```

Pour récupérer l'image en base64 (utile pour la fournir directement à un modèle multimodal plutôt qu'une URL) :

```bash
curl "https://votre-instance/api/mermaid/render?code=flowchart%20LR%0AA--%3EB&encoding=base64"
# → {"image": "data:image/png;base64,...", "mimeType": "image/png", "width": ..., "height": ...}
```

### Générer un PDF complet à partir de Markdown

```bash
curl -X POST https://votre-instance/api/generate \
  -H "Content-Type: application/json" \
  -d '{"markdown": "# Titre\n\n```mermaid\nflowchart LR\nA-->B\n```", "filename": "rapport"}' \
  -o rapport.pdf
```

### Protéger l'API (optionnel)

Par défaut, `/api/mermaid/render` est ouvert (comme le reste de l'app). Pour exiger une clé sur cet endpoint, définissez la variable d'environnement `MERMAID_API_KEY` côté serveur puis passez-la en header `X-API-Key` dans vos appels. Les autres routes (utilisées en interne par l'UI) ne sont pas concernées.

---

## Stack technique

| Composant | Technologie |
|-----------|-------------|
| Serveur | Node.js + Express |
| Rendu Markdown | marked.js |
| Génération PDF | Puppeteer + Chromium |
| Diagrammes | Mermaid.js |
| Documentation API | OpenAPI 3 + Swagger UI |
| Déploiement | Docker sur Render |

---

## Licence

MIT
