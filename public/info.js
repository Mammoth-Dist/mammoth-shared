// The "i" every app uses (Jared, Dec 9): <span class="m-info" data-m-info="what it says">…</span>, made by info() in
// src/info.js. Its words show in the kit's black tooltip on hover, on keyboard focus and on a tap, placed on the page
// itself (fixed) so a list that scrolls or a card that clips can't cut it off; Escape, a scroll or a tap elsewhere hides
// it. The header installs this once in every app; an app without the header can import it too.
const ID = 'm-info-tip';
function install() {
  if (typeof document === 'undefined' || window.__mammothInfo) return;
  window.__mammothInfo = true;
  let tip = null, on = null;
  const hide = () => { if (tip) { tip.remove(); tip = null; } if (on) { on.removeAttribute('aria-describedby'); on = null; } };
  const show = (el) => {
    const text = el.getAttribute('data-m-info'); if (!text) return;
    if (on === el) return;
    hide(); on = el;
    tip = Object.assign(document.createElement('div'), { id: ID, className: 'm-tip m-tip--info', role: 'tooltip', textContent: text });
    document.body.append(tip);
    el.setAttribute('aria-describedby', ID);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect(), gap = 8;
    const below = r.top - t.height - gap < 4;
    const left = Math.max(6, Math.min(window.innerWidth - t.width - 6, r.left + r.width / 2 - t.width / 2));
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? r.bottom + gap : r.top - t.height - gap}px`;
    tip.classList.toggle('m-tip--below', below);
    tip.style.setProperty('--m-tip-x', `${r.left + r.width / 2 - left}px`);
  };
  const target = (e) => (e.target instanceof Element ? e.target.closest('[data-m-info]') : null);
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const el = target(e); if (el) show(el); });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'touch') return; const el = target(e); if (el && el === on && !el.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { const el = target(e); if (el) show(el); });
  document.addEventListener('focusout', (e) => { if (target(e) === on) hide(); });
  // a tap shows it (and doesn't press what the i sits in); a tap anywhere else hides it
  document.addEventListener('click', (e) => { const el = target(e); if (el) { e.preventDefault(); e.stopPropagation(); if (on === el) hide(); else show(el); } else if (on) hide(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); const el = target(e); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); if (on === el) hide(); else show(el); } }, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}
install();
export { install };
