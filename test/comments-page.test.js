import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// The browser half (public/comments.js) imports ./src/, so node can't load it: its source is read, as header-settings.test.js reads header.js.
test('the page half: every word the drawer sends is a route umbrella has, the header is sent for View as, and it asks for counts in one batch', () => {
  const src = readFileSync(new URL('../public/comments.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const route of ['/api/comments/counts', '/api/comments/thread?id=', '/api/comments/mine?state=all', '/api/people', '${path}']) assert.ok(src.includes(route), route);
  for (const op of ["'/reply'", "'/edit'", "'/delete'", '`/${a}`']) assert.ok(src.includes(op), op);
  assert.match(src, /credentials: 'include'/);
  assert.match(src, /headers\['x-view-as'\] = encodeURIComponent\(viewAs\)/);
  assert.match(src, /setTimeout\(flush, 0\)/, 'every button drawn in one turn goes in the same call');
  assert.match(src, /LIMITS\.ids/, 'a page with more than 500 records asks in chunks');
  assert.match(src, /mJustAdded\(el, \{ scroll: true \}\)/, 'the pin lights with the kit\'s glow');
  assert.match(src, /searchParams\.set\('mpin', key\)/, 'another site gets the pin in its address, since its storage can\'t be read there');
  assert.match(src, /searchParams\.delete\('mpin'\)/, 'and the page that arrives takes it out again');
  assert.doesNotMatch(src, /[^\x00-\x7f]/, 'ASCII');
  const head = readFileSync(new URL('../public/header.js', import.meta.url), 'utf8');
  assert.match(head, /\/threads">\$\{icon\('comment', \{ size: 16 \}\)\}My threads<\/a>/, 'the account menu opens my threads');
});
