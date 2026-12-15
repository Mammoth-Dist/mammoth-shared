// Redraws umbrella's two animations (header, still) in src/anim.js from the umbrella mark in src/marks.js.
// Run: node scripts/umbrella-anim.mjs   (safe to run again: it gives the same file)
// The rain, splashes and rise are left as they are; only the umbrella's own shapes and the frame around the scene change:
//  - the shapes are the mark's near-white and blue ones (dark: true), with fixed colours: every place the animation is
//    shown (sign-in panel, home card stage, header bar) is black, so the old var(--m-ink) fill was black on black in a
//    light theme.
//  - still: the frame is 300 x 112, tall enough for the whole umbrella (it was 300 x 70, which cut it off at the bottom).
//  - header: the bar is a short strip, so the whole 300 x 112 scene sits in the 300 x 70 frame at 0.625 and centred.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mark } from '../src/marks.js';

const FILE = fileURLToPath(new URL('../src/anim.js', import.meta.url));
const SCENE_H = 112, STRIP_H = 70, SCENE_W = 300, K = STRIP_H / SCENE_H;
const UMBRELLA = /<g transform="translate\(150 5\) scale\(3\.1\) translate\(-24 -7\)">.*?<\/g>/;
const FRAME = 'display: block; overflow: hidden';

const shapes = mark('umbrella', { dark: true, label: false }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const group = `<g transform="translate(150 5) scale(3.1) translate(-24 -7)">${shapes}</g>`;

/** One animation's svg: the scene (rain, umbrella, splashes) in its frame. */
function redraw(svg, kind) {
  const m = svg.match(/^<svg [^>]*>(.*)<\/svg>$/s);
  let scene = m[1];
  if (scene.startsWith('<svg data-scene')) scene = scene.replace(/^<svg data-scene[^>]*>/, '').replace(/<\/svg>$/, '');   // the strip's wrapper, from an earlier run
  if (!UMBRELLA.test(scene)) throw new Error('umbrella group not found');
  scene = scene.replace(UMBRELLA, () => group);
  if (kind === 'still') return `<svg aria-hidden="true" viewBox="0 0 ${SCENE_W} ${SCENE_H}" style="${FRAME}">${scene}</svg>`;
  const w = +(SCENE_W * K).toFixed(2), x = +((SCENE_W - w) / 2).toFixed(2);
  return `<svg aria-hidden="true" viewBox="0 0 ${SCENE_W} ${STRIP_H}" style="${FRAME}"><svg data-scene x="${x}" y="0" width="${w}" height="${STRIP_H}" viewBox="0 0 ${SCENE_W} ${SCENE_H}" overflow="hidden">${scene}</svg></svg>`;
}

const lines = readFileSync(FILE, 'utf8').split('\r\n');
const i = lines.findIndex((l) => l.startsWith('const ANIMS = '));
const anims = JSON.parse(lines[i].replace(/^const ANIMS = /, '').replace(/;$/, ''));
for (const kind of ['header', 'still']) anims.umbrella[kind].svg = redraw(anims.umbrella[kind].svg, kind);
lines[i] = `const ANIMS = ${JSON.stringify(anims)};`;
writeFileSync(FILE, lines.join('\r\n'));
