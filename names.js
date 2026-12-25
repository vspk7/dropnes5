// Cleaning file and folder names, and keeping two files from sharing one name.
import { clock, stamp } from './util.js';

const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g; // zero-width and direction marks
const RESERVED = /^((con|prn|aux|nul|com[1-9]|lpt[1-9]|git~\d+)(\.|$)|\.git$)/i;
const bytes = (s) => new TextEncoder().encode(s).length;

// keepDot: a file such as .gitignore inside a drop keeps its one leading dot.
export function cleanPart(raw, fallback, keepDot = false) {
  let s = String(raw).replace(/\p{Cs}/gu, '-').normalize('NFKC');
  s = s.replace(HIDDEN, '');
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029\\/:*?"<>|]/g, '-').trim();
  if (!(keepDot && /^\.[^. ]/.test(s))) s = s.replace(/^[. ]+/, (m) => '-'.repeat(m.replace(/ /g, '').length));
  s = s.replace(/[. ]+$/, '');
  if (RESERVED.test(s)) s = '-' + s.replace(/^\./, '');
  s = cut(s).replace(/[. ]+$/, '');
  return s || fallback;
}

// At most 100 characters and 200 bytes, keeping a short ending such as ".pdf".
function cut(s) {
  const fits = (t) => Array.from(t).length <= 100 && bytes(t) <= 200;
  if (fits(s)) return s;
  const { stem, ext } = splitExt(s);
  const tail = Array.from(ext).length <= 12 ? ext : '';
  const head = Array.from(tail ? stem : s);
  while (!fits(head.join('') + tail)) head.pop();
  return head.join('') + tail;
}

export function splitExt(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? { stem: name.slice(0, dot), ext: name.slice(dot) } : { stem: name, ext: '' };
}

export const cleanPath = (raw) =>
  String(raw).split('/').filter(Boolean).map((p) => cleanPart(p, 'file', true)).join('/') || 'file';

export function cleanFolder(raw) {
  const s = cleanPart(raw || '', stamp());
  return /^readme\.md$/i.test(s) ? s + '-drop' : s;
}

// Keeps track of which names are in use. Names are compared without upper and lower case,
// because Windows and macOS cannot hold "Report" and "report" side by side.
export class Taken {
  constructor(paths) {
    this.files = new Set();
    this.dirs = new Set();
    for (const p of paths) this.add(p);
  }
  add(path) {
    this.files.add(path.toLowerCase());
    this.addFolders(path);
  }
  addFolders(path) {
    const parts = path.toLowerCase().split('/');
    for (let i = 1; i < parts.length; i++) this.dirs.add(parts.slice(0, i).join('/'));
  }
  // A folder of the new path that is already a file.
  blockedBy(path) {
    const parts = path.toLowerCase().split('/');
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join('/');
      if (this.files.has(dir)) return dir;
    }
    return null;
  }
  has(path) {
    const p = path.toLowerCase();
    return this.files.has(p) || this.dirs.has(p) || this.dirs.has(p + '.dnpart') || this.files.has(p + '.dnpart');
  }
  // Keeps both files: the second one gets the time added to its name.
  free(path, now = new Date()) {
    if (!this.has(path)) return path;
    const cutAt = path.lastIndexOf('/') + 1;
    const { stem, ext } = splitExt(path.slice(cutAt));
    const base = path.slice(0, cutAt) + stem + '_' + clock(now);
    for (let n = 1; ; n++) {
      const p = base + (n > 1 ? '-' + n : '') + ext;
      if (!this.has(p)) return p;
    }
  }
}
