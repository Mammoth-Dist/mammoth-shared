import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROLES } from '../src/session.js';

// settings.js is browser-only (custom elements), so its SETTINGS_ROLES is read from the source
const src = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');   // a Windows checkout has CRLF
const SETTINGS_ROLES = JSON.parse(src.match(/export const SETTINGS_ROLES = Object\.freeze\((\{[^\n]*\})\);/)[1].replace(/'/g, '"').replace(/(\w+):/g, '"$1":'));

test('SETTINGS_ROLES: every role is a real role of its app, and leads sales_ops and build planner have Settings (Dec 15)', () => {
  for (const [app, roles] of Object.entries(SETTINGS_ROLES)) for (const r of roles) assert.ok(ROLES[app].includes(r), `${app} ${r}`);
  assert.ok(SETTINGS_ROLES.leads.includes('sales_ops'));
  assert.ok(SETTINGS_ROLES.build.includes('planner'));
  assert.deepEqual(SETTINGS_ROLES.core, ['admin', 'leadership']);
});

// changesLede, taken from the source the same way
const lede = new Function(`${src.match(/export function changesLede[\s\S]*?\n\}\n/)[0].replace('export ', '')}; return changesLede;`)();
test('Activity says whose changes: every app for Sales Ops, your apps for anyone else, as before with an older umbrella (Dec 15)', () => {
  assert.equal(lede({ all: true, scope: 'all', mine: null, app: 'core' }), 'Every change in every app, newest first.');
  assert.equal(lede({ all: true, scope: 'yours', mine: ['core', 'leads'], app: 'umbrella' }), 'Every change in your apps (core, leads), newest first.');
  assert.equal(lede({ all: true, scope: 'yours', mine: ['ecomm'], app: '' }), 'Every change in ecomm, newest first.');
  assert.equal(lede({ all: false, scope: null, mine: null, app: 'build' }), 'Every change in build, newest first.');
  assert.equal(lede({ all: true, scope: null, mine: null, app: 'core' }), 'Every change in every app, newest first.');   // older umbrella
});
