import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signSession, readSession, sessionCookie, roleIn, COOKIE } from '../src/session.js';

const SECRET = 'x'.repeat(40);
const person = { sub: 'g-1', email: 'Dana@mammoth.org', name: 'Dana Mora', roles: { build: 'planner', nope: 'x' } };

test('a signed session reads back, with only real apps’ roles', () => {
  const v = signSession(person, SECRET, 1_000_000_000_000);
  const s = readSession(`a=b; ${COOKIE}=${v}`, SECRET, 1_000_000_000_000 + 1000);
  assert.equal(s.email, 'dana@mammoth.org');
  assert.deepEqual(s.roles, { build: 'planner' });
  assert.equal(roleIn(s, 'build'), 'planner');
  assert.equal(roleIn(s, 'core'), null);
});
test('an altered, expired or foreign session is refused', () => {
  const v = signSession(person, SECRET, 0);
  assert.equal(readSession(`${COOKIE}=${v}x`, SECRET, 1000), null);
  assert.equal(readSession(`${COOKIE}=${v}`, 'y'.repeat(40), 1000), null);
  assert.equal(readSession(`${COOKIE}=${v}`, SECRET, 13 * 3600 * 1000), null);
});
test('an owner opens an app only with a role in it; the cookie is for the parent domain', () => {
  const v = signSession({ ...person, owner: true, roles: {} }, SECRET, 0);
  assert.equal(readSession(`${COOKIE}=${v}`, SECRET, 1000).owner, true);
  assert.equal(roleIn(readSession(`${COOKIE}=${v}`, SECRET, 1000), 'spiff'), null);
  assert.match(sessionCookie(v, { domain: '.woolyai.org' }), /Domain=\.woolyai\.org; HttpOnly; Secure; SameSite=Lax/);
});
test('a short secret is refused', () => assert.throws(() => signSession(person, 'short')));

import { appKey, checkAppKey, ROLES } from '../src/session.js';
test('an app key is per app and checks', () => {
  const s = 'x'.repeat(40);
  assert.ok(checkAppKey(appKey(s, 'core'), s, 'core'));
  assert.ok(!checkAppKey(appKey(s, 'core'), s, 'spiff'));
  assert.ok(!checkAppKey('', s, 'core'));
  assert.deepEqual(Object.keys(ROLES).sort(), ['build', 'core', 'ecomm', 'leads', 'spiff', 'survey']);
});

import { allowedRoles } from '../src/session.js';
test('outside people are only ever ecomm publishers', () => {
  assert.deepEqual(allowedRoles({ ecomm: 'publisher', core: 'rep' }, true), { ecomm: 'publisher' });
  assert.deepEqual(allowedRoles({ ecomm: 'admin' }, true), {});
  assert.deepEqual(allowedRoles({ ecomm: 'admin', core: 'boss', spiff: 'rep' }, false), { ecomm: 'admin', spiff: 'rep' });
});
