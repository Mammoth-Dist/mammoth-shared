import test from 'node:test';
import assert from 'node:assert/strict';
import { normalMode, addressList, notAddresses, dayList, dayKeyOf, sendsOn, daysSaid, emailDays, timeOf, timeSaid, resolveDelivery, modeProblems, cleanEmailChange, getsEmail, emailSaid } from '../src/mail.js';
import { answerEmail, answerSettings } from '../src/umbrella-server.js';
import { appKey } from '../src/session.js';

test('three modes: pilot reads as redirect, anything unknown sends nothing', () => {
  assert.equal(normalMode('live'), 'live');
  assert.equal(normalMode('"pilot"'), 'redirect');
  assert.equal(normalMode('dry_run'), 'dry_run');
  assert.equal(normalMode('loud'), 'dry_run');
  assert.equal(normalMode(undefined), 'dry_run');
});
test('redirect addresses: typed or listed, cleaned, once each', () => {
  assert.deepEqual(addressList('Jared.Keim@mammoth.org, sandip@mammoth.org; jared.keim@mammoth.org\nnot-one'), ['jared.keim@mammoth.org', 'sandip@mammoth.org']);
  assert.deepEqual(addressList(['a@b.co', '']), ['a@b.co']);
  assert.deepEqual(notAddresses('a@b.co, nope'), ['nope']);
});
test('days: read in any spelling, kept in week order, said in words', () => {
  assert.deepEqual(dayList('Friday, mon, Mon, Off'), ['mon', 'fri']);
  assert.equal(dayKeyOf('2026-12-07'), 'mon');
  assert.ok(sendsOn(['mon'], '2026-12-07'));
  assert.ok(!sendsOn(['mon'], '2026-12-08'));
  assert.equal(daysSaid(['mon', 'tue', 'wed', 'thu', 'fri']), 'Weekdays');
  assert.equal(daysSaid(['mon']), 'Mondays');
  assert.equal(daysSaid(['mon', 'wed', 'fri']), 'Mon, Wed and Fri');
  assert.equal(daysSaid([]), 'Never');
  assert.deepEqual(emailDays('{"weekly":["thu"]}', 'weekly', 'Monday'), ['thu']);
  assert.deepEqual(emailDays('{}', 'weekly', 'Monday'), ['mon']);
  assert.deepEqual(emailDays('{"weekly":[]}', 'weekly', 'Monday'), []);
});
test('a time of day, typed loosely', () => {
  assert.equal(timeOf('7:00 AM'), '07:00');
  assert.equal(timeOf('7am'), '07:00');
  assert.equal(timeOf('19:30'), '19:30');
  assert.equal(timeOf('13pm'), null);
  assert.equal(timeSaid('07:00'), '7:00 AM');
  assert.equal(timeSaid('19:05'), '7:05 PM');
});
test('what happens to a message in each mode', () => {
  const msg = { to: 'rep@mammoth.org', toName: 'Tyler Nelson', subject: 'Your week' };
  assert.deepEqual(resolveDelivery(msg, { mode: 'live' }), { action: 'send', to: ['rep@mammoth.org'], subject: 'Your week' });
  assert.deepEqual(resolveDelivery(msg, { mode: 'redirect', redirect: 'a@mammoth.org, b@mammoth.org' }),
    { action: 'send', to: ['a@mammoth.org', 'b@mammoth.org'], subject: '[For Tyler Nelson <rep@mammoth.org>] Your week' });
  assert.equal(resolveDelivery(msg, { mode: 'redirect', redirect: [] }).action, 'fail');
  assert.equal(resolveDelivery(msg, { mode: 'pilot', redirect: ['a@mammoth.org'] }).action, 'send');
  assert.equal(resolveDelivery(msg, { mode: 'dry_run' }).action, 'suppress');
  assert.equal(modeProblems({ mode: 'redirect', redirect: '' }).length, 1);
});
test('a change from the Email page is checked before it is written', () => {
  assert.deepEqual(cleanEmailChange({ mode: 'redirect', redirect: 'a@b.co' }), { mode: 'redirect', redirect: ['a@b.co'] });
  assert.throws(() => cleanEmailChange({ mode: 'pilot' }), /Live, Redirect or Dry run/);
  assert.throws(() => cleanEmailChange({ redirect: 'a@b.co, nope' }), /nope is not an email address/);
  assert.throws(() => cleanEmailChange({ mode: 'redirect', redirect: '' }), /at least one address/);
  assert.deepEqual(cleanEmailChange({ emails: { weekly: { days: 'Monday, Thu', on: 1 } } }, ['weekly']), { emails: { weekly: { on: true, days: ['mon', 'thu'] } } });
  assert.throws(() => cleanEmailChange({ emails: { nope: { on: true } } }, ['weekly']), /not one of this app/);
});
test('an app answers umbrella about its email: umbrella’s key, then one of its admins', async () => {
  const secret = 'x'.repeat(40);
  let state = { mode: 'live', redirect: [], problems: [], emails: [{ key: 'weekly', label: 'Weekly', scheduled: true, days: ['mon'], on: true, to: 'reps' }] };
  const o = (h, method = 'GET', body = null) => answerEmail({
    method, body, secret, app: 'core', header: (n) => h[n] ?? null,
    admin: async (e) => e === 'jared.keim@mammoth.org',
    read: async () => state,
    write: async (c) => { state = { ...state, ...(c.mode ? { mode: c.mode } : {}), ...(c.redirect ? { redirect: c.redirect } : {}) }; },
  });
  assert.equal((await o({})).status, 401);
  assert.equal((await o({ 'x-umbrella-key': appKey(secret, 'ecomm'), 'x-umbrella-person': 'jared.keim@mammoth.org' })).status, 401);
  const key = appKey(secret, 'core');
  assert.equal((await o({ 'x-umbrella-key': key, 'x-umbrella-person': 'rep@mammoth.org' })).status, 403);
  assert.equal((await o({ 'x-umbrella-key': key, 'x-umbrella-person': 'Jared.Keim@mammoth.org' })).status, 200);
  const r = await o({ 'x-umbrella-key': key, 'x-umbrella-person': 'jared.keim@mammoth.org' }, 'PUT', { mode: 'redirect', redirect: 'a@mammoth.org' });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.mode, r.body.redirect], ['redirect', ['a@mammoth.org']]);
  const bad = await o({ 'x-umbrella-key': key, 'x-umbrella-person': 'jared.keim@mammoth.org' }, 'PUT', { emails: { goals: { on: false } } });
  assert.equal(bad.status, 422);
});

test('nobody hears from an app until invited, unless switched on by hand', () => {
  assert.equal(getsEmail({ invitedAt: null }), false);
  assert.equal(getsEmail({ invitedAt: '2026-12-02' }), true);
  assert.equal(getsEmail({ invitedAt: null, emailOn: true }), true);
  assert.equal(getsEmail({ invitedAt: '2026-12-02', emailOn: false }), false);
  assert.equal(emailSaid({ invitedAt: null }), 'Not invited yet: emails off');
  assert.equal(emailSaid({ invitedAt: null, emailOn: true }), 'On by hand (not invited)');
  assert.deepEqual(cleanEmailChange({ people: { 'Tyler@Mammoth.org': true, 'b@mammoth.org': null } }), { people: { 'tyler@mammoth.org': true, 'b@mammoth.org': null } });
  assert.throws(() => cleanEmailChange({ people: { nope: true } }), /not an email address/);
});

test('an app answers umbrella about its Settings pages: its key, one of its people, then their role decides', async () => {
  const secret = 'x'.repeat(40);
  const people = { 'ana@mammoth.org': { email: 'ana@mammoth.org', role: 'admin' }, 'vic@mammoth.org': { email: 'vic@mammoth.org', role: 'viewer' } };
  let rows = [{ id: 'a', name: 'One' }];
  const o = (h, method = 'GET', body = null) => answerSettings({
    method, body, secret, app: 'leads', header: (n) => h[n] ?? null,
    person: async (e) => people[e] ?? null,
    pages: async (who) => [{ key: 'reps', label: 'Reps', kind: 'list', canEdit: who.role === 'admin' }, { key: 'loss', label: 'Loss', kind: 'list', canEdit: true, deletable: false },
      { key: 'sync', label: 'Sync', kind: 'link', canEdit: false, href: 'https://leads.woolyai.org/admin/sync' }],
    read: async () => ({ rows }),
    save: async (_p, row) => { rows = [...rows, row]; return { ok: true, what: 'Reps: added', target: row.name }; },
    remove: async (_p, id) => { rows = rows.filter((r) => r.id !== id); return { ok: true, what: 'Reps: removed', target: '' }; },
  });
  const key = appKey(secret, 'leads'), as = (e) => ({ 'x-umbrella-key': key, 'x-umbrella-person': e });
  assert.equal((await o({})).status, 401);
  assert.equal((await o({ 'x-umbrella-key': appKey(secret, 'core'), 'x-umbrella-person': 'ana@mammoth.org' })).status, 401);
  assert.equal((await o(as('stranger@mammoth.org'))).status, 403);
  assert.deepEqual((await o(as('Ana@Mammoth.org'))).body.pages.map((p) => p.key), ['reps', 'loss', 'sync']);
  assert.deepEqual((await o(as('vic@mammoth.org'), 'POST', { op: 'read', page: 'reps' })).body.rows, [{ id: 'a', name: 'One' }]);
  assert.equal((await o(as('vic@mammoth.org'), 'POST', { op: 'save', page: 'reps', row: { name: 'Two' } })).status, 403);   // a viewer sees, can't change
  assert.equal((await o(as('ana@mammoth.org'), 'POST', { op: 'read', page: 'sync' })).status, 404);                       // a link is the app's own
  assert.equal((await o(as('ana@mammoth.org'), 'POST', { op: 'read', page: 'nope' })).status, 404);
  const saved = await o(as('ana@mammoth.org'), 'POST', { op: 'save', page: 'reps', row: { name: 'Two' } });
  assert.deepEqual([saved.status, saved.body.what], [200, 'Reps: added']);
  assert.equal((await o(as('ana@mammoth.org'), 'POST', { op: 'delete', page: 'loss', id: 'a' })).status, 403);            // not removable
  assert.equal((await o(as('ana@mammoth.org'), 'POST', { op: 'delete', page: 'reps', id: 'a' })).status, 200);
  assert.deepEqual(rows, [{ name: 'Two' }]);
  assert.equal((await o(as('ana@mammoth.org'), 'PUT', {})).status, 405);
  const refused = await answerSettings({ method: 'POST', body: { op: 'save', page: 'reps', row: {} }, secret, app: 'leads', header: (n) => as('ana@mammoth.org')[n] ?? null,
    person: async () => people['ana@mammoth.org'], pages: async () => [{ key: 'reps', kind: 'list', canEdit: true }], read: async () => ({}),
    save: async () => { throw Object.assign(new Error('Name is needed.'), { status: 422 }); }, remove: async () => ({}) });
  assert.deepEqual([refused.status, refused.body.error], [422, 'Name is needed.']);
});

test('a Settings page’s buttons: only the ones it describes, only when its role can, the app does the rest', async () => {
  const secret = 'x'.repeat(40), key = appKey(secret, 'leads');
  const ran = [];
  const o = (body, role = 'admin') => answerSettings({
    method: 'POST', body, secret, app: 'leads', header: (n) => ({ 'x-umbrella-key': key, 'x-umbrella-person': 'ana@mammoth.org' })[n] ?? null,
    person: async (email) => ({ email, role }),
    pages: async (who) => [{ key: 'sync', label: 'Sync', kind: 'board', canEdit: true, actions: [{ key: 'run', label: 'Run', enabled: who.role === 'admin' }],
      blocks: [{ key: 'cleanup', columns: [], rowActions: [{ key: 'promote', label: 'Promote' }] }] }],
    read: async () => ({ blocks: {} }), save: async () => ({}), remove: async () => ({}),
    act: async (page, a, b) => { ran.push([page.key, a.key, b.id, b.values, b.state]); return { say: 'Started.', more: !b.state, state: { part: 2 } }; },
  });
  assert.deepEqual((await o({ op: 'act', page: 'sync', action: 'run', values: { asOf: '2026-12-08' } })).body, { say: 'Started.', more: true, state: { part: 2 } });
  assert.equal((await o({ op: 'act', page: 'sync', action: 'run', state: { part: 2 } })).body.more, false);
  assert.equal((await o({ op: 'act', page: 'sync', action: 'promote', id: 'k1' })).status, 200);       // a row's button
  assert.equal((await o({ op: 'act', page: 'sync', action: 'nope' })).status, 404);
  assert.equal((await o({ op: 'act', page: 'sync', action: 'run' }, 'sales_ops')).status, 403);
  assert.deepEqual(ran.map((r) => r.slice(1, 3)), [['run', null], ['run', null], ['promote', 'k1']]);
  assert.deepEqual(ran[0][3], { asOf: '2026-12-08' });
});

test('an Email part described as a matrix folds into the table: a column an email, a row a person', async () => {
  const { foldsIntoEmail, matrixEmails } = await import('../src/mail.js');
  const page = { key: 'email', share: 'email', blocks: [{ key: 'notify', type: 'matrix', cellAction: 'notify',
    columns: [{ key: 'cycle', label: 'Cycle summary', when: 'Each month’s cycle', to: 'everyone in build' }, { key: 'ingest', label: 'Ingestion failures', to: 'admins' }] }] };
  assert.equal(foldsIntoEmail(page), true);
  assert.equal(foldsIntoEmail({ share: 'email', kind: 'list', columns: [] }), false);
  assert.equal(foldsIntoEmail({ ...page, share: 'outbox' }), false);
  const rows = matrixEmails(page, { notify: [
    { id: 'a', label: 'Ada Admin', sub: 'Admin', email: 'ada@mammoth.org', cells: { cycle: { on: true }, ingest: { on: false } } },
    { id: 'b', label: 'Bo Builder', sub: 'Builder', email: 'bo@mammoth.org', cells: { cycle: { on: true }, ingest: { on: false, off: true, title: 'Not for a Builder' } } },
  ] });
  assert.deepEqual(rows.map((r) => [r.key, r.canSwitch, r.action, r.column]), [['notify:cycle', false, 'notify', 'cycle'], ['notify:ingest', false, 'notify', 'ingest']]);
  assert.deepEqual(rows[1].who.map((p) => [p.name, p.gets, p.can, p.role]), [['Ada Admin', false, true, 'Admin'], ['Bo Builder', false, false, 'Builder']]);
  assert.equal(rows[0].when, 'Each month’s cycle');
});

test('cleanEmailChange: a person switched for one email (perEmail rows, Dec 15), the app-wide switch as before', () => {
  assert.deepEqual(cleanEmailChange({ emails: { weekly: { people: { 'A@B.co': true, 'c@d.co': false, 'e@f.co': null } } } }, ['weekly']),
    { emails: { weekly: { people: { 'a@b.co': true, 'c@d.co': false, 'e@f.co': null } } } });
  assert.deepEqual(cleanEmailChange({ emails: { weekly: { on: true } }, people: { 'a@b.co': 0 } }), { emails: { weekly: { on: true } }, people: { 'a@b.co': false } });
  assert.throws(() => cleanEmailChange({ emails: { weekly: { people: { nope: true } } } }), /nope is not an email address/);
  assert.throws(() => cleanEmailChange({ emails: { weekly: { people: ['a@b.co'] } } }), /could not be read/);
  assert.throws(() => cleanEmailChange({ emails: { other: { people: { 'a@b.co': true } } } }, ['weekly']), /not one of this app/);
});

test('Email page: a perEmail row\'s person switch sends emails[key].people; any other row, people (Dec 15)', async () => {
  const { readFileSync } = await import('node:fs');
  const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.match(js, /if \(r\.perEmail\) this\.change\(r\.app, \{ emails: \{ \[r\.key\]: \{ people: \{ \[t\.dataset\.person\]: on \} \} \} \}/);
  assert.match(js, /else this\.change\(r\.app, \{ people: \{ \[t\.dataset\.person\]: on \} \}/);
  assert.match(js, /aria-label="\$\{esc\(r\.perEmail \? `\$\{p\.name \|\| p\.email\} gets \$\{r\.label\}`/);
});
