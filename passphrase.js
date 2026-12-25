// Making a passphrase, and checking one the user made up.
import { S } from './settings.js';

const text = async (path) => {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`The site is missing a file: ${path}. Upload it again.`);
  return r.text();
};

let words = null;
let common = null;
export async function loadLists() {
  if (!words) {
    const list = (await text('./vendor/wordlist/eff_large_wordlist.txt')).trim().split('\n').map((l) => l.trim().split('\t')[1]);
    if (list.length !== 7776 || new Set(list).size !== 7776 || list.some((w) => !w)) {
      throw new Error('The word list is damaged. Do not continue.');
    }
    words = list;
  }
  if (!common) {
    const list = (await text('./vendor/passwords/10k-most-common.txt')).split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean);
    if (list.length < 10000) throw new Error('The common-password list is damaged. Do not continue.');
    common = new Set(list);
  }
}

// Six words. A random number above the largest multiple of 7,776 is thrown away and drawn
// again, so every word is equally likely.
export function pickWords(n = 6) {
  const out = [];
  const one = new Uint16Array(1);
  while (out.length < n) {
    crypto.getRandomValues(one);
    if (one[0] < 62208) out.push(words[one[0] % 7776]);
  }
  return out.join(' ');
}

const CALENDAR = /^(january|february|march|april|may|june|july|august|september|october|november|december|(mon|tues|wednes|thurs|fri|satur|sun)day|\d+)$/;
const RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
function longestRun(s) {
  let best = 0;
  for (const row of RUNS.flatMap((r) => [r, Array.from(r).reverse().join('')])) {
    for (let i = 0; i < s.length; i++) {
      let n = 1;
      while (i + n <= s.length && row.includes(s.slice(i, i + n))) n++;
      best = Math.max(best, n - 1);
    }
  }
  return best;
}

// Returns every reason to refuse it. An empty list means it passed.
export function weaknesses(raw, ownNames) {
  const s = raw.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const tight = s.replace(/ /g, '');
  const letters = s.replace(/[^\p{L}]/gu, '');
  const why = [];
  if (Array.from(s).length < S.OWN_MIN) why.push(`It is shorter than ${S.OWN_MIN} characters.`);
  if (common.has(s) || common.has(tight)
    || (letters.length >= 4 && letters.length >= tight.length * 0.5 && common.has(letters))) {
    why.push('It is a commonly used password, or one with a few extras added.');
  }
  if (new Set(tight).size <= 5) why.push('It uses too few different characters.');
  if (/^(.{1,8}?)\1+$/u.test(tight) || /^(.{1,8}?)\1+$/u.test(letters)) why.push('It is one piece repeated over and over.');
  const run = longestRun(tight);
  if (run >= 6 && run >= tight.length / 2) why.push('Most of it is a run from the keyboard, the alphabet or the digits.');
  if (/^\p{L}+[^\p{L}]*$/u.test(s) && !s.includes(' ')) why.push('It is a single word, with or without numbers after it.');
  if (/^[\d\s./\\-]+$/.test(s)) why.push('It is only numbers, like a date or a phone number.');
  const parts = s.split(' ');
  if (/correct.?horse.?battery.?staple/.test(s) || (parts.length > 1 && parts.length <= 4 && parts.every((w) => common.has(w) || CALENDAR.test(w)))) {
    why.push('It is only a few very common words, or a phrase that is on every guessing list.');
  }
  for (const name of new Set(ownNames.filter(Boolean).map((n) => n.toLowerCase()))) {
    if (name.length >= 3 && s.includes(name)) why.push(`It contains "${name}", which anyone can look up.`);
  }
  return why;
}
