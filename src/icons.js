// One icon set for every app: a 24 grid, a 2px line, square ends and corners, like the marks.
// These replace the typed characters (×, →, ▾, ⓘ, ⚠, ✔) the apps used before.
export const ICONS = {
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  caret: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M20 12H5M11 6l-6 6 6 6',
  next: 'M4 12h15M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  check: 'M4 12l5 5L20 6',
  more: 'M5 12h2M11 12h2M17 12h2',
  info: 'M4 4h16v16H4zM12 11v6M12 7v1.5',
  warning: 'M12 3l10 18H2zM12 10v5M12 17.5v1',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  comment: 'M4 5h16v11H9l-5 4z',
  undo: 'M9 6L4 11l5 5M4 11h10a6 6 0 0 1 0 12h-3',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v6h-6',
  sliders: 'M4 7h10M18 7h2M14 5v4M4 17h4M12 17h8M8 15v4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  sort: 'M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3c-2.5 2.6-3.8 5.6-3.8 9s1.3 6.4 3.8 9',
  // how much a dashboard shows (core's, Dec 15): a card with one, two or three lines (top line, standard, everything)
  'detail-top': 'M4 5h16v14H4zM8 12h8',
  'detail-standard': 'M4 5h16v14H4zM8 10h8M8 14h8',
  'detail-all': 'M4 5h16v14H4zM8 9h8M8 12h8M8 15h8',
};

/** An icon as an SVG string, in the current text colour unless a colour is given. Decorative: give the button its name. */
export function icon(name, { size = 18, color = 'currentColor' } = {}) {
  const d = ICONS[name];
  if (!d) throw new Error(`No icon called ${name}`);
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" style="display:block;flex:none"><path d="${d}"/></svg>`;
}

// A dashboard's level of detail (core's three, Dec 15): top line (each card down to its headline), standard, or
// everything opened. Icons, not words: each button's name is its tooltip and label. The app keeps the level and redraws;
// a press is a click on [data-act="<act>"] with data-v the level. kit.css .m-seg (with .m-seg--icon) draws it.
export const DETAIL_LEVELS = Object.freeze([['top', 'Top line', 'detail-top'], ['std', 'Standard', 'detail-standard'], ['all', 'Everything', 'detail-all']]);
/** The three-button detail switch as HTML. value: 'top' | 'std' | 'all', core's own values. */
export function detailSwitch(value, { act = 'detail', label = 'Detail', size = 18 } = {}) {
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<span class="m-seg m-seg--icon" role="group" aria-label="${esc(label)}">${DETAIL_LEVELS.map(([v, l, i]) => `<button type="button" aria-pressed="${value === v}" data-act="${esc(act)}" data-v="${v}" title="${l}" aria-label="${l}">${icon(i, { size })}</button>`).join('')}</span>`;
}
