import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('the pieces are in the kit: the field in app-settings, the module, its styles, its export, its doc', async () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const app = read('public/app-settings.js'), field = read('public/image-field.js'), css = read('public/kit.css'), pkg = JSON.parse(read('package.json'));
  assert.match(app, /import \{[^}]*imageFieldHtml[^}]*\} from '\.\/image-field\.js'/);
  assert.match(app, /f\.type === 'image'\) return imageFieldHtml\(/);
  assert.match(app, /f\.type === 'image'\) out\[f\.key\] = imageValue\(el\)/);
  assert.match(app, /bindImageFields\(d, fields, row\)/);
  // umbrella copies what the browser files import (scripts/copy-kit.mjs reads ./src/<name>.js)
  assert.match(field, /from '\.\/src\/image\.js'/);
  for (const sel of ['.m-image__row', '.m-image__thumb', '.m-image__work', '.m-image__stage', '.m-image__pvbox', '.m-image__tools', '.m-image__dialog']) assert.ok(css.includes(sel), sel);
  assert.equal(pkg.exports['./image'], './src/image.js');
  assert.ok(read('docs/image-field.md').includes("type: 'image'"));
  // the crop dialog is the kit's own wide dialog: the whole screen on a phone
  assert.match(field, /m-dialog m-dialog--wide m-image__dialog/);
  // no colour of its own in the code: only the kit's variables (the stage's dimming is white or black at a part)
  assert.doesNotMatch(css.slice(css.indexOf('Image field (kit 1.0.39')), /#[0-9a-f]{3,6}\b/i);
});

test('the field\'s html: its key, its accept, the buttons; a piece in place and a lock are respected', async () => {
  // the browser file imports ./src/ the way umbrella serves it, so it is loaded here with that import pointed at the repo's src/
  const code = readFileSync(new URL('../public/image-field.js', import.meta.url), 'utf8').replace("'./src/image.js'", `'${new URL('../src/image.js', import.meta.url).href}'`);
  const { imageFieldHtml, imageValue, imageHas } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  const html = imageFieldHtml({ key: 'logoL', label: 'Logo', type: 'image', accept: 'image/png', kind: 'logo' }, {}, { id: 'ap-logoL', label: '<label class="m-label" for="ap-logoL">Logo</label>', hint: '<div class="m-app__hint">h</div>' });
  assert.match(html, /^<div class="m-field m-image" data-image data-k="logoL">/);
  assert.match(html, /<button type="button" class="m-btn m-btn--secondary m-btn--sm" id="ap-logoL" data-image-pick>Choose image<\/button>/);
  assert.match(html, /<input type="file" hidden data-image-file accept="image\/png">/);
  assert.match(html, /data-image-edit hidden/);
  assert.match(html, /m-image__thumb--logo/);
  assert.match(imageFieldHtml({ key: 'm', type: 'image', kind: 'mark' }, {}, { id: 'x', lock: true }), /m-image__thumb--mark[\s\S]*data-image-pick disabled/);
  assert.match(imageFieldHtml({ key: 'a"b', type: 'image' }, {}, { id: 'x' }), /data-k="a&quot;b"/);
  // the answer: { name, data } or null
  assert.equal(imageValue({ _img: { result: null, current: '' } }), null);
  assert.equal(imageValue(null), null);
  assert.deepEqual(imageValue({ _img: { result: { name: 'a.png', data: 'QUJD', url: 'data:image/png;base64,QUJD', w: 1, h: 1 } } }), { name: 'a.png', data: 'QUJD' });
  assert.equal(imageHas({ _img: { result: null, current: 'data:x' } }), true);
  assert.equal(imageHas({ _img: { result: null, current: '' } }), false);
});
