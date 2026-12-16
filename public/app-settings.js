// An app's own Settings pages, drawn in umbrella (Dec 8, "rebuild in umbrella"): the app describes each page and
// umbrella draws it here, so every app's Settings sits in one screen with one look. umbrella asks the app on the
// signed-in person's behalf (/api/settings/<app>), and the app's roles still decide what they see and change.
//
//   <mammoth-app-page app="leads" page="classes"></mammoth-app-page>
//   appPages('leads') → Promise<{ app, url, here, pages }>   the pages an app describes (here: false when it doesn't yet)
//
// Four kinds of page:
//   list      a table, filtered and sorted from its column headers; a row opens in a dialog of fields to change or
//             remove it, and Add opens the same dialog empty. A row the app marks _warn is tinted.
//   settings  thresholds, grouped by section: each its label, what it does and its value, saved on its own
//   board     the page's own buttons (actions), then one or more tables (blocks), each row with its own buttons
//             (rowActions): run the nightly, promote a record, put a contact form on its store, import a workbook
//   link      a page the app still draws itself: a line, and a link to open it there
//
// An action is { key, label, primary?, confirm?, fields?, when?, enabled?, hint? }: its fields open in a dialog first
// (a file field sends { name, data } in base64; an image field crops the picture chosen and sends the cropped PNG the same
// way, docs/image-field.md; a select's options can come from the row, optionsKey), and confirm asks first. The app answers
// { say?, tone?, lines?, link?, more?, state?, progress? }: more asks again at once (with state), for work done a part at a
// time, showing progress, until it's done.
//
// A board's block is a table (the default), type 'settings' (thresholds, as a settings page has them, saved through the
// page's save), or type 'matrix': rows down the side and columns across, each cell a checkbox ({ on, dim?, off?, title? }
// in the row's cells by column key), a change pressing the block's cellAction with { column, on } for that row.
// A threshold's value_type is int, number, int_or_null, bool, enum, text, text_list or long_text (a box of lines).
// A list page with addable: false has no Add button (rows come from elsewhere: core's stores). A field marked readonly
// is shown and never changed; one marked fixed is set when a row is added, then shown only.
//
// A column is { key, label, width?, format?, fit? }: fit 'xwide' (under 1100 px of table), 'wide' (under 840) or 'mid' (under
// 560) drops it from a narrow table (src/fit.js columnFit; unmarked, a table of five or more columns picks its own), and the
// row's name then opens the row's page with it. Nothing in a Settings table scrolls sideways (Jared, Dec 16).
// A column's format: text (the default), strong, mono, yesno, date, when (with the
// time), num, wrap (long text kept to its lines), tag (tone from the row's <key>_tone: ok, bad, late, navy) or person (the
// face of the row's email, as umbrella has it, then the name). A row's
// <key>_sub is a second line under the cell. Every column's header has the icon that opens its menu (colmenu.js: sort,
// then its values to tick, or a min and max for figures); pressing the name sorts.
//
// A row with _detail opens under itself when pressed (a table that isn't for editing): _detail is a list of small
// parts (Viewer stats, as build had it): { kind: 'sum', text } a line over them all; { kind: 'days', title, days } a column a
// day; { kind: 'list', title, lines: [{ at, what }], more? }; or a small table { title, columns, rows, empty?, more? }, where
// a column's format 'share' is a bar and its row's <key>_said. A part with side: true sits in the narrow column beside.
import { mark } from './src/marks.js';
import { icon } from './src/icons.js';
import { day, ago } from './src/format.js';
import { note } from './header.js';
import { face, peopleByEmail } from './src/face.js';
import { passes, isOn, columnKind, valueCounts } from './src/table.js';
import { headCell, openColMenu, closeColMenu } from './colmenu.js';
import { foldsIntoEmail } from './src/mail.js';
import { columnFit } from './src/fit.js';
import { imageFieldHtml, bindImageFields, imageValue, imageHas } from './image-field.js';

// the table's box: .m-fit when any column drops as it narrows, .m-fit--x when one waits for 1100 px (its row link shows till then)
const fitClass = (cols) => { const F = columnFit(cols); return F.on ? (F.x ? ' m-fit m-fit--x' : ' m-fit') : ''; };
const KIT = new URL('.', import.meta.url).href;
const UMBRELLA = new URL('../../', KIT).href.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function call(method, path, body) {
  const r = await fetch(`${UMBRELLA}${path}`, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
  return data;
}

// each app's pages, asked once a page load (the side menu and the page share the answer)
const PAGES = new Map();
export function appPages(app) {
  if (!PAGES.has(app)) PAGES.set(app, call('GET', `/api/settings/${encodeURIComponent(app)}`).catch((e) => { PAGES.delete(app); throw e; }));
  return PAGES.get(app);
}
// the people umbrella knows, for the faces in a 'person' column (filled before a page that has one is drawn)
let FACES = new Map();
const loadFaces = async () => { FACES = await peopleByEmail(() => call('GET', '/api/people')); };
// a page's rows, asked once in twenty seconds: a gathered page's summary and the part under it read them once
const READS = new Map();
export function readPart(app, page, fresh = false) {
  const k = `${app}|${page}`, hit = READS.get(k);
  if (!fresh && hit && Date.now() - hit.at < 20000) return hit.p;
  const p = call('POST', `/api/settings/${encodeURIComponent(app)}`, { page, op: 'read' }).catch((e) => { READS.delete(k); throw e; });
  READS.set(k, { at: Date.now(), p });
  return p;
}
// where a page of an app's opens in umbrella
export const appPageHref = (app, key) => `${UMBRELLA}/settings/${encodeURIComponent(app)}/${encodeURIComponent(key)}`;

const TONES = new Set(['ok', 'bad', 'late', 'navy']);
const when = (v) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return `${day(v)}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
// when, as build says it: "today, 9:08 AM", "yesterday, 3:56 PM", "3 days ago", then the day
const moment = (v) => {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const n = Math.round((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 86_400_000);
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return n <= 0 ? `today, ${t}` : n === 1 ? `yesterday, ${t}` : n < 7 ? `${n} days ago` : day(v);
};
// a cell as its column says to show it, with the row's second line under it
function cell(r, c) {
  const v = r[c.key], f = c.format, sub = r[`${c.key}_sub`];
  let out;
  if (f === 'yesno') out = v ? 'Yes' : 'No';
  else if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) out = '<span class="m-app__blank">·</span>';
  else if (f === 'date') out = esc(day(v));
  else if (f === 'when') out = esc(when(v));
  else if (f === 'ago') out = esc(ago(v));
  else if (f === 'moment') out = esc(moment(v));
  else if (f === 'mono') out = `<span class="m-app__mono">${esc(v)}</span>`;
  else if (f === 'strong') out = `<b>${esc(v)}</b>`;
  else if (f === 'app') out = `<span class="m-who m-who--app">${mark(String(v), { size: 16, label: false })}${esc(v)}</span>`;
  else if (f === 'person') out = `<span class="m-who">${face({ name: v, email: r.email, picture: FACES.get(String(r.email || '').toLowerCase())?.picture })}<b>${esc(v)}</b></span>`;
  else if (f === 'num') out = `<span class="m-figure">${esc(v)}</span>`;
  else if (f === 'wrap') out = `<span class="m-app__wrap">${esc(v)}</span>`;
  else if (f === 'tag') { const t = r[`${c.key}_tone`]; out = `<span class="m-tag${TONES.has(t) ? ` m-tag--${t}` : ''}">${esc(v)}</span>`; }
  else out = esc(Array.isArray(v) ? v.join(', ') : v);
  return sub ? `${out}<div class="m-app__sub">${esc(sub)}</div>` : out;
}
// what a cell is filtered and sorted by
const plain = (r, c) => {
  const v = r[c.key];
  const s = c.format === 'yesno' ? (v ? 'yes' : 'no') : Array.isArray(v) ? v.join(', ') : String(v ?? '');
  return `${s} ${r[`${c.key}_sub`] ?? ''}`.toLowerCase();
};
// a cell as one value in its column's filter list: what it shows, without the second line (days for a time)
const valText = (r, c) => {
  const v = r[c.key];
  if (c.format === 'yesno') return v ? 'Yes' : 'No';
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (c.format === 'date' || c.format === 'when') return day(v);
  return Array.isArray(v) ? v.join(', ') : String(v);
};
// a cell as a row page's title says it: a time in full
const said = (r, c) => { const v = r[c.key]; if (blank(v)) return ''; return c.format === 'when' ? when(v) : c.format === 'moment' ? moment(v) : c.format === 'ago' ? ago(v) : valText(r, c); };
const rowKey = (r, i) => `${r._app || ''}|${r.id ?? i}`;
// bring the row just lit into view, if the page has scrolled it away
const litScroll = (root) => requestAnimationFrame(() => root.querySelector('.m-just-added')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
const blank = (v) => v === null || v === undefined || v === '';
// a column's width as a share of the table, from the app's fr widths
function widthOf(w, cols) {
  const fr = (x) => (/^[\d.]+fr$/.test(String(x || '')) ? parseFloat(x) : 1);
  const total = cols.reduce((a, c) => a + fr(c.width), 0);
  return /fr$/.test(w) ? `${((fr(w) / total) * 100).toFixed(1)}%` : w;
}
const fileData = (f) => new Promise((ok, no) => {
  const rd = new FileReader();
  rd.onload = () => ok({ name: f.name, data: String(rd.result).replace(/^data:[^,]*,/, '') });
  rd.onerror = () => no(new Error(`${f.name} could not be read.`));
  rd.readAsDataURL(f);
});

class AppPage extends HTMLElement {
  static get observedAttributes() { return ['app', 'page']; }
  get app() { return this.getAttribute('app') || ''; }
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  get page() { return this.getAttribute('page') || ''; }
  set page(v) { if (v != null && v !== this.getAttribute('page')) this.setAttribute('page', String(v)); }
  connectedCallback() {
    if (!this.wired) {
      this.wired = true;
      this.addEventListener('click', (e) => this.onClick(e));
      this.addEventListener('input', (e) => this.onInput(e));
      this.addEventListener('change', (e) => this.onInput(e));
      // Escape on a row's page goes back to the table (not while a dialog on it is open: that closes itself)
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.isConnected && this.paged && !this.querySelector('dialog[open]') && !e.defaultPrevented) { e.preventDefault(); this.closeRow(); } });
    }
    this.load();
  }
  attributeChangedCallback(_n, a, b) { if (this.isConnected && a !== b && this.wired) this.load(); }
  api(body) { return call('POST', `/api/settings/${encodeURIComponent(this.app)}`, { page: this.spec.key, ...body }); }
  async load() {
    const want = `${this.app}/${this.page}`;
    this.want = want;
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try {
      const a = await appPages(this.app);
      if (this.want !== want) return;
      this.url = a.url;
      this.spec = a.pages.find((p) => p.key === this.page) || a.pages[0];
      if (this.spec && this.hasAttribute('extras-only') && MERGED[this.spec.share]) this.spec = { ...this.spec, blocks: (this.spec.blocks || []).filter((b) => !MERGED[this.spec.share].includes(b.key)) };
      if (!this.spec) { this.innerHTML = `<div class="m-band" role="alert">${esc(this.app)} has no pages here yet.</div>`; return; }
      this.f = {}; this.sort = {}; this.rows = []; this.blocks = {}; this.result = null; this.busy = false; this.paged = null;
      const faces = JSON.stringify(this.spec).includes('"format":"person"') ? loadFaces() : null;
      if (this.spec.kind !== 'link') this.take(await readPart(this.app, this.spec.key));
      if (faces) await faces;
      if (this.want !== want) return;
      this.draw();
    } catch (e) { if (this.want === want) this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; }
  }
  // what a read answered: a list's or the thresholds' rows, or each of a board's tables
  take(r) {
    if (this.spec.kind === 'board') {
      this.blocks = r.blocks || {}; this.notes = r.notes || [];
      // a board's thresholds, looked up by key wherever they are on it
      this.rows = (this.spec.blocks || []).filter((b) => b.type === 'settings').flatMap((b) => this.blocks[b.key] || []);
    } else this.rows = r.rows || [];
  }
  // the tables on the page, each as { key, columns, rows, rowActions? }: a list is one, a board has its blocks
  tables() {
    if (this.spec.kind === 'list') return [{ key: '', columns: this.spec.columns, rows: this.rows, rowActions: this.spec.rowActions || [] }];
    if (this.spec.kind === 'board') return (this.spec.blocks || []).filter((b) => !b.type || b.type === 'table').map((b) => ({ ...b, rows: this.blocks[b.key] || [], rowActions: b.rowActions || [] }));
    return [];
  }
  tableOf(key) { return this.tables().find((t) => t.key === key); }
  head() {
    const s = this.spec, n = s.kind === 'list' ? `<span class="m-count">${this.rows.length}</span>` : '';
    const add = s.kind === 'list' && s.canEdit && s.addable !== false ? `<button class="m-btn m-btn--primary m-btn--sm" data-add>${icon('plus', { size: 14 })}${esc(s.addLabel || 'Add')}</button>` : '';
    const acts = s.kind !== 'link' ? (s.actions || []).filter((a) => a.enabled !== false)
      .map((a) => `<button class="m-btn ${a.primary ? 'm-btn--primary' : 'm-btn--secondary'} m-btn--sm" data-act="${esc(a.key)}"${a.hint ? ` title="${esc(a.hint)}"` : ''}${this.busy ? ' disabled' : ''}>${esc(a.label)}</button>`).join('') : '';
    // a part names its app; a labelled part (an app's part of Email or Reps, under umbrella's own) names the page too
    const part = this.hasAttribute('part'), labelled = part && this.hasAttribute('labelled');
    return `<div class="m-set__head">${part ? `<h3 class="m-app__parthead">${mark(this.app, { size: 18, label: false })}${esc(this.app)}${labelled ? ` <span class="m-app__partlabel">${esc(s.label.toLowerCase())}</span>` : ''}</h3>`
      : `<span class="m-set__app">${mark(this.app, { size: 16, label: false })}${esc(this.app)}</span><h2 class="m-set__title">${esc(s.label.toLowerCase())}</h2>`}${n}<span class="grow"></span>${add}</div>
${s.lede && (!part || labelled) ? `<p class="m-set__lede">${esc(s.lede)}</p>` : ''}
${s.kind !== 'link' && !s.canEdit ? `<p class="m-set__ro">Your role in ${esc(this.app)} can see this page, not change it.</p>` : ''}
${acts ? `<div class="m-app__acts">${acts}</div>` : ''}<div class="m-app__out" aria-live="polite">${this.resultHtml()}</div>`;
  }
  resultHtml() {
    const r = this.result;
    if (!r) return '';
    const tone = TONES.has(r.tone) ? r.tone : r.busy ? 'navy' : 'ok';
    return `<div class="m-app__result m-app__result--${tone}">${r.busy ? '<span class="m-app__spin" aria-hidden="true"></span>' : ''}<div class="grow">
${r.say ? `<b>${esc(r.say)}</b>` : ''}${(r.lines || []).length ? `<ul>${r.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
${r.link ? `<a class="m-link" href="${esc(r.link.href)}">${esc(r.link.label)} ${icon('next', { size: 11 })}</a>` : ''}</div>
${r.busy ? '' : '<button class="m-btn m-btn--quiet m-btn--sm" data-clear aria-label="Dismiss">Close</button>'}</div>`;
  }
  draw() {
    const s = this.spec;
    if (s.kind === 'link') {
      this.innerHTML = `${this.head()}<div class="m-app__link">${mark(this.app, { size: 20, label: false })}<span class="grow">${esc(this.app)} keeps this page on its own site for now.</span>
<a class="m-btn m-btn--secondary m-btn--sm" href="${esc(s.href)}">Open in ${esc(this.app)} ${icon('next', { size: 12 })}</a></div>`;
      return;
    }
    if (s.kind === 'settings') { this.innerHTML = this.head() + this.settingsHtml(); return; }
    const notes = s.kind === 'board' && this.notes?.length ? `<div class="m-app__notes">${this.notes.map((n) => `<p>${esc(n)}</p>`).join('')}</div>` : '';
    this.innerHTML = this.head() + notes + this.blocksHtml();
  }
  // a board's blocks in their order: tables, thresholds and grids
  blocksHtml() {
    if (this.spec.kind === 'list') return this.tables().map((t) => this.tableHtml(t)).join('');
    return (this.spec.blocks || []).map((b) => {
      const rows = this.blocks[b.key] || [];
      if (b.type === 'settings') return `<section class="m-app__group" data-block="${esc(b.key)}">${b.title ? `<h3 class="m-app__section">${esc(b.title.toLowerCase())}</h3>` : ''}${b.lede ? `<p class="m-app__hint m-app__lede">${esc(b.lede)}</p>` : ''}${this.settingsTable(rows)}</section>`;
      if (b.type === 'matrix') return this.matrixHtml(b, rows);
      return this.tableHtml({ ...b, rows, rowActions: b.rowActions || [] });
    }).join('');
  }
  matrixHtml(b, rows) {
    const can = this.spec.canEdit && b.cellAction;
    const head = `<tr><th><div class="th">${esc(b.rowLabel || '')}</div></th>${b.columns.map((c) => `<th class="m-app__mcol" title="${esc(c.title || c.label)}"><div class="th">${esc(c.label)}</div></th>`).join('')}</tr>`;
    const body = rows.map((r) => `<tr><td><b>${esc(r.label)}</b>${r.sub ? `<div class="m-app__sub">${esc(r.sub)}</div>` : ''}</td>${b.columns.map((c) => {
      const x = (r.cells || {})[c.key];
      if (!x) return '<td class="m-app__mcell"><span class="m-app__blank" title="Not sold here">·</span></td>';
      return `<td class="m-app__mcell${x.dim ? ' is-dim' : ''}"><input type="checkbox" data-cell="${esc(b.key)}|${esc(r.id)}|${esc(c.key)}"${x.on ? ' checked' : ''}${!can || x.off || this.busy ? ' disabled' : ''} aria-label="${esc(`${r.label}, ${c.label}`)}" title="${esc(x.title || '')}"></td>`;
    }).join('')}</tr>`).join('');
    return `<section class="m-app__group" data-block="${esc(b.key)}">${b.title ? `<h3 class="m-app__section">${esc(b.title.toLowerCase())}</h3>` : ''}${b.lede ? `<p class="m-app__hint m-app__lede">${esc(b.lede)}</p>` : ''}
<div class="m-set__scroll"><table class="m-grid m-app__matrix"><thead>${head}</thead><tbody>${body || `<tr><td colspan="${b.columns.length + 1}"><div class="m-empty">${esc(b.emptyText || 'Nothing here yet.')}</div></td></tr>`}</tbody></table></div></section>`;
  }
  async toggleCell(el) {
    const [bk, id, col] = el.dataset.cell.split('|');
    const b = (this.spec.blocks || []).find((x) => x.key === bk), on = el.checked;
    el.disabled = true;
    try {
      const r = await this.api({ op: 'act', action: b.cellAction, id, values: { column: col, on } });
      const row = (this.blocks[bk] || []).find((x) => String(x.id) === id);
      if (row?.cells?.[col]) row.cells[col].on = on;
      if (r.say) note(r.say, { tone: r.tone === 'bad' ? 'bad' : 'ok' });
    } catch (e) { el.checked = !on; note(e.message, { tone: 'bad' }); }
    finally { el.disabled = false; }
  }

  /* ---------- tables: a list's, or a board's blocks ---------- */
  // A table of more than four columns fits its box (Jared, Dec 15): as it narrows it drops the columns the app marks
  // fit: 'wide' or 'mid' (or, unmarked, the ones src/fit.js columnFit picks), and the row's name becomes a link to the
  // row's own page (.m-detail) with every column, the row's Edit (the same dialog), its buttons and what it opens.
  tableHtml(t) {
    const title = this.spec.kind === 'board' && t.title ? `<h3 class="m-app__section">${esc(t.title.toLowerCase())} <span class="m-count" data-n="${esc(t.key)}">${t.rows.length}</span></h3>` : '';
    return `<section class="m-app__group" data-table="${esc(t.key)}">${title}${t.lede ? `<p class="m-app__hint m-app__lede">${esc(t.lede)}</p>` : ''}
<div class="m-set__scroll${fitClass(t.columns)}">${this.boxHtml(t)}</div></section>`;
  }
  // the table, or the row's own page where one is open
  boxHtml(t) {
    const p = this.paged?.t === t.key ? this.pagedRow(t) : null;
    if (this.paged?.t === t.key && !p) this.paged = null;   // gone from the table
    return p ? this.rowPageHtml(t, p.r, p.i) : `<table class="m-grid m-app__list"><thead>${this.listHead(t)}</thead><tbody>${this.listRows(t)}</tbody></table>`;
  }
  pagedRow(t) {
    const i = t.rows.findIndex((r, n) => rowKey(r, n) === this.paged.k);
    return i < 0 ? null : { r: t.rows[i], i };
  }
  rowPageHtml(t, r, i) {
    const F = columnFit(t.columns), c0 = t.columns[F.name], back = t.title || this.spec.label || '';
    const edit = this.spec.kind === 'list' && this.spec.canEdit;
    const acts = t.rowActions.filter((a) => a.enabled !== false && (!a.when || r[a.when]));
    const rest = t.columns.filter((c, n) => n !== F.name && c.key !== '_app'), figs = rest.filter((c) => c.format === 'num'), fields = rest.filter((c) => c.format !== 'num');
    const sub = r[`${c0.key}_sub`];
    const btns = `${edit ? `<button type="button" class="m-btn m-btn--primary m-btn--sm" data-row-edit="${i}">Edit</button>` : ''}${acts.map((a) => `<button type="button" class="m-btn ${a.primary ? 'm-btn--primary' : 'm-btn--secondary'} m-btn--sm" data-row-act="${esc(a.key)}" data-at="${i}" data-t="${esc(t.key)}"${this.busy ? ' disabled' : ''}>${esc(a.label)}</button>`).join('')}`;
    return `<div class="m-detail m-app__page" data-row-page="${esc(rowKey(r, i))}">
<button type="button" class="m-detail__back" data-row-back>${esc(back)}</button>
<div><div class="m-label">${r._app ? `<span class="m-who">${mark(String(r._app), { size: 14, label: false })}${esc(r._app)}</span>` : esc(back)}</div><h3 class="m-detail__title">${esc(said(r, c0) || '·')}</h3>${sub ? `<div class="m-detail__sub">${esc(sub)}</div>` : ''}</div>
${figs.length ? `<div class="m-stats" style="--n:${Math.min(figs.length, 4)}">${figs.map((c) => tileFig(valText(r, c) || '·', c.label)).join('')}</div>` : ''}
${fields.length ? `<div class="m-detail__fields">${fields.map((c) => `<div class="m-field"><span class="m-label">${esc(c.label)}</span><div class="m-app__val">${cell(r, c)}</div></div>`).join('')}</div>` : ''}
${btns ? `<div class="m-app__acts">${btns}</div>` : ''}${Array.isArray(r._detail) && r._detail.length ? this.detailHtml(r._detail) : ''}</div>`;
  }
  openRow(key, k) {
    this.paged = { t: key, k };
    this.redrawTable(key);
    const pg = this.querySelector(`section[data-table="${CSS.escape(key)}"] .m-app__page`);
    pg?.scrollIntoView({ block: 'nearest' });
    pg?.querySelector('[data-row-back]')?.focus({ preventScroll: true });
  }
  // back to the table, at the row
  closeRow() {
    const p = this.paged;
    if (!p) return;
    this.paged = null;
    this.redrawTable(p.t);
    const link = this.querySelector(`section[data-table="${CSS.escape(p.t)}"] [data-open-row="${CSS.escape(p.k)}"]`);
    if (link) { link.closest('tr')?.scrollIntoView({ block: 'center' }); link.focus({ preventScroll: true }); }
  }
  listHead(t) {
    const so = this.sort[t.key] || {}, f = this.f[t.key] || {}, F = columnFit(t.columns);
    const acts = t.rowActions.some((a) => a.enabled !== false) ? '<th class="m-app__actcol"><div class="th"></div></th>' : '';
    return `<tr>${t.columns.map((c, n) => `<th${F.fit[n] ? ` data-fit="${F.fit[n]}"` : ''} style="${c.width ? `width:${esc(widthOf(c.width, t.columns))}` : ''}">${headCell({ key: c.key, label: c.label, sort: so.by === c.key ? (so.dir < 0 ? 'desc' : 'asc') : null, on: isOn(f[c.key]) })}</th>`).join('')}${acts}</tr>`;
  }
  // the menu a column's icon opens: its values from every row, its sort and filter as they stand
  openMenu(btn) {
    const key = btn.closest('section[data-table]')?.dataset.table ?? '', t = this.tableOf(key), c = t?.columns.find((x) => x.key === btn.dataset.colmenu);
    if (!t || !c) return;
    const texts = t.rows.map((r) => valText(r, c)), so = this.sort[key] || {};
    const kind = c.format === 'num' || columnKind(texts) === 'number' ? 'number' : 'text';
    openColMenu(btn, {
      label: c.label, kind, values: valueCounts(texts), sort: so.by === c.key ? (so.dir < 0 ? 'desc' : 'asc') : null, filter: (this.f[key] || {})[c.key],
      onSort: (dir) => { this.sort[key] = dir ? { by: c.key, dir: dir === 'desc' ? -1 : 1 } : {}; this.redrawTable(key); this.querySelector(`section[data-table="${CSS.escape(key)}"] [data-colmenu="${CSS.escape(c.key)}"]`)?.focus(); },
      onFilter: (fv) => { const fs = (this.f[key] ||= {}); if (fv) fs[c.key] = fv; else delete fs[c.key]; this.redrawTable(key); this.querySelector(`section[data-table="${CSS.escape(key)}"] [data-colmenu="${CSS.escape(c.key)}"]`)?.focus(); },
    });
  }
  shown(t) {
    const f = Object.entries(this.f[t.key] || {}).filter(([, v]) => isOn(v));
    let xs = t.rows.filter((r) => f.every(([k, q]) => {
      const c = t.columns.find((x) => x.key === k) || (k === '_app' ? { key: '_app' } : null);
      if (!c) return true;
      return typeof q === 'string' ? plain(r, c).includes(q.toLowerCase()) : passes(valText(r, c), q);
    }));
    const { by, dir = 1 } = this.sort[t.key] || {};
    if (by) {
      const c = t.columns.find((x) => x.key === by);
      xs = xs.slice().sort((a, b) => {
        const x = a[by], y = b[by];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return plain(a, c).localeCompare(plain(b, c), undefined, { numeric: true }) * dir;
      });
    }
    return xs;
  }
  listRows(t) {
    const xs = this.shown(t), edit = this.spec.kind === 'list' && this.spec.canEdit;
    const acts = t.rowActions.filter((a) => a.enabled !== false);
    const span = t.columns.length + (acts.length ? 1 : 0);
    if (!xs.length) return `<tr><td colspan="${span}"><div class="m-empty"><div class="m-empty__title">${t.rows.length ? 'Nothing matches' : 'Nothing here yet'}</div>${t.rows.length ? 'Clear a filter to see more.' : esc(t.emptyText || '')}</div></td></tr>`;
    const open = (this.open ||= {})[t.key] || new Set(), F = columnFit(t.columns);
    const fitAt = (n) => (F.fit[n] ? ` data-fit="${F.fit[n]}"` : '');
    // the row's name: as it is where every column shows, a link to the row's page where some don't
    const named = (r, c, k) => (F.on ? `<div class="m-only-wide">${cell(r, c)}</div><button type="button" class="m-rowlink m-only-narrow" data-open-row="${esc(k)}" data-t="${esc(t.key)}">${esc(said(r, c) || '·')}</button>` : cell(r, c));
    return xs.map((r) => {
      const i = t.rows.indexOf(r), k = rowKey(r, i), exp = !edit && Array.isArray(r._detail) && r._detail.length > 0, isOpen = exp && open.has(k);
      const btns = acts.filter((a) => !a.when || r[a.when]).map((a) => `<button class="m-btn ${a.primary ? 'm-btn--primary' : 'm-btn--secondary'} m-btn--sm" data-row-act="${esc(a.key)}" data-at="${i}" data-t="${esc(t.key)}"${this.busy ? ' disabled' : ''}>${esc(a.label)}</button>`).join('');
      const caret = exp ? `<span class="m-app__exp" aria-hidden="true">${icon('caret', { size: 12 })}</span>` : '';
      const tr = `<tr class="${this.lit && this.lit(r) ? 'm-just-added ' : ''}${r._warn ? 'is-warn ' : ''}${edit ? 'is-link' : ''}${exp ? ' is-exp' : ''}${isOpen ? ' is-open' : ''}"${edit ? ` data-row="${i}" tabindex="0"` : ''}${exp ? ` data-exp="${esc(k)}" tabindex="0" aria-expanded="${isOpen}"` : ''}>${t.columns.map((c, n) => { const v = n === F.name ? named(r, c, k) : cell(r, c); return `<td data-label="${esc(c.label)}"${fitAt(n)}>${n === 0 ? `<div class="m-app__first">${caret}<div>${v}</div></div>` : v}</td>`; }).join('')}${acts.length ? `<td class="m-app__actcol">${btns}</td>` : ''}</tr>`;
      return isOpen ? tr + `<tr class="m-app__detail"><td colspan="${span}">${this.detailHtml(r._detail)}</td></tr>` : tr;
    }).join('');
  }
  // a row opened: its small tables side by side
  detailHtml(parts) {
    const sum = parts.find((p) => p.kind === 'sum'), main = parts.filter((p) => p.kind !== 'sum' && !p.side), side = parts.filter((p) => p.side);
    const col = (ps) => `<div class="m-vd__col">${ps.map((p) => `<section class="m-vd__part"><h4>${esc(p.title || '')}</h4>${this.detailPart(p)}</section>`).join('')}</div>`;
    return `<div class="m-vd">${sum ? `<p class="m-vd__sum">${esc(sum.text)}</p>` : ''}<div class="m-vd__cols${side.length ? '' : ' m-vd__cols--one'}">${col(main)}${side.length ? col(side) : ''}</div></div>`;
  }
  detailPart(p) {
    const none = `<p class="m-app__hint">${esc(p.empty || 'Nothing yet.')}</p>`;
    const more = p.more ? `<p class="m-app__hint">${esc(p.more)}</p>` : '';
    if (p.kind === 'days') {
      const days = p.days || [], inDays = days.filter((d) => d.visits).length;
      if (!inDays) return none;
      const most = Math.max(...days.map((d) => d.seconds), 0);
      const top = days.reduce((m, d, k) => (d.seconds > days[m].seconds ? k : m), 0), last = days.length - 1;
      const named = (d) => `${day(`${d.day}T12:00:00Z`, { weekday: true })}${d.day === days[last].day ? ', today' : ''}`;
      const said = (d) => `${named(d)}: ${d.visits ? `${d.time || 'under a minute'}, ${d.visits} visit${d.visits === 1 ? '' : 's'}${d.first ? `, first in ${when(d.first).split(', ').pop()}` : ''}` : 'not in'}`;
      return `<div class="m-vdays"><div class="m-vdays__plot" role="list" aria-label="Day by day, the last 30 days: in on ${inDays} day${inDays === 1 ? '' : 's'}">${days.map((d, k) => {
        const h = most ? Math.max(4, (d.seconds / most) * 100) : 4, edge = k < 3 ? ' m-vday--l' : k > days.length - 4 ? ' m-vday--r' : '';
        return `<div class="m-vday${d.visits ? '' : ' m-vday--out'}${edge}" role="listitem" tabindex="-1" aria-label="${esc(said(d))}" data-tip="${esc(said(d))}">${d.visits ? `<i style="height:${h.toFixed(1)}%"></i>` : ''}${k === top && d.seconds ? `<span class="m-vday__v" aria-hidden="true">${esc(d.time)}</span>` : ''}</div>`;
      }).join('')}</div><div class="m-vdays__axis" aria-hidden="true"><span>${esc(day(`${days[0].day}T12:00:00Z`))}</span><span>today</span></div></div>`;
    }
    if (p.kind === 'list') {
      const lines = p.lines || [];
      return lines.length ? `<div class="m-vd__lines">${lines.map((l) => `<span>${l.at ? `${esc(day(l.at))} · ` : ''}${esc(l.what)}</span>`).join('')}${p.more ? `<span class="m-vd__more">${esc(p.more)}</span>` : ''}</div>` : none;
    }
    const cols = p.columns || [], rows = p.rows || [];
    if (!rows.length) return none;
    const td = (c, r) => {
      if (c.format === 'share') { const x = Math.max(0, Math.min(1, Number(r[c.key]) || 0));
        return `<td class="m-vd__share"><span class="m-vd__bar" aria-hidden="true"><i style="width:${(x * 100).toFixed(1)}%"></i></span><span class="m-vd__pct">${esc(r[`${c.key}_said`] ?? '')}</span></td>`; }
      const cls = c.format === 'num' ? ' class="n"' : c.format === 'when' || c.format === 'ago' || c.format === 'moment' ? ' class="nw"' : '';
      return `<td${cls}>${cell(r, c)}</td>`;
    };
    return `<div class="m-vd__scroll"><table class="m-app__mini"><thead><tr>${cols.map((c) => `<th${c.format === 'num' ? ' class="n"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => td(c, r)).join('')}</tr>`).join('')}</tbody></table></div>${more}`;
  }
  redrawTable(key) {
    const t = this.tableOf(key), sec = this.querySelector(`section[data-table="${CSS.escape(key)}"]`);
    if (!t || !sec) return;
    sec.querySelector('.m-set__scroll').innerHTML = this.boxHtml(t);
    const n = sec.querySelector('[data-n]');
    if (n) n.textContent = t.rows.length;
  }

  /* ---------- the dialog: a row's fields, or an action's ---------- */
  fieldHtml(f, row) {
    // readonly: shown, never changed (a store's name from Acumatica); fixed: set when a row is added, then shown only
    const lock = f.readonly || (f.fixed && row.id);
    const id = `ap-${esc(f.key)}`, v = row[f.key], req = f.required && !lock ? ' required' : '', ro = lock ? (f.type === 'select' || f.type === 'bool' ? ' disabled' : ' readonly') : '';
    const label = `<label class="m-label" for="${id}">${esc(f.label)}${f.required || f.type === 'bool' ? '' : ' <span class="m-app__opt">optional</span>'}</label>`;
    const hint = f.hint ? `<div class="m-app__hint">${esc(f.hint)}</div>` : '';
    if (f.type === 'bool') return `<div><label class="m-app__check"><input type="checkbox" id="${id}" data-k="${esc(f.key)}"${v ? ' checked' : ''}${ro}> ${esc(f.label)}</label>${hint}</div>`;
    if (f.type === 'select') {
      const opts = (f.optionsKey ? row[f.optionsKey] : f.options) || [];
      return `<div class="m-field">${label}<select class="m-input" id="${id}" data-k="${esc(f.key)}"${req}${ro}>${f.required && !blank(v) ? '' : `<option value="">${f.nullable ? 'None' : 'Choose'}</option>`}
${opts.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(v ?? '') ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>${hint}</div>`;
    }
    if (f.type === 'multiselect') {
      const on = new Set((Array.isArray(v) ? v : []).map(String));
      return `<fieldset class="m-field m-app__multi"><legend class="m-label">${esc(f.label)}</legend><div class="m-app__picks" data-k="${esc(f.key)}">
${(f.options || []).map((o) => `<label><input type="checkbox" value="${esc(o.value)}"${on.has(String(o.value)) ? ' checked' : ''}> ${esc(o.label)}</label>`).join('')}</div>${hint}</fieldset>`;
    }
    if (f.type === 'image') return imageFieldHtml(f, row, { id, label, hint, lock });
    if (f.type === 'file') return `<div class="m-field">${label}<input class="m-input m-app__file" id="${id}" type="file" data-k="${esc(f.key)}"${f.accept ? ` accept="${esc(f.accept)}"` : ''}${req}>${hint}</div>`;
    if (f.type === 'textarea') return `<div class="m-field">${label}<textarea class="m-input m-app__area" id="${id}" data-k="${esc(f.key)}" rows="3"${req}${ro}>${esc(v ?? '')}</textarea>${hint}</div>`;
    const type = f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : f.type === 'date' ? 'date' : 'text';
    return `<div class="m-field">${label}<input class="m-input" id="${id}" type="${type}" data-k="${esc(f.key)}" value="${esc(v ?? '')}" autocomplete="off"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${req}${ro}>${hint}</div>`;
  }
  openDialog(title, body, actions, fields = [], row = {}) {
    this.querySelector('dialog')?.remove();
    this.insertAdjacentHTML('beforeend', `<dialog class="m-dialog m-app__dialog"><form method="dialog" novalidate>
<h2>${esc(title)}</h2>${body}<div class="m-error" data-err hidden></div>
<div class="m-dialog__actions">${actions}</div></form></dialog>`);
    const d = this.querySelector('dialog');
    d.addEventListener('close', () => d.remove());
    d.showModal();
    bindImageFields(d, fields, row);
    d.querySelector('[data-k], textarea, input, select')?.focus();
    return d;
  }
  dialog(row) {
    const s = this.spec, isNew = !row.id;
    this.editing = row;
    this.openDialog(isNew ? (s.addLabel || 'Add').toLowerCase() : 'edit', s.fields.map((f) => this.fieldHtml(f, row)).join(''),
      `${!isNew && s.deletable !== false ? '<button class="m-btn m-btn--quiet m-btn--sm m-app__remove" data-remove type="button">Remove</button>' : ''}
<button class="m-btn m-btn--secondary m-btn--sm" value="cancel" formnovalidate>Cancel</button><button class="m-btn m-btn--primary m-btn--sm" data-save>Save</button>`, s.fields, row);
  }
  // what a dialog's fields hold, and which required ones are empty
  async values(fields, base = {}) {
    const out = { ...base }, missing = [];
    for (const f of fields) {
      const el = this.querySelector(`dialog [data-k="${CSS.escape(f.key)}"]`);
      if (!el) continue;
      if (f.type === 'bool') out[f.key] = el.checked;
      else if (f.type === 'multiselect') out[f.key] = [...el.querySelectorAll('input:checked')].map((x) => x.value);
      else if (f.type === 'file') out[f.key] = el.files?.[0] ? await fileData(el.files[0]) : null;
      else if (f.type === 'image') out[f.key] = imageValue(el);
      else out[f.key] = el.value;
      const empty = f.type === 'multiselect' ? !out[f.key]?.length : f.type === 'image' ? !imageHas(el) : blank(out[f.key]);
      if (f.required && f.type !== 'bool' && empty) missing.push(f);
    }
    this.querySelectorAll('dialog [aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    if (missing.length) {
      missing.forEach((f) => this.querySelector(`dialog [data-k="${CSS.escape(f.key)}"]`)?.setAttribute('aria-invalid', 'true'));
      const err = this.querySelector('dialog [data-err]');
      err.textContent = `Fill in ${missing.map((f) => f.label.toLowerCase()).join(', ')}.`; err.hidden = false;
      return null;
    }
    return out;
  }
  async saveRow() {
    const err = this.querySelector('dialog [data-err]');
    const row = await this.values(this.spec.fields, this.editing.id ? { id: this.editing.id } : {});
    if (!row) return;
    try {
      // the row just added or changed is lit for a moment where it now sits (Jared, Dec 10: show what was just made)
      const before = new Set((this.rows || []).map((r, i) => JSON.stringify(r)));
      await this.api({ op: 'save', row });
      this.querySelector('dialog').close();
      this.lit = row.id != null ? (r) => r.id === row.id : (r) => !before.has(JSON.stringify(r));
      await this.reload();
      litScroll(this);
      setTimeout(() => { this.lit = null; }, 2000);
      note('Saved.', { tone: 'ok' });
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  }
  async removeRow(b) {
    const err = this.querySelector('dialog [data-err]');
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirm remove'; b.classList.add('m-btn--danger'); return; }
    try {
      await this.api({ op: 'delete', id: this.editing.id });
      this.querySelector('dialog').close();
      await this.reload();
      note('Removed.', { tone: 'navy' });
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  }
  async reload() {
    this.take(await readPart(this.app, this.spec.key, true));
    // a gathered page's tiles and tables read again
    this.dispatchEvent(new CustomEvent('mammoth:part-changed', { bubbles: true, detail: { app: this.app } }));
    if (this.spec.kind === 'settings') { this.draw(); return; }
    if (this.spec.kind === 'list') { this.querySelector('.m-set__head .m-count').textContent = this.rows.length; this.redrawTable(''); return; }
    // a board: its grids and thresholds drawn again, its tables keeping their filters and sorts
    for (const b of this.spec.blocks || []) {
      const sec = this.querySelector(`section[data-block="${CSS.escape(b.key)}"]`);
      if (b.type === 'matrix' && sec) sec.outerHTML = this.matrixHtml(b, this.blocks[b.key] || []);
      else if (b.type === 'settings' && sec) sec.querySelector('.m-set__scroll').outerHTML = this.settingsTable(this.blocks[b.key] || []);
      else this.redrawTable(b.key);
    }
  }

  /* ---------- actions: the page's buttons and each row's ---------- */
  startAction(a, row) {
    const title = row ? `${a.label.toLowerCase()}${row._name ? `: ${row._name}` : ''}` : a.label.toLowerCase();
    if (a.fields?.length || a.confirm) {
      const d = this.openDialog(title, `${a.confirm ? `<p class="m-app__confirm">${esc(a.confirm)}</p>` : ''}${(a.fields || []).map((f) => this.fieldHtml(f, row || {})).join('')}`,
        `<button class="m-btn m-btn--secondary m-btn--sm" value="cancel" formnovalidate>Cancel</button><button class="m-btn m-btn--primary m-btn--sm" data-go>${esc(a.label)}</button>`, a.fields || [], row || {});
      d.querySelector('[data-go]').addEventListener('click', async (e) => {
        e.preventDefault();
        const v = await this.values(a.fields || []);
        if (!v) return;
        e.target.disabled = true;
        this.runAction(a, row, v, d);
      });
      return;
    }
    this.runAction(a, row, {});
  }
  setBusy(on) {
    this.busy = on;
    this.querySelectorAll('[data-act], [data-row-act]').forEach((b) => { b.disabled = on; });
  }
  showResult(r) {
    this.result = r;
    const out = this.querySelector('.m-app__out');
    if (out) out.innerHTML = this.resultHtml();
  }
  // d: the dialog it was started from, kept open with the app's answer when the first ask is refused (a store not
  // picked, a file it couldn't read), closed once the app takes it
  async runAction(a, row, values, d = null) {
    this.setBusy(true);
    this.showResult({ busy: true, say: `${a.label}…` });
    let state = null, r = null;
    try {
      for (let i = 0; i < 400; i++) {
        try { r = await this.api({ op: 'act', action: a.key, id: row?.id ?? null, values: i ? {} : values, state }); }
        catch (e) {
          if (i || !d?.open) throw e;
          const err = d.querySelector('[data-err]');
          err.textContent = e.message; err.hidden = false;
          d.querySelector('[data-go]').disabled = false;
          this.showResult(null);
          return;
        }
        if (!i && d?.open) d.close();
        if (!r.more) break;
        state = r.state ?? null;
        this.showResult({ busy: true, say: r.progress || r.say || `${a.label}…`, lines: r.lines });
      }
      this.showResult({ say: r.say || 'Done.', tone: r.tone || 'ok', lines: r.lines, link: r.link });
      if (r.reload !== false) await this.reload().catch(() => undefined);
    } catch (e) {
      this.showResult({ say: e.message, tone: 'bad', lines: r?.lines });
    } finally { this.setBusy(false); }
  }

  /* ---------- settings ---------- */
  settingsHtml() {
    const groups = new Map();
    for (const r of this.rows) groups.set(r.section || 'General', [...(groups.get(r.section || 'General') || []), r]);
    return [...groups].map(([name, rows]) => `<section class="m-app__group"><h3 class="m-app__section">${esc(String(name).toLowerCase())} <span class="m-count">${rows.length}</span></h3>
${this.settingsTable(rows)}</section>`).join('');
  }
  settingsTable(rows) {
    return `<div class="m-set__scroll"><table class="m-grid m-app__settings"><thead><tr><th><div class="th">Setting</div></th><th style="width:${rows.some((r) => r.value_type === 'long_text') ? '46%' : '240px'}"><div class="th">Value</div></th><th style="width:80px"><div class="th"></div></th></tr></thead>
<tbody>${rows.map((r) => this.settingRow(r)).join('')}</tbody></table></div>`;
  }
  settingRow(r) {
    const k = esc(r.key), dis = this.spec.canEdit ? '' : ' disabled', t = r.value_type;
    let input;
    if (t === 'bool') input = `<button class="m-switch" role="switch" aria-checked="${r.value === true}" data-set="${k}" aria-label="${esc(r.label)}"${dis}></button>`;
    else if (t === 'long_text') input = `<textarea class="m-input m-app__area m-app__long" data-set="${k}" rows="4" aria-label="${esc(r.label)}"${dis}>${esc(r.value ?? '')}</textarea>`;
    else if (t === 'enum') input = `<select class="m-input" data-set="${k}" aria-label="${esc(r.label)}"${dis}>${(r.options || []).map((o) => `<option value="${esc(o)}"${o === r.value ? ' selected' : ''}>${esc(String(o).replace(/_/g, ' '))}</option>`).join('')}</select>`;
    else {
      const v = t === 'text_list' ? (r.value || []).join(', ') : r.value ?? '';
      const num = t === 'int' || t === 'number' || t === 'int_or_null';
      input = `<input class="m-input${num ? ' m-input--number' : ''}" data-set="${k}" type="${num ? 'number' : 'text'}" value="${esc(v)}" aria-label="${esc(r.label)}"${t === 'int_or_null' ? ' placeholder="No limit"' : t === 'text_list' ? ' placeholder="Comma separated"' : ''}${dis}>`;
    }
    return `<tr data-setting="${k}"><td><b>${esc(r.label)}</b> <span class="m-app__key">${k}</span>${r.description ? `<div class="m-app__hint">${esc(r.description)}</div>` : ''}</td>
<td>${input}</td><td>${this.spec.canEdit && t !== 'bool' ? `<button class="m-btn m-btn--quiet m-btn--sm" data-save-setting="${k}" disabled>Save</button>` : ''}</td></tr>`;
  }
  settingValue(r, el) {
    const t = r.value_type, v = el.value;
    if (t === 'int' || t === 'number') return Number(v);
    if (t === 'int_or_null') return v.trim() === '' ? null : Number(v);
    if (t === 'text_list') return v.split(',').map((x) => x.trim()).filter(Boolean);
    return v;
  }
  async saveSetting(key, value) {
    const r = this.rows.find((x) => x.key === key);
    try {
      await this.api({ op: 'save', row: { key, label: r.label, value } });
      r.value = value;
      this.querySelector(`tr[data-setting="${CSS.escape(key)}"]`).outerHTML = this.settingRow(r);
      note(`${r.label} saved. It takes effect now.`, { tone: 'ok' });
    } catch (e) { note(e.message, { tone: 'bad' }); }
  }

  /* ---------- events ---------- */
  onClick(e) {
    const t = e.target.closest('button, tr[data-row], tr[data-exp]');
    if (!t || !this.contains(t) || t.closest('dialog') && !t.matches('[data-save], [data-remove]')) return;
    if (t.matches('[data-colmenu]')) { e.preventDefault(); this.openMenu(t); return; }
    if (t.matches('tr[data-exp]')) {
      if (window.getSelection?.().toString()) return;   // selecting a name to copy it isn't opening the row
      const key = t.closest('section[data-table]')?.dataset.table ?? '', set = ((this.open ||= {})[key] ||= new Set()), k = t.dataset.exp;
      if (set.has(k)) set.delete(k); else set.add(k);
      this.redrawTable(key);
      this.querySelector(`section[data-table="${CSS.escape(key)}"] tr[data-exp="${CSS.escape(k)}"]`)?.focus();
      return;
    }
    if (t.matches('[data-sort]')) {
      // the name pressed: up, down, then the table's own order (or the newest first a gathered table starts with)
      const key = t.closest('section[data-table]')?.dataset.table ?? '', k = t.dataset.sort, so = this.sort[key] || {};
      closeColMenu();
      this.sort[key] = so.by !== k ? { by: k, dir: 1 } : so.dir > 0 ? { by: k, dir: -1 } : {};
      this.redrawTable(key);
      this.querySelector(`section[data-table="${CSS.escape(key)}"] [data-sort="${CSS.escape(k)}"]`)?.focus();
      return;
    }
    if (t.matches('[data-open-row]')) { this.openRow(t.dataset.t, t.dataset.openRow); return; }
    if (t.matches('[data-row-back]')) { this.closeRow(); return; }
    if (t.matches('[data-row-edit]')) { this.dialog({ ...this.rows[Number(t.dataset.rowEdit)] }); return; }
    if (t.matches('[data-clear]')) { this.showResult(null); return; }
    if (t.matches('[data-add]')) { this.dialog({ ...(this.spec.newRow || {}) }); return; }
    if (t.matches('[data-act]')) { const a = (this.spec.actions || []).find((x) => x.key === t.dataset.act); if (a) this.startAction(a, null); return; }
    if (t.matches('[data-row-act]')) {
      const tbl = this.tableOf(t.dataset.t), a = tbl?.rowActions.find((x) => x.key === t.dataset.rowAct), row = tbl?.rows[Number(t.dataset.at)];
      if (a && row) this.startAction(a, row);
      return;
    }
    if (t.matches('tr[data-row]')) { this.dialog({ ...this.rows[Number(t.dataset.row)] }); return; }
    if (t.matches('[data-save]')) { e.preventDefault(); this.saveRow(); return; }
    if (t.matches('[data-remove]')) { this.removeRow(t); return; }
    if (t.matches('.m-switch[data-set]')) { this.saveSetting(t.dataset.set, t.getAttribute('aria-checked') !== 'true'); return; }
    if (t.matches('[data-save-setting]')) {
      const key = t.dataset.saveSetting, r = this.rows.find((x) => x.key === key);
      const el = this.querySelector(`[data-set="${CSS.escape(key)}"]`);
      if (!['text', 'enum', 'text_list', 'long_text'].includes(r.value_type) && el.value.trim() !== '' && Number.isNaN(Number(el.value))) { note(`${r.label} needs a number.`, { tone: 'bad' }); return; }
      this.saveSetting(key, this.settingValue(r, el));
    }
  }
  onInput(e) {
    const t = e.target;
    if (e.type === 'change' && t.dataset.cell) { this.toggleCell(t); return; }
    if (t.dataset.set !== undefined && !t.matches('.m-switch')) {
      const r = this.rows.find((x) => x.key === t.dataset.set);
      const was = r.value_type === 'text_list' ? (r.value || []).join(', ') : String(r.value ?? '');
      const b = this.querySelector(`[data-save-setting="${CSS.escape(t.dataset.set)}"]`);
      if (b) { const dirty = t.value !== was; b.disabled = !dirty; b.classList.toggle('m-btn--primary', dirty); b.classList.toggle('m-btn--quiet', !dirty); }
    }
  }
}
// Enter on a focused row opens it, as a click does
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  // not from a control in the row: Enter on a row's name (m-rowlink) opens its page, not the row's dialog (review, Dec 15)
  if (e.target.closest?.('button, a, input, select, textarea, [role="button"]')) return;
  const tr = e.target.closest?.('mammoth-app-page tr[data-row], mammoth-merged-page tr[data-exp], mammoth-app-page tr[data-exp]');
  if (tr) tr.click();
});

// A page every app shares, gathered (Data health, Outbox, Viewer stats): every app's part, as each app describes it
// (its page marked share: <kind>, in the one shape of src/parts.js), shown as one page, not a section an app:
//   at a glance   a tile an app: where its data stands, its week of email, who's been in. A tile filters the tables
//                 to its app; again, and they show every app.
//   the tables    each standard table once, every app's rows in it, with an App column: filter and sort as any table
//   each app's    the buttons and tables only one app has (Run the nightly now, ecomm's agent's checks), an app at a
//                 time; an app with none is left out
// An app that has no part, or doesn't describe its pages yet, is said under it.
//   <mammoth-shared-page kind="health"></mammoth-shared-page>
// app="core": opens with that app picked, its tile pressed and the App column of each table filtered to it (the data
// chip in core's header opens Data health so, Dec 9); pressing the tile again shows every app.
// bare: just the apps' parts, each named, under a page that has its own head (Email's lists, under its table);
// an app with no part is left out without a word.
//   <mammoth-shared-page kind="email" bare></mammoth-shared-page>
const SUM_TONE = { current: 'ok', late: 'late', failed: 'bad', never: 'late' };
const SUM_LEVEL = { current: 'Current', late: 'Late', failed: 'A load failed', never: 'Never loaded' };
const GATHERED_SAID = {
  outbox: ['outbox', 'Every email the apps sent or held, newest first.'],
  viewers: ['viewer stats', 'Who uses each app, and how, over the last thirty days. Owners are left out.'],
  health: ['data health', 'What each app reads and when it last loaded: its sources, what the loads found, and its runs.'],
};
// each kind's tables, as every app gives them (src/parts.js), shown once with every app's rows
const MERGED = {
  health: ['sources', 'notes', 'runs'],
  outbox: ['outbox'],
  viewers: ['people'],
};
const MERGED_TITLE = { people: 'Everyone' };
// each table newest first until someone sorts it
const MERGED_SORT = { runs: 'started_at', outbox: 'created_at', people: 'last_seen', sources: 'at' };
const APP_COL = { key: '_app', label: 'App', width: '0.8fr', format: 'app' };   // wide enough for 'survey' and its mark on one line (Jared, Dec 16)

// a figure on an app's card: the design system's Stat
const tileFig = (v, said, tone = '') => `<div class="m-stat"><div class="m-stat__value${tone ? ` is-${tone}` : ''}">${esc(v)}</div><div class="m-stat__label">${esc(said)}</div></div>`;
const tileHead = (app, pill, tone) => `<div class="m-tile__head">${mark(app, { size: 20, label: false })}<b>${esc(app)}</b>${pill ? `<span class="m-tag${tone ? ` m-tag--${tone}` : ''}">${esc(pill)}</span>` : ''}</div>`;
const shortWhen = (v) => (v ? when(v) : 'never');
const DAY_MS = 86_400_000;
// a tile an app, from the summary its part answers
const TILES = {
  health: ({ app, s }) => {
    return `${tileHead(app, SUM_LEVEL[s.level] || s.level, SUM_TONE[s.level])}
<div class="m-tile__line">${s.lastStatus === 'failed' ? `Last nightly <b class="is-bad">failed ${esc(shortWhen(s.last))}</b>${s.refreshed ? ` · last good ${esc(shortWhen(s.refreshed))}` : ''}` : `Last nightly <b>${esc(shortWhen(s.refreshed))}</b>`}</div>
<div class="m-stats">${tileFig(`${s.loaded}/${s.sources}`, 'sources')}${tileFig(s.errors, s.errors === 1 ? 'error' : 'errors', s.errors ? 'bad' : '')}${tileFig(s.warnings, s.warnings === 1 ? 'warning' : 'warnings', s.warnings ? 'late' : '')}</div>`;
  },
  outbox: ({ app, s }) => `${tileHead(app, s.failed ? `${s.failed} failed` : 'All went', s.failed ? 'bad' : 'ok')}
<div class="m-tile__line">Last 7 days · last sent <b>${esc(shortWhen(s.last))}</b></div>
<div class="m-stats">${tileFig(s.sent, 'sent')}${tileFig(s.failed, 'failed', s.failed ? 'bad' : '')}${tileFig(s.held, 'held')}</div>`,
  viewers: ({ app, s }, now = Date.now()) => {
    const ps = s.people || [], week = ps.filter((p) => p.last_seen && now - Date.parse(p.last_seen) < 7 * DAY_MS);
    const visits = ps.reduce((t, p) => t + (Number(p.visits) || 0), 0);
    const faces = week.slice(0, 5).map((p) => face({ name: p.name, email: p.email, picture: FACES.get(String(p.email || '').toLowerCase())?.picture }, { size: 22 })).join('');
    return `${tileHead(app, `${week.length} this week`, week.length ? 'ok' : '')}
<div class="m-tile__faces">${faces || '<span class="m-app__hint">No one this week</span>'}${week.length > 5 ? `<span class="m-tile__more">+${week.length - 5}</span>` : ''}</div>
<div class="m-stats">${tileFig(week.length, 'week')}${tileFig(ps.length, '30 days')}${tileFig(visits, 'visits')}</div>`;
  },
};

// the tables every app shares, drawn once with an App column: an app page with no app of its own, fed its rows
class MergedPage extends AppPage {
  static get observedAttributes() { return []; }
  set data({ spec, blocks }) { this.spec = spec; this.blocks = blocks; this.rows = []; if (this.isConnected) this.draw(); }
  load() {
    this.f = this.f || {}; this.sort = this.sort || {}; this.result = null; this.busy = false;
    if (this.spec) this.draw();
  }
  head() { return ''; }
  // a tile pressed: every table shows just that app, or every app again
  filterApp(app) {
    for (const k of MERGED[this.kind] || []) { const fs = (this.f[k] = { ...(this.f[k] || {}) }); if (app) fs._app = { keep: [app] }; else delete fs._app; }
    this.draw();
  }
}

class SharedPage extends HTMLElement {
  static get observedAttributes() { return ['kind', 'app']; }
  connectedCallback() {
    if (!this.onMe) { this.onMe = () => this.load(); document.addEventListener('mammoth:me', this.onMe); }
    if (!this.wired) {
      this.wired = true;
      // a tile pressed: the tables show its app; pressed again, every app
      this.addEventListener('click', (e) => {
        const t = e.target.closest('[data-tile]');
        if (!t || !this.contains(t)) return;
        const app = this.filtered === t.dataset.tile ? '' : t.dataset.tile;
        this.filtered = app;
        this.querySelectorAll('[data-tile]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tile === app)));
        this.querySelector('mammoth-merged-page')?.filterApp(app);
      });
      // a button in an app's part changed its rows: the tiles and the tables read again
      this.addEventListener('mammoth:part-changed', () => this.fill());
    }
    this.load();
  }
  disconnectedCallback() { document.removeEventListener('mammoth:me', this.onMe); }
  attributeChangedCallback(_n, a, b) { if (this.isConnected && a !== b) this.load(); }
  async load() {
    const kind = this.getAttribute('kind') || '', [title, lede] = GATHERED_SAID[kind] || [kind, ''], bare = this.hasAttribute('bare');
    // the app it was opened for, picked until someone presses a tile
    if (this.getAttribute('app') !== this.picked) { this.picked = this.getAttribute('app'); this.filtered = this.picked || ''; }
    const me = document.querySelector('mammoth-header')?.me;
    this.innerHTML = bare ? '<div data-parts></div>'
      : `<div class="m-set__head"><h2 class="m-set__title">${esc(title)}</h2></div><p class="m-set__lede">${esc(lede)}</p><div data-parts><div class="m-skeleton" style="height:18px;width:40%"></div></div>`;
    if (!me?.apps) return;   // drawn again once the header knows who is signed in
    const apps = me.apps.filter((a) => a.role).map((a) => a.app);
    const parts = await Promise.all(apps.map(async (app) => {
      try { const r = await appPages(app); return { app, page: (r.pages || []).find((p) => p.share === kind) }; } catch { return { app, page: null }; }
    }));
    // an Email part the table takes in (build's notifications, src/mail.js foldsIntoEmail) isn't drawn again under it
    this.have = parts.filter((p) => p.page && !(bare && foldsIntoEmail(p.page)));
    const none = parts.filter((p) => !p.page).map((p) => p.app);
    const box = this.querySelector('[data-parts]');
    if (!box) return;
    if (bare || !MERGED[kind]) {
      box.innerHTML = `${this.have.map((p) => `<div class="m-app__part"><mammoth-app-page app="${esc(p.app)}" page="${esc(p.page.key)}" part${bare ? ' labelled' : ''}></mammoth-app-page></div>`).join('')}
${none.length && !bare ? `<p class="m-app__hint">${esc(none.join(', '))}: not here yet.</p>` : ''}`;
      return;
    }
    this.kind = kind;
    box.innerHTML = `<section class="m-tiles" data-tiles aria-label="Every app at a glance"><div class="m-skeleton" style="height:110px"></div></section>
<mammoth-merged-page></mammoth-merged-page>
<section class="m-app__byapp" data-byapp hidden><h3 class="m-app__section">each app’s own</h3>
${this.have.map((p) => `<div class="m-app__part" id="part-${esc(p.app)}"><mammoth-app-page app="${esc(p.app)}" page="${esc(p.page.key)}" part extras-only></mammoth-app-page></div>`).join('')}</section>
${none.length ? `<p class="m-app__hint">${esc(none.join(', '))}: not here yet.</p>` : ''}`;
    await this.fill();
  }
  // every app's rows read (once in twenty seconds, shared with the parts), then the tiles and the one set of tables
  async fill() {
    const kind = this.kind, have = this.have || [];
    if (!kind || !have.length) return;
    if (kind === 'viewers') await loadFaces();
    const got = await Promise.all(have.map(async (p) => {
      try { return { app: p.app, page: p.page, r: await readPart(p.app, p.page.key) }; } catch (e) { return { app: p.app, page: p.page, err: e.message }; }
    }));
    const tiles = this.querySelector('[data-tiles]');
    if (tiles) {
      tiles.innerHTML = got.map((g) => (g.err || !g.r?.summary
        ? `<div class="m-card m-card--tight m-card--sunken m-tile">${tileHead(g.app)}<p class="m-app__hint">${esc(g.err || 'No summary yet.')}</p></div>`
        : `<button type="button" class="m-card m-card--tight m-tile" data-tile="${esc(g.app)}" aria-pressed="${this.filtered === g.app}" title="Show only ${esc(g.app)} in the tables">${TILES[kind]({ app: g.app, s: g.r.summary })}</button>`)).join('');
    }
    // the standard tables, from the first app that describes each, every app's rows in it
    const blocks = {}, specBlocks = [];
    for (const key of MERGED[kind]) {
      const b = have.map((p) => (p.page.blocks || []).find((x) => x.key === key)).find(Boolean);
      if (!b) continue;
      specBlocks.push({ ...b, title: MERGED_TITLE[key] || b.title, lede: undefined, rowActions: [], columns: [APP_COL, ...(b.columns || [])] });
      blocks[key] = got.flatMap((g) => ((g.r?.blocks || {})[key] || []).map((row) => ({ ...row, id: `${g.app}:${row.id ?? ''}`, _app: g.app })));
    }
    const m = this.querySelector('mammoth-merged-page');
    if (m) {
      m.kind = kind;
      m.sort = m.sort || {};
      for (const b of specBlocks) if (!m.sort[b.key] && MERGED_SORT[b.key]) m.sort[b.key] = { by: MERGED_SORT[b.key], dir: -1 };
      m.data = { spec: { key: kind, label: kind, kind: 'board', canEdit: false, blocks: specBlocks }, blocks };
      if (this.filtered) m.filterApp(this.filtered);
    }
    // each app's own: shown once any app has buttons or tables of its own
    const by = this.querySelector('[data-byapp]');
    if (by) {
      const own = have.filter((p) => (p.page.actions || []).some((a) => a.enabled !== false) || (p.page.blocks || []).some((b) => !MERGED[kind].includes(b.key)));
      by.hidden = !own.length;
      by.querySelectorAll('.m-app__part').forEach((el) => { el.hidden = !own.some((p) => `part-${p.app}` === el.id); });
    }
  }
}
if (!customElements.get('mammoth-shared-page')) customElements.define('mammoth-shared-page', SharedPage);
if (!customElements.get('mammoth-app-page')) customElements.define('mammoth-app-page', AppPage);
if (!customElements.get('mammoth-merged-page')) customElements.define('mammoth-merged-page', MergedPage);
window.mammoth = Object.assign(window.mammoth || {}, { appPages, appPageHref });
