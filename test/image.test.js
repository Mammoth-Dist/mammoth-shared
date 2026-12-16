import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  imageSpec, fileProblem, loadSize, pngName, base64Of, isSolid, borderColour, contentBox, removeBackground, whiten, hasAccents,
  squareAround, clampBox, fitBox, stageGeom, handlesFor, hitBox, dragBox, nudgeBox, outSize, resizeSteps, readout, OUT, MAX_SIDE, VECTOR_SIDE,
} from '../src/image.js';

// a picture w by h, every pixel `bg` ([r, g, b, a]), then `paint(set)` to draw on it
function pic(w, h, bg, paint = () => {}) {
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, c) => { const i = (y * w + x) * 4; data.set(c, i); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(x, y, bg);
  paint(set);
  return { data, width: w, height: h };
}
const block = (set, x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, c); };
const px = (img, x, y) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
const CLEAR = [0, 0, 0, 0], WHITE = [255, 255, 255, 255], BLACK = [0, 0, 0, 255], GREEN = [20, 160, 60, 255];

test('a field\'s spec: a logo is 72 px high and at most 600 wide, a mark 96 square, and the tools are the ones named', () => {
  assert.deepEqual(imageSpec({}), { kind: 'logo', out: { height: 72, maxWidth: 600 }, tools: ['trim', 'whole', 'removeBackground'], theme: 'light', from: '' });
  assert.deepEqual(OUT.mark, { square: 96 });
  const dark = imageSpec({ kind: 'logo', out: { height: 40, maxWidth: 300 }, tools: ['whiteVersion', 'trim', 'nope'], theme: 'dark', from: 'logoL' });
  assert.deepEqual(dark, { kind: 'logo', out: { height: 40, maxWidth: 300 }, tools: ['trim', 'whiteVersion'], theme: 'dark', from: 'logoL' });
  assert.deepEqual(imageSpec({ kind: 'mark' }).out, { square: 96 });
  assert.equal(imageSpec({ out: { square: 64 } }).kind, 'mark', 'a square size alone says it is a mark');
  assert.deepEqual(imageSpec({ kind: 'mark', out: { square: 64 } }).out, { square: 64 });
  assert.deepEqual(imageSpec({ kind: 'logo', out: { square: 64 } }).out, { height: 72, maxWidth: 600 }, 'kind wins over a stray size');
  assert.deepEqual(imageSpec({ out: { height: 'big', maxWidth: 99999 } }).out, { height: 72, maxWidth: 600 }, 'nonsense falls back');
  assert.deepEqual(imageSpec({ tools: [] }).tools, []);
});

test('files: an image up to 8 MB; the picture is read at 2,400 px at most and a drawing at 1,600', () => {
  assert.equal(fileProblem({ type: 'image/png', size: 1000 }), '');
  assert.equal(fileProblem({ type: 'image/svg+xml', size: 1000 }), '');
  assert.match(fileProblem({ type: 'application/pdf', size: 10 }), /not an image/);
  assert.match(fileProblem({ type: '', size: 10 }), /not an image/);
  assert.match(fileProblem({ type: 'image/png', size: 8 * 1024 * 1024 + 1 }), /over 8 MB/);
  assert.deepEqual(loadSize(4000, 1000), { w: MAX_SIDE, h: 600 });
  assert.deepEqual(loadSize(800, 200), { w: 800, h: 200 }, 'a small picture is not stretched');
  assert.deepEqual(loadSize(0, 0), { w: 1200, h: 300 }, 'no size of its own');
  assert.deepEqual(loadSize(100, 25, { vector: true }), { w: VECTOR_SIDE, h: 400 }, 'a drawing is read crisp');
});

test('the answer: the file\'s name as a .png, the PNG in base64 without its prefix', () => {
  assert.equal(pngName('Brand Logo.svg'), 'Brand Logo.png');
  assert.equal(pngName('a/b\\c<d>.jpeg'), 'a-b-c-d-.png');
  assert.equal(pngName('noext'), 'noext.png');
  assert.equal(pngName(''), 'image.png');
  assert.equal(pngName(undefined), 'image.png');
  assert.equal(pngName('.png'), 'image.png');
  assert.equal(base64Of('data:image/png;base64,iVBOR'), 'iVBOR');
});

test('a flat picture is told from a see-through one, and the drawing is found in either', () => {
  const clear = pic(40, 20, CLEAR, (set) => block(set, 5, 4, 10, 6, BLACK));
  assert.equal(isSolid(clear), false);
  assert.deepEqual(contentBox(clear), { x: 5, y: 4, w: 10, h: 6 });
  const flat = pic(40, 20, WHITE, (set) => block(set, 12, 3, 8, 9, [200, 30, 30, 255]));
  assert.equal(isSolid(flat), true);
  assert.deepEqual(contentBox(flat), { x: 12, y: 3, w: 8, h: 9 });
  // a stray see-through pixel or two (under half a percent) is still a flat picture
  const nearly = pic(40, 20, WHITE, (set) => set(0, 0, CLEAR));
  assert.equal(isSolid(nearly), true);
  assert.equal(isSolid({ data: new Uint8ClampedArray(0), width: 0, height: 0 }), false);
  // nothing drawn: all of it
  assert.deepEqual(contentBox(pic(10, 6, CLEAR)), { x: 0, y: 0, w: 10, h: 6 });
  assert.deepEqual(contentBox(pic(10, 6, WHITE)), { x: 0, y: 0, w: 10, h: 6 });
});

test('the background colour is the median round the edge, so a mark in the corner does not move it', () => {
  const img = pic(20, 20, [240, 240, 240, 255], (set) => block(set, 0, 0, 3, 3, BLACK));
  assert.deepEqual(borderColour(img), [240, 240, 240]);
});

test('taking the background out: what joins the edge goes, a white inside the drawing stays, the input is left alone', () => {
  // a black square outline on white, with white inside it
  const img = pic(30, 30, WHITE, (set) => { block(set, 8, 8, 14, 14, BLACK); block(set, 11, 11, 8, 8, WHITE); });
  const before = Uint8ClampedArray.from(img.data);
  const out = removeBackground(img);
  assert.equal(px(out, 0, 0)[3], 0, 'the corner is background');
  assert.equal(px(out, 29, 29)[3], 0);
  assert.equal(px(out, 15, 15)[3], 255, 'the white inside the outline stays white and opaque');
  assert.deepEqual(px(out, 15, 15).slice(0, 3), [255, 255, 255]);
  assert.deepEqual(px(out, 9, 15), BLACK, 'the ink is untouched');
  assert.deepEqual([...img.data], [...before], 'the picture given is not changed');
  assert.equal(out.width, 30);
});

test('taking the background out keeps a soft edge: a half-mixed pixel becomes part see-through, not a halo', () => {
  const img = pic(20, 10, WHITE, (set) => { block(set, 6, 2, 8, 6, BLACK); set(5, 4, [128, 128, 128, 255]); });
  const out = removeBackground(img), [r, g, b, a] = px(out, 5, 4);
  assert.ok(a > 100 && a < 160, `about half see-through, not ${a}`);
  assert.ok(r < 20 && g < 20 && b < 20, 'and its colour is the ink\'s, not grey');
});

test('the white version: ink becomes white and opaque, paper see-through; colour accents can be kept', () => {
  const img = pic(20, 10, WHITE, (set) => { block(set, 2, 2, 6, 6, BLACK); block(set, 12, 2, 4, 6, GREEN); });
  const w = whiten(img);
  assert.deepEqual(px(w, 4, 4), WHITE, 'black ink: white, opaque');
  assert.equal(px(w, 0, 0)[3], 0, 'paper: gone');
  assert.deepEqual(px(w, 13, 4).slice(0, 3), [255, 255, 255], 'colour ink is white too');
  assert.ok(px(w, 13, 4)[3] > 200);
  const keep = whiten(img, true);
  assert.deepEqual(px(keep, 13, 4), GREEN, 'or keeps its colour when asked');
  assert.deepEqual(px(keep, 4, 4), WHITE);
  // a see-through picture keeps its see-through parts
  const t = pic(10, 10, CLEAR, (set) => block(set, 2, 2, 4, 4, [30, 40, 50, 255]));
  const tw = whiten(t);
  assert.equal(px(tw, 0, 0)[3], 0);
  assert.deepEqual(px(tw, 3, 3), WHITE, 'a dark mid-tone ink comes out fully opaque');
});

test('colour accents are worth keeping when there is a little of them, not none and not most', () => {
  const grey = pic(20, 20, WHITE, (set) => block(set, 2, 2, 16, 16, BLACK));
  assert.equal(hasAccents(grey), false);
  const some = pic(20, 20, WHITE, (set) => { block(set, 2, 2, 16, 16, BLACK); block(set, 2, 2, 4, 4, GREEN); });
  assert.equal(hasAccents(some), true);
  const mostly = pic(20, 20, WHITE, (set) => block(set, 2, 2, 16, 16, GREEN));
  assert.equal(hasAccents(mostly), false);
});

test('the frame: a logo is trimmed to the drawing with a 2% margin and stays in the picture; a mark gets a square with room', () => {
  const img = pic(200, 100, CLEAR, (set) => block(set, 50, 20, 100, 50, BLACK));
  assert.deepEqual(fitBox('trim', img, 'logo'), { x: 49, y: 19, w: 102, h: 52 }, '2% of 50 high is 1 px each side');
  assert.deepEqual(fitBox('whole', img, 'logo'), { x: 0, y: 0, w: 200, h: 100 });
  const m = fitBox('trim', img, 'mark');
  assert.equal(m.w, m.h);
  assert.ok(Math.abs(m.w - 112) < 1e-9, '100 wide plus 6% each side');
  assert.ok(Math.abs(m.x + m.w / 2 - 100) < 1e-9 && Math.abs(m.y + m.h / 2 - 45) < 1e-9, 'centred on the drawing');
  // a wide picture as a mark: its whole length in the square, so the frame runs past the picture
  const whole = fitBox('whole', img, 'mark');
  assert.deepEqual(whole, { x: 0, y: -50, w: 200, h: 200 });
  // the drawing at the very edge: the logo's margin cannot leave the picture
  const edge = pic(20, 20, CLEAR, (set) => block(set, 0, 0, 20, 20, BLACK));
  assert.deepEqual(fitBox('trim', edge, 'logo'), { x: 0, y: 0, w: 20, h: 20 });
});

test('clampBox: a logo stays inside and no smaller than 8 px; a mark stays square, centred inside the picture', () => {
  assert.deepEqual(clampBox({ x: -5, y: 90, w: 50, h: 30 }, 100, 100, 'logo'), { x: 0, y: 70, w: 50, h: 30 });
  assert.deepEqual(clampBox({ x: 10, y: 10, w: 2, h: 3 }, 100, 100, 'logo'), { x: 10, y: 10, w: 8, h: 8 });
  assert.deepEqual(clampBox({ x: 0, y: 0, w: 500, h: 500 }, 100, 80, 'logo'), { x: 0, y: 0, w: 100, h: 80 });
  const m = clampBox({ x: 10, y: 10, w: 40, h: 20 }, 100, 100, 'mark');
  assert.deepEqual(m, { x: 10, y: 0, w: 40, h: 40 }, 'the longer side, about the same centre');
  assert.equal(clampBox({ x: 0, y: 0, w: 1, h: 1 }, 100, 100, 'mark').w, 8);
  assert.equal(clampBox({ x: 0, y: 0, w: 900, h: 900 }, 100, 80, 'mark').w, 200, 'no more than twice the long side');
  assert.deepEqual(squareAround({ x: 10, y: 10, w: 20, h: 10 }, 0), { x: 10, y: 5, w: 20, h: 20 });
});

test('dragging: the body moves the frame, a handle resizes it, empty space draws a new one, and a mark stays square', () => {
  const box = { x: 20, y: 20, w: 40, h: 20 }, at = (x, y) => ({ x, y });
  assert.deepEqual(dragBox({ mode: 'move', start: at(30, 30), box }, at(40, 35), 'logo', 200, 100), { x: 30, y: 25, w: 40, h: 20 });
  assert.deepEqual(dragBox({ mode: 'move', start: at(30, 30), box }, at(500, 500), 'logo', 200, 100), { x: 160, y: 80, w: 40, h: 20 }, 'it cannot leave the picture');
  assert.deepEqual(dragBox({ mode: 'e', start: at(60, 30), box }, at(90, 30), 'logo', 200, 100), { x: 20, y: 20, w: 70, h: 20 });
  assert.deepEqual(dragBox({ mode: 'nw', start: at(20, 20), box }, at(10, 5), 'logo', 200, 100), { x: 10, y: 5, w: 50, h: 35 });
  assert.deepEqual(dragBox({ mode: 'w', start: at(20, 30), box }, at(70, 30), 'logo', 200, 100), { x: 60, y: 20, w: 10, h: 20 }, 'dragged past the other edge: it flips');
  assert.deepEqual(dragBox({ mode: 'new', start: at(100, 50), box }, at(150, 60), 'logo', 200, 100), { x: 100, y: 50, w: 50, h: 10 });
  assert.deepEqual(dragBox({ mode: 'new', start: at(100, 50), box }, at(80, 40), 'logo', 200, 100), { x: 80, y: 40, w: 20, h: 10 }, 'up and to the left');
  const sq = { x: 20, y: 20, w: 40, h: 40 };
  const grown = dragBox({ mode: 'se', start: at(60, 60), box: sq }, at(90, 70), 'mark', 200, 200);
  assert.deepEqual(grown, { x: 20, y: 20, w: 70, h: 70 }, 'the longer pull, held square, its far corner fixed');
  const fromNw = dragBox({ mode: 'nw', start: at(20, 20), box: sq }, at(10, 15), 'mark', 200, 200);
  assert.deepEqual(fromNw, { x: 10, y: 10, w: 50, h: 50 });
  const fresh = dragBox({ mode: 'new', start: at(100, 100), box: sq }, at(120, 110), 'mark', 200, 200);
  assert.equal(fresh.w, fresh.h);
});

test('what the pointer is on: a handle within reach, else the frame, else nothing; a mark has only its corners', () => {
  const box = { x: 20, y: 20, w: 40, h: 20 };
  assert.equal(hitBox(box, { x: 21, y: 19 }, 'logo', 3), 'nw');
  assert.equal(hitBox(box, { x: 60, y: 30 }, 'logo', 3), 'e');
  assert.equal(hitBox(box, { x: 40, y: 20 }, 'logo', 3), 'n');
  assert.equal(hitBox(box, { x: 40, y: 30 }, 'logo', 3), 'move');
  assert.equal(hitBox(box, { x: 100, y: 100 }, 'logo', 3), null);
  assert.equal(hitBox(box, { x: 60, y: 30 }, 'mark', 3), 'move', 'a mark has no edge handles');
  assert.equal(handlesFor('logo').length, 8);
  assert.deepEqual(handlesFor('mark').map(([k]) => k), ['nw', 'ne', 'se', 'sw']);
});

test('arrow keys move the frame, Alt resizes it, other keys do nothing', () => {
  const box = { x: 20, y: 20, w: 40, h: 20 };
  assert.deepEqual(nudgeBox(box, 'ArrowRight', {}, 2, 'logo', 200, 100), { x: 22, y: 20, w: 40, h: 20 });
  assert.deepEqual(nudgeBox(box, 'ArrowUp', {}, 10, 'logo', 200, 100), { x: 20, y: 10, w: 40, h: 20 });
  assert.deepEqual(nudgeBox(box, 'ArrowRight', { alt: true }, 5, 'logo', 200, 100), { x: 20, y: 20, w: 45, h: 20 });
  assert.deepEqual(nudgeBox({ x: 20, y: 20, w: 40, h: 40 }, 'ArrowDown', { alt: true }, 5, 'mark', 200, 200), { x: 20, y: 20, w: 45, h: 45 }, 'a mark grows square from its corner');
  assert.equal(nudgeBox(box, 'a', {}, 5, 'logo', 200, 100), box);
  assert.deepEqual(nudgeBox({ x: 0, y: 0, w: 40, h: 20 }, 'ArrowLeft', {}, 5, 'logo', 200, 100), { x: 0, y: 0, w: 40, h: 20 }, 'held inside');
});

test('what is stored: a logo 72 high, as wide as its shape gives, no wider than 600; a mark 96 square', () => {
  assert.deepEqual(outSize('logo', { x: 0, y: 0, w: 400, h: 100 }, OUT.logo), { w: 288, h: 72 });
  assert.deepEqual(outSize('logo', { x: 0, y: 0, w: 2000, h: 100 }, OUT.logo), { w: 600, h: 30 }, 'a very wide logo gives up height instead');
  assert.deepEqual(outSize('logo', { x: 0, y: 0, w: 1, h: 100 }, OUT.logo), { w: 1, h: 72 });
  assert.deepEqual(outSize('logo', { x: 0, y: 0, w: 100, h: 100 }, { height: 40, maxWidth: 300 }), { w: 40, h: 40 });
  assert.deepEqual(outSize('mark', { x: 0, y: 0, w: 333, h: 333 }, OUT.mark), { w: 96, h: 96 });
  assert.deepEqual(outSize('mark', { x: 0, y: 0, w: 333, h: 333 }, { square: 64 }), { w: 64, h: 64 });
});

test('a large reduction goes down by halves until it is under 2.2 times the size it ends at', () => {
  assert.deepEqual(resizeSteps(500, 125, 288), []);
  assert.deepEqual(resizeSteps(700, 175, 288), [{ w: 350, h: 88 }]);
  assert.deepEqual(resizeSteps(2400, 600, 288).map((s) => s.w), [1200, 600], '8.3 times, 4.2 times, then 2.1: done');
  assert.deepEqual(resizeSteps(100, 100, 96), []);
});

test('what the dialog says: kept, stored at, and a warning when the frame is under the size stored', () => {
  assert.deepEqual(readout('logo', { x: 0, y: 0, w: 640, h: 160 }, OUT.logo), { kept: { w: 640, h: 160 }, ratio: 4, stored: { w: 288, h: 72 }, soft: false, shortSide: 160, need: 72 });
  const soft = readout('logo', { x: 0, y: 0, w: 100, h: 40.4 }, OUT.logo);
  assert.equal(soft.soft, true); assert.equal(soft.shortSide, 40); assert.equal(soft.ratio, 2.5);
  const mark = readout('mark', { x: 0, y: 0, w: 50, h: 50 }, OUT.mark);
  assert.equal(mark.soft, true); assert.equal(mark.ratio, null); assert.deepEqual(mark.stored, { w: 96, h: 96 });
  assert.equal(readout('mark', { x: 0, y: 0, w: 96, h: 96 }, OUT.mark).soft, false);
});

test('the stage draws the picture whole with room round it, a mark with more, centred', () => {
  const g = stageGeom(500, 300, 1000, 250, 'logo');
  assert.ok(Math.abs(g.s - 0.45) < 1e-9, 'the width decides: 90% of 500 over 1000');
  assert.ok(Math.abs(g.ox - 25) < 1e-9 && Math.abs(g.oy - (300 - 250 * 0.45) / 2) < 1e-9);
  const m = stageGeom(400, 400, 100, 100, 'mark');
  assert.ok(Math.abs(m.s - 2.72) < 1e-9, '68% of 400 over 100');
  assert.ok(Math.abs(m.ox - 64) < 1e-9);
});
