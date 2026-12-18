// Does a page fit a small screen? (Jared, Dec 15: nothing scrolls sideways, on any device.) The judging half of the
// kit's fit check, kept apart from the page so it can be tested: public/fit-check.js measures the page and hands the
// numbers here. Each element comes as { name, overflowX, scrollWidth, clientWidth, width, height, tappable, hidden }.

// the widths every page is checked at: an iPhone, an iPad upright and on its side, a laptop, a big screen (1920: Dec 18)
export const WIDTHS = [390, 768, 1024, 1440, 1920];
// a phone is this wide and under (kit.css: .m-grid, .m-dialog--wide, .m-stats)
export const PHONE = 720;
// the smallest a finger can hit reliably, in CSS pixels (WCAG 2.2 asks 24 at least)
export const TAP = 24;

// A box scrolls sideways when it may (overflow-x auto or scroll) and what's in it is wider than it is. A pixel or two
// is rounding, not a scroll.
export const scrollsSideways = (e) => !e.hidden && (e.overflowX === 'auto' || e.overflowX === 'scroll') && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2;
// A page is too wide when the page itself is wider than the window.
export const pageTooWide = (docWidth, winWidth) => docWidth > winWidth + 2;
// A tap target is too small when it is shown and under TAP in either direction.
export const tooSmall = (e) => !e.hidden && e.tappable && e.width > 0 && e.height > 0 && (e.width < TAP || e.height < TAP);

// Which columns of an app's Settings table drop as it narrows (app-settings.js; Jared, Dec 15; Dec 16: no sideways scroll
// on a wide screen either). An app may mark a column in its spec with fit: 'xwide' (shown at 1100 px of table and over),
// 'wide' (840 px and over) or 'mid' (560 px and over); once any column is marked, the kit takes the app's word and
// unmarked columns always show. Unmarked, a table of more than four columns fits by itself: the row's name (its first
// strong or person column, else its first that isn't the App column), the App column and the last column always show; of
// the rest, the narrowest (by its fr width) is mid, the others wide, and with seven columns or more the later half of the
// wide ones wait for 1100 px (Settings' page is about 1020 px wide on any computer screen, so they sit on the row's page
// there). Four columns or fewer never drop: they stack under 720 px (.m-grid). Gives each column's mark (or null), which
// column is the name (the row link that opens the row's page), whether any column drops at all, and whether one waits
// for 1100 px (x: the table's row link then shows up to 1100 px, not 840).
export const FITS = ['xwide', 'wide', 'mid'];
// the widths of table at which a column's mark starts to show it (kit.css .m-fit)
// at the root size of 16px; kit.css writes them in rem (35, 52.5, 68.75) so they grow with the page's type from 1280 px up (docs/scale.md)
export const FIT_AT = Object.freeze({ mid: 560, wide: 840, xwide: 1100 });
export function columnFit(cols = []) {
  const app = (c) => c.key === '_app';
  let name = cols.findIndex((c) => !app(c) && (c.format === 'strong' || c.format === 'person'));
  if (name < 0) name = Math.max(0, cols.findIndex((c) => !app(c)));
  let fit;
  if (cols.some((c) => c.fit !== undefined)) fit = cols.map((c, i) => (i !== name && FITS.includes(c.fit) ? c.fit : null));
  else if (cols.length <= 4) fit = cols.map(() => null);
  else {
    const fr = (c) => (/^[\d.]+fr$/.test(String(c.width || '')) ? parseFloat(c.width) : 1);
    const rest = cols.map((_, i) => i).filter((i) => i !== name && i !== cols.length - 1 && !app(cols[i]));
    const mid = rest.reduce((m, i) => (m < 0 || fr(cols[i]) < fr(cols[m]) ? i : m), -1);
    fit = cols.map((_, i) => (!rest.includes(i) ? null : i === mid ? 'mid' : 'wide'));
    if (cols.length >= 7) {
      const wide = fit.map((f, i) => (f === 'wide' ? i : -1)).filter((i) => i >= 0);
      for (const i of wide.slice(Math.ceil(wide.length / 2))) fit[i] = 'xwide';
    }
  }
  return { fit, name, on: fit.some(Boolean), x: fit.includes('xwide') };
}

// What a page gets wrong at one width, each list with its worst first.
export function judge({ width, docWidth, elements }) {
  const sideways = elements.filter(scrollsSideways).map((e) => ({ name: e.name, shows: e.clientWidth, needs: e.scrollWidth }))
    .sort((a, b) => b.needs - b.shows - (a.needs - a.shows));
  const small = elements.filter(tooSmall).map((e) => ({ name: e.name, width: Math.round(e.width), height: Math.round(e.height) }))
    .sort((a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height));
  const page = pageTooWide(docWidth, width);
  return { width, page, sideways, small, ok: !page && !sideways.length };
}

// One line for each finding, for the console or a report.
export function said(r) {
  const out = [`${r.width} px: ${r.ok ? 'fits' : 'does not fit'}`];
  if (r.page) out.push('  the page itself is wider than the window');
  for (const s of r.sideways) out.push(`  scrolls sideways: ${s.name} (shows ${s.shows} of ${s.needs} px)`);
  const counts = new Map();
  for (const s of r.small) counts.set(s.name, (counts.get(s.name) || 0) + 1);
  for (const [name, n] of counts) out.push(`  under ${TAP} px to tap: ${name}${n > 1 ? ` (${n})` : ''}`);
  return out.join('\n');
}
