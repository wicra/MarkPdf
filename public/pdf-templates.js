// Templates de style PDF (document complet) — source unique, partagée entre
// l'UI (public/index.html, chargé en <script> classique) et le serveur
// (server.js, via require()) pour que l'API /api/generate puisse offrir les
// mêmes templates nommés que le sélecteur de l'interface.
(function (global) {
    var PDF_TEMPLATES = {
      classic: `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@400;600&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
    font-size: 13px;
    line-height: 1.7;
    color: #1a1a2e;
    max-width: 920px;
    margin: 0 auto;
    padding: 20px 36px;
    background: #ffffff;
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
a { color: #4a90d9; text-decoration: underline; text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #fafafa;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}`,
      notion: `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.6;
    color: #37352f;
    max-width: 900px;
    margin: 0 auto;
    padding: 30px 45px;
    background: #ffffff;
}
h1 { font-size: 28px; font-weight: 700; color: #37352f; margin-top: 24px; margin-bottom: 8px; line-height: 1.2; border: none; padding: 0; }
h2 { font-size: 20px; font-weight: 600; color: #37352f; margin-top: 20px; margin-bottom: 6px; line-height: 1.3; border: none; padding: 0; }
h3 { font-size: 16px; font-weight: 600; color: #37352f; margin-top: 16px; margin-bottom: 4px; }
h4 { font-size: 14px; font-weight: 600; color: rgba(55, 53, 47, 0.6); margin-top: 12px; margin-bottom: 4px; }
p { margin-bottom: 8px; }
table {
    border-collapse: collapse;
    width: 100%;
    margin: 16px 0;
    font-size: 13px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; border-bottom: 1px solid #edece9; }
th, td { padding: 8px 10px; text-align: left; }
th { font-weight: 600; color: rgba(55, 53, 47, 0.6); font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #edece9; background: transparent; }
tr:nth-child(even) td { background: transparent; }
code {
    font-family: 'JetBrains Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 12px;
    background: #f7f6f3;
    padding: 2px 4px;
    border-radius: 3px;
    color: #eb5757;
}
pre {
    background: #f7f6f3;
    border: none;
    border-radius: 4px;
    padding: 16px;
    overflow: auto;
    font-size: 13px;
    margin: 12px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #37352f; padding: 0; }
blockquote {
    border-left: 3px solid #37352f;
    margin: 12px 0;
    padding: 4px 14px;
    background: transparent;
    color: inherit;
    border-radius: 0;
}
ul, ol { padding-left: 20px; margin-bottom: 8px; }
li { margin-bottom: 3px; }
hr { border: none; border-top: 1px solid #edece9; margin: 24px 0; }
a { color: #37352f; text-decoration: underline; }
img { max-width: 100%; height: auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #edece9;
    border-radius: 4px;
    background: #f7f6f3;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
}`,
      stripe: `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Fira+Code:wght@400;500&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 14px;
    line-height: 1.65;
    color: #424770;
    max-width: 900px;
    margin: 0 auto;
    padding: 30px 40px;
    background: #ffffff;
}
h1 { font-size: 26px; font-weight: 700; color: #0a2540; margin-top: 28px; margin-bottom: 12px; border: none; padding: 0; letter-spacing: -0.5px; }
h2 { font-size: 18px; font-weight: 600; color: #0a2540; margin-top: 24px; margin-bottom: 10px; border: none; padding: 0; }
h3 { font-size: 15px; font-weight: 600; color: #0a2540; margin-top: 18px; margin-bottom: 8px; }
h4 { font-size: 14px; font-weight: 600; color: #635bff; margin-top: 14px; margin-bottom: 6px; }
p { margin-bottom: 14px; }
table {
    border-collapse: collapse;
    width: 100%;
    margin: 20px 0;
    font-size: 13px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; border-bottom: 1px solid #e6ebf1; }
th, td { padding: 10px 12px; text-align: left; }
th { font-weight: 600; color: #0a2540; background: #f7fafc; border-bottom: 2px solid #e6ebf1; }
tr:nth-child(even) td { background: #fcfdfe; }
code {
    font-family: 'Fira Code', 'Courier New', monospace;
    font-size: 12px;
    background: #f7fafc;
    padding: 3px 6px;
    border-radius: 4px;
    color: #635bff;
    border: 1px solid #e6ebf1;
}
pre {
    background: #0a2540;
    border: none;
    border-radius: 8px;
    padding: 16px 20px;
    overflow: auto;
    font-size: 12.5px;
    margin: 18px 0;
    page-break-inside: avoid;
    break-inside: avoid;
    box-shadow: 0 4px 6px rgba(50, 50, 93, 0.08), 0 1px 3px rgba(0, 0, 0, 0.05);
}
pre code { background: transparent; color: #e6ebf1; padding: 0; border: none; }
blockquote {
    border-left: 4px solid #635bff;
    margin: 18px 0;
    padding: 10px 20px;
    background: #f8f9fc;
    color: #424770;
    border-radius: 4px;
}
ul, ol { padding-left: 20px; margin-bottom: 14px; }
li { margin-bottom: 6px; }
hr { border: none; border-top: 1px solid #e6ebf1; margin: 28px 0; }
a { color: #635bff; text-decoration: underline; text-underline-offset: 2px; font-weight: 500; }
img { max-width: 100%; height: auto; border-radius: 4px; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #e6ebf1;
    border-radius: 8px;
    background: #f8f9fc;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
}`,
      latex: `@import url('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,400;1,700&family=Fira+Mono&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Lora', 'Georgia', 'Times New Roman', serif;
    font-size: 13.5px;
    line-height: 1.8;
    color: #000000;
    max-width: 800px;
    margin: 0 auto;
    padding: 40px 50px;
    background: #ffffff;
    text-align: justify;
}
h1 { font-size: 24px; font-weight: 700; color: #000000; margin-top: 36px; margin-bottom: 24px; text-align: center; border: none; padding: 0; }
h2 { font-size: 18px; font-weight: 700; color: #000000; margin-top: 28px; margin-bottom: 14px; border: none; padding: 0; }
h3 { font-size: 15px; font-weight: 700; color: #000000; margin-top: 22px; margin-bottom: 10px; }
h4 { font-size: 13.5px; font-weight: 700; font-style: italic; color: #000000; margin-top: 18px; margin-bottom: 8px; }
p { margin-bottom: 14px; text-indent: 1.5em; }
h1 + p, h2 + p, h3 + p, h4 + p { text-indent: 0; }
table {
    border-top: 2px solid #000000;
    border-bottom: 2px solid #000000;
    border-collapse: collapse;
    width: 100%;
    margin: 20px 0;
    font-size: 12px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; }
th, td { padding: 6px 8px; text-align: left; border: none; }
th { font-weight: 700; border-bottom: 1px solid #000000; }
tr:nth-child(even) td { background: transparent; }
code {
    font-family: 'Fira Mono', 'Courier New', monospace;
    font-size: 11.5px;
    background: #f5f5f5;
    padding: 1px 4px;
    border-radius: 0;
    color: #000000;
}
pre {
    background: #fafafa;
    border: 1px solid #cccccc;
    border-radius: 0;
    padding: 12px 14px;
    overflow: auto;
    font-size: 11.5px;
    margin: 18px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #000000; padding: 0; border: none; }
blockquote {
    border-left: none;
    margin: 18px 40px;
    padding: 0;
    background: transparent;
    color: #333333;
    font-style: italic;
    text-align: justify;
}
ul, ol { padding-left: 24px; margin-bottom: 14px; }
li { margin-bottom: 4px; }
hr { border: none; border-top: 1px double #333333; margin: 30px 0; }
a { color: #000000; text-decoration: underline; }
img { max-width: 100%; height: auto; display: block; margin: 20px auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #000000;
    background: #ffffff;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
}`,
      medium: `@import url('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,400;1,700&family=Playfair+Display:wght@700&family=Inter:wght@400;600;700&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Lora', 'Georgia', serif;
    font-size: 15px;
    line-height: 1.8;
    color: #292929;
    max-width: 820px;
    margin: 0 auto;
    padding: 40px 40px;
    background: #faf9f5;
}
h1 { font-family: 'Playfair Display', 'Georgia', serif; font-size: 32px; font-weight: 700; color: #292929; margin-top: 30px; margin-bottom: 15px; line-height: 1.25; border: none; padding: 0; letter-spacing: -0.5px; }
h2 { font-family: 'Inter', sans-serif; font-size: 22px; font-weight: 700; color: #292929; margin-top: 24px; margin-bottom: 12px; border: none; padding: 0; }
h3 { font-family: 'Inter', sans-serif; font-size: 17px; font-weight: 600; color: #292929; margin-top: 20px; margin-bottom: 10px; }
h4 { font-family: 'Inter', sans-serif; font-size: 15px; font-weight: 600; color: #757575; margin-top: 16px; margin-bottom: 8px; }
p { margin-bottom: 16px; }
table {
    border-collapse: collapse;
    width: 100%;
    margin: 22px 0;
    font-size: 13.5px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; border-bottom: 1px solid #e2e2e2; }
th, td { padding: 10px 8px; text-align: left; }
th { font-family: 'Inter', sans-serif; font-weight: 700; color: #292929; border-bottom: 2px solid #292929; }
tr:nth-child(even) td { background: transparent; }
code {
    font-family: 'Courier New', monospace;
    font-size: 13px;
    background: rgba(0, 0, 0, 0.05);
    padding: 2px 4px;
    border-radius: 2px;
    color: #292929;
}
pre {
    background: rgba(0, 0, 0, 0.05);
    border: none;
    border-radius: 0;
    padding: 18px;
    overflow: auto;
    font-size: 13px;
    margin: 22px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #292929; padding: 0; }
blockquote {
    border-left: 3px solid #292929;
    margin: 24px 0;
    padding: 4px 20px;
    background: transparent;
    color: #292929;
    font-size: 18px;
    line-height: 1.6;
    font-style: italic;
}
ul, ol { padding-left: 22px; margin-bottom: 16px; }
li { margin-bottom: 6px; }
hr { border: none; border-top: 1px solid #e2e2e2; margin: 32px 0; }
a { color: #1a8917; text-decoration: underline; }
img { max-width: 100%; height: auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 24px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #e2e2e2;
    border-radius: 0;
    background: #ffffff;
    padding: 12px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
}`,
      github: `@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
* { box-sizing: border-box; }
body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
    font-size: 14px;
    line-height: 1.5;
    color: #24292f;
    max-width: 900px;
    margin: 0 auto;
    padding: 30px 45px;
    background: #ffffff;
}
h1 { font-size: 2em; font-weight: 600; color: #24292f; margin-top: 24px; margin-bottom: 16px; padding-bottom: 0.3em; border-bottom: 1px solid #eaecef; }
h2 { font-size: 1.5em; font-weight: 600; color: #24292f; margin-top: 24px; margin-bottom: 16px; padding-bottom: 0.3em; border-bottom: 1px solid #eaecef; }
h3 { font-size: 1.25em; font-weight: 600; color: #24292f; margin-top: 24px; margin-bottom: 16px; }
h4 { font-size: 1em; font-weight: 600; color: #57606a; margin-top: 20px; margin-bottom: 8px; }
p { margin-bottom: 10px; }
table {
    border-spacing: 0;
    border-collapse: collapse;
    width: 100%;
    margin-top: 0;
    margin-bottom: 16px;
    font-size: 13.5px;
    page-break-inside: auto;
    break-inside: auto;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; border-top: 1px solid #d0d7de; }
th, td { padding: 6px 13px; border: 1px solid #d0d7de; }
th { font-weight: 600; background-color: #f6f8fa; }
tr:nth-child(even) { background-color: #f6f8fa; }
code {
    font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, monospace;
    font-size: 11.9px;
    background: rgba(175, 184, 193, 0.2);
    padding: 0.2em 0.4em;
    border-radius: 6px;
    color: #24292f;
}
pre {
    background: #f6f8fa;
    border: none;
    border-radius: 6px;
    padding: 16px;
    overflow: auto;
    font-size: 13px;
    margin: 16px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #24292f; padding: 0; border-radius: 0; }
blockquote {
    border-left: 0.25em solid #d0d7de;
    margin: 0 0 16px 0;
    padding: 0 1em;
    color: #57606a;
    background: transparent;
}
ul, ol { padding-left: 20px; margin-bottom: 16px; }
li { margin-bottom: 4px; }
hr { border: none; border-top: 1px solid #d0d7de; margin: 24px 0; }
a { color: #0969da; text-decoration: underline; text-underline-offset: 2px; }
img { max-width: 100%; height: auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #d0d7de;
    border-radius: 6px;
    background: #ffffff;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}
}`,
      wicra: `@import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Inter:wght@400;500;600;700&display=swap');
* { box-sizing: border-box; }
body {
    font-family: 'Inter', sans-serif;
    font-size: 11px;
    line-height: 1.6;
    color: #444444;
    max-width: 900px;
    margin: 0 auto;
    padding: 30px 45px;
    background: #ffffff;
    counter-reset: h1-counter;
}
h1 {
    font-family: 'DM Serif Display', Georgia, serif;
    font-size: 18px;
    font-weight: bold;
    font-style: italic;
    text-decoration: underline;
    color: #e8570a;
    margin-top: 24px;
    margin-bottom: 12px;
    border: none;
    padding: 0;
    counter-increment: h1-counter;
    counter-reset: h2-counter;
}
h1::before {
    content: counter(h1-counter, upper-roman) ". ";
}
h2 {
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: bold;
    text-decoration: underline;
    color: #000000;
    margin-left: 20px;
    margin-top: 18px;
    margin-bottom: 8px;
    border: none;
    padding: 0;
    counter-increment: h2-counter;
    counter-reset: h3-counter;
}
h2::before {
    content: counter(h2-counter, upper-alpha) ". ";
}
h3 {
    font-family: 'Inter', sans-serif;
    font-size: 11px;
    color: #000000;
    font-style: italic;
    font-weight: normal;
    margin-left: 40px;
    margin-top: 14px;
    margin-bottom: 6px;
    counter-increment: h3-counter;
}
h3::before {
    content: counter(h3-counter, decimal) ". ";
}
h4 {
    font-family: 'Inter', sans-serif;
    font-size: 11px;
    color: #e8570a;
    font-weight: bold;
    text-decoration: none;
    margin-top: 12px;
    margin-bottom: 4px;
}
p { margin-bottom: 10px; }
strong, b {
    color: #e8570a;
}
table {
    border-collapse: collapse;
    width: 100%;
    margin: 16px 0;
    font-size: 10px;
    page-break-inside: auto;
    break-inside: auto;
    border: 1px solid #dddddd;
}
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; }
th, td { padding: 6px 8px; text-align: left; border: 1px solid #dddddd; }
th { font-weight: 600; color: #000000; font-size: 10.5px; background: #fafafa; }
tr:nth-child(even) td { background: #fafbfc; }
code {
    font-family: 'JetBrains Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 10px;
    background: #f7f6f3;
    padding: 2px 4px;
    border-radius: 3px;
    color: #e8570a;
}
pre {
    background: #f7f6f3;
    border: none;
    border-radius: 4px;
    padding: 12px;
    overflow: auto;
    font-size: 10px;
    margin: 12px 0;
    page-break-inside: avoid;
    break-inside: avoid;
}
pre code { background: transparent; color: #444444; padding: 0; }
blockquote {
    border-left: 3px solid #e8570a;
    margin: 12px 0;
    padding: 4px 14px;
    background: transparent;
    color: inherit;
    border-radius: 0;
}
ul { list-style-type: '◆ '; padding-left: 20px; margin-bottom: 10px; }
ul li::marker { color: #e8570a; font-size: 9px; }
ol { padding-left: 20px; margin-bottom: 10px; }
li { margin-bottom: 4px; }
hr { border: none; border-top: 1px solid #edece9; margin: 24px 0; }
a { color: #e8570a; text-decoration: underline; }
img { max-width: 100%; height: auto; }
.mermaid {
    display: flex;
    justify-content: center;
    margin: 20px 0;
    break-inside: avoid;
    page-break-inside: avoid;
}
.mermaid svg {
    max-width: 100%;
    height: auto;
    border: 1px solid #edece9;
    border-radius: 4px;
    background: #f7f6f3;
    padding: 10px;
    box-sizing: border-box;
    display: block;
}
h2 { page-break-before: auto; }
@page {
    size: A4;
    margin: 20mm 15mm 20mm 15mm;
}`
    };

    var PDF_TEMPLATE_META = {
      classic: { name: 'MarkPDF Classic', description: "Style épuré d'origine" },
      notion: { name: 'Notion Like', description: 'Minimaliste et moderne' },
      stripe: { name: 'Stripe Modern', description: 'Pro et technologique' },
      latex: { name: 'LaTeX Academic', description: 'Académique (Serif)' },
      medium: { name: 'Medium Editorial', description: 'Élégant et agréable à lire' },
      github: { name: 'GitHub Markdown', description: 'Fidèle au rendu GitHub' },
      wicra: { name: 'Wicra', description: 'Style orange et typographie soignée' },
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { PDF_TEMPLATES: PDF_TEMPLATES, PDF_TEMPLATE_META: PDF_TEMPLATE_META };
    } else {
        global.PDF_TEMPLATES = PDF_TEMPLATES;
        global.PDF_TEMPLATE_META = PDF_TEMPLATE_META;
    }
})(typeof window !== 'undefined' ? window : this);
