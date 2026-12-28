// What is held in memory while unlocked, and when the page lets go of it.
// Nothing is ever written to the browser's storage.
import { S } from './settings.js';

let session = null;
let busy = 0;
let lastUse = Date.now();
let hiddenAt = 0; // since when the page is out of sight; 0 while it is visible
let stay = 0;     // until when the user asked the page to stay unlocked
let onLock = () => {};
let onStayEnd = () => {};

export const current = () => session;
export const isBusy = () => busy > 0;
export const setOnLock = (fn) => { onLock = fn; };

const staying = () => Date.now() < stay;
// Another tab, another app or a phone's file chooser may hide the page for a short while.
// Text that was edited and not saved yet gets the longer time, the one for a page nobody touches.
const hiddenTooLong = () => !session?.unsaved && hiddenAt > 0 && Date.now() - hiddenAt >= S.HIDE_MS;
const lockHidden = () => lock(`Locked because the page was hidden for ${Math.round(S.HIDE_MS / 60000)} minutes.`);
// Switches the automatic locks off for a while, or back on. Gives the end time, or 0.
export function stayUnlocked(on, whenOver) {
  stay = on ? Date.now() + S.STAY_MS : 0;
  onStayEnd = whenOver;
  lastUse = Date.now();
  return stay;
}

export function begin(s) { session = s; stay = 0; busy = 0; lastUse = Date.now(); }

// Lets go of everything, and leaves the screen to the caller.
export function leave() {
  if (!session) return;
  session.gh.stop(); // cancels requests on their way
  session.fileKey = null;
  session.recovery = session.change = null;
  session = null;
  stay = 0;
}
export function lock(why = '') {
  if (!session) return;
  const demo = session.demo;
  leave();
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
      if (!busy && !staying() && hiddenTooLong()) lockHidden();
    }
  }
}

// A playing video is use, although nobody touches the page.
export const inUse = () => { lastUse = Date.now(); };

const waiting = () => busy > 0 && !session?.job?.paused;

export function watch() {
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'dragover']) {
    addEventListener(ev, () => { lastUse = Date.now(); }, { passive: true, capture: true });
  }
  setInterval(() => {
    if (!session || waiting() || staying()) return;
    if (stay) {
      if (document.hidden) { if (!busy) lock(`Locked because the ${Math.round(S.STAY_MS / 60000)} minutes were over.`); return; }
      stay = 0; // still in use: the normal rules apply again
      onStayEnd();
    }
    if (Date.now() - lastUse > S.IDLE_MS) lock(`Locked after ${Math.round(S.IDLE_MS / 60000)} minutes without use.`);
    else if (!busy && hiddenTooLong()) lockHidden();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt ||= Date.now();
    } else {
      // A phone may stop a hidden page, clock included. Check again before showing anything.
      if (!busy && !stay && hiddenTooLong()) lockHidden();
      hiddenAt = 0;
      if (stay && !staying() && !busy) lock(`Locked because the ${Math.round(S.STAY_MS / 60000)} minutes were over.`);
    }
  });
  addEventListener('pagehide', () => lock('Locked because the page was left.'));
  // The back button must not bring back an unlocked page.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
  addEventListener('beforeunload', (e) => { if (session && (waiting() || session.unsaved)) e.preventDefault(); });
}
