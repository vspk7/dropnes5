// What is held in memory while unlocked, and when the page lets go of it.
// Nothing is ever written to the browser's storage.
import { S } from './settings.js';

let session = null;
let busy = 0;
let lastUse = Date.now();
let choosing = 0; // until when an open file chooser may hide the page
let onLock = () => {};

export const current = () => session;
export const isBusy = () => busy > 0;
export const setOnLock = (fn) => { onLock = fn; };

export function begin(s) { session = s; busy = 0; lastUse = Date.now(); }

export function lock(why = '') {
  if (!session) return;
  const demo = session.demo;
  session.gh.stop(); // cancels requests on their way
  session.fileKey = null;
  session = null;
  choosing = 0;
  onLock(why, demo);
}

// The automatic locks wait while work runs, or changing tabs would break an upload.
// A paused upload is the exception: it locks at the idle limit.
export async function work(run) {
  busy++;
  const mine = session;
  try { return await run(); } finally {
    if (mine === session) {
      busy = Math.max(0, busy - 1);
      lastUse = Date.now();
      if (!busy && document.hidden && Date.now() > choosing) lock('Locked because the page was hidden.');
    }
  }
}

export const chooserOpened = () => { choosing = Date.now() + S.CHOOSER_MS; };
export const chooserClosed = () => { choosing = 0; };

const waiting = () => busy > 0 && !session?.job?.paused;

export function watch() {
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'dragover']) {
    addEventListener(ev, () => { lastUse = Date.now(); }, { passive: true, capture: true });
  }
  setInterval(() => {
    if (!session || waiting()) return;
    if (Date.now() - lastUse > S.IDLE_MS) lock(`Locked after ${Math.round(S.IDLE_MS / 60000)} minutes without use.`);
    else if (document.hidden && !busy && choosing && Date.now() > choosing) lock('Locked because the page was hidden.');
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (session && !busy && Date.now() > choosing) lock('Locked because the page was hidden.'); }
    else choosing = 0;
  });
  addEventListener('pagehide', () => lock('Locked because the page was left.'));
  // The back button must not bring back an unlocked page.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  addEventListener('beforeunload', (e) => { if (session && waiting()) e.preventDefault(); });
}
