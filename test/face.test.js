// The face beside a name (Dec 9): the picture the sign-in hands back, the <img> a face is drawn with, and the initials a
// picture that can't be loaded turns into (no inline onerror, which a content security policy never runs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { face, faceFailed, watchFaces, hasPicture, sized, initials } from '../src/face.js';
import { verifyIdToken } from '../src/google.js';

const PIC = 'https://lh3.googleusercontent.com/a/ACg8ocJ-ada=s96-c';
const attr = (html, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(html) || [])[1];

test('a face with a Google picture: an <img> sized for sharp screens, lazy, without a referrer, no inline script', () => {
  const html = face({ name: 'Ada Admin', email: 'ada@mammoth.org', picture: PIC }, { size: 24 });
  assert.match(html, /^<span class="m-face"/);
  assert.match(html, /<img /);
  assert.equal(attr(html, 'src'), 'https://lh3.googleusercontent.com/a/ACg8ocJ-ada=s48-c', 'twice the face’s size');
  assert.equal(attr(html, 'referrerpolicy'), 'no-referrer');
  assert.equal(attr(html, 'loading'), 'lazy');
  assert.equal(attr(html, 'alt'), '');
  assert.equal(attr(html, 'data-face'), PIC, 'the picture as umbrella keeps it, to remember a failure by');
  assert.equal(attr(html, 'data-ini'), 'AA', 'the initials it turns into');
  assert.match(html, /--face:24px;--face-bg:#[0-9a-f]{6}/, 'the circle has its colour behind the picture too');
  assert.doesNotMatch(html, /onerror|on[a-z]+=/i, 'no inline handler: build’s CSP would never run it');
  assert.match(html, /aria-hidden="true"/);
  assert.match(face({ name: 'Ada Admin', picture: PIC }, { label: true }), /role="img" aria-label="Ada Admin"/);
});

test('no picture, or not Google’s: initials in a circle, no <img>', () => {
  for (const picture of [undefined, null, '', 'https://evil.example.com/a.png', 'http://lh3.googleusercontent.com/a/x', 'javascript:alert(1)']) {
    const html = face({ name: 'Bo Builder', email: 'bo@mammoth.org', picture });
    assert.doesNotMatch(html, /<img/, String(picture));
    assert.match(html, /<span class="m-face__ini">BB<\/span>/);
  }
  assert.equal(initials('', 'pat@mammoth.org'), 'P');
});

test('a name that looks like markup stays text', () => {
  const html = face({ name: '"><img src=x onerror=alert(1)> Z', picture: PIC });
  assert.equal(attr(html, 'data-ini'), '&quot;S');
  assert.doesNotMatch(html, /<img src=x/);
});

test('sizes: Google’s size suffix is swapped, an account picture without one gets one, anything else is left', () => {
  assert.equal(sized('https://lh3.googleusercontent.com/a/ACg8oc=s96-c', 68), 'https://lh3.googleusercontent.com/a/ACg8oc=s68-c');
  assert.equal(sized('https://lh3.googleusercontent.com/a/ACg8oc=s96', 44), 'https://lh3.googleusercontent.com/a/ACg8oc=s44-c');
  assert.equal(sized('https://lh3.googleusercontent.com/a/ACg8oc', 44), 'https://lh3.googleusercontent.com/a/ACg8oc=s44-c');
  assert.equal(sized('https://lh3.googleusercontent.com/a-/AOh14G', 44), 'https://lh3.googleusercontent.com/a-/AOh14G=s44-c');
  const old = 'https://lh3.googleusercontent.com/-abc/AAAAAAAAAAI/AAAAAAAAAAA/xyz/photo.jpg';
  assert.equal(sized(old, 44), old);
});

// just enough of a page for the failure: an <img> in its circle, and a root that hears errors
function fakeFace(html) {
  const ini = attr(html, 'data-ini'), pic = attr(html, 'data-face').replace(/&amp;/g, '&');
  const events = [];
  const box = { getAttribute: (k) => (k === 'data-ini' ? ini : null), dispatchEvent: (e) => { events.push(e); return true; }, children: [] };
  const img = {
    tagName: 'IMG', parentNode: box, complete: false, naturalWidth: 0,
    getAttribute: (k) => (k === 'data-face' ? pic : null), hasAttribute: (k) => k === 'data-face',
    ownerDocument: { createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '' }) },
    replaceWith(n) { box.children = [n]; this.replaced = n; },
  };
  box.children = [img];
  return { box, img, events };
}

test('a picture that fails to load turns into the initials, says so, and is drawn as initials from then on', () => {
  const pic = 'https://lh3.googleusercontent.com/a/fails-once=s96-c';
  const p = { name: 'Pat Planner', email: 'pat@mammoth.org', picture: pic };
  assert.equal(hasPicture(p), true);
  const { box, img, events } = fakeFace(face(p, { size: 28 }));
  assert.equal(faceFailed(img), true);
  assert.equal(img.replaced.className, 'm-face__ini');
  assert.equal(img.replaced.textContent, 'PP');
  assert.equal(box.children[0], img.replaced);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'mammoth:face');
  assert.ok(events[0].bubbles && events[0].composed, 'heard by the header’s shadow root and the page around it');
  assert.equal(events[0].detail.picture, pic);
  assert.equal(hasPicture(p), false);
  const again = face(p, { size: 28 });
  assert.doesNotMatch(again, /<img/, 'not asked for again on this page');
  assert.match(again, />PP</);
  assert.equal(faceFailed({ getAttribute: () => null }), false, 'only a face’s picture');
});

test('watchFaces: one listener on the way down hears a face’s picture fail; a picture that already failed is swept', () => {
  const heard = [];
  const late = fakeFace(face({ name: 'Late Fail', picture: 'https://lh3.googleusercontent.com/a/late=s96-c' }));
  const early = fakeFace(face({ name: 'Early Fail', picture: 'https://lh3.googleusercontent.com/a/early=s96-c' }));
  early.img.complete = true;   // loaded before anyone listened, and broken
  const root = { addEventListener: (type, fn, capture) => heard.push({ type, fn, capture }), querySelectorAll: () => [early.img] };
  watchFaces(root);
  watchFaces(root);
  assert.equal(heard.length, 1, 'once a root');
  assert.equal(heard[0].type, 'error');
  assert.equal(heard[0].capture, true, 'an image’s error doesn’t bubble');
  assert.equal(early.img.replaced?.textContent, 'EF', 'swept');
  heard[0].fn({ target: late.img });
  assert.equal(late.img.replaced?.textContent, 'LF');
  heard[0].fn({ target: { tagName: 'IMG', hasAttribute: () => false } });   // any other picture is left alone
});

// Google's sign-in hands back the picture (it didn't, up to 1.0.23, so umbrella never kept one)
test('verifyIdToken hands back the picture on the account', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const t = Math.floor(Date.now() / 1000);
  const token = (extra) => {
    const head = b64({ alg: 'RS256', kid: 'k1' }), body = b64({ iss: 'https://accounts.google.com', aud: 'cid', sub: '1', email: 'ada@mammoth.org', email_verified: true, hd: 'mammoth.org', name: 'Ada', nonce: 'n', iat: t, exp: t + 600, ...extra });
    return `${head}.${body}.${createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey).toString('base64url')}`;
  };
  const fetch = async () => new Response(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }));
  const o = () => ({ clientId: 'cid', nonce: 'n', domains: ['mammoth.org'], fetch, cache: { keys: new Map(), until: 0, fetchedAt: -Infinity } });
  assert.equal((await verifyIdToken(token({ picture: PIC }), o())).picture, PIC);
  assert.equal((await verifyIdToken(token({}), o())).picture, null);
});
