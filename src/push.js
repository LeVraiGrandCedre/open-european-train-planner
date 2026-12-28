// Web Push sans dépendance : VAPID (RFC 8292) et chiffrement aes128gcm (RFC 8291).
import { enc, b64url } from './auth.js';
import { contact } from './config.js';
import { getKv, getJson } from './store.js';

const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

export async function vapid(env) {
  if (!(await getKv(env, 'vapid'))) {
    const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
    const v = JSON.stringify({ pub: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) });
    await env.DB.prepare("INSERT OR IGNORE INTO tp_kv (k, v) VALUES ('vapid', ?)").bind(v).run();
  }
  return getJson(env, 'vapid');
}

// Seuls les services de notification des navigateurs sont acceptés comme destination.
export const goodEndpoint = (s) => {
  try { const u = new URL(s); return u.protocol === 'https:' && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname); }
  catch { return false; }
};

const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits(
  { name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

export async function seal(sub, text) {
  const theirs = unb64(sub.p256dh);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(unb64(sub.auth), shared, join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

export async function send(env, sub, message) {
  const keys = await vapid(env);
  const part = (o) => b64url(enc.encode(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact() })}`;
  const priv = await crypto.subtle.importKey('jwk', keys.jwk, EC, false, ['sign']);
  const sig = b64url(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(head))));
  const res = await fetch(sub.endpoint, {
    method: 'POST', signal: AbortSignal.timeout(8000), body: await seal(sub, JSON.stringify(message)),
    headers: { Authorization: `vapid t=${head}.${sig}, k=${keys.pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '900', Urgency: 'high' },
  });
  if (res.status === 404 || res.status === 410) await env.DB.prepare('DELETE FROM tp_push WHERE endpoint = ?').bind(sub.endpoint).run();
  else if (!res.ok) console.error('push', res.status, (await res.text()).slice(0, 200));
  return res.ok;
}
