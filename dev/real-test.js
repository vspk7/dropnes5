// Measures the real GitHub. The results never contain the token.
import { b64, gitId, rand, utf8 } from '../util.js';

const $ = (id) => document.getElementById(id);
const lines = [];
const log = (t) => { lines.push(t); $('out').hidden = $('copy').hidden = false; $('out').textContent = lines.join('\n'); };

async function call(method, path, body, raw) {
  const headers = { Authorization: `Bearer ${$('t').value.trim()}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
  if (body) headers['Content-Type'] = 'application/json';
  const t = performance.now();
  try {
    const r = await fetch('https://api.github.com' + path, { method, headers, body: body && JSON.stringify(body), cache: 'no-store' });
    const data = raw && r.ok ? new Uint8Array(await r.arrayBuffer()) : await r.json().catch(() => null);
    return { status: r.status, data, headers: r.headers, url: r.url, ms: Math.round(performance.now() - t) };
  } catch (e) { return { status: 0, data: { message: String(e) }, headers: new Headers(), url: '', ms: Math.round(performance.now() - t) }; }
}
const said = (r) => `${r.status}${r.data?.message ? ` "${r.data.message}"` : ''} (${r.ms} ms)`;
const R = () => `/repos/${encodeURIComponent($('o').value.trim())}/${encodeURIComponent($('r').value.trim())}`;

async function open() {
  const r = await call('GET', R());
  log(`repo: ${said(r)}, private: ${r.data?.private}, default branch: ${r.data?.default_branch}`);
  if (r.data?.private !== true) throw new Error('Stopped: the repo must exist, be private, and be reachable with this token.');
  return r;
}

async function core() {
  const repo = await open();
  log(`headers this page can read: ${[...repo.headers.keys()].join(', ')}`);
  log(`token expiry readable: ${repo.headers.get('github-authentication-token-expiration') || 'no'}`);
  const branch = repo.data.default_branch;
  const ref = () => call('GET', `${R()}/git/ref/heads/${branch}`);
  let head = await ref();
  log(`branch of an empty repo: ${said(head)}`);
  if (head.status !== 200) {
    log(`blob into an empty repo: ${said(await call('POST', `${R()}/git/blobs`, { content: b64(utf8('x')), encoding: 'base64' }))}`);
    log(`first file through "contents": ${said(await call('PUT', `${R()}/contents/README.md`, { message: 'start', content: b64(utf8('test\n')) }))}`);
    head = await ref();
    log(`branch right after that: ${said(head)}`);
  } else log('note: the repo was not empty, so the empty-repo tests were skipped');
  const parent = head.data.object.sha;
  const base = (await call('GET', `${R()}/git/commits/${parent}`)).data.tree.sha;
  const before = repo.headers.get('x-ratelimit-remaining');
  const send = async (bytes) => { const r = await call('POST', `${R()}/git/blobs`, { content: b64(bytes), encoding: 'base64' }); return { r, right: r.data?.sha === await gitId(bytes) }; };
  const one = await send(utf8('one'));
  const none = await send(new Uint8Array(0));
  log(`blob: ${said(one.r)}, id as expected: ${one.right}`);
  log(`empty blob: ${said(none.r)}, id as expected: ${none.right}`);
  const commit = async (path, more) => {
    const tree = await call('POST', `${R()}/git/trees`, { base_tree: base, tree: [{ path, mode: '100644', type: 'blob', sha: one.r.data.sha }, ...more] });
    const c = await call('POST', `${R()}/git/commits`, { message: 'test drop', tree: tree.data.sha, parents: [parent] });
    log(`tree: ${said(tree)}, commit: ${said(c)}`);
    return c.data.sha;
  };
  const a = await commit('drop/one.txt', [{ path: 'drop/empty.txt', mode: '100644', type: 'blob', sha: none.r.data.sha }, { path: '.dropnest/index.json', mode: '100644', type: 'blob', content: '{"v":1}\n' }]);
  const b = await commit('other/one.txt', []);
  const move = (sha) => call('PATCH', `${R()}/git/refs/heads/${branch}`, { sha, force: false });
  log(`move the branch: ${said(await move(a))}`);
  log(`branch read right after shows the new commit: ${(await ref()).data?.object?.sha === a}`);
  log(`a second device that is too late: ${said(await move(b))}`);
  const back = await call('GET', `${R()}/git/blobs/${one.r.data.sha}`, null, true);
  log(`download: ${said(back)}, came from ${back.url && new URL(back.url).host}, same bytes: ${back.data instanceof Uint8Array && new TextDecoder().decode(back.data) === 'one'}`);
  const people = await call('GET', `${R()}/collaborators`);
  log(`collaborators: ${said(people)}, count: ${Array.isArray(people.data) ? people.data.length : '-'}`);
  const reach = await call('GET', '/user/repos?visibility=private&per_page=100');
  log(`private repos the token lists: ${said(reach)}, count: ${Array.isArray(reach.data) ? reach.data.length : '-'}`);
  log(`compare: ${said(await call('GET', `${R()}/compare/${parent}...${a}`))}`);
  log(`requests left, before and after: ${before}, ${people.headers.get('x-ratelimit-remaining')}`);
}

async function sizes() {
  await open();
  for (const mib of [10, 20, 25, 30, 35, 50]) {
    const bytes = new Uint8Array(mib * 1048576);
    for (let i = 0; i < bytes.length; i += 65536) bytes.set(rand(Math.min(65536, bytes.length - i)), i);
    $('note').textContent = `Sending ${mib} MiB…`;
    const r = await call('POST', `${R()}/git/blobs`, { content: b64(bytes), encoding: 'base64' });
    log(`upload of ${mib} MiB: ${said(r)}`);
    if (r.status !== 201) break;
    const back = await call('GET', `${R()}/git/blobs/${r.data.sha}`, null, true);
    log(`  download again: ${said(back)}, same: ${back.data instanceof Uint8Array && await gitId(back.data) === r.data.sha}`);
  }
}

for (const [id, run] of [['core', core], ['sizes', sizes]]) {
  $(id).addEventListener('click', async () => {
    $('core').disabled = $('sizes').disabled = true;
    $('note').textContent = 'Running…';
    log(`--- ${id}, ${new Date().toISOString()}, ${navigator.userAgent}`);
    try { await run(); $('note').textContent = 'Done. Copy the results.'; } catch (e) { log(`stopped: ${e.message}`); $('note').textContent = e.message; }
    $('core').disabled = $('sizes').disabled = false;
  });
}
$('copy').addEventListener('click', () => navigator.clipboard.writeText(lines.join('\n')));
