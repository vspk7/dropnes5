// Packs files into a plain .zip and reads back the ones DropYourFiles packed. No library.
import { S } from './settings.js';
import { utf8 } from './util.js';
import { cleanPath, Taken } from './names.js';

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crcStep = (c, b) => { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; };

const SQUEEZED = /\.(jpe?g|png|gif|webp|heic|avif|mp[34]|m4[av]|mov|mkv|webm|avi|og[gav]|opus|flac|zip|gz|tgz|bz2|xz|7z|rar|docx|xlsx|pptx|pdf|jar|apk)$/i;
// The share of the bytes that is in kinds that are compressed already.
export function squeezedShare(files) {
  const all = files.reduce((n, f) => n + f.blob.size, 0);
  return all ? files.filter((f) => SQUEEZED.test(f.path)).reduce((n, f) => n + f.blob.size, 0) / all : 0;
}

const le = (...pairs) => {
  const out = new Uint8Array(pairs.reduce((n, [, w]) => n + w, 0));
  const v = new DataView(out.buffer);
  let at = 0;
  for (const [x, w] of pairs) { if (w === 2) v.setUint16(at, x, true); else v.setUint32(at, x, true); at += w; }
  return out;
};
const dosTime = (ms) => {
  const d = new Date(ms || Date.now());
  const y = Math.min(127, Math.max(0, d.getFullYear() - 1980));
  return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), (y << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
};

const stopped = (signal) => { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); };

async function pump(stream, each, signal) {
  const r = stream.getReader();
  try {
    for (;;) {
      stopped(signal);
      const { done, value } = await r.read();
      if (done) return;
      each(value);
    }
  } finally { r.cancel().catch(() => {}); }
}

// files: [{ path, blob }]. Works in pieces, so a large folder is not held in memory at once.
export async function pack(files, onProgress, signal) {
  if (files.length > 65000) throw new Error('Too many files for one archive.');
  const total = files.reduce((n, f) => n + f.blob.size, 0) || 1;
  const taken = new Taken([]);
  const body = [];
  const dir = [];
  const inside = [];
  let at = 0;
  let dirSize = 0;
  let read = 0;
  for (const f of files) {
    stopped(signal);
    let crc = 0xFFFFFFFF;
    const look = (b) => { crc = crcStep(crc, b); read += b.length; onProgress?.(read / total); };
    let data = f.blob;
    let method = 0;
    if (f.blob.size && !SQUEEZED.test(f.path) && typeof CompressionStream === 'function') {
      const chunks = [];
      const watch = new TransformStream({ transform(b, c) { look(b); c.enqueue(b); } });
      await pump(f.blob.stream().pipeThrough(watch).pipeThrough(new CompressionStream('deflate-raw')), (b) => chunks.push(b), signal);
      const small = new Blob(chunks);
      if (small.size < f.blob.size) { data = small; method = 8; }
    } else await pump(f.blob.stream(), look, signal);
    crc = (crc ^ 0xFFFFFFFF) >>> 0;
    const path = taken.free(cleanPath(f.path));
    taken.add(path);
    const name = utf8(path);
    const [time, date] = dosTime(f.blob.lastModified);
    const common = [[0x0800, 2], [method, 2], [time, 2], [date, 2], [crc, 4], [data.size, 4], [f.blob.size, 4], [name.length, 2], [0, 2]];
    const head = le([0x04034b50, 4], [20, 2], ...common);
    body.push(head, name, data);
    const entry = le([0x02014b50, 4], [20, 2], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]);
    dir.push(entry, name);
    dirSize += entry.length + name.length;
    at += head.length + name.length + data.size;
    if (at + dirSize > 0xFFFF0000) throw new Error('The archive would be larger than 4 GB.');
    inside.push({ n: path, s: f.blob.size });
  }
  const end = le([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [dirSize, 4], [at, 4], [0, 2]);
  return { blob: new Blob([...body, ...dir, end]), inside };
}

// Reads the list of files in an archive. Refuses anything that does not add up.
export async function openZip(blob) {
  const bad = (why) => { throw new Error(`This archive cannot be opened here (${why}). Download it instead.`); };
  const tail = new DataView(await blob.slice(-22).arrayBuffer());
  if (tail.byteLength < 22 || tail.getUint32(0, true) !== 0x06054b50) bad('no list at its end');
  const n = tail.getUint16(10, true);
  const dirSize = tail.getUint32(12, true);
  const dirAt = tail.getUint32(16, true);
  if (dirAt + dirSize + 22 !== blob.size) bad('sizes do not add up');
  const bytes = new Uint8Array(await blob.slice(dirAt, dirAt + dirSize).arrayBuffer());
  const v = new DataView(bytes.buffer);
  const out = [];
  const taken = new Taken([]);
  let p = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (p + 46 > bytes.length || v.getUint32(p, true) !== 0x02014b50) bad('damaged list');
    const e = { method: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), packed: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) };
    const nameLen = v.getUint16(p + 28, true);
    const skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (p + 46 + nameLen > bytes.length) bad('damaged list');
    // Cleaning every part means no name can point outside the folder it is saved in.
    e.name = taken.free(cleanPath(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen))));
    taken.add(e.name);
    sum += e.size;
    if (sum > S.MAX_UNPACKED) bad('too large when unpacked');
    if ((e.method !== 0 && e.method !== 8) || e.at + 30 + nameLen + e.packed > dirAt) bad('damaged entry');
    e.get = (signal) => unpack(blob, e, bad, signal);
    out.push(e);
    p += 46 + nameLen + skip;
  }
  return out;
}

async function unpack(blob, e, bad, signal) {
  const head = new DataView(await blob.slice(e.at, e.at + 30).arrayBuffer());
  if (head.getUint32(0, true) !== 0x04034b50) bad('damaged entry');
  const from = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  let src = blob.slice(from, from + e.packed).stream();
  if (e.method === 8) src = src.pipeThrough(new DecompressionStream('deflate-raw'));
  const chunks = [];
  let got = 0;
  let crc = 0xFFFFFFFF;
  await pump(src, (b) => {
    got += b.length;
    if (got > e.size) bad('it grows beyond its stated size');
    crc = crcStep(crc, b);
    chunks.push(b);
  }, signal);
  if (got !== e.size || ((crc ^ 0xFFFFFFFF) >>> 0) !== e.crc) bad('its content does not match its checksum');
  return new Blob(chunks);
}
