import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// settings.js is browser-only (custom elements), so the People page is read from its source
const js = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const people = js.slice(js.indexOf('class People extends HTMLElement'), js.indexOf('class Changes extends HTMLElement'));

test('Change email: beside the address on a person\'s own page, Sales Ops only, its popup after Add person\'s', () => {
  assert.match(people, /changeEmailHtml\(p\) \{\n    if \(!this\.s\.canEdit\) return '';/, 'only someone who can edit sees it');
  assert.match(people, /\$\{esc\(p\.email\)\}\$\{this\.changeEmailHtml\(p\)\} · /, 'the button sits right after the address');
  assert.match(people, /headerMe\(\)\?\.email === p\.email/, 'your own address is not changed from here');
  assert.match(people, /\$\{this\.s\.canEdit \? this\.dialogHtml\(\) : ''\}\$\{this\.s\.canEdit && this\.open && /, 'the popup is drawn for editors, on a person\'s page, after Add person\'s');
  assert.ok(people.indexOf('this.dialogHtml()') < people.indexOf('this.emailDialogHtml('), 'Add person stays the first dialog (data-add opens the first one)');
});

test('Change email: the popup is Add person\'s shape, and the answer lights the address where it now stands', () => {
  const dialog = people.match(/emailDialogHtml\(p\) \{[\s\S]*?<\/dialog>`;/)[0];
  assert.match(dialog, /<dialog class="m-dialog" data-email-dialog><form method="dialog" novalidate>/);
  assert.match(dialog, /<h2>Change email<\/h2>/);
  assert.match(dialog, /class="m-error" data-err hidden/, 'a refusal is said inside the popup');
  assert.match(dialog, /move to the new address\. Past activity keeps the old one\./, 'a sentence on what moves');
  assert.match(dialog, /type="button" class="m-btn m-btn--secondary m-btn--sm" data-email-cancel/, 'Cancel is not a submit button, so Enter presses Change');
  const save = people.slice(people.indexOf("t.hasAttribute('data-email-save')"));
  assert.match(save, /call\('POST', '\/api\/people\/email', \{ from, to: input\.value\.trim\(\) \}\)/);
  assert.match(save, /this\.lit = person\.email; this\.open = person\.email; this\.draw\(\);/, 'the page stays open at the new address, lit');
  assert.match(save, /note\(`\$\{person\.name \? `\$\{person\.name\}’s` : 'Their'\} email is now \$\{person\.email\}\.`, \{ tone: 'ok' \}\)/);
  assert.match(save, /err\.textContent = x\.message; err\.hidden = false;/, 'an error shows inline, as Add person does');
  assert.match(people, /class="m-detail__sub\$\{this\.lit === p\.email \? ' m-just-added' : ''\}"/, 'm-just-added on the address line');
});

test('People opens on the person its person attribute names (umbrella\'s /settings?person=), and says so when they are not on the list', () => {
  const src = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const body = src.match(/const at = \(this\.getAttribute\('person'\)[\s\S]*?\n(?= {4}this\.addEventListener\('change')/)[0];
  const run = (person) => { const did = []; new Function('note', body).call({ getAttribute: () => person, s: { people: [{ email: 'maya@mammoth.org' }] }, openPerson: (e) => did.push(`open ${e}`) }, (t) => did.push(t)); return did; };
  assert.deepEqual(run('Maya@mammoth.org'), ['open maya@mammoth.org']);
  assert.deepEqual(run('gone@mammoth.org'), ['gone@mammoth.org isn\u2019t on the list.']);
  assert.deepEqual(run(null), []);
});

test('a person\u2019s row and page carry the address that opens them, for the right-click menu', () => {
  const src = readFileSync(new URL('../public/settings.js', import.meta.url), 'utf8');
  assert.equal(src.split('data-m-href="${esc(personHref(p))}"').length - 1, 2);
  assert.match(src, /personHref\(p\)\)\}"\$\{this\.s\.canEdit \? '' : ' tabindex="0"'\}>/, 'no button in the row for someone who only reads: the row takes the focus, for Shift+F10');
  const personHref = new Function('UMBRELLA', `${src.match(/const personHref = .*/)[0].replace(/\/\/ .*/, '')} return personHref;`)('');
  assert.equal(personHref({ email: 'maya+x@mammoth.org' }), '/settings/?person=maya%2Bx%40mammoth.org');
});
