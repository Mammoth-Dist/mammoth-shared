// The one sign-in. umbrella signs a session once and sets it as a cookie for the parent domain (.woolyai.org), so
// every app reads the same cookie. The cookie is HttpOnly and signed with UMBRELLA_SECRET, which every app's server
// holds; no app can be signed into without it. It carries who the person is and their role in each app, and runs out
// after twelve hours; umbrella refreshes it while someone is using an app, so a role change reaches them within
// fifteen minutes.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'mammoth_session';
export const SESSION_SECONDS = 12 * 3600;
export const REFRESH_AFTER_SECONDS = 15 * 60;
export const APPS = ['build', 'core', 'ecomm', 'leads', 'spiff', 'survey'];
// Each app's roles, most access first. umbrella's People page offers these; each app decides what a role may do.
// Someone outside the Mammoth domains may only ever be an ecomm publisher, whatever their row says (ecomm's rule).
export const OUTSIDE_ROLES = Object.freeze({ ecomm: 'publisher' });
export function allowedRoles(roles, outside) {
  const out = {};
  for (const app of APPS) {
    const r = roles?.[app];
    if (!r || !ROLES[app].includes(r)) continue;
    if (outside && OUTSIDE_ROLES[app] !== r) continue;
    out[app] = r;
  }
  return out;
}
export const ROLES = Object.freeze({
  build: ['admin', 'planner', 'builder'],
  core: ['admin', 'leadership', 'director', 'rep'],
  ecomm: ['admin', 'publisher', 'editor', 'viewer'],
  leads: ['admin', 'sales_ops', 'researcher', 'viewer'],
  spiff: ['admin', 'leadership', 'director', 'rep'],
  survey: ['sales_ops', 'rep'],
});

const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function needSecret(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('UMBRELLA_SECRET must be at least 32 characters');
}

/**
 * The signed session value. person: { sub, email, name, roles: { core: 'rep', ... }, owner?: true }.
 */
export function signSession(person, secret, nowMs = Date.now()) {
  needSecret(secret);
  const t = Math.floor(nowMs / 1000);
  const roles = {};
  for (const app of APPS) if (person.roles?.[app]) roles[app] = String(person.roles[app]);
  const body = b64({ v: 1, s: String(person.sub || ''), e: String(person.email || '').toLowerCase(), n: String(person.name || ''), r: roles, o: person.owner ? 1 : 0, i: t, x: t + SESSION_SECONDS });
  return `${body}.${sign(body, secret)}`;
}

/** The Set-Cookie header for a session. domain: the parent domain (".woolyai.org"); leave it out for one host. */
export function sessionCookie(value, { domain } = {}) {
  return `${COOKIE}=${value}; Path=/;${domain ? ` Domain=${domain};` : ''} HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}
export const clearedCookie = ({ domain } = {}) => `${COOKIE}=; Path=/;${domain ? ` Domain=${domain};` : ''} HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/** Reads and checks the session from a Cookie header. Returns the person, or null when missing, altered or expired. */
export function readSession(cookieHeader, secret, nowMs = Date.now()) {
  needSecret(secret);
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(cookieHeader || '');
  if (!m) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (s.v !== 1 || typeof s.e !== 'string' || typeof s.x !== 'number' || s.x * 1000 <= nowMs) return null;
    return { sub: s.s, email: s.e, name: s.n, roles: s.r || {}, owner: s.o === 1, issuedAt: s.i * 1000, expiresAt: s.x * 1000, stale: nowMs - s.i * 1000 > REFRESH_AFTER_SECONDS * 1000 };
  } catch {
    return null;
  }
}

/** The person's role in an app, or null when they have no access to it. */
export function roleIn(session, app) {
  if (!session) return null;
  // owners (Sales Ops) open an app only with a role in it, like everyone else; owning is about umbrella's Settings
  return session.roles?.[app] || null;
}

/**
 * The key an app's server sends umbrella (header x-umbrella-key) to add to someone's bell or log activity. It comes
 * from UMBRELLA_SECRET, so no extra secret is needed and a browser never has it.
 */
export function appKey(secret, app) {
  needSecret(secret);
  return createHmac('sha256', secret).update(`app:${app}`).digest('base64url');
}
export function checkAppKey(given, secret, app) {
  const want = Buffer.from(appKey(secret, app)), got = Buffer.from(String(given || ''));
  return got.length === want.length && timingSafeEqual(got, want);
}
