// Settings > People: the invitation umbrella sends (Dec 22). settings.js is browser-only, so it is read from its source;
// its words are run for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { day, time } from '../src/format.js';

const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const people = js.slice(js.indexOf('/* ---------- People: one list'), js.indexOf('class Changes extends HTMLElement'));
const body = people.match(/inviteSaid\(p\) \{\n([\s\S]*?)\n  \}\n/)[1], and = people.match(/const andList = .*;/)[0];
const said = new Function('p', 'day', 'time', `${and}\n${body}`);
const words = (invite) => said({ invite }, (d) => day(d, { now: new Date('2026-12-23T00:00:00Z') }), time);

test('a person\'s page says where their invite stands', () => {
  assert.equal(words({}), 'No invite sent from here yet');
  assert.equal(words({ at: '2026-12-22T18:00:00Z' }), 'Invited Dec 22');
  assert.match(words({ waiting: { at: '2026-12-22T22:41:00Z', apps: ['core'], first: true } }), /^Invite goes at 2:41/);
  assert.match(words({ at: '2026-12-01T18:00:00Z', waiting: { at: '2026-12-22T22:41:00Z', apps: ['build', 'ecomm', 'leads'], first: false } }), /^Email about build, ecomm and leads goes at 2:41/);
  assert.equal(words({ held: 'the emails are on Dry run.' }), 'Invite not sent: the emails are on Dry run.');
});

test('only Sales Ops see it, and the button waits for an app to invite them to', () => {
  assert.match(people, /inviteHtml\(p\) \{\n    if \(!this\.s\.canEdit \|\| !p\.invite\) return '';/);
  assert.match(people, /Give them an app first\./);
  assert.match(people, /call\('POST', '\/api\/people\/invite', \{ email: p\.email \}\)/);
});
