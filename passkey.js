// Other ways in: adding a passkey, making new words with it when the old ones are forgotten, and
// the recovery code. Neither needs a new token. Both end with a new config file for the site.
import { enter, makeSession, route, show, wordmark } from './app.js';
import { siteRepo } from './checks.js';
import { makePasskey, openConfig, openRecovery, openWithPasskey, passkeyKey, passkeyPossible, passkeysOf, sealConfig, sealForPasskey, tidy } from './lock.js';
import { loadLists, pickWords } from './passphrase.js';
import { S } from './settings.js';
import { field, githubLink, input, placeConfig, placeFile, runButton, secretField, setupScreen } from './setup.js';
import { RECOVERY } from './store.js';
import { fill, h } from './util.js';

function screen(title, ...intro) {
  const area = h('div');
  const el = h('section', { class: 'sheet' }, h('h1', {}, title), intro, area,
    h('p', {}, h('button', { type: 'button', class: 'link', onclick: () => route() }, 'Back to unlock')));
  show(wordmark(), el);
  let timer = 0;
  let holding = false;
  const watch = () => {
    clearTimeout(timer);
    if (holding) timer = setTimeout(() => { if (el.isConnected) route('Stopped, because nothing was done for a while.'); }, S.IDLE_MS);
  };
  el.addEventListener('keydown', watch);
  el.addEventListener('pointerdown', watch);
  return {
    button: (label, run) => runButton(label, run, '', () => el),
    // open: this step holds the opened token, so the page does not wait here forever.
    step(open, ...content) {
      holding = open;
      watch();
      fill(area, ...content);
      area.querySelector('input, button')?.focus();
    },
    place(config, text) {
      this.step(false, h('h2', {}, 'Put the new config file on your site'), h('p', {}, text), placeConfig(config, () => el));
    },
    placePasskey(config, key) {
      this.step(false, h('h2', {}, 'It works. Now save it on your site'),
        h('p', {}, 'The passkey counts once this small file is on your site. Your passphrase stays the same.'),
        placeFile(`dropnest-passkey-${config.free}.json`, JSON.stringify({ v: 1, setupId: config.setupId, ...key }) + '\n',
          (now) => now.cipher?.iv === key.cipher.iv, () => el));
    },
  };
}

export function addPasskeyScreen(config) {
  const p = screen('Add a passkey',
    h('p', {}, 'Then your fingerprint, face or device PIN opens dropnest here, and your passphrase keeps working everywhere. You can also use the passkey to make a new passphrase if you forget the old one.'),
    h('p', {}, 'Do this only on your own device. The passkey is saved on it, or in the account that stores your passkeys, such as Google or iCloud. Whoever can use that can open dropnest.'),
    passkeysOf(config).length ? h('p', {}, 'The passkeys you already have keep working. Add one here only if this device has none.') : null);
  if (!config.free) {
    p.step(false, h('p', { class: 'warn' }, `Your site already holds ${S.MAX_PASSKEYS} passkey files. In your site repo on GitHub, delete the last one, dropnest-passkey-${S.MAX_PASSKEYS}.json, and try again. The device it belongs to then needs the passphrase.`));
    return;
  }
  const pass = input('oldwords', { type: 'password' });
  const box = secretField('Your passphrase', pass);
  p.step(false, box.el, p.button('Continue', async (say) => {
    if (!pass.value.trim()) throw new Error('Type your passphrase first.');
    const typed = pass.value;
    pass.value = '';
    box.hide();
    const secret = await openConfig(config, typed, (x) => say(`Making the key… ${Math.round(x * 100)}%`));
    // Each question to the passkey starts with a press, because some browsers insist on that.
    p.step(true, p.button('Make the passkey', async (say2) => {
      say2('Follow what your device asks…');
      const made = await makePasskey();
      const key = await sealForPasskey(config, secret, made.passkey, await passkeyKey(made.secret));
      p.step(true, h('p', {}, 'The passkey is made. Use it once now, to prove that it opens the lock.'), p.button('Test the passkey', async (say3) => {
        say3('Waiting for your passkey…');
        await openWithPasskey({ ...config, backup: key, more: [] });
        p.placePasskey(config, key);
      }));
    }));
  }));
}

// used: the passkey that opened the lock, which then keeps working; null after a recovery code.
async function wordsStep(p, config, secret, used) {
  await loadLists();
  let words = '';
  const shown = h('p', { class: 'words', translate: 'no' });
  const again = input('again', { type: 'password' });
  const roll = () => { words = pickWords(); shown.textContent = words; again.value = ''; };
  roll();
  const lost = passkeysOf(config).length > (used ? 1 : 0) || config.passphraseKind === 'passkey';
  p.step(true, shown,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet', onclick: roll }, 'Give me another')),
    h('p', {}, 'Write it on paper or save it in a password manager now. Do not take a screenshot.'),
    secretField('Type it back, to prove you have it', again).el,
    p.button('Lock with these words', async (say) => {
      if (tidy(again.value, 'generated') !== words) throw new Error('What you typed back is not the same as the six words.');
      let next = await sealConfig(secret, { kind: 'generated', passphrase: words }, (x) => say(`Locking… ${Math.round(x * 100)}%`));
      say('Testing the lock…');
      await openConfig(next, words);
      if (used) {
        next = { ...next, backup: await sealForPasskey(next, secret, used.key, used.raw) };
        used.raw.fill(0);
      }
      p.place(next, `The new words count once this file is on your site. Until then only the old ones${used ? ' and your passkey' : ''} work.`
        + (!lost ? '' : used ? ' Afterwards only the passkey you just used still works. Add the ones on your other devices again.'
          : ' Afterwards add your passkeys again: the ones you have now stop working.'));
    }));
}

// A button with a line that explains it.
export const way = (label, text, onclick) => h('button', { type: 'button', class: 'way', onclick }, h('strong', {}, label), h('span', {}, text));

// One page for everyone who cannot get in. The easiest way comes first.
export function forgotScreen(config) {
  const isKey = config.passphraseKind === 'passkey';
  const p = screen(isKey ? 'Lost your passkey?' : 'Forgot your passphrase?', h('p', {}, 'Pick one way. Your files are not deleted.'));
  p.step(false,
    passkeysOf(config).length && passkeyPossible() ? way('Use my passkey', 'On the phone or computer where you made it.', () => newWordsScreen(config)) : null,
    way('Use my recovery code', 'Log in to GitHub and copy it. Only if you turned it on before.', () => recoverScreen(config)),
    way('Start again with a new token', 'Works without the other two and takes a few minutes. Only if you encrypted your files, it needs the old passphrase or passkey.', () => setupScreen(config)));
}

export function newWordsScreen(config) {
  const p = screen('Make new words with your passkey',
    h('p', {}, 'You get a new passphrase. The token, the passkey and your files stay as they are.'),
    h('p', { class: 'warn' }, 'Only for a passphrase you forgot. If someone may have seen it, go back and run setup again with a new token: the old locked file stays in the history of your site repo, and the old words still open it.'));
  p.step(false, p.button('Confirm with your passkey', async (say) => {
    say('Waiting for your passkey…');
    const { secret, raw, key } = await openWithPasskey(config);
    await wordsStep(p, config, secret, { key, raw });
  }));
}

export function recoverScreen(config) {
  const p = screen(config.passphraseKind === 'passkey' ? 'Get back in without your passkey' : 'Get back in without your passphrase',
    h('p', {}, 'This works on any device where you can log in to GitHub, if you turned the recovery code on before. If you did not, go back and run setup again with a new token. Your files stay.'));
  const site = siteRepo();
  const owner = input('rowner', { value: site?.owner || '', oninput: () => link() });
  const repo = input('rrepo', { value: 'dropnest-files', oninput: () => link() });
  const where = h('div');
  const code = h('textarea', { id: 'code', rows: 4, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
  function link() {
    const at = [owner.value, repo.value].map((x) => encodeURIComponent(x.trim()));
    fill(where, at.every(Boolean) ? githubLink(`https://github.com/${at.join('/')}/blob/HEAD/${RECOVERY}`, 'Open my recovery code on GitHub', 'If the app does not show the code, come back here and copy the link.') : null);
  }
  link();
  p.step(false,
    h('h2', {}, '1. Copy the code'),
    field('Your GitHub name', owner), field('Name of your private files repo', repo), where,
    h('p', {}, 'Log in if GitHub asks. Then copy the whole text; GitHub has a copy button above it. "Page not found" means that the name is wrong, that this is another account, or that the code was never turned on.'),
    h('h2', {}, '2. Paste it here'),
    h('div', { class: 'field' }, h('label', { for: 'code' }, 'Recovery code'), code),
    p.button('Open with this code', async (say) => {
      const secret = await openRecovery(code.value);
      code.value = '';
      say('Asking GitHub…');
      let s;
      try { s = await makeSession(secret, config); } catch (e) {
        throw e.kind === 'auth' ? new Error('The token in this code has ended or was deleted. Go back and run setup again with a new token. Your files stay.') : e;
      }
      p.step(true, h('h2', {}, 'The code works'),
        h('p', {}, 'Make new words now, or you will need the code again next time.'),
        p.button('Make new words', async () => { s.gh.stop(); await wordsStep(p, config, secret, null); }),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet', onclick: () => enter(s) }, 'Only open my files'),
          h('button', { type: 'button', class: 'quiet', onclick: async (e) => {
            try { await navigator.clipboard.writeText(' '); e.target.textContent = 'Clipboard cleared'; } catch { e.target.textContent = 'Could not clear it. Copy any other text instead.'; }
          } }, 'Clear the code from the clipboard')));
    }));
}
