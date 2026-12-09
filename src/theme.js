// The theme: light, dark, or system (follow the computer's setting, the default). One choice for every app.
// Each app is its own site (core.woolyai.org, spiff.woolyai.org, ...) and localStorage is kept per site, so a choice
// kept there never reached the next app. It's kept instead in a cookie on the parent domain (.woolyai.org), which every
// app's page reads before it first draws (THEME_BOOT, one line in each page's <head>), and the header mirrors it to
// umbrella (PUT /api/me { theme }) so it follows the person to their other computers too.
// The cookie isn't HttpOnly (the page has to read it before anything loads) and holds nothing but the word.
export const THEME_COOKIE = 'mammoth-theme';
export const THEMES = ['system', 'light', 'dark'];
// browsers keep a cookie 400 days at most
export const THEME_MAX_AGE = 400 * 24 * 60 * 60;
// where each app kept its own pick before (only read when umbrella is off); the header clears them, so an old pick
// can't be put back over the shared one as an app starts
export const OLD_THEME_KEYS = ['core:theme', 'spiff:theme', 'ecomm:theme', 'lead-intake:theme'];
// parent domains a cookie can't be set on (the browser drops it): there each site keeps its own
const SHARED_HOSTS = ['netlify.app', 'vercel.app', 'github.io', 'pages.dev', 'onrender.com'];

// The line every app's page has in its <head>, before its styles: the cookie's choice (or this site's older one) on
// <html> before the first paint, so a dark choice never flashes light. "system" leaves data-theme off, so the page
// follows the computer. Kept as a string so the test can run it; the README has it as the line to paste.
export const THEME_BOOT = "try{var m=document.cookie.match(/(?:^|;\\s*)mammoth-theme=(\\w+)/),t=m?m[1]:localStorage.getItem('mammoth-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}";

/** The choice in a Cookie header (document.cookie): 'system', 'light' or 'dark', or null when there's none. */
export function readTheme(cookie) {
  const m = /(?:^|;\s*)mammoth-theme=(\w+)/.exec(cookie || '');
  return m && THEMES.includes(m[1]) ? m[1] : null;
}

/** The Domain for the cookie: umbrella's parent domain (".woolyai.org") when this page is under it, else '' (this site only). */
export function cookieDomain(host, umbrellaHost) {
  const h = String(host || '').toLowerCase(), parent = String(umbrellaHost || '').toLowerCase().split('.').slice(1).join('.');
  if (!parent.includes('.') || SHARED_HOSTS.some((s) => parent === s || parent.endsWith(`.${s}`))) return '';
  return h === parent || h.endsWith(`.${parent}`) ? `.${parent}` : '';
}

/** What to set document.cookie to for a choice. */
export function themeCookie(choice, { domain = '', secure = true } = {}) {
  if (!THEMES.includes(choice)) throw new Error(`not a theme: ${choice}`);
  return `${THEME_COOKIE}=${choice}; Path=/;${domain ? ` Domain=${domain};` : ''} Max-Age=${THEME_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

// ---- in the page (the header) ----------------------------------------------------------------------------------------
const stored = () => { try { const t = localStorage.getItem(THEME_COOKIE); return THEMES.includes(t) ? t : null; } catch { return null; } };

/** This person's choice on this computer: the cookie, else this site's older pick, else system. */
export function currentTheme() { return readTheme(document.cookie) || stored() || 'system'; }

/** Puts a choice on the page: data-theme for light or dark, none for system (the styles follow the computer). */
export function applyTheme(choice = currentTheme()) {
  if (choice === 'light' || choice === 'dark') document.documentElement.setAttribute('data-theme', choice);
  else document.documentElement.removeAttribute('data-theme');
}

/** Keeps a choice for every app (the cookie on the parent domain, and this site's storage as a fallback) and shows it. */
export function saveTheme(choice, umbrella) {
  let umbrellaHost = '';
  try { umbrellaHost = new URL(umbrella).hostname; } catch { /* no umbrella address: this site only */ }
  const domain = cookieDomain(location.hostname, umbrellaHost);
  // one cookie by that name: a copy for this site alone would be read before the shared one
  if (domain) document.cookie = `${THEME_COOKIE}=; Path=/; Max-Age=0`;
  document.cookie = themeCookie(choice, { domain, secure: location.protocol === 'https:' });
  try { localStorage.setItem(THEME_COOKIE, choice); } catch { /* storage can be off: the cookie has it */ }
  applyTheme(choice);
}

/** As the header starts: an older pick kept on this site becomes the shared one, the apps' own old keys go, and the choice is shown. */
export function startTheme(umbrella) {
  let choice = readTheme(document.cookie);
  if (!choice && stored()) { choice = stored(); saveTheme(choice, umbrella); }
  try { for (const k of OLD_THEME_KEYS) localStorage.removeItem(k); } catch { /* nothing kept */ }
  applyTheme(choice || 'system');
  return choice || 'system';
}
