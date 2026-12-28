// Every call to GitHub goes through here. The token lives inside this closure and nowhere else.
import { S } from './settings.js';
import { b64, sleep } from './util.js';

export class GhError extends Error {
  constructor(message, status = 0, kind = 'other') { super(message); this.status = status; this.kind = kind; }
}
const enc = encodeURIComponent;
const encPath = (p) => p.split('/').map(enc).join('/');

export function makeGitHub({ token, owner, repo, fetchFn = (...a) => fetch(...a) }) {
  const stop = new AbortController();
  const R = `/repos/${enc(owner)}/${enc(repo)}`;
  const saves = []; // times of recent saves, for pacing
  let expires = null;
  let onWait = null;  // set while a drop runs: then pauses and lost connections are waited out
  let holdUntil = 0;
  let holds = 0;
  let offlineSince = 0;

  // cancel: the signal of the one drop that a call belongs to, if any.
  function going(cancel) {
    if (stop.signal.aborted) throw new GhError('Locked.', 0, 'locked');
    if (cancel?.aborted) throw new GhError('Cancelled.', 0, 'cancelled');
  }

  async function pace(cancel) {
    for (;;) {
      const now = Date.now();
      while (saves.length && now - saves[0] > 60000) saves.shift();
      if (saves.length < S.PER_MINUTE) { saves.push(now); return; }
      onWait?.(Math.ceil((60000 - (now - saves[0])) / 1000));
      await sleep(Math.min(1000, 60050 - (now - saves[0])));
      going(cancel);
    }
  }

  // One wait for all uploads that are on their way.
  async function hold(cancel) {
    while (Date.now() < holdUntil) {
      going(cancel);
      onWait?.(Math.ceil((holdUntil - Date.now()) / 1000), 'github');
      await sleep(Math.min(1000, holdUntil - Date.now()));
    }
  }
  // True when it makes sense to wait and go on.
  function mayWait(e) {
    if (e.kind !== 'limit' || !onWait) return false;
    if (Date.now() < holdUntil) return true; // another upload was told the same already
    if (holds >= S.LIMIT_TRIES || e.resetIn > 15 * 60000) return false;
    holdUntil = Date.now() + Math.max(e.resetIn || 0, S.LIMIT_WAIT * 2 ** holds);
    holds++;
    return true;
  }

  // Waits for the internet. False when it has been away for too long.
  // Trying again is safe for every call: a save that arrived after all is recognised.
  async function backOnline(cancel) {
    offlineSince ||= Date.now();
    do {
      if (Date.now() - offlineSince > S.OFFLINE_MS) return false; // the same clock for all uploads
      onWait?.(0, 'offline');
      await new Promise((go) => {
        const done = () => { clearTimeout(timer); removeEventListener('online', done); stop.signal.removeEventListener('abort', done); cancel?.removeEventListener('abort', done); go(); };
        const timer = setTimeout(done, 5000);
        addEventListener('online', done);
        stop.signal.addEventListener('abort', done);
        cancel?.addEventListener('abort', done);
      });
      going(cancel);
    } while (navigator.onLine === false);
    return true;
  }

  async function call(method, path, { body, raw, cancel, tries = method === 'GET' ? 3 : 1 } = {}) {
    for (let t = 1; ; t++) {
      going(cancel);
      if (method !== 'GET') await pace(cancel);
      await hold(cancel);
      try {
        const answer = await once(method, path, body, raw, cancel);
        if (method !== 'GET' && Date.now() >= holdUntil) holds = 0;
        offlineSince = 0;
        return answer;
      } catch (e) {
        if (mayWait(e)) { t--; continue; }
        if (e.kind === 'network' && onWait && (t >= tries || navigator.onLine === false) && await backOnline(cancel)) { t = tries - 1; continue; }
        if (t >= tries || (e.kind !== 'network' && e.kind !== 'server')) throw e;
        await sleep(t === 1 ? 1000 : 4000);
      }
    }
  }

  async function once(method, path, body, raw, cancel) {
    // Only headers that GitHub's CORS page lists may be sent, or the browser blocks the call.
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    };
    if (body) headers['Content-Type'] = 'application/json';
    // A connection that hangs must not hold the page open forever. Big transfers get more time.
    const text = body && JSON.stringify(body);
    const limit = raw ? S.SLOW_MS : (onWait ? S.WAIT_DROP_MS : S.WAIT_MS) + (text ? text.length / 20 : 0);
    const one = new AbortController();
    const end = () => one.abort();
    stop.signal.addEventListener('abort', end);
    cancel?.addEventListener('abort', end);
    const timer = setTimeout(end, limit);
    let res;
    let data;
    let said = '';
    try {
      res = await fetchFn(S.API + path, {
        method, headers, body: text,
        cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: one.signal,
      });
      expires = res.headers.get('github-authentication-token-expiration') || expires;
      if (res.ok) data = raw ? new Uint8Array(await res.arrayBuffer()) : await res.json();
      else said = String((await res.json().catch(() => null))?.message || '');
    } catch {
      going(cancel);
      throw new GhError('No connection to GitHub. Check the internet connection and try again.', 0, 'network');
    } finally {
      clearTimeout(timer);
      stop.signal.removeEventListener('abort', end);
      cancel?.removeEventListener('abort', end);
    }
    if (res.ok) return data;
    throw explain(res, said);
  }

  function explain(res, said) {
    const st = res.status;
    const tail = said ? ` GitHub said: "${said}"` : '';
    if (st === 401) return new GhError('GitHub refused the token. It has expired or was revoked. Make a new token and run setup again.', st, 'auth');
    if (st === 429 || (st === 403 && (/rate limit|abuse/i.test(said) || res.headers.get('x-ratelimit-remaining') === '0'))) {
      const e = new GhError('GitHub asks for a pause: too many requests in a short time. Wait a few minutes, then try again.' + tail, st, 'limit');
      if (res.headers.get('x-ratelimit-remaining') === '0') e.resetIn = Number(res.headers.get('x-ratelimit-reset')) * 1000 - Date.now() + 1000;
      return e;
    }
    if (st === 403) return new GhError('GitHub did not allow this. The token may not have "Contents: Read and write" for this repo.' + tail, st, 'denied');
    if (st === 404) return new GhError('GitHub cannot find this. Check the owner and repo name, and that the token was made for this repo.', st, 'missing');
    if (st === 409) return new GhError('The repo is empty or busy.' + tail, st, 'conflict');
    if (st === 413) return new GhError('GitHub says this piece is too large.' + tail, st, 'large');
    if (st === 422) return new GhError('GitHub did not accept this.' + tail, st, 'refused');
    if (st >= 500) return new GhError(`GitHub has a problem on its side (${st}). Try again in a moment.`, st, 'server');
    return new GhError(`GitHub gave an unexpected answer (${st}).` + tail, st);
  }

  return {
    owner, repo,
    stop: () => stop.abort(),
    signal: stop.signal, // fires at Lock
    get stopped() { return stop.signal.aborted; },
    get expires() { return expires; },
    // A new drop starts with fresh clocks.
    set onWait(fn) { onWait = fn; offlineSince = 0; holds = 0; },
    info: () => call('GET', R),
    // Null for a repo that has no commits yet.
    async head(branch) {
      try {
        return (await call('GET', `${R}/git/ref/heads/${encPath(branch)}`)).object.sha;
      } catch (e) {
        if (e.status === 404 || e.status === 409) return null;
        throw e;
      }
    },
    commit: (sha) => call('GET', `${R}/git/commits/${sha}`),
    tree: (sha) => call('GET', `${R}/git/trees/${sha}?recursive=1`),
    blob: (sha) => call('GET', `${R}/git/blobs/${sha}`, { raw: true }),
    compare: (a, b) => call('GET', `${R}/compare/${a}...${b}?per_page=1`),
    lastChange: (path) => call('GET', `${R}/commits?path=${enc(path)}&per_page=1`),
    me: () => call('GET', '/user'),
    people: () => call('GET', `${R}/collaborators?per_page=100`),
    reach: () => call('GET', '/user/repos?visibility=private&per_page=100'),
    // Can this token write to another repo? Sends a tiny piece that no commit names.
    async canWrite(o, r) {
      try {
        await call('POST', `/repos/${enc(o)}/${enc(r)}/git/blobs`, { body: { content: 'DropYourFiles check', encoding: 'utf-8' } });
        return true;
      } catch (e) {
        if (e.status === 403 && e.kind === 'denied') return false;
        if (e.status === 404) return false;
        throw e;
      }
    },
    putFile: (path, text, message) =>
      call('PUT', `${R}/contents/${encPath(path)}`, { body: { message, content: b64(new TextEncoder().encode(text)) } }),
    putBlob: async (bytes, cancel) =>
      (await call('POST', `${R}/git/blobs`, { body: { content: b64(bytes), encoding: 'base64' }, cancel, tries: 3 })).sha,
    putTree: async (base, tree, cancel) =>
      (await call('POST', `${R}/git/trees`, { body: { base_tree: base, tree }, cancel, tries: 3 })).sha,
    putCommit: async (message, tree, parent, cancel) =>
      (await call('POST', `${R}/git/commits`, { body: { message, tree, parents: [parent] }, cancel, tries: 3 })).sha,
    // Never forced: a forced move would throw away what another device saved.
    moveBranch: (branch, sha) =>
      call('PATCH', `${R}/git/refs/heads/${encPath(branch)}`, { body: { sha, force: false } }),
  };
}
