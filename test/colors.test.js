import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scale, toneOf, textOn, LIGHT, DARK } from '../src/colors.js';

test('pace runs red, amber, green on the palette’s own colours', () => {
  assert.equal(scale('pace', 0.5), LIGHT.bad);
  assert.equal(scale('pace', 0.8), LIGHT.late);
  assert.equal(scale('pace', 1.2), LIGHT.ok);
  assert.equal(scale('pace', 1.2, { dark: true }), DARK.ok);
});
test('amount, change and cover', () => {
  assert.equal(scale('amount', 1), LIGHT.navy);
  assert.equal(scale('change', -1), LIGHT.bad);
  assert.equal(scale('cover', 3) !== scale('cover', 30), true);
});
test('tag words take one tone each; unknown words are a state', () => {
  assert.equal(toneOf('Missing'), 'late');
  assert.equal(toneOf('ready'), 'ok');
  assert.equal(toneOf('Urgent'), 'bad');
  assert.equal(toneOf('Something new'), 'state');
  assert.equal(textOn('#ffffff'), '#000000');
  assert.equal(textOn('#24337a'), '#ffffff');
});
