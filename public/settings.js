// Settings, the same in every app (/kit/v1/settings.js, with kit.css): the seven groups as tabs across the top, each
// group's pages as a second row, and the shared pages drawn here so every app shows the same ones.
//
//   <mammoth-settings-nav current="people"></mammoth-settings-nav>      nav.pages = [{ group, key, label, shared, count }]
//     sends mammoth:settings-page { key, group } when a page is picked (the app shows it; a page with href is followed)
//   <mammoth-people app="build"></mammoth-people>    the people list, a column per app: Sales Ops changes it from any
//     app; anyone else sees it greyed, with one line saying who can change it
//   <mammoth-changes app="build"></mammoth-changes>  Settings > Activity > Changes: the one log of every app's changes
//     (an owner sees every app's; anyone else, this app's), sorted and filtered from the column headers
//
// A shared page carries the small umbrella mark beside its name. Groups with nothing in them yet show greyed.
import { mark } from './src/marks.js';
import { icon } from './src/icons.js';
import { ago, day } from './src/format.js';
import { note } from './header.js';

export const GROUPS = [['people', 'People'], ['products', 'Products'], ['customers', 'Customers'], ['rules', 'Rules'], ['email', 'Email'], ['data', 'Data'], ['activity', 'Activity']];
// the pages every app's Settings has, drawn by the kit
export const SHARED_PAGES = [
  { group: 'people', key: 'people', label: 'People', shared: true },
  { group: 'activity', key: 'changes', label: 'Changes', shared: true },
];

const KIT = new URL('.', import.meta.url).href;
const UMBRELLA = new URL('../../', KIT).href.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const umb = () => `<span class="m-set__shared" title="Shared by every app">${mark('umbrella', { size: 12, label: false })}</span>`;

async function call(method, path, body) {
  const r = await fetch(`${UMBRELLA}${path}`, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
  return data;
}

/* ---------- the tabs and the second row ---------- */
class SettingsNav extends HTMLElement {
  static get observedAttributes() { return ['current', 'pages']; }
  constructor() { super(); this._pages = null; }
  get pages() { if (this._pages) return this._pages; try { return JSON.parse(this.getAttribute('pages') || '[]'); } catch { return []; } }
  set pages(v) { this._pages = Array.isArray(v) ? v : []; this.render(); }
  connectedCallback() {
    this.render();
    this.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-page], button[data-group]');
      if (!b || !this.contains(b) || b.getAttribute('aria-disabled') === 'true') return;
      const pages = this.pages;
      const p = b.dataset.page ? pages.find((x) => x.key === b.dataset.page) : pages.find((x) => x.group === b.dataset.group);
      if (!p) return;
      const go = this.dispatchEvent(new CustomEvent('mammoth:settings-page', { detail: { key: p.key, group: p.group }, bubbles: true, cancelable: true }));
      if (go && p.href) { location.href = p.href; return; }
      this.setAttribute('current', p.key);
    });
  }
  attributeChangedCallback() { if (this.isConnected) this.render(); }
  render() {
    const pages = this.pages, cur = pages.find((p) => p.key === this.getAttribute('current')) || pages[0];
    const group = cur?.group;
    const count = (n) => (n > 0 ? `<span class="m-count">${n}</span>` : '');
    const tabs = GROUPS.map(([g, label]) => {
      const mine = pages.filter((p) => p.group === g), n = mine.reduce((a, p) => a + (Number(p.count) || 0), 0);
      return `<button type="button" role="tab" data-group="${g}" aria-selected="${g === group}"${mine.length ? '' : ' aria-disabled="true" title="Nothing here yet"'}>${label}${count(n)}</button>`;
    }).join('');
    const row = pages.filter((p) => p.group === group).map((p) => `<button type="button" data-page="${esc(p.key)}"${p.key === cur?.key ? ' aria-current="page"' : ''}>${esc(p.label)}${p.shared ? umb() : ''}${count(Number(p.count) || 0)}</button>`).join('');
    this.innerHTML = `<nav class="m-set" aria-label="Settings"><div class="m-set__groups" role="tablist">${tabs}</div><div class="m-set__pages">${row}</div></nav>`;
  }
}

/* ---------- People: one list, a role per app ---------- */
class People extends HTMLElement {
  constructor() { super(); this.s = { people: [], requests: [], apps: [], roles: {}, canEdit: false, filter: { name: '', apps: {} }, sort: { by: 'name', dir: 1 } }; }
  get app() { return this.getAttribute('app') || ''; }
  // React 19 sets a custom element's props as properties: app={...} lands here rather than throwing on a getter alone
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  async connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try { Object.assign(this.s, await call('GET', '/api/people')); }
    catch (e) { this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; return; }
    // this app's column first
    if (this.app && this.s.apps.includes(this.app)) this.s.apps = [this.app, ...this.s.apps.filter((a) => a !== this.app)];
    this.draw();
    this.addEventListener('input', (e) => { if (e.target.dataset.filter === 'name') { this.s.filter.name = e.target.value; this.redrawRows(false); } });
    this.addEventListener('change', (e) => this.onChange(e));
    this.addEventListener('click', (e) => this.onClick(e));
  }
  offIn(p, app) { return !!p.off?.[app]; }
  filtered() {
    const f = this.s.filter, q = f.name.trim().toLowerCase();
    let xs = this.s.people.filter((p) => !q || (p.name || '').toLowerCase().includes(q) || p.email.includes(q));
    for (const [app, v] of Object.entries(f.apps)) {
      if (!v) continue;
      xs = xs.filter((p) => (v === 'any' ? !!p.roles[app] : v === 'none' ? !p.roles[app] : v === 'off' ? this.offIn(p, app) : p.roles[app] === v));
    }
    const { by, dir } = this.s.sort;
    return xs.sort((a, b) => (by === 'seen' ? dir * ((Date.parse(b.seen_at || 0) || 0) - (Date.parse(a.seen_at || 0) || 0)) : dir * (a.name || a.email).localeCompare(b.name || b.email)));
  }
  roleCell(p, app) {
    const dis = this.s.canEdit ? '' : ' disabled';
    const off = this.offIn(p, app);
    return `<span class="cell${off ? ' cell--off' : ''}"><select class="role${p.roles[app] ? '' : ' none'}" data-email="${esc(p.email)}" data-app="${app}" aria-label="${esc(p.name || p.email)} in ${app}"${dis}>
  <option value="">·</option>${this.s.roles[app].map((r) => `<option value="${r}"${p.roles[app] === r ? ' selected' : ''}>${esc(r.replace('_', ' '))}</option>`).join('')}</select>${p.roles[app] ? `<button class="m-switch m-switch--sm" role="switch" aria-checked="${!off}" data-app-on="${esc(p.email)}|${app}" aria-label="${esc(p.name || p.email)} can open ${app}" title="${off ? `Off for ${app}: on the list, can't open it` : `On for ${app}`}"${dis}></button>` : ''}</span>`;
  }
  rows() {
    const xs = this.filtered(), dis = this.s.canEdit ? '' : ' disabled';
    if (!xs.length) return `<tr><td colspan="${this.s.apps.length + 4}"><div class="m-empty"><div class="m-empty__title">No one matches</div>Clear a filter to see everyone.</div></td></tr>`;
    return xs.map((p) => `<tr class="${p.active ? '' : 'off'}">
    <td class="who"><b>${esc(p.name || p.email)}</b><span>${esc(p.email)}</span></td>
    ${this.s.apps.map((a) => `<td data-app="${a}">${this.roleCell(p, a)}</td>`).join('')}
    <td data-label="Owner"><button class="m-switch" role="switch" aria-checked="${!!p.owner}" data-owner="${esc(p.email)}" aria-label="${esc(p.name || p.email)} is Sales Ops"${dis}></button></td>
    <td class="when" data-label="Last in" title="${p.seen_at ? esc(day(p.seen_at, { weekday: true })) : ''}">${p.seen_at ? esc(ago(p.seen_at)) : '<span class="m-tag m-tag--state">not yet</span>'}</td>
    <td data-label="On"><button class="m-switch" role="switch" aria-checked="${!!p.active}" data-active="${esc(p.email)}" aria-label="${esc(p.name || p.email)} can sign in"${dis}></button></td></tr>`).join('');
  }
  head() {
    const f = this.s.filter, s = this.s.sort;
    const arrow = (k) => (s.by === k ? icon('sort', { size: 11 }) : '');
    return `<tr>
    <th><div class="th"><button class="sortbtn" data-sort="name">Person ${arrow('name')}</button></div><input type="search" placeholder="Filter" data-filter="name" value="${esc(f.name)}" aria-label="Filter people"></th>
    ${this.s.apps.map((a) => `<th><div class="th">${mark(a, { size: 14, label: false })}${a}</div><select data-filter-app="${a}" aria-label="Filter by ${a}">
      <option value="">All</option><option value="any"${f.apps[a] === 'any' ? ' selected' : ''}>In ${a}</option><option value="none"${f.apps[a] === 'none' ? ' selected' : ''}>Not in ${a}</option><option value="off"${f.apps[a] === 'off' ? ' selected' : ''}>Off for ${a}</option>
      ${this.s.roles[a].map((r) => `<option value="${r}"${f.apps[a] === r ? ' selected' : ''}>${esc(r.replace('_', ' '))}</option>`).join('')}</select></th>`).join('')}
    <th><div class="th">Sales Ops</div><div class="thpad"></div></th>
    <th><div class="th"><button class="sortbtn" data-sort="seen">Last in ${arrow('seen')}</button></div><div class="thpad"></div></th>
    <th><div class="th">On</div><div class="thpad"></div></th></tr>`;
  }
  requestsHtml() {
    if (!this.s.canEdit || !this.s.requests.length) return '';
    const byEmail = new Map(this.s.people.map((p) => [p.email, p]));
    return `<div class="m-requests">${this.s.requests.map((r) => {
      const p = byEmail.get(r.email);
      return `<div class="m-request">${mark(r.app, { size: 20, label: false })}<span class="grow"><b>${esc(p?.name || r.email)}</b> asked for <b>${esc(r.app)}</b> <span class="when">${esc(ago(r.asked_at))}</span></span>
      <select class="m-input" style="width:auto;height:30px;padding:0 8px" data-give-role="${esc(r.email)}|${r.app}" aria-label="Role in ${r.app}">${this.s.roles[r.app].map((x, i) => `<option value="${x}"${i === this.s.roles[r.app].length - 1 ? ' selected' : ''}>${esc(x.replace('_', ' '))}</option>`).join('')}</select>
      <button class="m-btn m-btn--primary m-btn--sm" data-give="${esc(r.email)}|${r.app}">Give access</button>
      <button class="m-btn m-btn--quiet m-btn--sm" data-decline="${esc(r.email)}|${r.app}">Decline</button></div>`;
    }).join('')}</div>`;
  }
  draw() {
    const on = this.s.people.filter((p) => p.active).length;
    this.innerHTML = `<div class="m-set__head"><h2 class="m-set__title">people</h2><span class="m-count">${on}</span><span class="grow"></span>
      ${this.s.canEdit ? `<button class="m-btn m-btn--primary m-btn--sm" data-add>${icon('plus', { size: 14 })}Add person</button>` : ''}</div>
    ${this.s.canEdit ? '<p class="m-set__lede">Everyone on the list and their role in each app. Switch an app off to keep someone’s role there without letting them in.</p>'
      : `<p class="m-set__ro">${umb()}Set by Sales Ops. You can see these, not change them.</p>`}
    ${this.requestsHtml()}
    <div class="m-set__scroll"><table class="m-grid"><thead>${this.head()}</thead><tbody>${this.rows()}</tbody></table></div>
    ${this.s.canEdit ? this.dialogHtml() : ''}`;
  }
  redrawRows(head = true) { this.querySelector('tbody').innerHTML = this.rows(); if (head) this.querySelector('thead').innerHTML = this.head(); }
  dialogHtml() {
    return `<dialog class="m-dialog"><form method="dialog" novalidate>
    <h2>Add person</h2>
    <div class="m-field"><label class="m-label" for="mp-email">Email</label><input class="m-input" id="mp-email" type="email" required autocomplete="off"><div class="m-error" data-err hidden></div></div>
    <div class="m-field"><label class="m-label" for="mp-name">Name</label><input class="m-input" id="mp-name" autocomplete="off"></div>
    <div class="m-dialog__roles">${this.s.apps.map((a) => `<div class="m-field"><label class="m-label" for="mp-${a}">${a}</label><select class="m-input" id="mp-${a}"><option value="">No access</option>${this.s.roles[a].map((r) => `<option value="${r}">${esc(r.replace('_', ' '))}</option>`).join('')}</select></div>`).join('')}</div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="mp-owner"> Sales Ops (can change shared settings)</label>
    <div class="m-dialog__actions"><button class="m-btn m-btn--secondary m-btn--sm" value="cancel" formnovalidate>Cancel</button><button class="m-btn m-btn--primary m-btn--sm" data-save value="save">Add</button></div>
  </form></dialog>`;
  }
  async save(email, change, { undoTo, say } = {}) {
    const before = this.s.people.find((p) => p.email === email);
    try {
      const { person } = await call('PUT', '/api/people', { email, ...change });
      this.s.people = this.s.people.map((p) => (p.email === email ? person : p));
      this.redrawRows();
      if (say) note(say, { tone: 'ok', undo: undoTo ? () => this.save(email, undoTo(before), {}) : undefined });
    } catch (e) { note(e.message, { tone: 'bad' }); this.redrawRows(); }
  }
  onChange(e) {
    const t = e.target;
    if (t.dataset.filterApp) { this.s.filter.apps[t.dataset.filterApp] = t.value; this.redrawRows(false); return; }
    if (t.classList.contains('role') && this.s.canEdit) {
      const p = this.s.people.find((x) => x.email === t.dataset.email), app = t.dataset.app;
      const roles = { ...p.roles, [app]: t.value || undefined };
      if (!t.value) delete roles[app];
      this.save(p.email, { roles }, { say: t.value ? `${p.name || p.email} is ${t.value.replace('_', ' ')} in ${app}.` : `${p.name || p.email} is out of ${app}.`, undoTo: (b) => ({ roles: b.roles }) });
    }
  }
  async onClick(e) {
    const t = e.target.closest('button');
    if (!t || !this.contains(t)) return;
    const S = this.s, find = (email) => S.people.find((x) => x.email === email);
    if (t.dataset.sort) { S.sort = { by: t.dataset.sort, dir: S.sort.by === t.dataset.sort ? -S.sort.dir : 1 }; this.redrawRows(); return; }
    if (!S.canEdit) return;
    if (t.dataset.owner) { const p = find(t.dataset.owner); this.save(p.email, { owner: !p.owner }, { say: `${p.name || p.email} ${p.owner ? 'is no longer Sales Ops' : 'is Sales Ops'}.`, undoTo: (b) => ({ owner: b.owner }) }); return; }
    if (t.dataset.appOn) {
      const [email, app] = t.dataset.appOn.split('|'), p = find(email);
      const off = { ...(p.off || {}), [app]: !this.offIn(p, app) };
      this.save(p.email, { off }, { say: `${p.name || p.email} is ${off[app] ? 'off' : 'on'} for ${app}.`, undoTo: (b) => ({ off: b.off || {} }) });
      return;
    }
    if (t.dataset.active) { const p = find(t.dataset.active); this.save(p.email, { active: !p.active }, { say: `${p.name || p.email} ${p.active ? 'is switched off' : 'can sign in again'}.`, undoTo: (b) => ({ active: b.active }) }); return; }
    if (t.dataset.give) {
      const [email, app] = t.dataset.give.split('|');
      const role = this.querySelector(`[data-give-role="${CSS.escape(t.dataset.give)}"]`).value, p = find(email);
      await this.save(email, { roles: { ...(p?.roles || {}), [app]: role } }, { say: `${p?.name || email} is ${role.replace('_', ' ')} in ${app}.` });
      S.requests = S.requests.filter((r) => !(r.email === email && r.app === app));
      this.draw();
      return;
    }
    if (t.dataset.decline) {
      const [email, app] = t.dataset.decline.split('|');
      try { await call('POST', '/api/requests', { email, app }); S.requests = S.requests.filter((r) => !(r.email === email && r.app === app)); this.draw(); note('Declined.', { tone: 'navy' }); } catch (err) { note(err.message, { tone: 'bad' }); }
      return;
    }
    if (t.hasAttribute('data-add')) { this.querySelector('dialog').showModal(); this.querySelector('#mp-email').focus(); return; }
    if (t.hasAttribute('data-save')) {
      e.preventDefault();
      const email = this.querySelector('#mp-email').value.trim(), err = this.querySelector('[data-err]');
      const roles = Object.fromEntries(S.apps.map((a) => [a, this.querySelector(`#mp-${a}`).value]).filter(([, r]) => r));
      try {
        const { person } = await call('POST', '/api/people', { email, name: this.querySelector('#mp-name').value, owner: this.querySelector('#mp-owner').checked, roles });
        S.people.push(person);
        this.querySelector('dialog').close();
        this.draw();
        note(`${person.name || person.email} added.`, { tone: 'ok' });
      } catch (x) { err.textContent = x.message; err.hidden = false; this.querySelector('#mp-email').setAttribute('aria-invalid', 'true'); }
    }
  }
}

/* ---------- Activity > Changes: the one log ---------- */
class Changes extends HTMLElement {
  get app() { return this.getAttribute('app') || ''; }
  // React 19 sets a custom element's props as properties: app={...} lands here rather than throwing on a getter alone
  set app(v) { if (v != null && v !== this.getAttribute('app')) this.setAttribute('app', String(v)); }
  async connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.f = { who: '', what: '', app: '' };
    this.innerHTML = '<div class="m-skeleton" style="height:18px;width:40%"></div>';
    try {
      // an owner sees every app's changes; anyone else, this app's (umbrella says which)
      let r;
      try { r = await call('GET', '/api/activity?limit=500'); this.all = true; }
      catch (e) { if (e.status !== 403 || !this.app) throw e; r = await call('GET', `/api/activity?app=${encodeURIComponent(this.app)}&limit=500`); this.all = false; }
      this.items = r.items || [];
    } catch (e) { this.innerHTML = `<div class="m-band" role="alert">${esc(e.message)}</div>`; return; }
    if (this.all && this.app) this.f.app = this.app;
    this.draw();
    this.addEventListener('input', (e) => { const k = e.target.dataset.f; if (k) { this.f[k] = e.target.value; this.querySelector('tbody').innerHTML = this.rows(); } });
    this.addEventListener('change', (e) => { const k = e.target.dataset.f; if (k) { this.f[k] = e.target.value; this.querySelector('tbody').innerHTML = this.rows(); } });
  }
  rows() {
    const f = this.f, w = f.who.toLowerCase(), q = f.what.toLowerCase();
    const xs = this.items.filter((i) => (!f.app || i.app === f.app) && (!w || String(i.by).toLowerCase().includes(w)) && (!q || `${i.what} ${i.target || ''}`.toLowerCase().includes(q)));
    if (!xs.length) return `<tr><td colspan="4"><div class="m-empty"><div class="m-empty__title">Nothing yet</div>Changes show here as they're made.</div></td></tr>`;
    return xs.map((i) => `<tr><td class="when" title="${esc(day(i.at, { weekday: true }))}">${esc(ago(i.at))}</td><td>${esc(i.by)}</td><td><span class="m-set__app">${mark(i.app, { size: 14, label: false })}${esc(i.app)}</span></td>
      <td>${esc(i.what)} ${i.target ? (i.href ? `<a href="${esc(i.href)}"><b>${esc(i.target)}</b></a>` : `<b>${esc(i.target)}</b>`) : ''}${diff(i)}</td></tr>`).join('');
  }
  draw() {
    const apps = [...new Set(this.items.map((i) => i.app))].sort();
    const appHead = this.all ? `<select data-f="app" aria-label="Filter by app"><option value="">Every app</option>${apps.map((a) => `<option value="${esc(a)}"${a === this.f.app ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>` : '<div class="thpad"></div>';
    this.innerHTML = `<div class="m-set__head"><h2 class="m-set__title">changes</h2></div>
    <p class="m-set__lede">${this.all ? 'Every change in every app, newest first.' : `Every change in ${esc(this.app)}, newest first.`}</p>
    <div class="m-set__scroll"><table class="m-grid"><thead><tr><th><div class="th">When</div><div class="thpad"></div></th><th><div class="th">Who</div><input type="search" placeholder="Filter" data-f="who" aria-label="Filter by who"></th>
      <th><div class="th">App</div>${appHead}</th><th><div class="th">What</div><input type="search" placeholder="Filter" data-f="what" aria-label="Filter by what"></th></tr></thead><tbody>${this.rows()}</tbody></table></div>`;
  }
}
// what a change to the people list changed: roles, switched on or off, Sales Ops
function diff(i) {
  const rolesOf = (x) => (!x?.roles ? {} : Array.isArray(x.roles) ? Object.fromEntries(x.roles.map((r) => [r.app, r.role])) : x.roles);
  const b = rolesOf(i.before), a = rolesOf(i.after), parts = [];
  for (const app of new Set([...Object.keys(b), ...Object.keys(a)])) if (b[app] !== a[app]) parts.push(`${app}: ${b[app] || '·'} → ${a[app] || '·'}`);
  if (i.before && i.after) {
    if (!!i.before.active !== !!i.after.active) parts.push(i.after.active ? 'switched on' : 'switched off');
    if (!!i.before.owner !== !!i.after.owner) parts.push(i.after.owner ? 'made Sales Ops' : 'no longer Sales Ops');
  }
  return parts.length ? `<div class="when">${esc(parts.join(' · '))}</div>` : '';
}

if (!customElements.get('mammoth-settings-nav')) customElements.define('mammoth-settings-nav', SettingsNav);
if (!customElements.get('mammoth-people')) customElements.define('mammoth-people', People);
if (!customElements.get('mammoth-changes')) customElements.define('mammoth-changes', Changes);
window.mammoth = Object.assign(window.mammoth || {}, { SETTINGS_GROUPS: GROUPS, SHARED_PAGES });
