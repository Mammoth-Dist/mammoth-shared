// Google's sign-in, checked on the server (from core. and spiff.): one Google client for every app. The page sends the person to Google
// (OpenID Connect, response_type=id_token, with a nonce it keeps) and hands back the ID token with the nonce. This
// checks the token's signature against Google's published keys, that it was made for this app (GOOGLE_CLIENT_ID), by
// Google, recently, for this sign-in (the nonce), for a verified address on an allowed Workspace domain.
import { createPublicKey, timingSafeEqual, verify } from 'node:crypto';

export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SKEW = 60;

export class Refused extends Error {
  constructor(message, status = 403, code = 'refused') { super(message); this.status = status; this.code = code; }
}

const shared = { keys: new Map(), until: 0, fetchedAt: -Infinity };

async function loadKeys(cache, fetchFn, nowMs) {
  const res = await fetchFn(GOOGLE_CERTS_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Google's signing keys could not be read (${res.status})`);
  const body = await res.json();
  const keys = new Map();
  for (const jwk of Array.isArray(body?.keys) ? body.keys : []) {
    if (jwk?.kty !== 'RSA' || typeof jwk.kid !== 'string') continue;
    try { keys.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' })); } catch { /* not a key to trust */ }
  }
  const maxAge = /max-age=(\d+)/i.exec(res.headers.get('cache-control') || '');
  cache.keys = keys;
  cache.fetchedAt = nowMs;
  cache.until = nowMs + (maxAge ? Number(maxAge[1]) : 300) * 1000;
}

const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

// outside: true also lets in verified addresses outside the Workspace domains (ecomm's publishing team). They come back
// with outside: true, and the caller decides what they may do; a Workspace address still has to come from its Workspace.
export async function verifyIdToken(credential, { clientId, nonce, domains, outside = false, fetch: fetchFn = globalThis.fetch, now = new Date(), cache = shared }) {
  const invalid = () => new Refused('That sign-in could not be checked. Try again.', 401, 'invalid_credential');
  if (typeof credential !== 'string' || credential.length > 8192) throw invalid();
  const parts = credential.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw invalid();
  let header, claims;
  try { header = part(parts[0]); claims = part(parts[1]); } catch { throw invalid(); }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !claims || typeof claims !== 'object') throw invalid();
  const nowMs = now.getTime();
  if (!cache.keys.size || nowMs >= cache.until) await loadKeys(cache, fetchFn, nowMs);
  let key = cache.keys.get(header.kid);
  if (!key && nowMs - cache.fetchedAt >= 30000) { await loadKeys(cache, fetchFn, nowMs); key = cache.keys.get(header.kid); }
  if (!key) throw invalid();
  if (!verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) throw invalid();
  const t = Math.floor(nowMs / 1000);
  if (!ISSUERS.includes(claims.iss) || claims.aud !== clientId) throw invalid();
  if (typeof claims.exp !== 'number' || t > claims.exp + SKEW) throw invalid();
  if (typeof claims.iat !== 'number' || claims.iat > t + SKEW) throw invalid();
  if (typeof claims.sub !== 'string' || !claims.sub) throw invalid();
  const a = Buffer.from(String(claims.nonce ?? ''));
  const b = Buffer.from(String(nonce ?? ''));
  if (!b.length || a.length !== b.length || !timingSafeEqual(a, b)) throw invalid();
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  const domain = email.split('@')[1] || '';
  const inside = domains.includes(domain);
  if (!inside && !outside) throw new Refused(`Sign in with your ${domains.map((d) => '@' + d).join(' or ')} Google account.`, 403, 'outside');
  // a Workspace address signs in only from that Workspace, never from a personal Google account made on it
  if (inside && claims.hd !== domain) throw new Refused(`Sign in with your ${'@' + domain} Google account.`, 403, 'domain');
  if (claims.email_verified !== true) throw new Refused('Google has not verified that address.', 403, 'unverified');
  // picture: the address of the account's picture, as Google sends it (with the profile scope), for the face beside a
  // name; whoever keeps it checks it's Google's. Left out until Dec 9, so umbrella never kept anyone's picture.
  return { email, name: typeof claims.name === 'string' ? claims.name : '', sub: claims.sub, outside: !inside, picture: typeof claims.picture === 'string' ? claims.picture : null };
}
