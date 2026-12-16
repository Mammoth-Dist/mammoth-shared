// Writes public/favicons/<app>.svg from the marks (src/marks.js): `node scripts/favicons.mjs`. The PNG beside each one
// (64 px, the light mark, no background) is for browsers that don't take an SVG icon, such as Safari.
import { writeFileSync, mkdirSync } from 'node:fs';
import { faviconSvg } from '../src/marks.js';
const dir = new URL('../public/favicons/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const app of ['build', 'core', 'ecomm', 'leads', 'spiff', 'survey', 'umbrella']) writeFileSync(new URL(`${app}.svg`, dir), faviconSvg(app) + '\n');
