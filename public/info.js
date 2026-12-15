// The "i" every app uses (Jared, Dec 9): <span class="m-info" data-m-info="what it says">…</span>, made by info() in
// src/info.js. Its words show in the kit's black tooltip on hover, on keyboard focus and on a tap, placed on the page
// itself (fixed) so a list that scrolls or a card that clips can't cut it off; Escape, a scroll or a tap elsewhere hides
// it. The header installs this once in every app; an app without the header can import it too.
// Inside a shadow root (the header's data chip), events reach the page as the root's host, so the root listens too:
// install(shadowRoot). An element that is also a link (data-m-info on an <a href>, the data chip) keeps its click: a
// mouse click or Enter follows it; on a touch screen the first tap shows the words and a second follows it.
const ID = 'm-info-tip';
let tip = null, on = null, touch = false, pressedOn = null, at = null;
const hide = () => { if (tip) { tip.remove(); tip = null; } if (on) { on.removeAttribute('aria-describedby'); on = null; } };
const show = (el) => {
  const text = el.getAttribute('data-m-info'); if (!text) return;
  if (on === el) return;
  hide(); on = el;
  tip = Object.assign(document.createElement('div'), { id: ID, className: 'm-tip m-tip--info', role: 'tooltip', textContent: text });
  document.body.append(tip);
  // an id can't be pointed at from inside a shadow root: an element there carries its words in its own label
  if (el.getRootNode() === document) el.setAttribute('aria-describedby', ID);
  const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect(), gap = 8;
  at = { top: r.top, left: r.left };
  const below = r.top - t.height - gap < 4;
  const left = Math.max(6, Math.min(window.innerWidth - t.width - 6, r.left + r.width / 2 - t.width / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${below ? r.bottom + gap : r.top - t.height - gap}px`;
  tip.classList.toggle('m-tip--below', below);
  tip.style.setProperty('--m-tip-x', `${r.left + r.width / 2 - left}px`);
};
const isLink = (el) => el.matches('a[href]');
// root: the document, or a shadow root its host put it in
function listen(root) {
  if (root.__mammothInfo) return;
  root.__mammothInfo = true;
  const target = (e) => (e.target instanceof Element ? e.target.closest('[data-m-info]') : null);
  root.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; pressedOn = on; }, true);
  root.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const el = target(e); if (el) show(el); });
  root.addEventListener('pointerout', (e) => { if (e.pointerType === 'touch') return; const el = target(e); if (el && el === on && !el.contains(e.relatedTarget)) hide(); });
  root.addEventListener('focusin', (e) => { const el = target(e); if (el) show(el); });
  root.addEventListener('focusout', (e) => { const el = target(e); if (el && el === on) hide(); });
  // a tap shows it (and doesn't press what the i sits in); a tap anywhere else hides it. A link: a click goes through
  // (on a touch screen, once its words were showing before the tap)
  root.addEventListener('click', (e) => {
    const el = target(e);
    if (el) {
      if (isLink(el) && (e.detail === 0 || !touch || pressedOn === el)) { hide(); return; }
      e.preventDefault(); e.stopPropagation();
      // shown before this press: the press hides it; shown by it (a tap focuses first), it stays
      if (on === el && (pressedOn === el || e.detail === 0)) hide(); else show(el);
    } else if (on && !e.composedPath().includes(on)) hide();
  }, true);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && on) { hide(); e.preventDefault(); }   // closing a tip is all Escape does then: a row page under it stays
    const el = target(e);
    if (el && !isLink(el) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); if (on === el) hide(); else show(el); }
  }, true);
}
function install(root) {
  if (typeof document === 'undefined') return;
  if (root && root !== document) { listen(root); return; }
  if (window.__mammothInfo) return;
  window.__mammothInfo = true;
  listen(document);
  // a scroll that moves what it points at hides it (a tap's focus can send a scroll that moves nothing)
  window.addEventListener('scroll', () => { if (!on) return; const r = on.getBoundingClientRect(); if (Math.abs(r.top - at.top) > 2 || Math.abs(r.left - at.left) > 2) hide(); }, true);
  window.addEventListener('resize', hide);
}
install();
export { install };
