// Checks that need no browser.   node dev/unit.mjs
import { strict as is } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { argon2id } from '../vendor/noble-hashes-2.5.1/argon2.js';
import { cleanFolder, cleanPart, cleanPath, Taken } from '../names.js';
import { loadLists, pickWords, weaknesses } from '../passphrase.js';
import { sniff } from '../preview.js';
import { asCode, expired, newJob } from '../store.js';
import { gitId, hex, utf8, b64, unb64 } from '../util.js';
import { openZip, pack } from '../zip.js';
import { ROOT } from './server.mjs';

let n = 0;
const test = async (name, fn) => { try { await fn(); n++; console.log('ok   ' + name); } catch (e) { console.log(`FAIL ${name}\n     ${e.message}`); process.exitCode = 1; } };
globalThis.fetch = async (p) => new Response(readFileSync(join(ROOT, p)));
const F = (v, len) => new Uint8Array(len).fill(v);

await test('Argon2id gives the RFC 9106 value', () => is.equal(
  hex(argon2id(F(1, 32), F(2, 16), { t: 3, m: 32, p: 4, dkLen: 32, key: F(3, 8), personalization: F(4, 12) })),
  '0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659'));
await test('Git ids match git itself', async () => {
  is.equal(await gitId(utf8('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a');
  is.equal(await gitId(new Uint8Array(0)), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
});
await test('base64 round trip across the chunk size', () => {
  for (const len of [0, 1, 2, 24575, 24576, 24577, 60000]) { const b = Uint8Array.from({ length: len }, (_, i) => (i * 31) & 255); is.equal(b64(b), Buffer.from(b).toString('base64')); is.deepEqual(unb64(b64(b)), b); }
});
await test('names are cleaned', () => {
  is.equal(cleanPath('../.git/config'), '--/-git/config');
  is.equal(cleanPart('.hidden', 'x'), '-hidden');
  is.equal(cleanPath('app/.gitignore'), 'app/.gitignore');
  is.equal(cleanPath('app/.GIT/x'), 'app/-GIT/x');
  is.equal(cleanPath('a/./b/../c'), 'a/-/b/--/c');
  is.equal(cleanPart('a/b:c*?"<>|\\d', 'x'), 'a-b-c-------d');
  is.equal(cleanPart('photo\u202Egnp.exe', 'x'), 'photognp.exe');
  for (const r of ['CON', 'nul.txt', 'Com1', 'lpt9.tar.gz', 'git~1']) is.equal(cleanPart(r, 'x'), '-' + r);
  is.equal(cleanPart('console', 'x'), 'console');
  is.equal(cleanPart('trail. . ', 'x'), 'trail');
  is.equal(cleanPart(' \u200B ', 'fallback'), 'fallback');
  is.equal(cleanPart('...', 'x'), '---');
  const long = cleanPart('x'.repeat(300) + '.pdf', 'x');
  is.equal(long.length, 100); is.ok(long.endsWith('.pdf'));
  is.ok(utf8(cleanPart('😀'.repeat(200) + '.pdf', 'x')).length <= 200);
  is.equal(cleanFolder('README.md'), 'README.md-drop');
  is.match(cleanFolder(''), /^\d{4}-\d\d-\d\d_\d{4}$/);
  is.equal(cleanPath('ünï/日本 語.txt'), 'ünï/日本 語.txt');
});
await test('two files never share a name', () => {
  const t = new Taken(['a/Report.txt', 'a/big.bin.dnpart/001']);
  const now = new Date(2026, 0, 1, 9, 8, 7);
  is.equal(t.free('a/report.txt', now), 'a/report_090807.txt'); t.add('a/report_090807.txt');
  is.equal(t.free('a/REPORT.txt', now), 'a/REPORT_090807-2.txt');
  is.equal(t.free('a/big.bin', now), 'a/big_090807.bin');
  is.equal(t.blockedBy('a/report.txt/x'), 'a/report.txt');
  is.equal(t.blockedBy('b/x'), null);
});
await loadLists();
await test('generated passphrases: right words, evenly picked', () => {
  const list = new Set(readFileSync(join(ROOT, 'vendor/wordlist/eff_large_wordlist.txt'), 'utf8').trim().split('\n').map((l) => l.split('\t')[1]));
  const seen = new Map();
  const draws = 777600;
  for (const w of pickWords(draws).split(' ')) seen.set(w, (seen.get(w) || 0) + 1);
  is.ok([...seen.keys()].every((w) => list.has(w)));
  is.equal(seen.size, 7776);
  let chi = 0;
  for (const c of seen.values()) chi += (c - 100) ** 2 / 100;
  // 7,775 degrees of freedom: about 7775 +- 125. Eight deviations away would be a broken picker.
  is.ok(Math.abs(chi - 7775) < 1000, `chi-square ${chi}`);
  is.equal(pickWords().split(' ').length, 6);
});
await test('weak passphrases are refused, each for its own reason', () => {
  const no = (p, re) => is.match(weaknesses(p, ['octocat', 'my-files']).join(' '), re, p);
  no('short one', /shorter/);
  no('password12345678', /commonly/);
  no('passwordpassword1', /repeated/);
  no('abababababababababab', /repeated|few/);
  no('aaaaaaaaaaaaaaaaaaaa', /few/);
  no('qwertyuiopasdfghjkl', /keyboard/);
  no('0987654321 zz top!', /keyboard/);
  no('incomprehensibility2024', /single word/);
  no('24/12/1987 25/12/1990', /numbers/);
  no('the octocat eats lunch', /octocat/);
  no('correct horse battery staple', /very common/);
  no('qwerty asdfgh zxcvbn', /very common/);
  no('january february march', /very common/);
  no('i keep My-Files in here', /my-files/);
  is.deepEqual(weaknesses('seven purple kettles argue loudly', ['octocat', 'my-files']), []);
});
await test('preview goes by content, not by name', () => {
  const b = (...x) => new Uint8Array([...x, ...F(0, 16)]);
  const png = b(0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10);
  is.equal(sniff(png, 'a.png').type, 'image/png');
  is.equal(sniff(png, 'a.jpg'), null);
  is.equal(sniff(utf8('<!doctype html><script>alert(1)</script>'), 'photo.png'), null);
  is.equal(sniff(utf8('<!doctype html>'), 'notes.txt'), null);
  is.equal(sniff(utf8('<svg onload=alert(1)>'), 'a'), null);
  is.equal(sniff(utf8('plain words'), 'page.html'), null);
  is.equal(sniff(utf8('%PDF-1.7\n\x00'), 'a.pdf').type, 'application/pdf');
  is.equal(sniff(utf8('%PDF-1.7\n\x00'), 'a.png'), null);
  is.equal(sniff(utf8('<!doctype html><script>'), 'a.pdf'), null);
  is.equal(sniff(utf8('just text'), 'a.pdf'), null);
  is.equal(sniff(new Uint8Array([0xFF, 0xFE, 0x68, 0, 0x69, 0]), 'utf16.txt'), null);
  is.equal(sniff(new Uint8Array([0xFF, 0xFB, 0x90, 0x64]), 'a.mp3').show, 'audio');
  is.equal(sniff(utf8('PK\x03\x04'), 'a.zip'), null);
  is.equal(sniff(utf8('const a = 1; // ok\n'), 'a.js').show, 'text');
  is.equal(sniff(new Uint8Array(0), 'empty.txt').text, '');
});
await test('names cannot break out of the README list', () => {
  is.equal(asCode('a`b'), '``a`b``');
  is.equal(asCode('`x'), '`` `x ``');
  is.equal(asCode('![x](http://e.vil)'), '`![x](http://e.vil)`');
});
await test('inside one drop no name blocks another', () => {
  const p = newJob('d', ['a:', 'a-/x', 'Report', 'report/y'].map((path) => ({ path, blob: new Blob(['x']) })), false).items.map((i) => i.path);
  is.match(p[0], /^a-_\d{6}$/); is.equal(p[1], 'a-/x'); is.match(p[2], /^Report_\d{6}$/); is.equal(p[3], 'report/y');
});
await test('expiry', () => {
  const now = Date.parse('2026-06-10T00:00:00Z');
  const c = (d) => ({ created: d });
  is.equal(expired(c('2026-06-03T00:00:00Z'), now), true);
  is.equal(expired(c('2026-06-03T00:00:01Z'), now), false);
  is.equal(expired({ ...c('2020-01-01T00:00:00Z'), keep: true }, now), false);
  is.equal(expired({ ...c('2026-06-09T00:00:00Z'), once: true, pickedUp: 'x' }, now), true);
  is.equal(expired({}, now), false);
});
await test('zip: pack, open, and refuse damaged ones', async () => {
  const files = [{ path: 'a/one.txt', blob: new Blob(['hello '.repeat(5000)]) }, { path: 'a/ONE.txt', blob: new Blob(['two']) }, { path: '../../evil.txt', blob: new Blob(['']) }, { path: 'ü.jpg', blob: new Blob([F(7, 999)]) }];
  const { blob, inside } = await pack(files);
  is.ok(blob.size < 5000);
  is.equal(inside.length, 4); is.ok(inside.every((f) => !f.n.includes('..')));
  const got = await openZip(blob);
  for (const [i, e] of got.entries()) is.equal(await (await e.get()).text(), await files[i].blob.text());
  if (process.env.SAVE_ZIP) (await import('node:fs')).writeFileSync(process.env.SAVE_ZIP, Buffer.from(await blob.arrayBuffer()));
  const raw = new Uint8Array(await blob.arrayBuffer());
  raw[60] ^= 0xFF;
  await is.rejects(async () => { for (const e of await openZip(new Blob([raw]))) await e.get(); });
  await is.rejects(openZip(new Blob([raw.slice(0, 200)])));
  await is.rejects(openZip(new Blob([])));
});
console.log(`${n} passed${process.exitCode ? ', some FAILED' : ''}`);
