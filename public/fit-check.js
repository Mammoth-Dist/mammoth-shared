// The kit's fit check (Jared, Dec 15): on any app's page, in the browser's console at a given window width,
//   const { fitCheck } = await import('https://umbrella.woolyai.org/kit/v1/fit-check.js'); fitCheck();
// says whether anything scrolls sideways and which tap targets are too small, and returns the same as data. Check at
// 390, 768, 1024, 1440 and 1920 px (src/fit.js, WIDTHS), in light and dark, with every popup and row page open in turn.
// The checklist is in the kit's docs/small-screens.md.
import { judge, said } from './src/fit.js';

const TAPPABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="switch"], [tabindex]:not([tabindex="-1"])';

// a short name a person can find the element by: its tag, id and first two classes
function nameOf(el) {
  const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
  return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`;
}

export function fitCheck(root = document) {
  const elements = [];
  for (const el of root.querySelectorAll('body *')) {
    // a tick or a radio inside its label is hit anywhere on the label, so the label is its target
    const st = getComputedStyle(el), at = el.matches('input[type="checkbox"], input[type="radio"]') && el.closest('label') || el, box = at.getBoundingClientRect();
    const hidden = st.display === 'none' || st.visibility === 'hidden' || (!box.width && !box.height);
    elements.push({ name: nameOf(el), overflowX: st.overflowX, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
      width: box.width, height: box.height, tappable: el.matches(TAPPABLE), hidden });
  }
  const r = judge({ width: window.innerWidth, docWidth: document.documentElement.scrollWidth, elements });
  console.log(said(r));
  return r;
}
