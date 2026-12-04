# @mammoth/shared

What every Mammoth app shares. It has two halves:

- **Server half.** Apps install the package to use these:
  - `@mammoth/shared/session` reads umbrella's cookie: `readSession`, `roleIn`, `appKey`, and `ROLES`.
  - `@mammoth/shared/google` checks Google ID tokens.
  - `@mammoth/shared/email` builds the morning-email cards.
  - `@mammoth/shared/format` and `@mammoth/shared/colors` hold the number, date and colour rules.
- **Browser half.** umbrella serves this at `https://umbrella.woolyai.org/kit/v1/`, so pages load it from there instead of installing it:
  - `header.js` is the `<mammoth-header>` element.
  - `kit.css` holds the styles.
  - `img/` holds the logos, and `marks/` holds the app marks as PNGs for emails.
  - `src/` holds marks, icons, the header animations, and the format and colour rules.

## Installing it in an app

```json
"dependencies": { "@mammoth/shared": "git+https://github.com/Mammoth-Dist/mammoth-shared.git#v1.0.0" }
```

To release a change, push it, tag a new version (`git tag v1.0.1 && git push --tags`), and bump the tag in each app and in umbrella. umbrella redeploys and serves the new browser half to every app at once.

## Reading the session in an app's server

```js
import { readSession, roleIn } from '@mammoth/shared/session';
const me = readSession(req.headers.get('cookie'), process.env.UMBRELLA_SECRET);
if (!me) return new Response('Sign in', { status: 401 });
const role = roleIn(me, 'core'); // 'rep', 'director', … or null
```

## The header in an app's page

```html
<link rel="stylesheet" href="https://umbrella.woolyai.org/kit/v1/kit.css">
<script type="module" src="https://umbrella.woolyai.org/kit/v1/header.js"></script>
<mammoth-header app="core" page="your stores" tabs='[{"label":"Dashboard","href":"/"}]'></mammoth-header>
```

## Tests

```
npm test
```
