// Petites pages générées par le Worker : installation et connexion.
// Styles en ligne avec nonce, aucun script : la CSP reste stricte.

import { randomHex } from './auth.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function baseHeaders(extra = {}) {
  return {
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    ...extra,
  };
}

const CSS = `
@font-face{font-family:'Archivo';src:url('/vendor/archivo-latin-wght-normal.woff2') format('woff2');font-weight:100 900;font-display:swap}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:#FFFFFF;color:#111111;font:15px/1.55 Archivo,system-ui,sans-serif;display:flex;flex-direction:column;-webkit-font-smoothing:antialiased}
main{flex:1;display:grid;place-items:center;padding:2rem clamp(1rem,.6rem + 2vw,2.5rem)}
form,.box{width:100%;max-width:420px}
h1{font-weight:400;font-size:clamp(2.2rem,1.7rem + 2.2vw,3.2rem);line-height:.98;letter-spacing:-.035em;margin:0 0 1rem}
p{color:#5B5B58;margin-bottom:1.6rem;max-width:38ch}
label{display:block;font-size:.85rem;color:#5B5B58;margin:0 0 .4rem}
input{width:100%;padding:.75rem .85rem;border:1px solid rgba(17,17,17,.32);border-radius:0;background:#fff;color:#111111;font:inherit;outline:none;margin-bottom:1rem}
input:focus{border-color:#111111}
input.code{font-family:ui-monospace,monospace;letter-spacing:.3em;font-size:1.2rem}
button{width:100%;padding:.8rem;border:0;border-radius:0;background:#111111;color:#FFFFFF;font-family:Archivo,system-ui,sans-serif;font-weight:500;font-size:.95rem;cursor:pointer}
a.btn{display:block;text-align:center;padding:.8rem;background:#111;color:#fff;text-decoration:none}
button:hover{background:#B23A1E}
.err{color:#B23A1E;font-size:.85rem;margin-top:.9rem}
.secret{font-family:ui-monospace,monospace;font-size:.8rem;word-break:break-all;background:#F1F1EF;padding:.6rem .7rem;margin-bottom:1rem;user-select:all}
.small{font-size:.8rem;color:#8a8c91;margin-top:1.2rem}
`;

export function page(title, inner, { status = 200, extraHeaders = {} } = {}) {
  const nonce = randomHex(16);
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>${esc(title)}</title>
<link rel="icon" href="/icon-192.png">
<style nonce="${nonce}">${CSS}</style>
</head>
<body>

<main>${inner}</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: baseHeaders({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
      ...extraHeaders,
    }),
  });
}
