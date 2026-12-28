// Start here. Guards first, then: setup, unlock, or the main screen.
import { FakeGitHub } from './fake-github.js';
import { makeGitHub } from './github.js';
import { checkConfig, loadFrame, openConfig, openRecovery, openWithPasskey, passkeyPossible, passkeysOf, sealRecovery } from './lock.js';
import { fetchConfig, fetchPasskeys } from './checks.js';
import { mainScreen } from './main.js';
import { addPasskeyScreen, newWordsScreen, recoverScreen } from './passkey.js';
import { begin, setOnLock, watch } from './session.js';
import { setupScreen } from './setup.js';
import { checkPrivate, dropFiles, importFileKey, newJob } from './store.js';
import { fill, h, unb64, utf8, when } from './util.js';

const page = document.getElementById('page');
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(location.hostname);
const wantsDemo = new URLSearchParams(location.search).get('demo') === '1';

export function show(...content) {
  document.body.classList.remove('dragging');
  fill(page, ...content);
  const head = page.querySelector('h1');
  if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
  scrollTo(0, 0);
}
export const wordmark = () => h('p', { class: 'wordmark' }, 'dropnest');

const stopPage = (title, ...text) => show(wordmark(), h('section', { class: 'sheet' }, h('h1', {}, title), text.map((t) => h('p', {}, t))));

async function guards() {
  if (window.top !== window.self) {
    stopPage('dropnest does not run inside another page', 'Open it in its own tab, and check the address bar.');
    return false;
  }
  if (location.protocol !== 'https:' && !isLocal) {
    const safe = 'https://' + location.host + location.pathname;
    show(wordmark(), h('section', { class: 'sheet' }, h('h1', {}, 'This address is not protected'),
      h('p', {}, 'The page came over plain HTTP, so someone on the network could have changed it. Do not type anything here.'),
      h('p', {}, h('a', { href: safe }, 'Open the https:// address'))));
    return false;
  }
  if (!globalThis.crypto?.subtle) {
    stopPage('This browser is not supported', 'It lacks the encryption functions dropnest needs. Use a current version of Chrome, Edge, Firefox or Safari.');
    return false;
  }
  // dropnest uses no service worker. One found here was left by something else.
  try {
    const here = new URL('./', location.href).href;
    const found = (await navigator.serviceWorker?.getRegistrations() || []).filter((r) => here.startsWith(r.scope) || r.scope.startsWith(here));
    await Promise.all(found.map((r) => r.unregister()));
    if (navigator.serviceWorker?.controller) {
      stopPage('A background script was found and removed', 'Another site on this address had left a script that could change this page. It is removed. Close this tab and open dropnest again.');
      return false;
    }
  } catch { /* not available in some private windows */ }
  return true;
}

export async function route(why = '') {
  if (wantsDemo) { await demo(why); return; }
  let config;
  try {
    config = await fetchConfig();
    if (config) checkConfig(config);
    if (config && config.passphraseKind !== 'passkey' && passkeyPossible()) Object.assign(config, await fetchPasskeys(config));
  } catch (e) {
    const damaged = e instanceof SyntaxError || !/^(The site answered|Failed to fetch|Load failed|NetworkError)/.test(e.message);
    show(wordmark(), h('section', { class: 'sheet' },
      h('h1', {}, damaged ? 'The config file cannot be used' : 'The config file could not be loaded'),
      h('p', { class: 'bad' }, e instanceof SyntaxError ? 'dropnest-config.json on this site is damaged.' : e.message),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => route() }, 'Try again'),
        h('button', { type: 'button', class: 'quiet', onclick: () => setupScreen(null) }, 'Run setup'))));
    return;
  }
  if (config) unlockScreen(config, why); else setupScreen(null);
}

// What a page keeps in memory while it is unlocked.
export async function makeSession(secret, config) {
  const s = {
    gh: makeGitHub(secret), setupId: secret.setupId, expires: secret.expires, kind: config.passphraseKind, both: passkeysOf(config).length > 0,
    readmeList: !!secret.readmeList, fileKey: secret.fileKey ? await importFileKey(unb64(secret.fileKey)) : null,
    recovery: secret.fileKey ? null : {
      make: () => sealRecovery(secret),
      fits: (text) => openRecovery(text).then((x) => x.token === secret.token, () => false),
    },
  };
  try { await checkPrivate(s); } catch (e) { s.gh.stop(); throw e; }
  return s;
}
export function enter(s) { begin(s); mainScreen(s); }

const limits = (enc) => h('ul', { class: 'limits' },
  h('li', {}, 'Check the address bar: ', h('strong', {}, location.host + location.pathname), '. A copy of this page at another address could steal what you type.'),
  h('li', {}, 'Do not use it on an employer\'s device or for an employer\'s files.'),
  h('li', {}, 'It is not a backup. Keep your original until you have picked the file up.'),
  enc ? null : h('li', {}, 'Not for passwords or identity documents. GitHub can read the files unless file encryption was turned on at setup.'),
  h('li', {}, 'On a borrowed computer, use a private window. Downloaded files stay in its Downloads folder.'));

function unlockScreen(config, why) {
  const isKey = config.passphraseKind === 'passkey';
  const box = h('input', { id: 'pass', type: 'password', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', required: true });
  const seen = h('button', { type: 'button', class: 'quiet', onclick: () => {
    box.type = box.type === 'password' ? 'text' : 'password';
    seen.textContent = box.type === 'password' ? 'Show' : 'Hide';
  } }, 'Show');
  const go = h('button', { type: 'submit' }, isKey ? 'Unlock with your passkey' : 'Unlock');
  const both = passkeysOf(config).length > 0 && passkeyPossible();
  const quick = both ? h('button', { type: 'button', class: 'quiet', onclick: (e) => unlock(e, true) }, 'Unlock with your passkey') : null;
  const note = h('p', { class: 'note', role: 'status' }, why);
  let running = false;

  async function unlock(e, withKey = isKey) {
    e.preventDefault();
    if (running || (!withKey && !box.value.trim())) return;
    running = true;
    go.disabled = true;
    if (quick) quick.disabled = true;
    note.className = 'note';
    const typed = box.value;
    box.value = '';
    box.type = 'password';
    seen.textContent = 'Show';
    let s = null;
    try {
      note.textContent = withKey ? 'Waiting for your passkey…' : 'Making the key…';
      const secret = withKey && !isKey ? (await openWithPasskey(config)).secret : await openConfig(config, typed, (p) => { note.textContent = `Making the key… ${Math.round(p * 100)}%`; });
      note.textContent = 'Asking GitHub…';
      s = await makeSession(secret, config);
      if (!go.isConnected) { s.gh.stop(); return; } // the user went on to setup meanwhile
      enter(s);
    } catch (err) {
      s?.gh.stop();
      note.className = 'note bad';
      note.textContent = err.name === 'NotAllowedError' ? 'The passkey was cancelled or did not answer.' : err.message;
      go.disabled = false;
      if (quick) quick.disabled = false;
      running = false;
      if (!withKey) box.focus();
    }
  }

  show(wordmark(), h('section', { class: 'sheet' },
    h('h1', {}, 'Unlock your nest'),
    h('form', { onsubmit: unlock, autocomplete: 'off' },
      isKey ? null : [h('label', { for: 'pass' }, 'Passphrase'), h('div', { class: 'row join' }, box, seen)],
      h('div', { class: 'row' }, go, quick), note),
    both ? h('p', { class: 'small' }, 'No passkey on this device? Then your computer asks for a phone or a security key. Cancel that, unlock with your passphrase, and add a passkey for this device below.') : null,
    limits(false),
    h('p', { class: 'small' }, `Config last changed on ${when(config.created)}. If you ran setup again a moment ago and this is older, wait 10 minutes and reload.`),
    h('div', { class: 'row small' },
      isKey || !passkeyPossible() ? null : h('button', { type: 'button', class: 'link', onclick: () => addPasskeyScreen(config) }, both ? 'Add a passkey for another device' : 'Add a passkey for quick unlock'),
      both ? h('button', { type: 'button', class: 'link', onclick: () => newWordsScreen(config) }, 'Passphrase forgotten? Make new words with your passkey') : null,
      h('button', { type: 'button', class: 'link', onclick: () => recoverScreen(config) }, isKey ? 'Passkey lost? Use my recovery code' : 'Passphrase forgotten? Use my recovery code'),
      h('button', { type: 'button', class: 'link', onclick: () => setupScreen(config) }, 'Token expired or passphrase lost? Run setup again'))));
  if (!isKey) { box.focus(); loadFrame().catch(() => {}); } // a head start; a real failure shows at unlock
}

// Demo mode: the pretend GitHub in this page's memory. Its calls never use the network.
async function demo(why) {
  if (why) {
    show(wordmark(), h('section', { class: 'sheet' }, h('h1', {}, 'The demo is locked'),
      h('p', {}, `${why} On your own site you would type your passphrase now. The demo has forgotten everything.`),
      h('button', { type: 'button', onclick: () => route() }, 'Start the demo again')));
    return;
  }
  const who = { owner: 'demo', repo: 'demo-files', token: 'demo' };
  const pretend = new FakeGitHub(who);
  const s = { gh: makeGitHub({ ...who, fetchFn: pretend.fetch }), demo: true, setupId: 'demo', kind: 'generated', fileKey: null };
  await dropFiles(s, newJob('welcome', [{ path: 'read-me-first.txt', blob: new Blob([utf8(
    'This is the demo. Drop a file, open it under "View your files", download it.\nNothing leaves this page, and all of it is gone when you close the tab.\n')]) }], false));
  begin(s);
  mainScreen(s);
}

setOnLock((why, wasDemo) => {
  // Clear the screen at once, before anything is loaded.
  show(wordmark(), h('section', { class: 'sheet' }, h('h1', {}, 'Locked'), h('p', {}, why)));
  route(why || (wasDemo ? 'You pressed Lock.' : 'Locked.'));
});

if (await guards()) { watch(); await route(); }
