// Serves the site on this computer the way GitHub Pages does: in a sub-folder, with a
// 10-minute cache, and without files that start with "_" when .nojekyll is missing.
//   node dev/server.mjs        then open http://localhost:4180/dropnest/
// The page then talks to the REAL GitHub. For a try without an account add ?demo=1.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' };

// change(path) may give other content for a file, or null for "not there". Only tests use it.
export function siteServer(change = () => undefined, cache = 'max-age=600') {
  return createServer(async (req, res) => {
    const end = (code, body, more = {}) => { res.writeHead(code, { 'access-control-allow-origin': '*', 'cache-control': cache, ...more }); res.end(body); };
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/' || path === '/dropnest') { end(301, '', { location: '/dropnest/' }); return; }
      const under = /^\/(dropnest|dropyourfiles)\//.exec(path);
      if (!under) { end(404, 'Not found'); return; }
      const name = path.slice(under[0].length) || 'index.html';
      const file = normalize(join(ROOT, name));
      if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) || /(^|[\\/])\.git([\\/]|$)/.test(name)) { end(404, 'Not found'); return; }
      const type = { 'content-type': TYPES[extname(name)] || 'application/octet-stream' };
      const swapped = await change(name);
      if (swapped === null || (/(^|\/)_/.test(name) && !existsSync(join(ROOT, '.nojekyll')))) { end(404, 'Not found'); return; }
      end(200, swapped ?? await readFile(file), type);
    } catch { end(404, 'Not found'); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const port = Number(process.env.PORT) || 4180;
  siteServer().listen(port, '127.0.0.1', () => {
    console.log(`Site:  http://localhost:${port}/dropnest/          (talks to the real GitHub)`);
    console.log(`Demo:  http://localhost:${port}/dropnest/?demo=1   (talks to nothing)`);
    console.log('Stop with Ctrl+C.');
  });
}
