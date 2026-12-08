// What every table's headers sort and filter by (public/tables.js draws it; ecomm's own React tables use the same
// rules): a cell's words read as a number, a day, or text; blanks last whichever way; a filter is "contains".
const BLANK = new Set(['', '·', '—', '-', 'none', 'never', 'not said', 'none on record']);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const SLASHED = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?:,? (\d{1,2}):(\d{2}) ?([AP]M))?(?: [A-Z]{2,4})?$/i;
const WORDED = /^([A-Za-z]{3}) (\d{1,2})(?:, (\d{4}))?(?:,? (\d{1,2}):(\d{2}) ?([AP]M))?(?: [A-Z]{2,4})?$/;

function momentOf(t, year = new Date().getFullYear()) {
  const s = SLASHED.exec(t);
  const w = s ? null : WORDED.exec(t);
  const m = s ? Number(s[1]) : w ? MONTHS.indexOf(w[1].toLowerCase()) + 1 : 0;
  if (!m || m > 12) return null;
  const x = s ?? w;
  const d = Number(x[2]);
  if (d < 1 || d > 31) return null;
  const y = x[3] ? (x[3].length === 2 ? 2000 + Number(x[3]) : Number(x[3])) : year;
  const h = x[4] ? (Number(x[4]) % 12) + (x[6].toUpperCase() === 'PM' ? 12 : 0) : 0;
  return ((((y * 100 + m) * 100 + d) * 100 + h) * 100) + (x[5] ? Number(x[5]) : 0);
}

/** A cell's words as what it sorts by: a number ($1,234, 45%, −12, 1.2k, $3.01M), a day, its text, or null for a blank. */
export function sortValue(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  if (BLANK.has(t.toLowerCase())) return null;
  // the whole cell is a figure, or it leads with one ("$23.4k of $97.0k", "12 days", "3 of 20")
  const n = /^([-+−]?)\$?([\d,]*\.?\d+)([kKmM]?)%?$/.exec(t) ?? (momentOf(t) === null ? /^([-+−]?)\$?([\d,]*\.?\d+)([kKmM]?)%?(?= [^\d])/.exec(t) : null);
  if (n) {
    const x = Number(n[2].replace(/,/g, '')) * (n[3] ? (n[3].toLowerCase() === 'k' ? 1e3 : 1e6) : 1);
    if (Number.isFinite(x)) return n[1] === '-' || n[1] === '−' ? -x : x;
  }
  return momentOf(t) ?? t;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export function compareValues(a, b, dir) {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;   // blanks last, either way
  const s = typeof a === 'number' && typeof b === 'number' ? a - b
    : typeof a === 'number' ? -1 : typeof b === 'number' ? 1 : collator.compare(a, b);
  return dir === 'asc' ? s : -s;
}

export const matches = (cell, q) => String(cell).toLowerCase().includes(String(q).trim().toLowerCase());

/** The values a column's filter offers: distinct, in order, at most max. */
export function distinctValues(texts, max = 60) {
  const seen = new Set();
  for (const t of texts) {
    const v = String(t).replace(/\s+/g, ' ').trim();
    if (v && !BLANK.has(v.toLowerCase())) seen.add(v);
    if (seen.size >= max * 4) break;
  }
  return [...seen].sort((a, b) => collator.compare(a, b)).slice(0, max);
}

/** The next sort when a header is pressed: up, down, then the table's own order. */
export const nextSort = (sort, col) => (sort?.col !== col ? { col, dir: 'asc' } : sort.dir === 'asc' ? { col, dir: 'desc' } : null);

/** rows: [{ cells: string[] }] → their order and which are kept, for a state { sort, filters: { [col]: text } }. */
export function arrange(rows, state) {
  const fs = Object.entries(state.filters || {}).filter(([, q]) => String(q).trim()).map(([c, q]) => [Number(c), q]);
  let list = rows.map((r, i) => ({ i, keep: fs.every(([c, q]) => matches(r.cells[c] ?? '', q)) }));
  if (state.sort) {
    const { col, dir } = state.sort;
    const keyed = list.map((x) => ({ ...x, k: sortValue(rows[x.i].cells[col]) }));
    keyed.sort((a, b) => compareValues(a.k, b.k, dir) || a.i - b.i);
    list = keyed;
  }
  return list;
}
