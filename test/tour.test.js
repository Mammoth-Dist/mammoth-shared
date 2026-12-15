import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tourKey, tourSteps, targetParts, placeCard, holeFor, clipTall, startTour, autoTour, findTarget } from '../public/tour.js';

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
