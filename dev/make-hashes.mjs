// Writes SHA256SUMS: one line for every file the site loads. Run it after any change to one.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './server.mjs';

const top = readdirSync(ROOT).filter((f) => /\.(html|js|css|svg|png)$/.test(f)).sort();
const below = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap((e) => (e.isDirectory() ? below(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = [...top, ...below('vendor').filter((f) => /\.(js|txt)$|LICENSE$/.test(f))];
writeFileSync(join(ROOT, 'SHA256SUMS'), files.map((f) => `${createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex')}  ${f}\n`).join(''));
console.log(`SHA256SUMS: ${files.length} files`);
