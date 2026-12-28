// Shown only on the project's own address: takes a visitor to the right page on GitHub, step by step,
// until they have a copy of their own. The page there then goes on with setup.js.
import { show, wordmark } from './app.js';
import { questions } from './help.js';
import { S } from './settings.js';
import { field, githubLink, input, runButton } from './setup.js';
import { fill, h } from './util.js';

const APP = 'The app cannot show this page.';

export function startScreen() {
  const [, project] = S.PROJECT.split('/');
  const list = h('ol', { class: 'steps' });
  const name = input('me', { placeholder: 'octocat' });
  let copy = '';

  // What GitHub says about the copy. Anyone may ask this. No answer is no reason to stop.
  async function look() {
    const r = await fetch(`${S.API}/repos/${copy}`, { cache: 'no-store' }).catch(() => null);
    if (r?.status === 404) return null;
    return r?.ok ? r.json() : {};
  }
  const next = (label, run) => runButton(label, run, 'quiet', () => list);

  const steps = [
    ['Make your copy', () => [
      h('p', {}, 'GitHub opens. Log in if it asks, press ', h('strong', {}, 'Create fork'), ', and come back here.'),
      githubLink(`https://github.com/${S.PROJECT}/fork`, 'Make my copy on GitHub', APP),
      field('Your GitHub user name', name),
      next('Next', async (say) => {
        const m = /^(?:https:\/\/github\.com\/|@)?([a-z\d-]+)(?:\/([\w.-]+))?\/?$/i.exec(name.value.trim());
        if (!m) throw new Error('Type your GitHub user name. It has only letters, digits and dashes.');
        copy = `${m[1]}/${m[2] || project}`;
        if (copy.toLowerCase() === S.PROJECT.toLowerCase()) throw new Error('This is the project itself. Use another account, or a repo of your own with another name.');
        say('Looking for your copy…');
        if (!await look()) throw new Error(`There is no ${copy} yet. Press "Create fork" on GitHub first. If you gave your copy another name, type it like this: ${m[1]}/other-name`);
        open(1);
      })]],
    ['Switch it on', () => [
      h('p', {}, 'GitHub opens at the right place. Under "Branch", change "None" to ', h('strong', {}, 'main'), ', press ', h('strong', {}, 'Save'), ', and come back here.'),
      githubLink(`https://github.com/${copy}/settings/pages`, 'Open the settings', APP),
      next('Next', async (say) => {
        say('Looking…');
        const r = await look();
        if (r?.has_pages === false) throw new Error('It is not switched on yet. Choose the branch and press "Save".');
        open(2);
      })]],
    ['Open your page', () => {
      const [owner, repo] = copy.split('/');
      const site = `https://${owner.toLowerCase()}.github.io/${repo.toLowerCase() === `${owner}.github.io`.toLowerCase() ? '' : `${repo}/`}`;
      return [
        h('p', {}, 'Wait a minute or two, then open it. If GitHub says 404, wait a little more and reload. The page goes on from there.'),
        h('div', { class: 'row' }, h('a', { class: 'press', href: site }, 'Open my page')),
        h('p', {}, 'Bookmark it. This is your address: ', h('strong', {}, site))];
    }],
  ].map(([title, build]) => {
    const body = h('div', { class: 'step-body' });
    const el = h('li', {}, h('h2', { tabIndex: -1 }, title), body);
    list.append(el);
    return { el, body, build };
  });

  function open(i) {
    steps.forEach((s, k) => {
      s.el.className = k === i ? 'open' : k < i ? 'done' : 'later';
      s.body.hidden = k !== i;
      if (k === i) fill(s.body, s.build());
    });
    if (i) steps[i].el.querySelector('h2').focus();
  }

  show(wordmark(), h('section', { class: 'sheet setup' },
    h('h1', {}, 'Get your own page'),
    h('p', { class: 'lead' }, 'Drop a file on one device and pick it up on another, through a private repo of your own on GitHub. It is free.'),
    h('p', {}, h('a', { href: '?demo=1' }, 'Try the demo first'), '. It needs no account and uploads nothing.'),
    list, questions()));
  open(0);
}
