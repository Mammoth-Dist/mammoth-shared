// The face beside a person's name (Dec 8): the picture on their Google account, kept by umbrella at sign-in, or their
// initials in a circle when there's none. One look everywhere: the header's account button, People, Viewer stats.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const initials = (name, email) => (String(name || email || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase();
const safe = (v) => { try { const u = new URL(String(v || '')); return u.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(u.hostname) ? u.href : null; } catch { return null; } };
// hues for initials, picked by the address so a person keeps theirs
const HUES = ['#3d5a99', '#6b7cd4', '#2f7d6d', '#a0603a', '#7a4f9a', '#4f6d7a'];
const hue = (s) => HUES[[...String(s || '')].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];

/** A face: { name, email, picture? }, at size px. The picture loads lazily, without a referrer. */
export function face(p, { size = 24, label = false } = {}) {
  const pic = safe(p?.picture), ini = initials(p?.name, p?.email), alt = label ? esc(p?.name || p?.email || '') : '';
  return pic
    ? `<span class="m-face" style="--face:${size}px"><img src="${esc(pic)}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'m-face__ini',textContent:'${ini}'}))"></span>`
    : `<span class="m-face" style="--face:${size}px;--face-bg:${hue(p?.email || p?.name)}"${label ? ` role="img" aria-label="${alt}"` : ' aria-hidden="true"'}><span class="m-face__ini">${esc(ini)}</span></span>`;
}

// umbrella's people (admins and anyone with an app may read them), asked once a page load, by address
let PEOPLE = null;
export function peopleByEmail(load) {
  if (!PEOPLE) PEOPLE = load().then((r) => new Map((r.people || []).map((p) => [String(p.email).toLowerCase(), p]))).catch(() => new Map());
  return PEOPLE;
}
