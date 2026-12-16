import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  relayProvider, displayName, logProvider, inboxProvider, refusingProvider, emailProviderFromEnv, appEnvFor, effectiveMode,
  hears, hearsSaid, deliverMessage, hmacKey, hmacHex, ascii, RELAY_URL, SECRET_MIN,
} from '../src/mailer.js';

const URL_OK = 'https://script.google.com/macros/s/AKfycbxAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/exec';
const SECRET = 's'.repeat(40);
const msg = (o = {}) => ({ from: 'Mammoth core <core@mammoth.org>', to: ['a@mammoth.org'], cc: [], subject: 'Hi é', html: '<p>é</p>', text: 'é', ...o });
const answering = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });

test('displayName: the name in "Name <address>", nothing for a bare address', () => {
  assert.equal(displayName('Mammoth core <core@mammoth.org>'), 'Mammoth core');
  assert.equal(displayName('"Mammoth Sales Ops" <leads@mammoth.org>'), 'Mammoth Sales Ops');
  assert.equal(displayName('core@mammoth.org'), '');
  assert.equal(displayName('Mammoth core'), 'Mammoth core');
});

test('relayProvider: refuses a bad address or a short secret at once', () => {
  assert.throws(() => relayProvider({ url: 'https://example.com/exec', secret: SECRET }), /not an Apps Script web app/);
  assert.throws(() => relayProvider({ url: URL_OK, secret: 'short' }), new RegExp(`shorter than ${SECRET_MIN}`));
  assert.ok(RELAY_URL.test(URL_OK));
});

test('relayProvider: posts { payload, sig } signed with the secret, non-ASCII escaped, and answers the relay\'s id', async () => {
  let seen;
  const fetch = async (url, init) => { seen = { url, init }; return answering(200, { ok: true, id: 'm1' })(); };
  const p = relayProvider({ url: URL_OK, secret: SECRET, fetch, now: () => new Date(1_000), replyTo: 'r@mammoth.org' });
  assert.equal(p.name, 'gmail_relay');
  assert.deepEqual(await p.send(msg()), { id: 'm1' });
  assert.equal(seen.url, URL_OK);
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.redirect, 'follow');
  assert.match(seen.init.body, /^[\x00-\x7f]*$/);   // ASCII only
  const { payload, sig } = JSON.parse(seen.init.body);
  assert.equal(sig, createHmac('sha256', SECRET).update(payload).digest('hex'));
  const sent = JSON.parse(payload);
  assert.deepEqual(Object.keys(sent), ['to', 'cc', 'subject', 'html', 'text', 'name', 'reply_to', 'ts', 'nonce']);
  assert.equal(sent.name, 'Mammoth core');
  assert.equal(sent.reply_to, 'r@mammoth.org');
  assert.equal(sent.ts, 1_000);
  assert.equal(sent.subject, 'Hi é');
});

test('relayProvider: fromName beats the message\'s own name; an answer with no id gets one', async () => {
  let body;
  const fetch = async (u, i) => { body = JSON.parse(JSON.parse(i.body).payload); return answering(200, { ok: true })(); };
  const p = relayProvider({ url: URL_OK, secret: SECRET, fetch, fromName: 'Mammoth Sales Ops' });
  const r = await p.send(msg());
  assert.equal(body.name, 'Mammoth Sales Ops');
  assert.equal(body.reply_to, null);
  assert.match(r.id, /^relay-/);
});

test('relayProvider: errors are in the relay\'s words, and never show the secret', async () => {
  const send = (fetch) => relayProvider({ url: URL_OK, secret: SECRET, fetch }).send(msg());
  await assert.rejects(send(answering(200, { ok: false, error: `bad ${SECRET} thing` })), (e) => /^The Gmail relay did not send it: bad \[secret\] thing$/.test(e.message));
  await assert.rejects(send(answering(404, '<!DOCTYPE html><html></html>')), /no web app at that address \(404\)/);
  await assert.rejects(send(answering(200, '<html>Sign in</html>')), /answered with a web page, not its answer: .*Anyone/);
  await assert.rejects(send(answering(500, 'boom')), /The Gmail relay answered 500: boom$/);
  await assert.rejects(send(async () => { throw new Error(`down ${SECRET}`); }), /could not be reached: down \[secret\]/);
  await assert.rejects(send(async () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); }), /did not answer within 10 seconds/);
});

test('logProvider and inboxProvider keep or log, never send', async () => {
  const lines = [];
  const l = logProvider((s) => lines.push(s));
  const r = await l.send({ to: ['a@b.co'], cc: [], subject: 'S' });
  assert.match(r.id, /^log-/);
  assert.equal(lines[0], '[email] to=a@b.co cc= subject=S');
  const box = inboxProvider();
  assert.deepEqual(await box.send(msg()), { id: 'inbox-1' });
  assert.deepEqual(await box.send(msg()), { id: 'inbox-2' });
  assert.equal(box.messages.length, 2);
});

test('refusingProvider says why on every send', async () => {
  const p = refusingProvider('nope');
  assert.equal(p.name, 'none');
  assert.equal(p.detail, 'nope');
  await assert.rejects(p.send(msg()), /nope/);
});

test('emailProviderFromEnv: relay when both are set and well formed, a refusal saying what is wrong, the log outside production', () => {
  const ok = emailProviderFromEnv({ MAIL_RELAY_URL: URL_OK, MAIL_RELAY_SECRET: SECRET, EMAIL_REPLY_TO: 'r@mammoth.org' }, 'production');
  assert.equal(ok.name, 'gmail_relay');
  assert.equal(emailProviderFromEnv({ MAIL_RELAY_URL: URL_OK, MAIL_RELAY_SECRET: SECRET }, 'preview').name, 'gmail_relay');
  const bad = (env, app = 'production') => emailProviderFromEnv(env, app);
  assert.match(bad({ MAIL_RELAY_URL: 'https://x.test/exec', MAIL_RELAY_SECRET: SECRET }).detail, /MAIL_RELAY_URL is not an Apps Script/);
  assert.match(bad({ MAIL_RELAY_URL: URL_OK, MAIL_RELAY_SECRET: 'short' }).detail, /shorter than 32/);
  assert.match(bad({ MAIL_RELAY_URL: URL_OK, MAIL_RELAY_SECRET: SECRET, EMAIL_REPLY_TO: 'a, b' }).detail, /EMAIL_REPLY_TO is not one email address/);
  assert.match(bad({}).detail, /both are missing/);
  assert.match(bad({ MAIL_RELAY_URL: URL_OK }).detail, /MAIL_RELAY_SECRET is missing/);
  assert.match(bad({ MAIL_RELAY_SECRET: SECRET }).detail, /MAIL_RELAY_URL is missing/);
  assert.equal(bad({}, 'development').name, 'log');
  assert.equal(bad({ MAIL_RELAY_URL: '  ' }, 'preview').name, 'log');
});

test('appEnvFor and effectiveMode: only production and the demo follow the setting', () => {
  assert.equal(appEnvFor('production'), 'production');
  assert.equal(appEnvFor('deploy-preview'), 'preview');
  assert.equal(appEnvFor('branch-deploy'), 'preview');
  assert.equal(appEnvFor(undefined), 'development');
  assert.equal(effectiveMode('production', 'live'), 'live');
  assert.equal(effectiveMode('production', 'pilot'), 'redirect');
  assert.equal(effectiveMode('production', 'weird'), 'dry_run');
  assert.equal(effectiveMode('demo', 'dry_run'), 'dry_run');
  assert.equal(effectiveMode('preview', 'live'), 'redirect');
  assert.equal(effectiveMode('development', 'live'), 'redirect');
});

test('hears: an email\'s own switch, else the person\'s for the app, else the invite', () => {
  const sw = { person: new Map([['off', false], ['on', true]]), email: new Map([['a|goals', true], ['b|goals', false]]) };
  const invited = (id) => ({ id, invited_at: '2026-12-01' });
  const not = (id) => ({ id, invited_at: null });
  assert.equal(hears(sw, invited('x'), 'goals'), true);
  assert.equal(hears(sw, not('x'), 'goals'), false);
  assert.equal(hears(sw, invited('off'), 'goals'), false);
  assert.equal(hears(sw, not('on'), 'goals'), true);
  assert.equal(hears(sw, not('a'), 'goals'), true);       // the email's own switch wins over no invite
  assert.equal(hears(sw, invited('b'), 'goals'), false);  // ... and over the invite
  assert.equal(hears(sw, invited('b'), 'budget'), true);  // other emails follow the invite
  // no key: any at all
  assert.equal(hears(sw, not('a'), undefined, ['goals', 'budget']), true);
  assert.equal(hears(sw, not('x'), undefined, ['goals', 'budget']), false);
  assert.equal(hears(sw, { id: 'z', invitedAt: 'yes' }), true);
  assert.equal(hears(undefined, invited('x'), 'goals'), true);
});

test('hearsSaid: says which switch decided', () => {
  const sw = { person: new Map([['off', false]]), email: new Map([['a|goals', true], ['b|goals', false]]) };
  assert.equal(hearsSaid(sw, { id: 'a', invited_at: null }, 'goals'), 'On for this email');
  assert.equal(hearsSaid(sw, { id: 'b', invited_at: 'x' }, 'goals'), 'Off for this email');
  assert.equal(hearsSaid(sw, { id: 'off', invited_at: 'x' }, 'goals'), 'Off by hand');
  assert.equal(hearsSaid(sw, { id: 'q', invited_at: 'x' }, 'goals'), 'Invited');
  assert.equal(hearsSaid(sw, { id: 'q', invited_at: null }, 'goals'), 'Not invited yet: emails off');
});

const row = (o = {}) => ({ from: 'Mammoth core', to: 'rep@mammoth.org', toName: 'Rep Name', subject: 'Goals', html: '<p/>', text: 't', mode: 'live', redirect: [], ...o });

test('deliverMessage live: goes to its own address', async () => {
  const box = inboxProvider();
  const r = await deliverMessage(row({ provider: box }));
  assert.deepEqual(r, { status: 'sent', mode: 'live', subject: 'Goals', deliveredTo: 'rep@mammoth.org', providerId: 'inbox-1', error: null, attempts: 1 });
  assert.deepEqual(box.messages[0].to, ['rep@mammoth.org']);
  assert.equal(box.messages[0].from, 'Mammoth core');
});

test('deliverMessage redirect: to the redirect addresses, the subject naming who it was for; none is a failure', async () => {
  const box = inboxProvider();
  const r = await deliverMessage(row({ provider: box, mode: 'redirect', redirect: 'jared@mammoth.org, s@mammoth.org' }));
  assert.equal(r.status, 'sent');
  assert.equal(r.deliveredTo, 'jared@mammoth.org, s@mammoth.org');
  assert.equal(r.subject, '[For Rep Name <rep@mammoth.org>] Goals');
  assert.deepEqual(box.messages[0].to, ['jared@mammoth.org', 's@mammoth.org']);
  const none = await deliverMessage(row({ provider: box, mode: 'redirect', redirect: [] }));
  assert.equal(none.status, 'failed');
  assert.match(none.error, /Redirect needs at least one address/);
  assert.equal(box.messages.length, 1);
});

test('deliverMessage dry run and a switch: recorded, sent to no one', async () => {
  const box = inboxProvider();
  const dry = await deliverMessage(row({ provider: box, mode: 'dry_run' }));
  assert.equal(dry.status, 'suppressed');
  assert.equal(dry.error, 'Dry run: recorded, not sent.');
  assert.equal(dry.deliveredTo, null);
  const off = await deliverMessage(row({ provider: box, switchedOff: true }));
  assert.equal(off.status, 'suppressed');
  assert.match(off.error, /Switched off for this email/);
  assert.equal(box.messages.length, 0);
});

test('deliverMessage sample: to the one address, whatever the mode; a switch still does not stop it', async () => {
  const box = inboxProvider();
  const r = await deliverMessage(row({ provider: box, mode: 'dry_run', sampleFor: 'Sandip' }));
  assert.equal(r.status, 'sent');
  assert.equal(r.subject, '[Sample for Sandip] Goals');
  assert.deepEqual(box.messages[0].to, ['rep@mammoth.org']);
});

test('deliverMessage: three tries, 500 ms then 1 s apart, then the last error is kept', async () => {
  const waits = [];
  let n = 0;
  const provider = { name: 'gmail_relay', async send() { n += 1; throw new Error(`down ${n}`); } };
  const r = await deliverMessage(row({ provider, sleep: async (ms) => { waits.push(ms); } }));
  assert.equal(r.status, 'failed');
  assert.equal(r.attempts, 3);
  assert.equal(r.error, 'down 3');
  assert.deepEqual(waits, [500, 1000]);
  assert.equal(r.providerId, null);
});

test('deliverMessage: a second try that works is a sent message; a provider named none is not tried again', async () => {
  let n = 0;
  const flaky = { name: 'gmail_relay', async send() { n += 1; if (n < 2) throw new Error('blip'); return { id: 'ok' }; } };
  const r = await deliverMessage(row({ provider: flaky, sleep: async () => {} }));
  assert.deepEqual([r.status, r.attempts, r.providerId, r.error], ['sent', 2, 'ok', null]);
  const waits = [];
  const f = await deliverMessage(row({ provider: refusingProvider('No sender'), sleep: async (ms) => { waits.push(ms); } }));
  assert.deepEqual([f.status, f.attempts, f.error, waits.length], ['failed', 1, 'No sender', 0]);
});

test('deliverMessage: an unknown mode sends nothing', async () => {
  const box = inboxProvider();
  const r = await deliverMessage(row({ provider: box, mode: 'loud' }));
  assert.equal(r.status, 'suppressed');
  assert.equal(r.mode, 'dry_run');
});

test('deliverMessage with the app\'s own decision (leads: cc, held types): the kit only sends', async () => {
  const box = inboxProvider();
  const send = await deliverMessage(row({ provider: box, decision: { action: 'send', to: ['a@mammoth.org'], cc: ['d@mammoth.org'], subject: '[To: x] Goals' } }));
  assert.deepEqual([send.status, send.subject, send.deliveredTo], ['sent', '[To: x] Goals', 'a@mammoth.org']);
  assert.deepEqual(box.messages[0].cc, ['d@mammoth.org']);
  const held = await deliverMessage(row({ provider: box, decision: { action: 'suppress', reason: 'Held: packet emails are turned off' } }));
  assert.deepEqual([held.status, held.error], ['suppressed', 'Held: packet emails are turned off']);
  const fail = await deliverMessage(row({ provider: box, decision: { action: 'fail', error: 'no one' } }));
  assert.deepEqual([fail.status, fail.error], ['failed', 'no one']);
  assert.equal(box.messages.length, 1);
});

test('hmacKey, hmacHex and ascii: what leads\' inbound mail and sheet feed sign with', async () => {
  assert.equal(await hmacHex(await hmacKey(SECRET), 'abc'), createHmac('sha256', SECRET).update('abc').digest('hex'));
  assert.equal(ascii('{"a":"é€"}'), '{"a":"\\u00e9\\u20ac"}');
});
