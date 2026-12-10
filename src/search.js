// Search from the header (Dec 10): what the box needs that isn't drawing. umbrella's GET /api/search?q= answers
//   { results: [{ kind, app, title, sub?, figure?, href, score }], groups: [{ kind, label, rows }], skipped: [app] }
// already ranked (umbrella's server/search.mjs: exact, then starts-with, then by kind). The header groups them by kind,
// each group where its best result falls, and moves through the rows with the arrow keys.

export const KINDS = Object.freeze(['order', 'customer', 'product', 'line', 'setting', 'page', 'person', 'license', 'address']);
export const KIND_LABEL = Object.freeze({ order: 'Orders', customer: 'Customers', product: 'Products', line: 'Lines', setting: 'Settings', page: 'Pages', person: 'People', license: 'Licenses', address: 'Addresses' });
export const MIN_CHARS = 2;       // fewer and nothing is asked
export const DEBOUNCE_MS = 200;   // asked once typing pauses this long
export const RECENT_KEY = 'mammoth-recent-search';

/** Whether a query is long enough to ask about. */
export const asks = (q) => String(q ?? '').replace(/\s+/g, ' ').trim().length >= MIN_CHARS;

/**
 * The groups to draw from umbrella's answer, in its order. An answer from an umbrella before this one ({ groups } of
 * { kind: 'Apps', rows: [{ app, name, sub, href }] }) is read too, so the header never draws a blank row.
 * @returns {{ kind: string, label: string, rows: { kind: string, app: string, title: string, sub: string, figure: string, href: string }[] }[]}
 */
export function groupsFrom(answer) {
  const row = (x, kind) => ({ kind, app: String(x.app || 'umbrella'), title: String(x.title ?? x.name ?? ''), sub: String(x.sub || ''), figure: String(x.figure || ''), href: String(x.href || '#') });
  if (Array.isArray(answer?.results)) {
    const groups = [];
    for (const x of answer.results) {
      const kind = KINDS.includes(x?.kind) ? x.kind : null;
      if (!kind || !(x.title ?? '').toString().trim()) continue;
      let g = groups.find((y) => y.kind === kind);
      if (!g) { g = { kind, label: KIND_LABEL[kind], rows: [] }; groups.push(g); }
      g.rows.push(row(x, kind));
    }
    return groups;
  }
  return (Array.isArray(answer?.groups) ? answer.groups : []).map((g) => {
    const kind = KINDS.includes(g.kind) ? g.kind : String(g.kind || '');
    return { kind, label: String(g.label || KIND_LABEL[kind] || kind), rows: (g.rows || []).map((x) => row(x, kind)).filter((x) => x.title) };
  }).filter((g) => g.rows.length);
}

/** The row the arrow keys land on: down from none is the first, up from none the last, and round at either end. */
export function moved(at, by, n) {
  if (!n) return -1;
  if (at < 0) return by > 0 ? 0 : n - 1;
  return (at + by + n) % n;
}

/** Recent searches, newest first, five at most: q added (once) to the list read from storage. */
export function remembered(list, q) {
  const t = String(q ?? '').replace(/\s+/g, ' ').trim();
  const was = Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  if (!asks(t)) return was.slice(0, 5);
  return [t, ...was.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 5);
}
