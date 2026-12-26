// A passkey beside the passphrase: adding one, and making new words with it when the old ones
// are forgotten. Neither needs a new token. Both end with a new config file for the site.
import { route, show, wordmark } from './app.js';
import { makePasskey, openConfig, openWithPasskey, passkeyKey, sealConfig, tidy, withPasskey } from './lock.js';
import { loadLists, pickWords } from './passphrase.js';
import { S } from './settings.js';
import { input, placeConfig, runButton, secretField } from './setup.js';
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
  };
}

export function addPasskeyScreen(config) {
  const p = screen('Add a passkey',
    h('p', {}, 'Then your fingerprint, face or device PIN opens dropnest here, and your passphrase keeps working everywhere. You can also use the passkey to make a new passphrase if you forget the old one.'),
    h('p', {}, 'Do this only on your own device. The passkey is saved on it, or in the account that stores your passkeys, such as Google or iCloud. Whoever can use that can open dropnest.'),
    config.backup ? h('p', { class: 'warn' }, 'There is a passkey already. The new one takes its place.') : null);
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
      const next = await withPasskey(config, secret, made.passkey, await passkeyKey(made.secret));
      p.step(true, h('p', {}, 'The passkey is made. Use it once now, to prove that it opens the lock.'), p.button('Test the passkey', async (say3) => {
        say3('Waiting for your passkey…');
        await openWithPasskey(next);
        p.place(next, 'It works. The passkey counts once this file is on your site. Your passphrase stays the same.');
      }));
    }));
  }));
}

export function newWordsScreen(config) {
  const p = screen('Make new words with your passkey',
    h('p', {}, 'You get a new passphrase. The token, the passkey and your files stay as they are.'),
    h('p', { class: 'warn' }, 'Only for a passphrase you forgot. If someone may have seen it, go back and run setup again with a new token: the old locked file stays in the history of your site repo, and the old words still open it.'));
  p.step(false, p.button('Confirm with your passkey', async (say) => {
    say('Waiting for your passkey…');
    const { secret, raw } = await openWithPasskey(config);
    await loadLists();
    let words = '';
    const shown = h('p', { class: 'words', translate: 'no' });
    const again = input('again', { type: 'password' });
    const roll = () => { words = pickWords(); shown.textContent = words; again.value = ''; };
    roll();
    p.step(true, shown,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet', onclick: roll }, 'Give me another')),
      h('p', {}, 'Write it on paper or save it in a password manager now. Do not take a screenshot.'),
      secretField('Type it back, to prove you have it', again).el,
      p.button('Lock with these words', async (say2) => {
        if (tidy(again.value, 'generated') !== words) throw new Error('What you typed back is not the same as the six words.');
        const next = await sealConfig(secret, { kind: 'generated', passphrase: words }, (x) => say2(`Locking… ${Math.round(x * 100)}%`));
        say2('Testing the lock…');
        await openConfig(next, words);
        const both = await withPasskey(next, secret, config.backup, raw);
        raw.fill(0);
        p.place(both, 'The new words count once this file is on your site. Until then only the old ones and your passkey work.');
      }));
  }));
}
