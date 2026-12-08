import test from 'node:test';
import assert from 'node:assert/strict';
import { normalMode, addressList, notAddresses, dayList, dayKeyOf, sendsOn, daysSaid, emailDays, timeOf, timeSaid, resolveDelivery, modeProblems, cleanEmailChange, getsEmail, emailSaid } from '../src/mail.js';
import { answerEmail } from '../src/umbrella-server.js';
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
