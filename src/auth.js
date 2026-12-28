// Jetons, empreintes, cookies et limite d'essais.
export const enc = new TextEncoder();
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const randomToken = (n = 16) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function cookie(request, name) {
  const all = request.headers.get('Cookie') || '';
  const m = all.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : null;
}

export function setCookie(name, value, { maxAge, path = '/', sameSite = 'Lax' } = {}) {
  return `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=${sameSite}${maxAge != null ? `; Max-Age=${maxAge}` : ''}`;
}

export async function ipKey(request) {
  const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  return (await sha256(`tp:${ip}`)).slice(0, 24);
}

// Renvoie false si la limite est atteinte. Chaque appel compte un essai.
export async function hit(env, key, max, windowSec) {
  const now = Math.floor(Date.now() / 1000);
  // Une seule requête : des essais envoyés en même temps ne peuvent pas passer sous la limite.
  // Limite atteinte : la condition WHERE bloque l'écriture et rien n'est renvoyé.
  const row = await env.DB.prepare(
    `INSERT INTO tp_rate (k, n, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT (k) DO UPDATE SET
       n = CASE WHEN reset_at < ?3 THEN 1 ELSE n + 1 END,
       reset_at = CASE WHEN reset_at < ?3 THEN ?2 ELSE reset_at END
     WHERE reset_at < ?3 OR n < ?4
     RETURNING n`
  ).bind(key, now + windowSec, now, max).first();
  return !!row;
}
