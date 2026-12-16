// The image field's pure half (kit 1.0.39; public/image-field.js draws it, docs/image-field.md says how to use it).
// build's brand-logo cropper, moved here so any app's Settings can have it: a picture is read in the browser, framed
// (trimmed to the drawing, or whole), its flat background taken out, a white version made for a dark theme, and what is
// kept is redrawn at one size. Everything here is arithmetic on pixels and boxes, with no canvas and no page, so it is
// tested in node. A picture is { data, width, height }: RGBA bytes, as the browser's ImageData has them. A box is
// { x, y, w, h }, in the picture's own pixels. Nothing here changes what it is given.

export const KINDS = ['logo', 'mark'];
// the tools a field may offer (its `tools`): frame to the drawing, frame the whole picture, take a flat background out,
// make the white version a dark theme wants
export const TOOLS = ['trim', 'whole', 'removeBackground', 'whiteVersion'];
export const DEFAULT_TOOLS = ['trim', 'whole', 'removeBackground'];
// what is stored: a logo is 72 px high (600 wide at most), a mark is 96 px square
export const OUT = Object.freeze({ logo: Object.freeze({ height: 72, maxWidth: 600 }), mark: Object.freeze({ square: 96 }) });
// a picture is read at no more than this on its long side: plenty to crop from, and fast enough to work on in a browser
export const MAX_SIDE = 2400;
// a drawing with no size of its own (an SVG) is read at this on its long side, so it is crisp whatever size it says
export const VECTOR_SIDE = 1600;
export const MAX_BYTES = 8 * 1024 * 1024;
// how far a pixel may be from the flat background's colour (in any channel) and still be the background
export const BG_TOLERANCE = 26;
// the smallest a frame may be, in the picture's pixels
export const MIN_BOX = 8;

const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// A field's spec with its defaults: { kind: 'logo' | 'mark', out: { height, maxWidth } | { square }, tools, theme, from }.
// theme is the ground the piece is drawn on ('light' white, 'dark' black); from is the key of a sibling field to start
// from (a dark logo made white from the light one).
export function imageSpec(f = {}) {
  const o = f.out && typeof f.out === 'object' ? f.out : {};
  const kind = f.kind === 'mark' || (f.kind !== 'logo' && o.square) ? 'mark' : 'logo';
  const out = kind === 'mark' ? { square: int(o.square, 16, 1024, OUT.mark.square) }
    : { height: int(o.height, 8, 512, OUT.logo.height), maxWidth: int(o.maxWidth, 16, 2048, OUT.logo.maxWidth) };
  const tools = Array.isArray(f.tools) ? TOOLS.filter((t) => f.tools.includes(t)) : [...DEFAULT_TOOLS];
  return { kind, out, tools, theme: f.theme === 'dark' ? 'dark' : 'light', from: f.from ? String(f.from) : '' };
}

// What is wrong with a file before it is read, or ''.
export function fileProblem(file = {}) {
  if (!/^image\//.test(file.type || '')) return 'That is not an image. PNG, SVG, JPG and WebP all work.';
  if (file.size > MAX_BYTES) return 'That file is over 8 MB. Export it smaller and try again.';
  return '';
}
export const BAD_IMAGE = 'The browser could not read that image. PNG, SVG, JPG and WebP all work.';

// The size a picture is read at: its own, no more than MAX_SIDE on its long side; a drawing (an SVG) at VECTOR_SIDE. A
// picture with no size of its own is read as 1200 by 300.
export function loadSize(nw, nh, { vector = false } = {}) {
  const w = nw > 0 ? nw : 1200, h = nh > 0 ? nh : 300, long = Math.max(w, h);
  const k = vector ? VECTOR_SIDE / long : Math.min(1, MAX_SIDE / long);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
// the name the cropped PNG goes by: the file's name, as a .png
export const pngName = (name) => `${String(name || 'image').replace(/\.[^./\\]+$/, '').replace(/[^\w .()-]+/g, '-').trim() || 'image'}.png`;
// a data URL's bytes, as the `file` field sends them: base64, no prefix
export const base64Of = (url) => String(url).replace(/^data:[^,]*,/, '');

/* ---- the pixels ---------------------------------------------------------- */

// no see-through pixels at all (under half a percent): a flat background, which would show as a box
export function isSolid(img) {
  const d = img.data; let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) clear++;
  return d.length > 0 && clear / (d.length / 4) < 0.005;
}
// the colour round the edge: each channel's median, [r, g, b]
export function borderColour(img) {
  const { data: d, width: w, height: h } = img, px = [];
  const at = (p) => px.push([d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]);
  for (let x = 0; x < w; x++) { at(x); at((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { at(y * w); at(y * w + w - 1); }
  return [0, 1, 2].map((ch) => { const v = px.map((p) => p[ch]).sort((a, b) => a - b); return v[v.length >> 1]; });
}
// Where the drawing is: its see-through edge or, for a flat picture, where it stops being its background. A picture with
// nothing drawn is all of it.
export function contentBox(img) {
  const { data: d, width: w, height: h } = img;
  const solid = isSolid(img), bg = solid ? borderColour(img) : null;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const on = solid ? Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2])) > BG_TOLERANCE : d[i + 3] > 8;
    if (on) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// The background is the flat colour that touches the edge and is joined to it, so a white face inside a badge's outline
// stays white. The two pixels where the ink meets it are un-mixed from it, so the edge stays soft on any colour.
export function removeBackground(img, tol = BG_TOLERANCE) {
  const { width: w, height: h } = img, d = new Uint8ClampedArray(img.data), n = w * h;
  const bg = borderColour(img);
  const near = (p) => Math.max(Math.abs(d[p * 4] - bg[0]), Math.abs(d[p * 4 + 1] - bg[1]), Math.abs(d[p * 4 + 2] - bg[2])) <= tol;
  const back = new Uint8Array(n), q = new Int32Array(n); let head = 0, tail = 0;
  const push = (p) => { if (!back[p] && near(p)) { back[p] = 1; q[tail++] = p; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (head < tail) {
    const p = q[head++], x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < n - w) push(p + w);
  }
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (back[p]) { d[i + 3] = 0; continue; }
    const x = p % w, y = (p - x) / w;
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && back[yy * w + xx]) { edge = true; break; }
    }
    if (!edge) continue;
    let a = 0;
    for (let ch = 0; ch < 3; ch++) { const v = d[i + ch], b = bg[ch], room = v >= b ? 255 - b : b; if (room) a = Math.max(a, Math.abs(v - b) / room); }
    a = Math.min(1, a);
    if (!a) { d[i + 3] = 0; continue; }
    for (let ch = 0; ch < 3; ch++) d[i + ch] = Math.max(0, Math.min(255, Math.round((d[i + ch] - bg[ch] * (1 - a)) / a)));
    d[i + 3] = Math.round(d[i + 3] * a);
  }
  return { data: d, width: w, height: h };
}
// The white version, for a dark theme. Grey ink becomes white, scaled so the logo's own ink is fully opaque; paper becomes
// transparent; coloured ink becomes white too, or keeps its colour when asked (a badge's green lenses).
export function whiten(img, keepColour = false) {
  const { width: w, height: h } = img, d = new Uint8ClampedArray(img.data), inks = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 230) continue;
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    const L = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    if ((mx - mn) / 255 < 0.2 && L < 0.85) inks.push(L);
  }
  inks.sort((a, b) => a - b);
  const ink = inks.length ? inks[Math.floor(inks.length * 0.1)] : 0;
  const n = d.length / 4, weight = new Float32Array(n), solidW = [];
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), S = (mx - mn) / 255;
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const wGrey = clamp01((1 - L) / Math.max(1e-3, 1 - ink)), wCol = clamp01((255 - mn) / 255 / 0.7);
    const t = clamp01((S - 0.12) / 0.16);
    weight[p] = wGrey * (1 - t) + wCol * t;
    if (d[i + 3] > 230 && weight[p] > 0.05) solidW.push(weight[p]);
  }
  // a mid-tone ink (a steel blue) would otherwise come out part see-through
  solidW.sort((a, b) => a - b);
  const full = solidW.length ? Math.max(0.05, solidW[Math.floor(solidW.length * 0.9)]) : 1;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (!d[i + 3]) continue;
    const S = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
    if (keepColour && S > 0.28) continue;
    const A = d[i + 3] / 255;
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = Math.round(255 * A * clamp01(weight[p] / full));
  }
  return { data: d, width: w, height: h };
}
// the picture has colour accents worth keeping in its white version (a little colour among grey ink, not all of it)
export function hasAccents(img) {
  const d = img.data; let solid = 0, col = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    solid++;
    if ((Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255 > 0.28) col++;
  }
  return solid > 0 && col / solid > 0.005 && col / solid < 0.25;
}

/* ---- the frame ----------------------------------------------------------- */

// a square round a box, with room round it (a share of its long side on each side)
export const squareAround = (b, pad = 0.06) => {
  const side = Math.max(b.w, b.h) * (1 + 2 * pad);
  return { x: b.x + b.w / 2 - side / 2, y: b.y + b.h / 2 - side / 2, w: side, h: side };
};
// A logo's frame stays inside the picture. A mark's is square and may run past it, so a wide mark can sit whole inside its
// square with clear space round it.
export function clampBox(c, iw, ih, kind) {
  let { x, y, w, h } = c;
  if (kind === 'mark') {
    const side = Math.max(MIN_BOX, Math.min(Math.max(w, h), 2 * Math.max(iw, ih)));
    const cx = Math.max(0, Math.min(iw, x + w / 2)), cy = Math.max(0, Math.min(ih, y + h / 2));
    return { x: cx - side / 2, y: cy - side / 2, w: side, h: side };
  }
  w = Math.max(MIN_BOX, Math.min(w, iw)); h = Math.max(MIN_BOX, Math.min(h, ih));
  x = Math.max(0, Math.min(x, iw - w)); y = Math.max(0, Math.min(y, ih - h));
  return { x, y, w, h };
}
// the frame trimmed to the drawing ('trim'), or round the whole picture ('whole')
export function fitBox(which, img, kind) {
  const iw = img.width, ih = img.height, b = which === 'whole' ? { x: 0, y: 0, w: iw, h: ih } : contentBox(img);
  if (kind === 'mark') return clampBox(squareAround(b, which === 'whole' ? 0 : 0.06), iw, ih, kind);
  const p = which === 'whole' ? 0 : Math.round(b.h * 0.02);
  return clampBox({ x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p }, iw, ih, kind);
}
// how the stage draws the picture: at scale s, its corner at (ox, oy), with room round it (a mark has more, for its circle)
export function stageGeom(W, H, iw, ih, kind) {
  const pad = kind === 'mark' ? 0.16 : 0.05;
  const s = Math.min(W * (1 - 2 * pad) / iw, H * (1 - 2 * pad) / ih);
  return { s, ox: (W - iw * s) / 2, oy: (H - ih * s) / 2 };
}
// each handle's place on the frame, as a share of its width and height; a mark's frame has its four corners only
export const HANDLES = Object.freeze({ nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] });
export const handlesFor = (kind) => Object.entries(HANDLES).filter(([k]) => kind === 'logo' || k.length === 2);
// what the pointer at p (picture pixels) is on: a handle (within tol), the frame to move it, or nothing
export function hitBox(box, p, kind, tol) {
  for (const [k, [fx, fy]] of handlesFor(kind)) if (Math.abs(p.x - (box.x + fx * box.w)) <= tol && Math.abs(p.y - (box.y + fy * box.h)) <= tol) return k;
  return p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h ? 'move' : null;
}
// The frame as a drag leaves it. drag is { mode, start, box }: mode a handle, 'move', or 'new' (drawing a fresh frame
// from where it began); p is the pointer, in picture pixels. A mark's frame stays square.
export function dragBox(drag, p, kind, iw, ih) {
  const c0 = drag.box, dx = p.x - drag.start.x, dy = p.y - drag.start.y;
  if (drag.mode === 'move') return clampBox({ ...c0, x: c0.x + dx, y: c0.y + dy }, iw, ih, kind);
  if (drag.mode === 'new' || (kind === 'mark' && drag.mode.length === 2)) {
    // from a fixed corner to the pointer
    const ax = drag.mode === 'new' ? drag.start.x : drag.mode.includes('w') ? c0.x + c0.w : c0.x;
    const ay = drag.mode === 'new' ? drag.start.y : drag.mode.includes('n') ? c0.y + c0.h : c0.y;
    let w = p.x - ax, h = p.y - ay;
    if (kind === 'mark') { const side = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * side; h = Math.sign(h || 1) * side; }
    return clampBox({ x: Math.min(ax, ax + w), y: Math.min(ay, ay + h), w: Math.abs(w), h: Math.abs(h) }, iw, ih, kind);
  }
  let x0 = c0.x, y0 = c0.y, x1 = c0.x + c0.w, y1 = c0.y + c0.h;
  if (drag.mode.includes('w')) x0 += dx;
  if (drag.mode.includes('e')) x1 += dx;
  if (drag.mode.includes('n')) y0 += dy;
  if (drag.mode.includes('s')) y1 += dy;
  return clampBox({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }, iw, ih, kind);
}
// The frame after an arrow key: moved by step (picture pixels), or with Alt resized (a mark's stays square). Gives the same
// box for any other key.
export function nudgeBox(box, key, { alt = false } = {}, step = 1, kind = 'logo', iw = Infinity, ih = Infinity) {
  const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] })[key];
  if (!dir) return box;
  const c = { ...box }, dx = dir[0] * step, dy = dir[1] * step;
  if (alt) {
    if (kind === 'mark') { const d = dx || dy; c.w += d; c.h += d; } else { c.w += dx; c.h += dy; }
  } else { c.x += dx; c.y += dy; }
  return clampBox(c, iw, ih, kind);
}

/* ---- what is kept -------------------------------------------------------- */

// the size what is kept is stored at: a logo at the spec's height (its width is as the frame's shape gives, and when
// that is over the most, the most wide); a mark at its square
export function outSize(kind, box, out) {
  if (kind === 'mark') return { w: out.square, h: out.square };
  let H = out.height, W = Math.round(box.w * H / box.h);
  if (W > out.maxWidth) { W = out.maxWidth; H = Math.max(1, Math.round(box.h * W / box.w)); }
  return { w: Math.max(1, W), h: H };
}
// The sizes a reduction goes through on its way to W: by halves, because one large reduction in a canvas aliases. The
// frame (sw by sh) is cut to each in turn; none when it is under 2.2 times W already.
export function resizeSteps(sw, sh, W) {
  const steps = []; let w = sw, h = sh;
  while (w / W > 2.2) { w = Math.ceil(w / 2); h = Math.ceil(h / 2); steps.push({ w, h }); }
  return steps;
}
// what the dialog says of the frame: what is kept, what it is stored at, and whether it will look soft
export function readout(kind, box, out) {
  const need = kind === 'mark' ? out.square : out.height, shortSide = kind === 'mark' ? box.w : box.h;
  return { kept: { w: Math.round(box.w), h: Math.round(box.h) }, ratio: kind === 'logo' ? Math.round(box.w / box.h * 10) / 10 : null,
    stored: outSize(kind, box, out), soft: shortSide < need, shortSide: Math.round(shortSide), need };
}
