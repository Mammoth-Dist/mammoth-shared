// Brand logos and marks in every app (Dec 16; docs/brand-art.md, audits/brand-art.md): set in umbrella's Settings > Brands
// (Dec 17; they were build's until then), kept and served by umbrella, drawn here.
//
//   brandArtLoad()                       asks umbrella once a page (GET /api/brands, the session cookie) and tells the page
//                                        with a `mammoth:brand-art` event on window when it has the answer
//   brandArt(code, { kind, size, theme, name })   a mark or a logo, as markup, alone: the name is its title and aria-label, never
//                                        beside it (Jared, Dec 18); '' where the brand has none (the name alone, in the label style, if name)
//   brandEyebrow(code, { qualifier, name })       the eyebrow: [14 px mark] . qualifier (the name is its title); no mark: FULL NAME . qualifier
//   brandOf(code), brandHas(code, kind), brandName(code, fallback), brandKey(text)
//
// `code` is the brand's name as the products table has it ("Heavy Hitters", "Papa's Select"), or its code (heavyhitters): a brand
// is found by either, not minding case or punctuation (brandKey). With no art, no mark: the name alone in
// the label style (Jared, Dec 16: no cut-down marks), and the same before the manifest has come, or if umbrella is down.
//
// Self-contained (imports nothing), like info.js, and safe to import in node (nothing touches the page until it is asked
// to). An app loads it from umbrella at run time, `import(`${umbrella}/kit/v1/brand-art.js`)`, so it works as soon as
// umbrella serves a kit that has it, and an older kit leaves the names as they are.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// .../kit/v1/brand-art.js -> umbrella's address
const HERE = (() => { try { return new URL('../../', new URL('.', import.meta.url)).href.replace(/\/$/, ''); } catch { return ''; } })();

/** A brand's code or name as one comparable word: lower case, letters and digits only ("Papa & Barkley" is papabarkley). */
export const brandKey = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

const state = { base: HERE, brands: [], byKey: new Map(), loaded: false, asked: null, failedAt: -Infinity };
const RETRY_MS = 30_000;
export const EVENT = 'mammoth:brand-art';

/** Gives the page the manifest it already has (umbrella's /api/brands answer, or a test's): { brands: [...] }. */
export function brandArtSet(manifest, { base } = {}) {
  if (base !== undefined) state.base = String(base).replace(/\/$/, '');
  const brands = Array.isArray(manifest?.brands) ? manifest.brands.filter((b) => b && b.code && b.name) : [];
  state.brands = brands;
  state.byKey = new Map();
  // a code wins over another brand's name that spells the same
  for (const b of brands) state.byKey.set(brandKey(b.name), b);
  for (const b of brands) state.byKey.set(brandKey(b.code), b);
  state.loaded = true;
  try { if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new CustomEvent(EVENT, { detail: { brands: brands.length } })); } catch { /* not in a page */ }
  return brands.length;
}

/** Forgets the manifest (a page that signs someone else in, a test): the next brandArtLoad asks again. */
export function brandArtForget() { state.brands = []; state.byKey = new Map(); state.loaded = false; state.asked = null; state.failedAt = -Infinity; }

/**
 * Asks umbrella for the manifest, once a page (the answer is kept; asked again only after a failure, at most every 30 s).
 * Resolves true when the brands are known, false when they are not (signed out, umbrella down or older: names alone).
 * @param {{ base?: string, fetch?: typeof fetch, force?: boolean }} [o]  base: umbrella's address (default: where this file came from)
 */
export function brandArtLoad(o = {}) {
  if (o.base !== undefined) state.base = String(o.base).replace(/\/$/, '');
  if (state.loaded && !o.force) return Promise.resolve(true);
  if (state.asked && !o.force) return state.asked;
  if (!o.force && Date.now() - state.failedAt < RETRY_MS) return Promise.resolve(false);
  const get = o.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!get) return Promise.resolve(false);
  watchBroken();
  state.asked = (async () => {
    try {
      const r = await get(`${state.base}/api/brands`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!r.ok) throw new Error(`umbrella answered ${r.status}`);
      brandArtSet(await r.json());
      return true;
    } catch { state.failedAt = Date.now(); return false; }
    finally { state.asked = null; }
  })();
  return state.asked;
}

/** The brand for a code or a name: { code, name, spells, hash, logo: { light, dark }, mark: { light, dark } }, or null. */
export const brandOf = (x) => state.byKey.get(brandKey(x)) || null;
/** The brand's full name; with no brand known, the fallback, else what was asked for. */
export const brandName = (x, fallback) => brandOf(x)?.name || (fallback ? String(fallback) : String(x ?? ''));
/** Whether the brand has a picture of this kind ('mark' or 'logo'), in either theme. */
export const brandHas = (x, kind = 'mark') => { const b = brandOf(x); return !!(b && (b[kind]?.light || b[kind]?.dark)); };

const SIZES = { mark: 14, logo: 16 };
const urlOf = (b, kind, theme) => `${state.base}/api/brands/${encodeURIComponent(b.code)}/${kind}-${theme}.png?v=${encodeURIComponent(b.hash || '')}`;

/**
 * A brand's mark or logo as markup (a span; every word escaped), or '' where the brand has none of that kind.
 *   kind   'mark' (square, the default) or 'logo' (as high as `size`, as wide as it is)
 *   size   px: a mark is size x size (default 14, an eyebrow's), a logo is size high (default 16; 22 in a header)
 *   theme  'auto' (the page's: the light and the dark picture both drawn and the kit's CSS shows one), or 'light' or 'dark'
 *          for a surface that is always one; a brand with only one picture shows it on a chip where it would not read
 *   name   true: where the brand has no picture of that kind, its name alone in the label style. A picture is never drawn with the name
 *          beside it (Jared, Dec 18): the name is the picture's title and aria-label
 */
export function brandArt(x, { kind = 'mark', size, theme = 'auto', name = false } = {}) {
  const b = brandOf(x);
  if (kind !== 'mark' && kind !== 'logo') kind = 'mark';
  const full = brandName(x);
  const px = Math.max(8, Math.round(Number(size) || SIZES[kind]));
  const pic = b?.[kind] || {};
  const light = pic.light ? urlOf(b, kind, 'light') : '', dark = pic.dark ? urlOf(b, kind, 'dark') : '';
  if (!light && !dark) return name ? `<span class="m-art__name m-label">${esc(full)}</span>` : '';
  const dims = kind === 'mark' ? `width="${px}" height="${px}"` : `height="${px}"`;
  const img = (src, cls) => `<img class="m-art__i${cls ? ` ${cls}` : ''}" src="${esc(src)}" alt="" ${dims} decoding="async">`;
  let inner, chip = '';
  if (theme === 'light' || theme === 'dark') {
    const want = theme === 'light' ? light : dark;
    inner = img(want || light || dark);
    if (!want) chip = ' m-art--chip';
  } else if (light && dark) {
    inner = img(light, 'm-art__l') + img(dark, 'm-art__d');
  } else {
    inner = img(light || dark);
    chip = light ? ' m-art--chip-d' : ' m-art--chip-l';   // a light picture on the dark theme, or a dark one on the light
  }
  return `<span class="m-art m-art--${kind}${chip}" role="img" aria-label="${esc(full)}" title="${esc(full)}">${inner}</span>`;
}

/**
 * The eyebrow, for a thing that belongs to a brand: the brand's mark (14 px) alone when it has one (the full name is its title
 * and aria-label: the eyebrow is there to take words off the screen, Jared, Dec 18), then a qualifier, in the label style: mono
 * capitals, letter-spaced. No mark: the full name in that style. Over a title, or in a row.
 *   qualifier  words after the name ("tier 1", "3 codes"), set off by a dot
 *   name       the full name to say when the manifest does not know the brand (before it has come, umbrella down)
 *   size       the mark's px (default 14)
 *   block      true: its own line (display: block), as over a title
 *   className  more classes for the span, for an app's own spacing (escaped)
 */
export function brandEyebrow(x, { qualifier = '', name, size = 14, block = false, className = '' } = {}) {
  const full = brandName(x, name);
  const mark = brandArt(x, { kind: 'mark', size });
  const q = String(qualifier ?? '').trim();
  const extra = String(className || '').trim();
  const cls = `m-eyebrow${block ? ' m-eyebrow--block' : ''}${extra ? ` ${esc(extra)}` : ''}`;
  const qual = q ? `<span class="m-eyebrow__q">${esc(q)}</span>` : '';
  if (mark) return `<span class="${cls}">${mark}${qual}</span>`;
  return `<span class="${cls}"><span class="m-eyebrow__name">${esc(full)}</span>${qual}</span>`;
}

// a picture that does not load (signed out, umbrella down) is taken away, never a broken-image box. One listener on the
// page, capturing (an image's error does not bubble), put there the first time a page asks for the brands.
let watching = false;
function watchBroken() {
  if (watching || typeof document === 'undefined' || !document.addEventListener) return;
  watching = true;
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList?.contains('m-art__i')) { t.hidden = true; t.parentElement?.classList.add('m-art--broken'); }
  }, true);
}
