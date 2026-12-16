// public/email/strip-survey.gif: survey's email banner strip. 1200x224 (600x112 at 2x), 120 frames at 15 fps, loops.
// Left: survey's mark, "survey." and its line, still. Right: survey's header animation (src/anim.js, four questions,
// three ticked, the last still open) on strip-core's timeline: whole on frame 0, clears (frames 29-44), empty, rebuilds
// (72-115), whole again. Copied from scripts/strip-build.mjs (build's, kit 1.0.35); only the app, line and timing differ.
//
//   npm i --no-save --prefix /tmp/fonts @fontsource/poppins@5 @fontsource/public-sans@5
//   node scripts/strip-survey.mjs --fonts /tmp/fonts/node_modules/@fontsource --out public/email
//
// Needs Playwright with a Chromium (PLAYWRIGHT=<path to it> if it is not installed here) and ffmpeg (FFMPEG=<path> if
// it is not on PATH). Output is strip-survey.gif in --out.
import { writeFileSync, mkdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { animation } from '../src/anim.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : null; };
const OUT = resolve(arg('--out') || join(HERE, '..', 'public', 'email'));
const fonts = resolve(arg('--fonts') || join(HERE, '..', 'node_modules', '@fontsource'));
if (!existsSync(join(fonts, 'poppins', 'files'))) { console.error(`no fonts at ${fonts}`); process.exit(1); }
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');

const FPS = 15, FRAMES = 120, SCALE = 2, LEDE = 'Customer questions.';
// Where in the 8 s header animation each strip frame sits (seconds): whole = its hold; the lines leave at 5.34 s and
// are gone by 6.31 s; they draw in again from 0.64 s and the cursor is in by 4.01 s (spiff's timing), so the rebuild
// runs a little quicker than real time to fit frames 72-115.
const at = (f) => (f < 29 || f >= 115 ? 4.5 : f < 45 ? 5.3 + (f - 29) / FPS : f < 72 ? 6.5 : 0.64 + (f - 72) * (4.05 - 0.64) / 43);

const { svg, css } = animation('survey', 'header');
const html = `<html><head><style>
@font-face{font-family:'Poppins';font-weight:700;src:url('${pathToFileURL(fonts).href}/poppins/files/poppins-latin-700-normal.woff2')}
@font-face{font-family:'Public Sans';font-weight:400;src:url('${pathToFileURL(fonts).href}/public-sans/files/public-sans-latin-400-normal.woff2')}
*{margin:0;padding:0;box-sizing:border-box}html,body{background:#000}
.s{position:relative;width:600px;height:112px;background:#000;overflow:hidden}
.mk{position:absolute;left:24px;top:32px;width:30px;height:30px}
.w{position:absolute;left:64.5px;top:32px;font:700 33px/1 Poppins;letter-spacing:-.015em;color:#fff}.w i{font-style:normal;color:#6b7cd4}
.l{position:absolute;left:24px;top:69px;font:400 12.5px/1 'Public Sans';color:#9a9da4}
.m{position:absolute;left:322.5px;top:22px;width:250px}
${css}</style></head><body><div class="s"><img class="mk" src="${pathToFileURL(join(HERE, '..', 'public', 'marks', 'survey-dark.png')).href}">
<div class="w">survey<i>.</i></div><div class="l">${LEDE}</div><div class="m">${svg}</div></div></body></html>`;

const work = join(tmpdir(), `strip-survey-${process.pid}`);
mkdirSync(work, { recursive: true }); mkdirSync(OUT, { recursive: true });
writeFileSync(join(work, 'strip.html'), html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 112 }, deviceScaleFactor: SCALE });
  await page.goto(pathToFileURL(join(work, 'strip.html')).href);
  await page.evaluate(() => document.fonts.ready);
  const fontsIn = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
  if (!['Poppins', 'Public Sans'].every((f) => fontsIn.includes(f))) throw new Error(`the fonts did not load: ${fontsIn}`);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  for (let f = 0; f < FRAMES; f++) {
    await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.currentTime = ms; }), at(f) * 1000);
    await page.screenshot({ path: join(work, `f${String(f).padStart(3, '0')}.png`) });
  }
} finally { await browser.close(); }
const pattern = join(work, 'f%03d.png'), palette = join(work, 'palette.png'), out = join(OUT, 'strip-survey.gif');
execFileSync(FFMPEG, ['-v', 'error', '-y', '-framerate', String(FPS), '-i', pattern, '-vf', 'palettegen=max_colors=64:stats_mode=full', palette]);
execFileSync(FFMPEG, ['-v', 'error', '-y', '-framerate', String(FPS), '-i', pattern, '-i', palette, '-lavfi', 'paletteuse=dither=none:diff_mode=rectangle', '-loop', '0', out]);
console.log(`${out}: ${FRAMES} frames, ${statSync(out).size} bytes`);
if (arg('--keep')) console.log(`frames kept in ${work}`); else rmSync(work, { recursive: true, force: true });
