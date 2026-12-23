import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recordOf, recordKey, badge, buttonSaid, buttonTip, buttonClass, buttonInner, buttonHtml, hashWords, threadIdIn, spotPlan, pinKey, pinSelector,
  nameable, pickAt, pickMatches, pickApply, namedIn, wordsHtml, boxHtml, pickHtml, footHtml, commentHtml, threadHtml, listHtml, headHtml, viewAsHtml,
  THREAD_COLUMNS, DEFAULT_FILTERS, columnValues, applyFilters, filtersOn, threadItem, byChange, standing, LIMITS,
} from '../src/comments.js';
import { railItem, rowHtml } from '../src/rail.js';

const css = readFileSync(new URL('../public/kit.css', import.meta.url), 'utf8');
const NOW = new Date('2026-12-16T22:00:00Z');
const who = (name, email = `${name.toLowerCase()}@mammoth.org`) => ({ name, email });
const comment = (id, by, body, o = {}) => ({ id, author: who(by), body, at: '2026-12-16T19:30:00Z', edited: null, deleted: false, deleted_by: null, mentions: [], can: { edit: false, delete: false }, ...o });
const thread = (id, comments, o = {}) => ({ id, app: 'core', kind: 'store', record: 'C010447', label: 'Green Leaf', pin: null, link: 'https://core.woolyai.org/#team&rep=drew&c=' + id, state: 'open',
  started_by: who('Maya'), started_at: '2026-12-16T19:30:00Z', resolved_by: null, resolved_at: null, changed_at: '2026-12-16T19:30:00Z', mine: false, named: false, can: { resolve: true }, comments, ...o });

test('a record: lower case kind, the app\'s own id, a label kept short; anything else is no record', () => {
  assert.deepEqual(recordOf({ app: 'core', kind: 'store', id: 'C010447', label: '  Green   Leaf ' }), { app: 'core', kind: 'store', id: 'C010447', label: 'Green Leaf', pin: null });
  assert.equal(recordOf({ app: 'core', kind: 'Store', id: 'C1' }), null, 'a kind is lower case');
  assert.equal(recordOf({ app: 'core', kind: 'store', id: '-x' }), null, 'an id starts with a letter or a figure');
  assert.equal(recordOf({ app: 'core', kind: 'store' }), null);
  assert.equal(recordOf(null), null);
  assert.equal(recordOf({ app: 'core', kind: 'store', id: 'C1', label: 'x'.repeat(500) }).label.length, 160);
  assert.equal(recordKey({ app: 'core', kind: 'store', id: 'C1' }), 'core\nstore\nC1');
});

test('the badge: the open threads, those naming you marked; nothing drawn at zero; 99+', () => {
  assert.deepEqual(badge({ open: 3, named: 1, resolved: 2 }), { open: 3, named: 1, resolved: 2, shown: true, text: '3' });
  assert.equal(badge({ open: 0, named: 2 }).named, 0, 'naming you is a part of the open ones');
  assert.equal(badge({}).shown, false);
  assert.equal(badge({ open: 250 }).text, '99+');
  assert.equal(badge({ open: -4, named: 'x' }).open, 0);
  assert.equal(buttonClass({ open: 2 }), 'm-cmt-btn m-cmt-btn--open');
  assert.equal(buttonClass({ open: 2, named: 1 }), 'm-cmt-btn m-cmt-btn--open m-cmt-btn--named');
  assert.equal(buttonClass(undefined), 'm-cmt-btn');
  assert.match(buttonInner({ open: 2 }), /<span class="m-cmt-btn__n" aria-hidden="true">2<\/span>/);
  assert.match(buttonInner({ open: 0 }), /<span class="m-cmt-btn__n" aria-hidden="true"><\/span>/);
});

test('the button says what it holds, to a screen reader and in the tooltip card', () => {
  assert.equal(buttonSaid('Green Leaf'), 'Comment on Green Leaf');
  assert.equal(buttonSaid('Green Leaf', { open: 2, named: 1 }), 'Comments on Green Leaf: 2 open, 1 naming you');
  assert.equal(buttonSaid('', { open: 1 }), 'Comments on this: 1 open');
  assert.equal(buttonTip({}), 'Comment');
  assert.equal(buttonTip({ resolved: 3 }), '3 resolved');
  assert.equal(buttonTip({ open: 1 }), '1 open thread');
  assert.equal(buttonTip({ open: 2, named: 2 }), '2 open threads, 2 naming you');
});

test('a button as markup: hidden until umbrella says it may be there, every word escaped, a pin kept', () => {
  const h = buttonHtml({ app: 'core', kind: 'store', id: 'C010447', label: 'Green "Leaf" <b>', pin: { pin: 'goal-card', m: 12 } });
  assert.match(h, /^<button type="button" class="m-cmt-btn" data-m-comment /);
  assert.match(h, / hidden>/, 'no counts yet, so hidden');
  assert.match(h, /data-label="Green &quot;Leaf&quot; &lt;b&gt;"/);
  assert.match(h, /data-m-pin="\{&quot;pin&quot;:&quot;goal-card&quot;,&quot;m&quot;:12\}"/);
  assert.doesNotMatch(buttonHtml({ app: 'core', kind: 'store', id: 'C1', counts: { open: 1 } }), / hidden/, 'with counts it shows');
  assert.equal(buttonHtml({ app: 'core', kind: 'Store', id: 'C1' }), '', 'not a record: no button');
  const q = buttonHtml({ app: 'core', kind: 'store', id: 'C1', quiet: true });
  assert.match(q, /class="m-cmt-btn m-cmt-btn--quiet" data-m-comment data-m-quiet /, 'quiet: a small count, marked');
  assert.match(q, / hidden>/, 'still hidden until umbrella says it may be there');
  assert.doesNotMatch(buttonHtml({ app: 'core', kind: 'store', id: 'C1' }), /quiet/, 'not quiet by default');
});

test('an address and its thread: c=<id> in the hash, from a whole address or a bare hash', () => {
  assert.deepEqual(hashWords('#team&rep=drew%20s&c=12&c=13'), { team: '', rep: 'drew s', c: '12' });
  assert.equal(threadIdIn('https://core.woolyai.org/#team&rep=drew&c=12'), '12');
  assert.equal(threadIdIn('#c=7'), '7');
  assert.equal(threadIdIn('https://x.org/?c=12'), null, 'only the hash');
  assert.equal(threadIdIn('https://x.org/#c=abc'), null);
  assert.equal(threadIdIn('https://x.org/#c=12345678901234567890'), null, 'a number of a sane size');
  assert.equal(threadIdIn(''), null);
});

test('show the spot: the glow where you are, the hash on the same page, a load elsewhere; the thread is dropped so it does not open again', () => {
  const here = 'https://core.woolyai.org/#team&rep=drew&c=12';
  assert.deepEqual(spotPlan('https://core.woolyai.org/#team&rep=drew&c=12', here), { how: 'glow' });
  assert.deepEqual(spotPlan('https://core.woolyai.org/#team&rep=drew&c=99', 'https://core.woolyai.org/#team&rep=drew'), { how: 'glow' }, 'c= is not part of the place');
  assert.deepEqual(spotPlan('https://core.woolyai.org/#matrix&c=12', 'https://core.woolyai.org/#team'), { how: 'hash', hash: '#matrix', url: 'https://core.woolyai.org/#matrix' });
  assert.deepEqual(spotPlan('https://core.woolyai.org/#c=12', 'https://core.woolyai.org/#team'), { how: 'hash', hash: '#', url: 'https://core.woolyai.org/' }, 'only the thread: the bare page');
  assert.deepEqual(spotPlan('https://core.woolyai.org/store/C1#c=12', here), { how: 'load', url: 'https://core.woolyai.org/store/C1' });
  assert.deepEqual(spotPlan('https://spiff.woolyai.org/#rep/drew&c=12', here), { how: 'load', url: 'https://spiff.woolyai.org/#rep/drew' });
  assert.deepEqual(spotPlan('', here), { how: 'none' });
  assert.deepEqual(spotPlan('javascript:alert(1)', here), { how: 'none' }, 'never a script');
  assert.deepEqual(spotPlan('not a url', 'also not'), { how: 'none' });
});

test('a pin: its key is the text or the pin, id or key of a small object; it selects data-pin', () => {
  assert.equal(pinKey('goal-card'), 'goal-card');
  assert.equal(pinKey({ pin: 'cell', m: 3 }), 'cell');
  assert.equal(pinKey({ id: 'row-9' }), 'row-9');
  assert.equal(pinKey({ n: 1 }), null);
  assert.equal(pinKey(null), null);
  assert.equal(pinKey('   '), null);
  assert.equal(pinSelector('goal-card'), '[data-pin="goal-card"]');
  assert.equal(pinSelector('a"b\\c'), '[data-pin="a\\"b\\\\c"]', 'quotes and backslashes cannot leave the selector');
  assert.equal(pinSelector(undefined), null);
});

const PEOPLE = [
  { email: 'Tyler@mammoth.org', name: 'Tyler Nelson', roles: { core: 'rep' }, off: {}, active: true },
  { email: 'sam@mammoth.org', name: 'Sam Ortiz', roles: { core: 'leadership', build: 'planner' }, off: {} },
  { email: 'jared@mammoth.org', name: 'Jared Keim', owner: true, roles: {}, off: {} },
  { email: 'off@mammoth.org', name: 'Olive Off', roles: { core: 'rep' }, off: { core: true } },
  { email: 'gone@mammoth.org', name: 'Gina Gone', roles: { core: 'rep' }, active: false },
  { email: 'build@mammoth.org', name: 'Ben Build', roles: { build: 'admin' } },
  { email: 'me@mammoth.org', name: 'Me Myself', roles: { core: 'admin' } },
];

test('who can be named: on the list and active, in the app and not switched off, or Sales Ops; never the writer', () => {
  const list = nameable(PEOPLE, { app: 'core', me: 'ME@mammoth.org' });
  assert.deepEqual(list.map((p) => p.name), ['Jared Keim', 'Sam Ortiz', 'Tyler Nelson']);
  assert.equal(list[0].role, 'sales ops');
  assert.equal(list[2].email, 'tyler@mammoth.org', 'addresses in lower case');
  assert.deepEqual(nameable(PEOPLE, { app: 'build' }).map((p) => p.name), ['Ben Build', 'Jared Keim', 'Sam Ortiz']);
  assert.deepEqual(nameable(null, { app: 'core' }), []);
});

test('the @ picker: the name being typed at the caret, the matches, and what a pick puts in', () => {
  assert.deepEqual(pickAt('hi @sa', 6), { at: 3, q: 'sa' });
  assert.deepEqual(pickAt('@', 1), { at: 0, q: '' });
  assert.deepEqual(pickAt('(@Sam O', 7), { at: 1, q: 'Sam O' }, 'two words at most');
  assert.equal(pickAt('mail me@mammoth', 15), null, 'an address is not a name being typed');
  assert.equal(pickAt('hello there', 11), null);
  assert.deepEqual(pickAt('hi @sam and more', 6), { at: 3, q: 'sa' }, 'the caret is where it counts, not the end');
  assert.equal(pickAt('hi @sam and more', 12), null, 'a name already finished');
  const list = nameable(PEOPLE, { app: 'core' });
  assert.deepEqual(pickMatches(list, 'sa').map((p) => p.name), ['Sam Ortiz']);
  assert.deepEqual(pickMatches(list, 'o').map((p) => p.name), ['Sam Ortiz', 'Tyler Nelson'], 'names that begin with it first, then those that hold it; one letter does not search addresses');
  assert.deepEqual(pickMatches(list, 'mammoth').length, 4, 'three letters or more do');
  assert.deepEqual(pickMatches(list, '').length, 4, 'nothing typed: everyone');
  assert.deepEqual(pickMatches(list, 'zzz'), []);
  assert.equal(pickMatches(list, '', 2).length, 2, 'a limit');
  const sam = list.find((p) => p.name === 'Sam Ortiz');
  assert.deepEqual(pickApply('hi @sa and', { at: 3, q: 'sa' }, 6, sam), { body: 'hi @Sam Ortiz  and', caret: 14 });
});

test('who a draft names: picked, and still in its words', () => {
  const list = nameable(PEOPLE, { app: 'core' });
  assert.deepEqual(namedIn({ body: 'ask @Sam Ortiz', mentions: ['sam@mammoth.org'] }, list), ['sam@mammoth.org']);
  assert.deepEqual(namedIn({ body: 'ask Sam', mentions: ['sam@mammoth.org'] }, list), [], 'the words were taken out');
  assert.deepEqual(namedIn({ body: '@Sam Ortiz @Sam Ortiz', mentions: ['sam@mammoth.org', 'SAM@mammoth.org'] }, list), ['sam@mammoth.org'], 'once');
  assert.deepEqual(namedIn({ body: '@Nobody Here', mentions: ['nobody@x.org'] }, list), [], 'not on the list');
  assert.deepEqual(namedIn(null, list), []);
  const many = Array.from({ length: 14 }, (_, i) => ({ email: `p${i}@m.org`, name: `Person${String.fromCharCode(65 + i)}` }));
  assert.equal(namedIn({ body: many.map((p) => `@${p.name}`).join(' '), mentions: many.map((p) => p.email) }, many).length, LIMITS.mentions, 'ten at most');
});

test('a comment\'s words: escaped, each person it names marked, longest names first', () => {
  assert.equal(wordsHtml('<script>x</script> & "q"'), '&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;');
  assert.equal(wordsHtml('hi @Sam Ortiz, see this', [{ name: 'Sam Ortiz', email: 's@m.org' }]), 'hi <mark class="m-cmt__at">@Sam Ortiz</mark>, see this');
  assert.equal(wordsHtml('@Sam Ortiz and @Sam', [{ name: 'Sam' }, { name: 'Sam Ortiz' }]), '<mark class="m-cmt__at">@Sam Ortiz</mark> and <mark class="m-cmt__at">@Sam</mark>');
  assert.equal(wordsHtml('@<b>x</b>', [{ name: '<b>x</b>' }]), '<mark class="m-cmt__at">@&lt;b&gt;x&lt;/b&gt;</mark>', 'a name with markup in it stays text, and the pattern is not broken by it');
  assert.equal(wordsHtml('a (b) [c] *d*', [{ name: 'a (b' }]), 'a (b) [c] *d*', 'regex characters in a name are plain');
  assert.equal(wordsHtml(null), '');
});

test('a box: the words are escaped into the textarea, the picker opens down or up, send waits for words', () => {
  const h = boxHtml({ key: 'reply:12', draft: { body: 'a </textarea><b>', mentions: [] }, ph: 'Reply', label: 'Your reply', send: 'Reply', cancel: true });
  assert.match(h, /<textarea class="m-input m-cmt__ta" rows="3" maxlength="4000"/);
  assert.match(h, /a &lt;\/textarea&gt;&lt;b&gt;<\/textarea>/);
  assert.match(h, /aria-controls="m-cmt-pick-reply_12"/);
  assert.match(h, /data-act="cancel"/);
  assert.ok(h.indexOf('m-cmt__ta') < h.indexOf('m-cmt__pickhost'), 'down: the picker is after the box');
  const up = boxHtml({ key: 'new:', draft: { body: '', mentions: [] }, up: true });
  assert.ok(up.indexOf('m-cmt__pickhost') < up.indexOf('m-cmt__ta'), 'up: the picker is before the box');
  assert.match(up, /m-cmt__pickhost m-cmt__pickhost--up/);
  assert.match(footHtml({ draft: { body: '', mentions: [] } }), /data-act="send" disabled/, 'nothing said, nothing to send');
  assert.match(footHtml({ draft: { body: 'x', mentions: [] } }), /data-act="send">Comment</);
  assert.match(footHtml({ draft: { body: 'x', mentions: [] }, busy: true }), /data-act="send" disabled>Saving</);
  assert.match(footHtml({ draft: { body: 'x', mentions: [] }, named: ['Sam O<'] }), /Naming <b>Sam O&lt;<\/b>: they hear of it/);
  assert.doesNotMatch(footHtml({ draft: { body: 'x', mentions: [] }, canName: false }), /@ names someone/, 'no list of people: no promise to name them');
  const ms = nameable(PEOPLE, { app: 'core', me: 'me@mammoth.org' }).slice(0, 2);   // Jared, Sam
  const p = pickHtml('new:', ms, 1);
  assert.match(p, /role="listbox" id="m-cmt-pick-new_"/);
  assert.match(p, /id="m-cmt-pick-new_-1" data-email="sam@mammoth.org" aria-selected="true"/);
  assert.match(p, /id="m-cmt-pick-new_-0"[^>]*aria-selected="false"/);
  assert.equal(pickHtml('new:', [], 0), '');
});

const ME = 'tyler@mammoth.org';
const ctx = (o = {}) => ({ me: ME, tz: 'America/Los_Angeles', now: NOW, people: new Map(), readOnly: false, editing: null, confirm: null, replying: new Set(), box: (k, x) => `<div data-box="${k}">${x.send}</div>`, ...o });

test('a comment: who, how long ago, edited; your own can be edited and deleted, others only deleted by an admin (the server says which)', () => {
  const c = comment('5', 'Maya', 'Is <this> right?', { edited: '2026-12-16T19:40:00Z', can: { edit: false, delete: true } });
  const h = commentHtml(c, thread('1', [c]), ctx());
  assert.match(h, /<b>Maya<\/b><span class="m-cmt__t">today, 11:30 AM \u00b7 edited<\/span>/);
  assert.match(h, /Is &lt;this&gt; right\?/);
  assert.doesNotMatch(h, /data-act="edit"/);
  assert.match(h, /data-act="ask" data-comment="5">delete</);
  const mine = comment('6', 'Tyler', 'mine', { author: who('Tyler', ME), can: { edit: true, delete: true } });
  assert.match(commentHtml(mine, thread('1', [mine]), ctx()), /<b>You<\/b>/);
  assert.match(commentHtml(mine, thread('1', [mine]), ctx()), /data-act="edit"/);
  assert.match(commentHtml(mine, thread('1', [mine]), ctx({ confirm: '6' })), /delete it\? <button[^>]*data-act="delete"[^>]*>delete<\/button> <button[^>]*data-act="keep"/);
  assert.match(commentHtml(mine, thread('1', [mine]), ctx({ editing: '6' })), /<div data-box="edit:6">Save<\/div>/, 'editing: its own box in place of the words');
  assert.doesNotMatch(commentHtml(mine, thread('1', [mine]), ctx({ readOnly: true })), /data-act=/, 'read only: no controls');
});

test('a thread: replies and resolve, resolved by whom, who it names, the spot only when it has a pin; read only keeps the spot and nothing else', () => {
  const a = comment('1', 'Maya', 'First'), b = comment('2', 'Sam', 'Second'), gone = comment('3', 'Maya', '', { deleted: true });
  const t = thread('9', [a, b, gone], { named: true, pin: 'goal-card' });
  const h = threadHtml(t, ctx());
  assert.match(h, /<article class="m-cmt__thread" data-thread="9" aria-label="A thread started by Maya">/);
  assert.match(h, /m-tag m-tag--navy m-cmt__names">names you</);
  assert.equal((h.match(/class="m-cmt__c"/g) || []).length, 2, 'a deleted comment says nothing');
  assert.match(h, /data-act="reply" data-thread="9">reply</);
  assert.match(h, /data-act="resolve" data-thread="9">resolve</);
  assert.match(h, /data-act="spot" data-thread="9">Show the spot</);
  assert.doesNotMatch(threadHtml(thread('9', [a]), ctx()), /data-act="spot"/, 'no pin: no spot button in the drawer');
  assert.match(threadHtml(thread('9', [a]), ctx({ spot: true })), />Go to the record</, 'the threads page offers the record');
  const done = threadHtml(thread('9', [a], { state: 'resolved', resolved_by: who('Sam'), resolved_at: '2026-12-16T19:50:00Z', named: true }), ctx());
  assert.match(done, /m-cmt__thread--done/);
  assert.match(done, /Resolved by Sam, today, 11:50 AM/);
  assert.match(done, /data-act="reopen"[^>]*>open again</);
  assert.doesNotMatch(done, /names you/, 'a resolved thread names no one');
  const ro = threadHtml(t, ctx({ readOnly: true }));
  assert.doesNotMatch(ro, /data-act="(reply|resolve|reopen|edit|ask)"/);
  assert.match(ro, /data-act="spot"/);
  assert.match(threadHtml(t, ctx({ replying: new Set(['9']) })), /<div data-box="reply:9">Reply<\/div>/);
  assert.equal(threadHtml(thread('9', [gone]), ctx()), '', 'nothing standing: no thread');
  assert.deepEqual(standing(t).map((c) => c.id), ['1', '2']);
});

test('the list: open threads oldest first, resolved ones folded behind a count, old ones said to be hidden', () => {
  const c = (id) => [comment(id, 'Maya', `c${id}`)];
  const a = thread('1', c('1'), { started_at: '2026-12-14T10:00:00Z' }), b = thread('2', c('2'), { started_at: '2026-12-13T10:00:00Z' });
  const r = thread('3', c('3'), { state: 'resolved', resolved_by: who('Sam'), resolved_at: '2026-12-15T10:00:00Z' });
  const s = { threads: [a, b, r], hidden: 2, showResolved: false, showOld: false };
  const h = listHtml(s, ctx());
  assert.ok(h.indexOf('data-thread="2"') < h.indexOf('data-thread="1"'), 'the earlier one first');
  assert.doesNotMatch(h, /data-thread="3"/, 'folded');
  assert.match(h, /aria-expanded="false">show 1 resolved</);
  assert.match(h, /2 resolved threads untouched for six months are hidden\. <button[^>]*data-act="old">Show them</);
  assert.match(listHtml({ ...s, showResolved: true, hidden: 1 }, ctx()), /data-thread="3"[\s\S]*aria-expanded="true">hide 1 resolved|aria-expanded="true">hide 1 resolved[\s\S]*data-thread="3"/);
  assert.match(listHtml({ ...s, hidden: 1 }, ctx()), /1 resolved thread untouched for six months is hidden\. <button[^>]*>Show it</);
  assert.match(listHtml({ threads: [], hidden: 0 }, ctx()), /Nothing said here yet\. Start a thread below/);
  assert.match(listHtml({ threads: [], hidden: 0 }, ctx({ readOnly: true })), /^<p class="m-cmt__none">Nothing said here\.<\/p>$/);
  assert.match(listHtml({ threads: [r], hidden: 0 }, ctx()), /Every thread here is resolved\./);
  assert.equal(listHtml({ threads: [a, r], single: true }, ctx()).match(/<article/g).length, 2, 'a page showing one thread draws it as it is');
});

test('the drawer\'s head and its View as line: the record\'s name escaped; a read only line names who, or says someone else', () => {
  assert.match(headHtml({ eyebrow: 'comments \u00b7 core \u00b7 store', title: 'Green <Leaf>' }), /<h2 class="m-cmt__title" id="m-cmt-title" tabindex="-1">Green &lt;Leaf&gt;<\/h2>/);
  assert.match(headHtml(), /aria-label="Close the comments"/);
  assert.match(viewAsHtml('Drew <S>'), /Viewing as <b>Drew &lt;S&gt;<\/b>: comments are read only\./);
  assert.match(viewAsHtml(''), /Viewing as someone else: comments are read only\./);
  assert.match(viewAsHtml('x'), /role="status"/);
});

const T = [
  thread('1', [comment('1', 'Maya', 'Lapsed? <b>check</b>')], { changed_at: '2026-12-16T19:00:00Z', named: true }),
  thread('2', [comment('2', 'Sam', 'Done with this')], { app: 'build', kind: 'item', record: 'SKU1', label: 'Blue Dream 1g', state: 'resolved', changed_at: '2026-12-15T19:00:00Z', named: true }),
  thread('3', [comment('3', 'Tyler', 'Mine')], { app: 'build', kind: 'item', record: 'SKU2', label: 'OG Kush', changed_at: '2026-12-14T19:00:00Z' }),
  thread('4', [comment('4', 'Maya', 'old')], { app: 'spiff', kind: 'rep', record: 'drew', label: 'Drew', state: 'resolved', changed_at: '2026-12-01T19:00:00Z' }),
];

test('my threads: three columns, each thread one value in each; the menu lists what there is with how many', () => {
  assert.deepEqual(THREAD_COLUMNS.map((c) => c.key), ['state', 'named', 'app']);
  const [state, named, app] = THREAD_COLUMNS;
  assert.deepEqual(columnValues(T, state), [{ v: 'Open', n: 2 }, { v: 'Resolved', n: 2 }]);
  assert.deepEqual(columnValues(T, named), [{ v: 'Yes', n: 1 }, { v: 'No', n: 3 }], 'a resolved thread names no one now');
  assert.deepEqual(columnValues(T, app), [{ v: 'build', n: 2 }, { v: 'core', n: 1 }, { v: 'spiff', n: 1 }], 'apps in order');
  assert.deepEqual(columnValues([T[0]], state), [{ v: 'Open', n: 1 }], 'a value nobody holds is not listed');
});

test('my threads: the filters are the table menus\' ({ keep }); it opens on the open ones; clear means all', () => {
  assert.deepEqual(applyFilters(T, DEFAULT_FILTERS).map((t) => t.id), ['1', '3']);
  assert.deepEqual(applyFilters(T, { state: { keep: ['Resolved'] } }).map((t) => t.id), ['2', '4']);
  assert.deepEqual(applyFilters(T, { named: { keep: ['Yes'] } }).map((t) => t.id), ['1']);
  assert.deepEqual(applyFilters(T, { state: { keep: ['Open'] }, app: { keep: ['build'] } }).map((t) => t.id), ['3'], 'every column has to pass');
  assert.deepEqual(applyFilters(T, {}).map((t) => t.id), ['1', '2', '3', '4']);
  assert.equal(filtersOn(DEFAULT_FILTERS), true);
  assert.equal(filtersOn({}), false);
  assert.equal(filtersOn({ app: null }), false);
});

test('my threads: a thread is a row of the rail: its record, the last word, a tag, a check, grouped by app', () => {
  const row = threadItem(T[0]);
  assert.deepEqual(row, { id: '1', name: 'Green Leaf', group: 'core', done: false, detail: 'Maya: Lapsed? <b>check</b>', tag: { text: 'names you', tone: 'navy' }, href: T[0].link, keys: row.keys });
  assert.match(row.keys, /store C010447 core/);
  assert.equal(threadItem(T[1]).done, true);
  assert.equal(threadItem(T[1]).tag, null, 'resolved: no tag');
  assert.equal(threadItem(T[2]).tag, null);
  const long = threadItem(thread('8', [comment('8', 'Maya', 'word '.repeat(60))]));
  assert.ok(long.detail.length <= 'Maya: '.length + 90 && long.detail.endsWith('\u2026'), 'the line is cut with an ellipsis');
  const it = railItem(row);
  assert.equal(it.group, 'core');
  assert.deepEqual(it.tag, { text: 'names you', tone: 'navy' }, 'the rail takes it as it is');
  assert.deepEqual([...T].sort(byChange).map((t) => t.id), ['1', '2', '3', '4'], 'newest change first');
});

test('kit.css: the comments section is there, in the kit\'s own variables, no new colours; CRLF and ASCII kept', () => {
  const start = css.indexOf('/* ---------- Comments (Jared, Dec 16');
  const end = css.indexOf('/* ---------- Image field');
  assert.ok(start > 0 && end > start, 'one section, before the image field');
  const sec = css.slice(start, end);
  for (const c of ['.m-cmt-btn', '.m-cmt-btn__n', '.m-cmt-btn--named', '.m-cmt[open]', '.m-cmt__thread', '.m-cmt__pick', '.m-thr__heads']) assert.ok(sec.includes(c), c);
  assert.doesNotMatch(sec, /#[0-9a-f]{3,8}\b/i, 'only var(--m-...): no colour of its own');
  assert.match(sec, /\.m-cmt-btn\[hidden\] \{ display: none; \}/, 'all: unset would show a hidden button');
  assert.match(sec, /\.m-cmt-btn--quiet:not\(\.m-cmt-btn--open\) \{ display: none; \}/, 'a quiet count is drawn only with an open thread');
  assert.doesNotMatch(sec, /transition: all|overflow-x: auto|overflow: auto/, 'no sideways scroll, no "all" transition');
  assert.ok(css.split('\n').every((l) => l === '' || l.endsWith('\r')), 'kit.css keeps CRLF');
  assert.doesNotMatch(css, /[^\x00-\x7f]/, 'kit.css is ASCII');
});

test('maySee: a record is asked for once with the others of its kind beside it, kept five minutes; no answer is a no that is not kept', async () => {
  const { maySee } = await import('../src/comments.js');
  const rec = (id, kind = 'store') => ({ app: 'core', kind, id });
  let t = 0, fail = false; const asked = [];
  const may = maySee({ now: () => t, ask: async (q) => { asked.push(q); if (fail) throw new Error('down'); return q.ids.filter((x) => x !== 'C9'); } });
  const wait = may(rec('C1'), [rec('C1'), rec('C2'), rec('C9'), rec('SO1', 'so')]);
  assert.equal(typeof wait.then, 'function');
  assert.equal(await may(rec('C2')), true, 'on its way already: not asked again');
  assert.equal(await wait, true);
  assert.deepEqual(asked, [{ app: 'core', kind: 'store', ids: ['C1', 'C2', 'C9'] }], 'one ask, of one kind');
  assert.equal(may(rec('C2')), true, 'known: said at once');
  assert.equal(may(rec('C9')), false);
  t = 300_001;
  fail = true;
  assert.equal(await may(rec('C1')), false);
  fail = false;
  assert.equal(await may(rec('C1')), true, 'asked again after a failure');
  const many = Array.from({ length: 900 }, (_, i) => rec(`X${i}`));
  await may(rec('X899'), many);
  assert.equal(asked.at(-1).ids.length, 200);
  assert.equal(asked.at(-1).ids[0], 'X899', 'the one asked about is always in it');
});

test('arrivingThread: the thread an address opens; build\'s old numbers (#at=...&c=7) are build\'s own to open', async () => {
  const { arrivingThread } = await import('../src/comments.js');
  assert.equal(arrivingThread('https://core.woolyai.org/#rec=store:C1&c=12', 'core'), '12');
  assert.equal(arrivingThread('https://core.woolyai.org/#at=team&c=12', 'core'), '12');
  assert.equal(arrivingThread('https://build.woolyai.org/#rec=item:5&c=12', 'build'), '12');
  assert.equal(arrivingThread('https://build.woolyai.org/#at=items&sel=item:5&c=7', 'build'), null);
  assert.equal(arrivingThread('https://core.woolyai.org/#team', 'core'), null);
});

test('My threads: a row carries its thread\u2019s own link, for the right-click menu', () => {
  const t = { id: 12, app: 'core', kind: 'store', record: 'C1', label: 'Green Leaf', link: 'https://core.woolyai.org/#rec=store:C1&c=12', comments: [] };
  assert.equal(threadItem(t).href, t.link);
  assert.match(rowHtml(railItem(threadItem(t))), /data-m-href="https:\/\/core\.woolyai\.org\/#rec=store:C1&amp;c=12"/);
  assert.doesNotMatch(rowHtml({ id: '1', name: 'x' }), /data-m-href/);
});
