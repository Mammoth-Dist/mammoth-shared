import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tourKey, tourSteps, targetParts, placeCard, holeFor, clipTall, startTour, autoTour, findTarget,
  tourId, stepShows, dropSeenGroups, routeAt, sameRoute, atAddress, headerSteps, readRun, writeRun, clearRun, runMatches, wasSeen, localMarks, resumeTour, syncTours, tourSeen } from '../public/tour.js';

const view = { w: 1280, h: 800 }, card = { w: 340, h: 160 };
const box = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });

test('the seen mark: per app, tour and person, the email in lowercase', () => {
  assert.equal(tourKey('core', 'rep-1', 'Jane.Doe@Mammoth.org'), 'mammoth-tour:core:rep-1:jane.doe@mammoth.org');
  assert.equal(tourKey('spiff', undefined, ''), 'mammoth-tour:spiff:intro-1:someone');
  assert.notEqual(tourKey('core', 'rep-1', 'a@m.org'), tourKey('leads', 'rep-1', 'a@m.org'));
});

test('steps: a when() picks who sees a step', () => {
  const steps = [{ title: 'a' }, { title: 'b', when: (c) => c.admin }, { title: 'c', when: (c) => !c.admin }, null];
  assert.deepEqual(tourSteps(steps, { admin: true }).map((s) => s.title), ['a', 'b']);
  assert.deepEqual(tourSteps(steps, {}).map((s) => s.title), ['a', 'c']);
  assert.deepEqual(tourSteps(undefined), []);
});

test('a target in the header: each part inside the shadow root of the one before', () => {
  assert.deepEqual(targetParts('mammoth-header >>> .me'), ['mammoth-header', '.me']);
  assert.deepEqual(targetParts('#apps .app'), ['#apps .app']);
});

test('the card goes under what it shows, its point under the middle of it', () => {
  const p = placeCard(box(100, 100, 200, 40), card, view);
  assert.equal(p.side, 'below');
  assert.equal(p.x, 100);
  assert.equal(p.y, 100 + 40 + 6 + 12);
  assert.equal(p.arrow, 100);
});

test('no room under it: over it; then beside it; failing all, the bottom right', () => {
  assert.equal(placeCard(box(100, 700, 200, 60), card, view).side, 'above');
  const tall = box(100, 40, 300, 720);
  const r = placeCard(tall, card, view);
  assert.equal(r.side, 'right');
  assert.equal(r.x, 100 + 300 + 6 + 12);
  assert.equal(placeCard(box(900, 40, 360, 720), card, view).side, 'left');
  const full = placeCard(box(10, 10, 1260, 780), card, view);
  assert.equal(full.side, 'over');
  assert.deepEqual([full.x, full.y], [1280 - 340 - 16, 800 - 160 - 16]);
});

test('the card stays on the screen, and its point stays on the card', () => {
  const p = placeCard(box(1200, 100, 60, 30), card, view);
  assert.equal(p.x, 1280 - 340 - 16);
  assert.ok(p.arrow <= 340 - 14 && p.arrow >= 14);
});

test('nothing to show: the card in the middle, no point', () => {
  const p = placeCard(null, card, view);
  assert.deepEqual(p, { x: 470, y: 320, side: 'alone', arrow: null });
});

test('the hole: a little room round the target, kept inside the window', () => {
  assert.deepEqual(holeFor(box(100, 100, 200, 40), view), { x: 94, y: 94, w: 212, h: 52 });
  assert.deepEqual(holeFor(box(-20, 0, 100, 30), view), { x: 2, y: 2, w: 84, h: 34 });
});

test('outside a page it does nothing and throws nothing', async () => {
  assert.equal(await startTour({ app: 'core', steps: [{ title: 'x' }] }), 'skipped');
  assert.equal(await autoTour({ app: 'core', steps: [{ title: 'x' }] }), 'skipped');
  assert.equal(findTarget('.x'), null);
});

test('something taller than half the window: its top part is shown, and the card goes under it', () => {
  const r = clipTall(box(100, 120, 900, 1400), view);
  assert.equal(r.top, 120);
  assert.equal(r.bottom, 120 + 800 * 0.42);
  assert.equal(placeCard(r, card, view).side, 'below');
  const small = box(0, 0, 10, 10);
  assert.equal(clipTall(small, view), small);
  assert.equal(clipTall(null, view), null);
});

test('the tour file is served with the rest of the browser half, and exported for apps that build with the kit', async () => {
  const pkg = JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')));
  assert.equal(pkg.exports['./tour'], './public/tour.js');
});

test('on a phone (390 wide) the card docks the full width: bottom, or top when what it shows is low', () => {
  const phone = { w: 390, h: 844, top: 56 }, c = { w: 366, h: 170 };
  const high = placeCard(box(20, 120, 200, 40), c, phone);
  assert.deepEqual(high, { x: 12, y: 844 - 170 - 12, side: 'docked', arrow: null });
  assert.ok(high.x + c.w <= phone.w - 12, 'nothing past the right edge');
  const low = placeCard(box(20, 700, 200, 40), c, phone);
  assert.deepEqual(low, { x: 12, y: 56 + 12, side: 'docked', arrow: null });
  assert.equal(placeCard(null, c, phone).side, 'docked');
  assert.equal(placeCard(box(20, 120, 200, 40), card, { w: 721, h: 800 }).side, 'below', 'over 720 it sits beside');
});

// ---------- kit 1.0.41: one tour per role, across screens ----------
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
};

test('a step with a role shows only to that role: admin means an admin or an owner; a list works', () => {
  const steps = [{ title: 'all' }, { title: 'admin', role: 'admin' }, { title: 'lead', role: ['director', 'leadership'] }, { title: 'when', role: 'admin', when: (c) => c.goals }];
  const names = (ctx) => tourSteps(steps, ctx).map((x) => x.title);
  assert.deepEqual(names({ role: 'rep', admin: false }), ['all']);
  assert.deepEqual(names({ role: 'admin', admin: true }), ['all', 'admin']);
  assert.deepEqual(names({ role: 'admin', admin: true, goals: true }), ['all', 'admin', 'when']);
  assert.deepEqual(names({ role: 'director', admin: false }), ['all', 'lead']);
  assert.deepEqual(names({ owner: true }), ['all', 'admin'], 'an owner is an admin when nothing says otherwise');
  assert.deepEqual(names({ role: 'admin' }), ['all', 'admin']);
  assert.equal(stepShows(null, {}), false);
  assert.equal(stepShows({ role: 'admin' }, { admin: false, owner: true }), false, 'admin: false wins');
});

test('a step with no route stays where the nearest earlier route put it', () => {
  const steps = [{ title: 'a' }, { title: 'b', route: 'team' }, { title: 'c' }, { title: 'd', route: { page: 'goals' } }, { title: 'e' }];
  assert.equal(routeAt(steps, 0), undefined, 'nothing yet: wherever the page is');
  assert.equal(routeAt(steps, 1), 'team');
  assert.equal(routeAt(steps, 2), 'team');
  assert.deepEqual(routeAt(steps, 4), { page: 'goals' });
  assert.deepEqual(routeAt(steps, 99), { page: 'goals' }, 'past the end looks at the last');
  assert.equal(routeAt([], 0), undefined);
});

test('two routes are the same place when what is in them is the same', () => {
  assert.equal(sameRoute('team', 'team'), true);
  assert.equal(sameRoute({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }), true);
  assert.equal(sameRoute({ a: 1 }, { a: 2 }), false);
  assert.equal(sameRoute({ a: 1 }, { a: 1, b: 2 }), false);
  assert.equal(sameRoute('team', undefined), false);
  assert.equal(sameRoute(null, undefined), false);
});

test('an address route is read off where the page is', () => {
  const at = { pathname: '/settings/people', search: '?app=core', hash: '#x' };
  assert.equal(atAddress('/settings/people', at), true);
  assert.equal(atAddress('/settings/people/', at), true);
  assert.equal(atAddress('/settings/email', at), false);
  assert.equal(atAddress('/settings/people?app=core', at), true);
  assert.equal(atAddress('/settings/people?app=build', at), false);
  assert.equal(atAddress('/?apps', { pathname: '/', search: '?apps&from=core', hash: '' }), true, 'a query part it names is there; others do not matter');
  assert.equal(atAddress('/?apps', { pathname: '/', search: '', hash: '' }), false);
  assert.equal(atAddress('#x', at), true);
  assert.equal(atAddress('#y', at), false);
  assert.equal(atAddress('/', { pathname: '/', search: '', hash: '' }), true);
  assert.equal(atAddress('team', at), false, 'a name the app knows is not an address');
  assert.equal(atAddress({ page: 'x' }, at), false);
});

test('a block seen once is left out of the next tour (the header, once per person)', () => {
  const steps = [{ title: 'a' }, ...headerSteps(), { title: 'done' }];
  assert.equal(dropSeenGroups(steps, () => false).length, 2 + 5);
  assert.deepEqual(dropSeenGroups(steps, (g) => g === 'header').map((s) => s.title), ['a', 'done']);
  assert.deepEqual(dropSeenGroups(steps, (g) => g === 'other').length, 7);
  assert.deepEqual(dropSeenGroups(undefined, () => true), []);
});

test('the header block: five steps in one place, each in the header, each in the header group', () => {
  const h = headerSteps();
  assert.equal(h.length, 5);
  assert.deepEqual(h.map((s) => s.at.replace('mammoth-header >>> ', '')), ['[data-act="switcher"]', '[data-act="search"]', '[data-act="link"]', '[data-act="bell"]', '[data-act="account"]']);
  for (const s of h) {
    assert.equal(s.group, 'header');
    assert.match(s.at, /^mammoth-header >>> \[data-act="[a-z]+"\]$/);
    assert.match(s.title, /^[a-z ]+$/, 'a lowercase title');
    assert.ok(s.body.length > 10 && s.body.length < 110, 'one short sentence');
  }
  assert.notEqual(headerSteps()[0], headerSteps()[0], 'a fresh list each time, so an app can change its own');
  assert.equal(tourSteps(h, {}).length, 5, 'all five when nothing is known');
});

test('the header block leaves out the switcher for someone with one app (umbrella always has it); the link button is there but on a phone', () => {
  const titles = (ctx) => tourSteps(headerSteps(), ctx).map((s) => s.title);
  const two = { me: { apps: [{ app: 'core', role: 'rep' }, { app: 'spiff', role: 'rep' }] }, app: 'core' };
  const one = { me: { apps: [{ app: 'core', role: 'rep' }, { app: 'spiff' }] }, app: 'core' };
  assert.ok(titles(two).includes('switch apps'));
  assert.ok(!titles(one).includes('switch apps'));
  assert.ok(titles({ ...one, app: 'umbrella' }).includes('switch apps'));
  assert.equal(titles(one).length, 4);
});

test('where a run has got to is kept for 30 minutes, for that app, tour, person and number of steps', () => {
  const store = memory(), t0 = 1_000_000;
  assert.equal(readRun(store, t0), null);
  writeRun(store, { app: 'umbrella', id: 'everyone-1', i: 4, n: 11, route: '/email-settings', from: 'auto', who: 'a@m.org', groups: ['header'] }, t0);
  const run = readRun(store, t0 + 60_000);
  assert.deepEqual([run.app, run.id, run.i, run.n, run.from, run.t], ['umbrella', 'everyone-1', 4, 11, 'auto', t0]);
  assert.deepEqual(run.groups, ['header'], 'the blocks shown so far go with it: the header is marked seen when the tour ends on another page');
  assert.equal(readRun(store, t0 + 30 * 60 * 1000 + 1), null, 'ignored after 30 minutes');
  assert.ok(readRun(store, t0 + 29 * 60 * 1000));
  assert.equal(readRun(store, t0 - 5 * 60 * 1000), null, 'a clock set back is not trusted');
  assert.equal(runMatches(run, { app: 'umbrella', id: 'everyone-1', who: 'A@M.org', n: 11 }), true);
  assert.equal(runMatches(run, { app: 'core', id: 'everyone-1', n: 11 }), false, 'another app');
  assert.equal(runMatches(run, { app: 'umbrella', id: 'salesops-1', n: 11 }), false, 'another tour');
  assert.equal(runMatches(run, { app: 'umbrella', id: 'everyone-1', who: 'b@m.org', n: 11 }), false, 'another person');
  assert.equal(runMatches(run, { app: 'umbrella', id: 'everyone-1', n: 9 }), false, 'the tour has changed since');
  assert.equal(runMatches({ ...run, i: 11 }, { app: 'umbrella', id: 'everyone-1', n: 11 }), false, 'a step that no longer exists');
  clearRun(store);
  assert.equal(readRun(store, t0), null);
});

test('a run that is not what it should be is ignored, and a store that throws changes nothing', () => {
  assert.equal(readRun(memory({ 'mammoth-tour-run': 'not json' })), null);
  assert.equal(readRun(memory({ 'mammoth-tour-run': JSON.stringify({ app: 'core', id: 'x', i: -1, t: Date.now() }) })), null);
  assert.equal(readRun(memory({ 'mammoth-tour-run': JSON.stringify({ app: 'core', id: 'x', i: 1 }) })), null, 'no time');
  const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
  assert.equal(readRun(bad), null);
  assert.doesNotThrow(() => { writeRun(bad, { app: 'a', id: 'b', i: 0 }); clearRun(bad); writeRun(null, {}); clearRun(null); });
});

test('seen: umbrella’s marks when it has answered with them, the browser’s own when it has not', () => {
  const store = memory({ [tourKey('core', 'rep-1', 'a@m.org')]: JSON.stringify({ outcome: 'finished' }) });
  assert.equal(tourId('core', 'rep-2'), 'core:rep-2');
  assert.equal(tourId(undefined, undefined), 'app:intro-1');
  // umbrella answered: its tours are what count (this browser's mark is sent up by syncTours, below)
  assert.equal(wasSeen({ tours: { 'core:rep-2': { o: 'finished' } }, store, app: 'core', id: 'rep-2', who: 'a@m.org' }), true);
  assert.equal(wasSeen({ tours: {}, store, app: 'core', id: 'rep-1', who: 'a@m.org' }), false);
  // umbrella didn't (an older one, or the request failed): the browser's
  assert.equal(wasSeen({ tours: undefined, store, app: 'core', id: 'rep-1', who: 'a@m.org' }), true);
  assert.equal(wasSeen({ tours: null, store, app: 'core', id: 'rep-1', who: 'someone@else.org' }), false);
  assert.equal(wasSeen({ tours: [], store, app: 'core', id: 'rep-1', who: 'a@m.org' }), true, 'a list is not tours');
  assert.equal(wasSeen({ app: 'core', id: 'rep-1' }), false);
});

test('replaces: someone who saw an old tour does not get the new one on its own', () => {
  const tours = { 'core:rep-1': { o: 'skipped' } };
  assert.equal(wasSeen({ tours, app: 'core', id: 'rep-2' }), false);
  assert.equal(wasSeen({ tours, app: 'core', id: 'rep-2', replaces: ['rep-1'] }), true);
  assert.equal(wasSeen({ tours, app: 'core', id: 'rep-2', replaces: ['lead-1'] }), false);
  assert.equal(wasSeen({ tours: {}, app: 'umbrella', id: 'everyone-1', replaces: ['hub-1', 'email-settings-1'] }), false);
  assert.equal(wasSeen({ tours: { 'umbrella:email-settings-1': {} }, app: 'umbrella', id: 'everyone-1', replaces: ['hub-1', 'email-settings-1'] }), true);
  const store = memory({ [tourKey('core', 'rep-1', 'a@m.org')]: '{}' });
  assert.equal(wasSeen({ store, app: 'core', id: 'rep-2', who: 'a@m.org', replaces: ['rep-1'] }), true, 'from the browser too');
});

test('the first time a browser meets umbrella, the marks it holds for this person are found, with their blocks', () => {
  const store = memory({
    [tourKey('core', 'rep-1', 'A@m.org')]: JSON.stringify({ outcome: 'skipped', at: '2026-12-10T10:00:00.000Z' }),
    [tourKey('umbrella', 'hub-1', 'a@m.org')]: JSON.stringify({ outcome: 'finished', at: '2026-12-11T10:00:00.000Z' }),
    [tourKey('core', 'rep-1', 'b@m.org')]: JSON.stringify({ outcome: 'finished' }),
    'mammoth-tour-group:header:a@m.org': '2026-12-12T10:00:00.000Z',
    'mammoth-tour-run': '{}',
    'mammoth-theme': 'dark',
    'ecomm:tour:intro-1:7': '1',
  });
  assert.deepEqual(localMarks(store, 'a@m.org'), {
    'core:rep-1': { o: 'skipped', at: '2026-12-10T10:00:00.000Z' },
    'umbrella:hub-1': { o: 'finished', at: '2026-12-11T10:00:00.000Z' },
    header: { o: 'finished', at: '2026-12-12T10:00:00.000Z' },
  });
  assert.deepEqual(localMarks(store, ''), {});
  assert.deepEqual(localMarks(null, 'a@m.org'), {});
  assert.deepEqual(localMarks(memory({ [tourKey('Core App', 'x', 'a@m.org')]: '{}' }), 'a@m.org'), {}, 'a name umbrella would refuse is not sent');
});

test('outside a page the new calls do nothing and throw nothing', async () => {
  assert.equal(await resumeTour([{ app: 'core', id: 'x', steps: [{ title: 'x' }] }]), 'none');
  assert.equal(await syncTours({ who: 'a@m.org' }), false);
  assert.equal(tourSeen({ app: 'core', id: 'rep-1', who: 'a@m.org' }), false);
});

test('the tour file keeps to the kit’s motion rule: it animates nothing, and has no timers but its own waiting', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../public/tour.js', import.meta.url), 'utf8'));
  assert.doesNotMatch(src, /@keyframes|transition\s*:|animation\s*:|\.animate\(|behavior:\s*'smooth'/);
});
