// Does a page fit a small screen? (Jared, Dec 15: nothing scrolls sideways, on any device.) The judging half of the
// kit's fit check, kept apart from the page so it can be tested: public/fit-check.js measures the page and hands the
// numbers here. Each element comes as { name, overflowX, scrollWidth, clientWidth, width, height, tappable, hidden }.

// the widths every page is checked at: an iPhone, an iPad upright and on its side, a laptop
export const WIDTHS = [390, 768, 1024, 1440];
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
