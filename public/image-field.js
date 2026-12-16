// The image field: a Settings field that takes a picture, frames it and answers the cropped PNG (kit 1.0.39; build's brand-logo
// cropper, moved here so any app's Settings can have it). app-settings.js draws it for a field of type 'image':
//   { key, label, type: 'image', accept?, kind: 'logo' | 'mark', out?: { height, maxWidth } | { square }, tools?, theme?, from? }
// In the dialog it is a thumbnail and a button. Choosing a file opens the crop in its own dialog (m-dialog--wide: the whole
// screen on a phone): the frame is dragged by its corners and edges (a mark's is held square), moved with the arrow keys
// (Shift further, Alt resizes), and what is kept is shown at the sizes it will be drawn. Its tools: trim to the drawing, the
// whole picture, take a flat background out, make the white version a dark theme wants. The answer is { name, data }, the PNG
// in base64, as a `file` field answers; null when nothing was chosen. All of it happens in the browser. The arithmetic is in
// src/image.js (tested); docs/image-field.md says how to declare one.
import {
  imageSpec, fileProblem, BAD_IMAGE, loadSize, pngName, base64Of, isSolid, removeBackground, whiten, hasAccents, fitBox, clampBox, stageGeom,
  handlesFor, hitBox, dragBox, nudgeBox, outSize, resizeSteps, readout,
} from './src/image.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif';
// the sizes a piece is previewed at (its height; a mark is square)
const PREVIEWS = { logo: [['small', 16], ['medium', 22], ['large', 40]], mark: [['small', 16], ['medium', 32], ['large', 48]] };

/* ---------- the field in a dialog ---------- */

// The field's html. app-settings.js gives it the label and hint it draws every field with, and whether the field is locked.
export function imageFieldHtml(f, row, { id, label = '', hint = '', lock = false } = {}) {
  const s = imageSpec(f), dis = lock ? ' disabled' : '';
  return `<div class="m-field m-image" data-image data-k="${esc(f.key)}">${label}
<div class="m-image__row"><span class="m-image__thumb m-image__thumb--${s.kind} m-image__thumb--empty" data-image-thumb></span>
<span class="m-image__acts"><button type="button" class="m-btn m-btn--secondary m-btn--sm" id="${esc(id)}" data-image-pick${dis}>Choose image</button>\
<button type="button" class="m-btn m-btn--quiet m-btn--sm" data-image-edit hidden${dis}>Crop again</button>\
<button type="button" class="m-btn m-btn--quiet m-btn--sm" data-image-undo hidden${dis}>Undo</button></span></div>
<input type="file" hidden data-image-file accept="${esc(f.accept || ACCEPT)}">
<div class="m-app__hint m-image__read" data-image-read aria-live="polite"></div>${hint}</div>`;
}

// Wire every image field of a dialog just opened. row holds the piece already in place, if the app gave one (a data URL or
// an address on this site, under the field's key): it shows as the thumbnail and can be cropped again.
export function bindImageFields(dialog, fields = [], row = {}) {
  for (const f of fields) {
    if (f.type !== 'image') continue;
    const host = dialog.querySelector(`[data-image][data-k="${CSS.escape(f.key)}"]`);
    if (!host || host._img) continue;
    const cur = row && typeof row[f.key] === 'string' ? row[f.key] : '';
    host._img = { f, spec: imageSpec(f), current: cur, result: null, source: null };
    const file = host.querySelector('[data-image-file]');
    host.querySelector('[data-image-pick]').addEventListener('click', () => file.click());
    file.addEventListener('change', () => { const x = file.files?.[0]; file.value = ''; if (x) start(host, { file: x }); });
    host.querySelector('[data-image-edit]').addEventListener('click', () => {
      const im = host._img;
      if (im.source) start(host, { src: im.source.src, name: im.source.name, restore: im.source });
      else if (im.current) start(host, { src: im.current, name: `${f.key}.png`, current: true });
    });
    host.querySelector('[data-image-undo]').addEventListener('click', () => { host._img.result = null; host._img.source = null; say(host, ''); paint(host); host.dispatchEvent(new Event('change', { bubbles: true })); });
    paint(host);
  }
}
// what the field holds, to save: { name, data } (the PNG, base64) or null when nothing was chosen
export const imageValue = (host) => (host?._img?.result ? { name: host._img.result.name, data: host._img.result.data } : null);
// the field has a piece in it already (a required field is met by it)
export const imageHas = (host) => !!(host?._img?.result || host?._img?.current);

function say(host, text, bad = false) {
  const el = host.querySelector('[data-image-read]');
  el.textContent = text; el.className = bad ? 'm-error m-image__read' : 'm-app__hint m-image__read'; if (bad) el.setAttribute('role', 'alert'); else el.removeAttribute('role');
}
function paint(host) {
  const im = host._img, url = im.result?.url || im.current, thumb = host.querySelector('[data-image-thumb]');
  thumb.classList.toggle('m-image__thumb--empty', !url);
  for (const k of ['light', 'dark']) thumb.classList.toggle(`m-image__ground--${k}`, !!url && im.spec.theme === k);
  thumb.innerHTML = url ? '<img alt="" src="">' : 'None yet';
  if (url) thumb.firstChild.src = url;
  host.querySelector('[data-image-pick]').textContent = url ? 'Replace image' : 'Choose image';
  host.querySelector('[data-image-edit]').hidden = !(im.source || im.current);
  host.querySelector('[data-image-undo]').hidden = !im.result;
  if (im.result) say(host, `New image ready, ${im.result.w} × ${im.result.h} px.`);
}

/* ---------- reading a picture ---------- */

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const dataOf = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
function canvasFrom(img) { const c = canvasOf(img.width, img.height); c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0); return c; }
const readUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error(BAD_IMAGE)); r.readAsDataURL(file); });
function decode(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    if (!/^(data|blob):/.test(src)) im.crossOrigin = 'anonymous';
    im.onload = () => ok(im); im.onerror = () => no(new Error(BAD_IMAGE)); im.src = src;
  });
}
// the picture as a canvas, no more than 2,400 px on its long side (a drawing at 1,600)
async function load(src) {
  const im = await decode(src), vector = /^data:image\/svg/.test(src) || /\.svg(\?|$)/i.test(src);
  const { w, h } = loadSize(im.naturalWidth, im.naturalHeight, { vector }), c = canvasOf(w, h);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return { src, base: dataOf(c) };
}

/* ---------- the crop dialog ---------- */

const GROUND = { light: 'white', dark: 'black' };
const RAF = new WeakMap();

// how to begin: { file } a file chosen; { src, name, restore } the piece as it was left; { src, name, current } the piece already in place
async function start(host, how) {
  try {
    let src = how.src, name = how.name;
    if (how.file) {
      const bad = fileProblem(how.file);
      if (bad) { say(host, bad, true); return; }
      src = await readUrl(how.file); name = how.file.name;
    }
    const loaded = await load(src);
    say(host, '');
    crop(host, { name, ...loaded }, how);
  } catch (e) { say(host, e.message || BAD_IMAGE, true); }
}

// state: the picture as read (base), what is cut from (work: its background out, made white, as asked), the frame (box)
function begin(st, loaded, how = {}) {
  st.src = loaded.src; st.base = loaded.base;
  st.solid = isSolid(st.base);
  const r = how.restore;
  st.removed = r ? r.removed : st.solid && !how.current;
  st.white = r ? r.white : !!how.white;
  st.keep = r ? r.keep : st.white && hasAccents(st.base);
  st.fromLight = r ? r.fromLight : !!how.fromLight;
  rebuild(st);
  const k = st.spec.kind, W = st.work.width, H = st.work.height;
  // a piece in place opens whole, so re-cropping starts from what is there; one chosen here reopens as it was left
  st.box = r ? clampBox(r.box, W, H, k) : how.current ? fitBox('whole', st.work, k) : fitBox('trim', st.work, k);
}
function rebuild(st) {
  let img = st.base;
  if (st.removed) img = removeBackground(img);
  if (st.white) img = whiten(img, st.keep);
  st.work = img; st.workCanvas = canvasFrom(img);
}

// what is kept, redrawn at the one size it is stored at (by halves, since one large reduction in a canvas aliases)
function render(st) {
  const { kind, out } = st.spec, b = st.box, { w: W, h: H } = outSize(kind, b, out);
  let src = st.workCanvas, sx = b.x, sy = b.y, sw = b.w, sh = b.h;
  for (const step of resizeSteps(sw, sh, W)) {
    const t = canvasOf(step.w, step.h), g = t.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, sw, sh, 0, 0, t.width, t.height);
    src = t; sx = 0; sy = 0; sw = t.width; sh = t.height;
  }
  const o = canvasOf(W, H), g = o.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
  return o;
}

function crop(host, loaded, how) {
  const im = host._img, f = im.f, spec = im.spec, has = (t) => spec.tools.includes(t);
  const st = { spec, label: f.label || f.key, name: loaded.name, drag: null };
  begin(st, loaded, how);
  const light = spec.from && host.closest('dialog')?.querySelector(`[data-image][data-k="${CSS.escape(spec.from)}"]`);
  const lightSrc = () => light?._img?.result?.url || light?._img?.current || '';
  const kind = spec.kind, id = `im-${f.key}`;
  const parent = host.closest('dialog')?.parentNode || document.body;
  const d = document.createElement('dialog');
  d.className = 'm-dialog m-dialog--wide m-image__dialog'; d.setAttribute('aria-labelledby', `${id}-t`);
  d.innerHTML = `<form method="dialog" novalidate><h2 id="${id}-t">${esc(`crop: ${st.label.toLowerCase()}`)}</h2>
<div class="m-image__work"><div class="m-image__stage m-image__stage--${kind} m-image__ground--${spec.theme}" data-stage><canvas tabindex="0" data-cv aria-describedby="${id}-r"
  aria-label="Crop frame. Drag it, or its corners${kind === 'logo' ? ' and edges' : ''}. Arrow keys move it; with Shift, further; with Alt, they resize it."></canvas></div>
<div class="m-image__side"><div class="m-label">as the app draws it</div><div class="m-image__pvs">${PREVIEWS[kind].map(([n, h]) => `<div class="m-image__pv"><span class="m-label">${n}</span><span class="m-image__pvbox m-image__ground--${spec.theme}"><canvas data-pv="${h}"></canvas></span></div>`).join('')}</div>
<div class="m-app__hint m-image__read" id="${id}-r" data-read aria-live="polite"></div>
<div class="m-image__tools" data-tools>${[
    has('trim') && `<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-tool="trim">Trim to the ${kind}</button>`,
    has('whole') && '<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-tool="whole">Whole image</button>',
    has('removeBackground') && '<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-tool="bg" aria-pressed="false" hidden>Take out the background</button>',
    has('whiteVersion') && '<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-tool="white" aria-pressed="false">Make it white</button>',
    has('whiteVersion') && '<label class="m-app__check m-image__keep" data-keep hidden><input type="checkbox" data-tool="keep"> keep colour accents</label>',
  ].filter(Boolean).join('')}</div>
<p class="m-app__hint" data-hint hidden></p><div class="m-error" data-err hidden role="alert"></div></div></div>
<input type="file" hidden data-more accept="${esc(f.accept || ACCEPT)}">
<div class="m-dialog__actions"><button class="m-btn m-btn--secondary m-btn--sm" value="cancel" formnovalidate>Cancel</button>\
<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-another>Choose another file</button>\
${light ? `<button type="button" class="m-btn m-btn--secondary m-btn--sm" data-light hidden>Start from the light ${kind}</button>` : ''}\
<button type="button" class="m-btn m-btn--primary m-btn--sm" data-use>Use this</button></div></form>`;
  parent.appendChild(d);
  const q = (s) => d.querySelector(s), cv = q('[data-cv]'), stage = q('[data-stage]');

  const refresh = () => {
    // the tools that depend on the picture: a flat background can be taken out, white wants a colour to keep
    const bg = q('[data-tool="bg"]'), wt = q('[data-tool="white"]'), keep = q('[data-keep]');
    if (bg) { bg.hidden = !st.solid; bg.setAttribute('aria-pressed', String(st.removed)); }
    if (wt) wt.setAttribute('aria-pressed', String(st.white));
    if (keep) { keep.hidden = !st.white; keep.querySelector('input').checked = st.keep; }
    const hint = q('[data-hint]');
    hint.hidden = !st.solid || !bg;
    hint.textContent = st.removed ? 'Its flat background has been taken out, so it will not show as a box. Press again to keep it.' : 'This image has a flat background, which will show as a box behind it.';
    const lb = q('[data-light]'); if (lb) lb.hidden = !lightSrc();
    queue();
  };
  const queue = () => { cancelAnimationFrame(RAF.get(d)); RAF.set(d, requestAnimationFrame(paintAll)); };
  function paintAll() {
    const box = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (box.width) {
      cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr);
      const g = cv.getContext('2d'), { s, ox, oy } = stageGeom(box.width, box.height, st.work.width, st.work.height, kind), W = box.width, H = box.height;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
      g.drawImage(st.workCanvas, ox, oy, st.work.width * s, st.work.height * s);
      const c = st.box, x = ox + c.x * s, y = oy + c.y * s, w = c.w * s, h = c.h * s;
      // what is cut away is dimmed, not hidden, so the frame can be judged against it
      g.fillStyle = spec.theme === 'dark' ? 'rgba(0,0,0,.62)' : 'rgba(255,255,255,.72)';
      g.beginPath(); g.rect(0, 0, W, H); g.rect(x, y, w, h); g.fill('evenodd');
      const css = getComputedStyle(d), ink = css.getPropertyValue(spec.theme === 'dark' ? '--m-blue' : '--m-navy').trim() || '#24337a';
      g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
      g.setLineDash([3, 4]); g.lineWidth = 1;
      if (kind === 'mark') {
        // the circle a round favicon keeps, and the centre
        g.beginPath(); g.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.moveTo(x + w / 2, y + h / 2 - 6); g.lineTo(x + w / 2, y + h / 2 + 6); g.moveTo(x + w / 2 - 6, y + h / 2); g.lineTo(x + w / 2 + 6, y + h / 2); g.stroke();
      } else { g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke(); }
      g.setLineDash([]); g.fillStyle = ink;
      const hs = coarse() ? 5 : 4;
      for (const [, [fx, fy]] of handlesFor(kind)) g.fillRect(x + fx * w - hs, y + fy * h - hs, hs * 2, hs * 2);
    }
    const out = render(st);
    d.querySelectorAll('canvas[data-pv]').forEach((pc) => {
      const h = +pc.dataset.pv, w = kind === 'mark' ? h : Math.max(1, Math.round(h * out.width / out.height)), r = window.devicePixelRatio || 1;
      // drawn at its true size, and no wider than the room (its height follows)
      pc.style.width = `${w}px`; pc.style.aspectRatio = `${out.width} / ${out.height}`;
      pc.width = Math.round(w * r); pc.height = Math.round(h * r);
      const g = pc.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, pc.width, pc.height); g.drawImage(out, 0, 0, pc.width, pc.height);
    });
    const r = readout(kind, st.box, spec.out), el = q('[data-read]');
    el.innerHTML = `<span>kept <b class="m-figure">${r.kept.w} × ${r.kept.h}</b> px${r.ratio ? ` · <span class="m-figure">${r.ratio.toFixed(1)} : 1</span>` : ''}</span> <span>stored at <b class="m-figure">${r.stored.w} × ${r.stored.h}</b></span>`
      + (r.soft ? `<span class="m-image__warn"> Only ${r.shortSide} px ${kind === 'mark' ? 'across' : 'tall'}, so it will look soft. A bigger original will be sharper.</span>` : '');
  }
  const coarse = () => window.matchMedia?.('(pointer: coarse)').matches;

  // the stage's pointer and keys
  const point = (ev) => { const r = cv.getBoundingClientRect(), g = stageGeom(r.width, r.height, st.work.width, st.work.height, kind); return { x: (ev.clientX - r.left - g.ox) / g.s, y: (ev.clientY - r.top - g.oy) / g.s, s: g.s }; };
  const CURSOR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', move: 'move' };
  const tolOf = (p) => (coarse() ? 18 : 9) / p.s;
  cv.addEventListener('pointerdown', (ev) => {
    const p = point(ev);
    st.drag = { mode: hitBox(st.box, p, kind, tolOf(p)) || 'new', start: p, box: { ...st.box } };
    cv.setPointerCapture(ev.pointerId); ev.preventDefault();
  });
  cv.addEventListener('pointermove', (ev) => {
    const p = point(ev);
    // off the frame and its handles the pointer draws a new one
    if (!st.drag) { const h = hitBox(st.box, p, kind, tolOf(p)); cv.style.cursor = h ? CURSOR[h] : 'crosshair'; return; }
    st.box = dragBox(st.drag, p, kind, st.work.width, st.work.height); queue();
  });
  const end = () => { st.drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('keydown', (ev) => {
    if (!ev.key.startsWith('Arrow')) return;
    ev.preventDefault();
    const r = cv.getBoundingClientRect(), s = stageGeom(r.width, r.height, st.work.width, st.work.height, kind).s;
    st.box = nudgeBox(st.box, ev.key, { alt: ev.altKey }, (ev.shiftKey ? 10 : 1) / s, kind, st.work.width, st.work.height); queue();
  });
  if (window.ResizeObserver) { const ro = new ResizeObserver(queue); ro.observe(stage); d.addEventListener('close', () => ro.disconnect()); }

  // the tools
  d.addEventListener('click', (ev) => {
    const t = ev.target.closest?.('[data-tool]');
    if (!t || t.type === 'checkbox') return;
    const which = t.dataset.tool;
    if (which === 'trim' || which === 'whole') { st.box = fitBox(which, st.work, kind); return queue(); }
    if (which === 'bg') st.removed = !st.removed;
    if (which === 'white') { st.white = !st.white; if (st.white) st.keep = hasAccents(st.base); }
    rebuild(st);
    if (which === 'bg') st.box = fitBox('trim', st.work, kind); else st.box = clampBox(st.box, st.work.width, st.work.height, kind);
    refresh();
  });
  q('[data-tool="keep"]')?.addEventListener('change', (ev) => { st.keep = ev.target.checked; rebuild(st); refresh(); });
  // another file, in the same dialog (chosen, or dropped on the stage); what could not be read leaves the picture as it was
  const swap = async (file, how = {}) => {
    const err = q('[data-err]'); err.hidden = true;
    try {
      let src = how.src, name = how.name || st.name;
      if (file) { const bad = fileProblem(file); if (bad) throw new Error(bad); src = await readUrl(file); name = file.name; }
      const loaded = await load(src);
      st.name = name; begin(st, loaded, how); refresh();
    } catch (e) { err.textContent = e.message || BAD_IMAGE; err.hidden = false; }
  };
  const more = q('[data-more]');
  q('[data-another]').addEventListener('click', () => more.click());
  more.addEventListener('change', () => { const x = more.files?.[0]; more.value = ''; if (x) swap(x); });
  q('[data-light]')?.addEventListener('click', () => swap(null, { src: lightSrc(), name: st.name, white: true, fromLight: true }));
  stage.addEventListener('dragover', (ev) => { ev.preventDefault(); stage.classList.add('m-image__stage--over'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('m-image__stage--over'));
  stage.addEventListener('drop', (ev) => { ev.preventDefault(); stage.classList.remove('m-image__stage--over'); const x = ev.dataTransfer?.files?.[0]; if (x) swap(x); });

  // use it
  q('[data-use]').addEventListener('click', () => {
    try {
      const out = render(st), url = out.toDataURL('image/png');
      im.result = { name: pngName(st.name), data: base64Of(url), url, w: out.width, h: out.height };
      im.source = { src: st.src, name: st.name, box: { ...st.box }, removed: st.removed, white: st.white, keep: st.keep, fromLight: st.fromLight };
    } catch (e) {
      const err = q('[data-err]'); err.textContent = 'That image can’t be cropped here: its address blocks it. Choose it as a file instead.'; err.hidden = false; return;
    }
    d.close(); paint(host); host.dispatchEvent(new Event('change', { bubbles: true }));
  });
  d.addEventListener('close', () => { cancelAnimationFrame(RAF.get(d)); d.remove(); host.querySelector('[data-image-pick]')?.focus(); });
  d.showModal(); refresh(); cv.focus();
}
