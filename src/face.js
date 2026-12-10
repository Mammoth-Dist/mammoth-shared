// The face beside a person's name (Dec 8): the picture on their Google account, kept by umbrella at sign-in, or their
// initials in a circle when there's none. One look everywhere: the header's account button, People, Viewer stats.
//
// Dec 9: a picture that can't be loaded turns into the initials, in the same circle. That used to be an inline
// onerror="...", which a page with a content security policy (build's) never runs, so the broken picture stayed, and
// which put the initials into a script unescaped. Now one listener does it: on the document from the moment this file
// loads, and on any shadow root that draws faces (watchFaces, the header's). A picture that failed once is drawn as
// initials from then on, for the rest of the page's life. Google's addresses are asked at twice the face's size.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const initials = (name, email) => (String(name || email || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();
const safe = (v) => { try { const u = new URL(String(v || '')); return u.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(u.hostname) ? u.href : null; } catch { return null; } };
// hues for initials, picked by the address so a person keeps theirs
const HUES = ['#3d5a99', '#6b7cd4', '#2f7d6d', '#a0603a', '#7a4f9a', '#4f6d7a'];
const hue = (s) => HUES[[...String(s || '')].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

// pictures that didn't load on this page: drawn as initials from then on
const FAILED = new Set();

/** A Google picture address at px pixels: its size (=s96-c) changed, or one added to an account picture without any. */
export function sized(url, px) {
  const n = Math.max(16, Math.min(512, Math.round(px)));
  if (/=s\d+(-c)?$/.test(url)) return url.replace(/=s\d+(-c)?$/, `=s${n}-c`);
  if (/^https:\/\/lh\d+\.googleusercontent\.com\/a-?\/[^=?#]+$/.test(url)) return `${url}=s${n}-c`;
  return url;
}

/** Whether a face for p would be its picture: a Google address that hasn't failed on this page. */
export const hasPicture = (p) => { const s = safe(p?.picture); return !!s && !FAILED.has(s); };

/** A face: { name, email, picture? }, at size px. The picture loads lazily, without a referrer; initials if it can't. */
export function face(p, { size = 24, label = false } = {}) {
  const pic = hasPicture(p) ? safe(p.picture) : null, ini = initials(p?.name, p?.email);
  const said = label ? ` role="img" aria-label="${esc(p?.name || p?.email || '')}"` : ' aria-hidden="true"';
  const box = `class="m-face" style="--face:${Number(size) || 24}px;--face-bg:${hue(p?.email || p?.name)}"${said}`;
  return pic
    ? `<span ${box} data-ini="${esc(ini)}"><img src="${esc(sized(pic, (Number(size) || 24) * 2))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-face="${esc(pic)}"></span>`
    : `<span ${box}><span class="m-face__ini">${esc(ini)}</span></span>`;
}

/** A face's picture that didn't load: its initials in its place, kept so it isn't asked again; tells the page. */
export function faceFailed(img) {
  const pic = img?.getAttribute?.('data-face');
  if (pic == null) return false;
  FAILED.add(pic);
  const box = img.parentNode;
  const ini = img.ownerDocument.createElement('span');
  ini.className = 'm-face__ini';
  ini.textContent = box?.getAttribute?.('data-ini') || '?';
  img.replaceWith(ini);
  // composed: the header's shadow root hears it, and so does the page around it
  box?.dispatchEvent?.(new CustomEvent('mammoth:face', { bubbles: true, composed: true, detail: { picture: pic } }));
  return true;
}
const onError = (e) => { const t = e.target; if (t && t.tagName === 'IMG' && t.hasAttribute?.('data-face')) faceFailed(t); };

const WATCHED = new WeakSet();
/** Turn faces whose picture fails into initials, under root (the document, or a shadow root: errors don't leave one). */
export function watchFaces(root) {
  if (!root?.addEventListener || WATCHED.has(root)) return;
  WATCHED.add(root);
  root.addEventListener('error', onError, true);   // an image's error doesn't bubble: heard on the way down
  for (const img of root.querySelectorAll?.('img[data-face]') || []) if (img.complete && img.naturalWidth === 0) faceFailed(img);
}
if (typeof document !== 'undefined') watchFaces(document);

// umbrella's people (admins and anyone with an app may read them), asked once a page load, by address
let PEOPLE = null;
export function peopleByEmail(load) {
  if (!PEOPLE) PEOPLE = load().then((r) => new Map((r.people || []).map((p) => [String(p.email).toLowerCase(), p]))).catch(() => new Map());
  return PEOPLE;
}
