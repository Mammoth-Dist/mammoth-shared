// Serves this folder on http://localhost:5177 so docs/motion-demo.html can load the kit's modules (a page opened from
// a file can't). Like umbrella, it serves src/ under public/src/ (the header imports ./src/...). Node only, no install: `node scripts/serve.mjs`, then open /docs/motion-demo.html. Ctrl C stops it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const port = Number(process.env.PORT) || 5177;

createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\]\.\.)+/, '');
  path = path.replace(/^[/\\]public[/\\]src[/\\]/, '/src/');
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(path)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/docs/motion-demo.html`));
