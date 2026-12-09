// What every table's headers sort and filter by (public/tables.js draws it; ecomm's own React tables use the same
// rules): a cell's words read as a number, a day, or text; blanks last whichever way. A column's filter (Dec 8, the
// spreadsheet menu every app's headers open) keeps the values ticked in its list, { keep: [...] }, or for a column of
// figures what falls between { min, max }. A filter that is plain text still means "contains" (older states).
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

const squash = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** A cell's words as a value in a filter's list: '' for a blank. */
export const valueOf = (t) => { const v = squash(t); return BLANK.has(v.toLowerCase()) ? '' : v; };

/** Whether a filter is doing anything. */
export function isOn(f) {
  if (f === null || f === undefined || f === '') return false;
  if (typeof f === 'string') return !!f.trim();
  return Array.isArray(f.keep) || (f.min !== null && f.min !== undefined && f.min !== '') || (f.max !== null && f.max !== undefined && f.max !== '');
}

/** Whether a cell's words pass a column's filter. */
export function passes(text, f) {
  if (!isOn(f)) return true;
  if (typeof f === 'string') return matches(text, f);
  if (Array.isArray(f.keep)) return f.keep.includes(valueOf(text));
  const v = sortValue(text);
  if (typeof v !== 'number') return false;
  const lo = f.min === '' || f.min === null || f.min === undefined ? null : Number(f.min);
  const hi = f.max === '' || f.max === null || f.max === undefined ? null : Number(f.max);
  return (lo === null || v >= lo) && (hi === null || v <= hi);
}

/** A column read as figures (its filter is a range) or words (a list of its values): figures when most cells are. */
export function columnKind(texts) {
  let n = 0, all = 0;
  for (const t of texts) { const v = sortValue(t); if (v === null) continue; all += 1; if (typeof v === 'number') n += 1; }
  return all && n / all >= 0.8 ? 'number' : 'text';
}

/** A column's values for its filter's list: each once with how many rows have it, in order, blanks last as ''. */
export function valueCounts(texts) {
  const m = new Map();
  for (const t of texts) { const v = valueOf(t); m.set(v, (m.get(v) || 0) + 1); }
  const keyed = [...m.entries()].map(([v, n]) => ({ v, n, k: v === '' ? null : sortValue(v) }));
  keyed.sort((a, b) => compareValues(a.k, b.k, 'asc') || collator.compare(a.v, b.v));
  return keyed.map(({ v, n }) => ({ v, n }));
}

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

/** rows: [{ cells: string[] }] → their order and which are kept, for a state { sort, filters: { [col]: filter } }. */
export function arrange(rows, state) {
  const fs = Object.entries(state.filters || {}).filter(([, q]) => isOn(q)).map(([c, q]) => [Number(c), q]);
  let list = rows.map((r, i) => ({ i, keep: fs.every(([c, q]) => passes(r.cells[c] ?? '', q)) }));
  if (state.sort) {
    const { col, dir } = state.sort;
    const keyed = list.map((x) => ({ ...x, k: sortValue(rows[x.i].cells[col]) }));
    keyed.sort((a, b) => compareValues(a.k, b.k, dir) || a.i - b.i);
    list = keyed;
  }
  return list;
}
