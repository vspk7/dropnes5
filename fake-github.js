// A pretend GitHub that lives in memory. Demo mode uses it inside the page, and the automated
// tests use it behind a local server. It copies the rules that are documented for the real one.
import { b64, gitId, hex, rand, unb64, utf8 } from './util.js';

const API = 'https://api.github.com';

export class FakeGitHub {
  constructor({ owner, repo, token }) {
    Object.assign(this, { owner, repo, token });
    this.reset();
  }

  reset() {
    this.private = true;
    this.head = null;
    this.before = null;
    this.blobs = new Map();
    this.trees = new Map();   // sha -> Map(path -> blob sha)
    this.commits = new Map(); // sha -> { tree, parent, message, date }
    this.log = [];
    this.forced = false;
    this.set = {};            // switches for the tests
  }

  files(head = this.head) { return head ? this.trees.get(this.commits.get(head).tree) : new Map(); }

  async addBlob(bytes) { const sha = await gitId(bytes); this.blobs.set(sha, bytes); return sha; }

  async addCommit(files, message, parent) {
    const tree = hex(rand(20));
    this.trees.set(tree, new Map(files));
    const sha = hex(rand(20));
    this.commits.set(sha, { tree, parent, message, date: new Date().toISOString() });
    return sha;
  }

  // Someone else saves a file straight into the repo.
  async outsider(path, bytes) {
    const files = new Map(this.files());
    files.set(path, await this.addBlob(bytes));
    this.head = await this.addCommit(files, 'outside change', this.head);
  }

  history(from = this.head) {
    const out = [];
    for (let c = from; c; c = this.commits.get(c)?.parent) out.push(c);
    return out;
  }

  // Shaped like the browser's own fetch, for demo mode.
  fetch = async (url, init = {}) => {
    if (init.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const r = await this.handle(init.method || 'GET', url.slice(API.length), headers, init.body);
    return new Response(r.body, { status: r.status, headers: { 'content-type': r.type } });
  };

  // Returns { status, type, body }.
  async handle(method, fullPath, headers, bodyText) {
    const url = new URL(fullPath, API);
    const json = (status, value) => ({ status, type: 'application/json', body: JSON.stringify(value) });
    const say = (status, message) => json(status, { message });
    const on = this.set;
    this.log.push(`${method} ${url.pathname}${url.search}`);

    if (on.deny || headers.authorization !== `Bearer ${this.token}`) return say(401, 'Bad credentials');
    if (on.limit || (on.limitN > 0 && on.limitN--)) return say(403, 'You have exceeded a secondary rate limit. Please wait a few minutes before you try again.');
    if (method === 'GET' && url.pathname === '/user') return json(200, { login: on.login || this.owner });
    if (method === 'GET' && url.pathname === '/user/repos') {
      if (on.opens) return json(200, on.opens.map((n) => ({ full_name: n, private: true })));
      return json(200, [{ full_name: `${this.owner}/${this.repo}`, private: true }, ...(on.wide ? [{ full_name: `${this.owner}/diary`, private: true }] : [])]);
    }
    const other = /^\/repos\/[^/]+\/([^/]+)\/git\/blobs$/.exec(url.pathname);
    if (method === 'POST' && other && other[1] === on.siteRepo) return on.wideSite ? json(201, { sha: '1'.repeat(40) }) : say(403, 'Resource not accessible by personal access token');
    const base = `/repos/${this.owner}/${this.repo}`.toLowerCase();
    const path = decodeURIComponent(url.pathname);
    if (path.toLowerCase() !== base && !path.toLowerCase().startsWith(base + '/')) return say(404, 'Not Found');
    const rest = path.slice(base.length);
    if (method !== 'GET' && on.readOnly) return say(403, 'Resource not accessible by personal access token');
    let body = {};
    if (bodyText) { try { body = JSON.parse(bodyText); } catch { return say(400, 'Problems parsing JSON'); } }
    let m;

    if (method === 'GET' && rest === '') {
      let kb = 0;
      for (const sha of new Set(this.files().values())) kb += this.blobs.get(sha).length / 1024;
      return json(200, { private: this.private, default_branch: 'main', size: on.sizeKB || Math.round(kb), full_name: `${this.owner}/${this.repo}` });
    }
    if (method === 'GET' && rest === '/collaborators') return json(200, [{ login: this.owner }, ...(on.friend ? [{ login: 'a-friend' }] : [])]);

    if (method === 'PUT' && (m = /^\/contents\/(.+)$/.exec(rest))) {
      if (this.files().has(m[1]) && !body.sha) return say(422, 'Invalid request.\n\n"sha" wasn\'t supplied.');
      const files = new Map(this.files());
      files.set(m[1], await this.addBlob(unb64(body.content)));
      this.head = await this.addCommit(files, body.message, this.head);
      return json(201, { commit: { sha: this.head } });
    }

    if (rest.startsWith('/git/') && !this.head) return say(409, 'Git Repository is empty.');

    if (method === 'GET' && (m = /^\/git\/ref\/heads\/(.+)$/.exec(rest))) {
      let { head } = this;
      if (on.stale > 0 && this.before) { on.stale--; head = this.before; } // the real one can lag behind its own saves
      return m[1] === 'main' ? json(200, { ref: 'refs/heads/main', object: { type: 'commit', sha: head } }) : say(404, 'Not Found');
    }
    if (method === 'GET' && (m = /^\/git\/commits\/(\w+)$/.exec(rest))) {
      const c = this.commits.get(m[1]);
      return c ? json(200, { sha: m[1], tree: { sha: c.tree }, message: c.message }) : say(404, 'Not Found');
    }
    if (method === 'GET' && (m = /^\/git\/trees\/(\w+)$/.exec(rest))) {
      const t = this.trees.get(m[1]);
      if (!t) return say(404, 'Not Found');
      const dirs = new Set();
      for (const p of t.keys()) for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) dirs.add(p.slice(0, i));
      return json(200, { sha: m[1], truncated: !!on.truncated, tree: [
        ...[...dirs].map((p) => ({ path: p, type: 'tree', mode: '040000', sha: hex(rand(20)) })),
        ...[...t].map(([p, sha]) => ({ path: p, type: 'blob', mode: '100644', sha, size: this.blobs.get(sha).length })),
      ] });
    }
    if (method === 'GET' && (m = /^\/git\/blobs\/(\w+)$/.exec(rest))) {
      let b = this.blobs.get(m[1]);
      if (!b) return say(404, 'Not Found');
      if (on.corrupt === m[1]) { b = b.slice(); b[0] ^= 1; }
      return headers.accept === 'application/vnd.github.raw+json'
        ? { status: 200, type: 'application/vnd.github.raw+json; charset=utf-8', body: b }
        : json(200, { sha: m[1], encoding: 'base64', content: b64(b) });
    }
    if (method === 'POST' && rest === '/git/blobs') {
      if (on.blobOk > 0) on.blobOk--;
      else if (on.blobFail > 0) { on.blobFail--; return say(502, 'Server Error'); }
      const bytes = body.encoding === 'base64' ? unb64(body.content) : utf8(body.content);
      if (bytes.length > (on.maxBlob || 100 * 1024 * 1024)) return say(422, 'Sorry, your input was too large to process.');
      const sha = await this.addBlob(bytes);
      if (on.wrongSha) { on.wrongSha = false; return json(201, { sha: '0'.repeat(40) }); }
      return json(201, { sha });
    }
    if (method === 'POST' && rest === '/git/trees') {
      const from = this.trees.get(body.base_tree);
      if (!from) return say(404, 'Not Found');
      const files = new Map(from);
      for (const e of body.tree) {
        if (e.path.split('/').some((p) => !p || p === '.' || p === '..' || p.toLowerCase() === '.git')) return say(422, 'tree.path contains a malformed path component');
        if (e.sha === null) {
          if (!files.delete(e.path)) return say(422, 'GitRPC::BadObjectState');
        } else if (e.sha !== undefined) {
          if (!this.blobs.has(e.sha)) return say(422, `tree.sha ${e.sha} is not a valid blob`);
          files.set(e.path, e.sha);
        } else files.set(e.path, await this.addBlob(utf8(e.content)));
      }
      for (const p of files.keys()) {
        for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) if (files.has(p.slice(0, i))) return say(422, 'A path is both a file and a folder');
      }
      const sha = hex(rand(20));
      this.trees.set(sha, files);
      return json(201, { sha });
    }
    if (method === 'POST' && rest === '/git/commits') {
      if (!this.trees.has(body.tree) || !body.parents.every((p) => this.commits.has(p))) return say(422, 'Tree SHA or parent does not exist');
      const sha = hex(rand(20));
      this.commits.set(sha, { tree: body.tree, parent: body.parents[0], message: body.message, date: new Date().toISOString() });
      return json(201, { sha });
    }
    if (method === 'PATCH' && rest === '/git/refs/heads/main') {
      if (body.force) this.forced = true;
      if (on.overtake) { on.overtake--; await this.outsider(`elsewhere/${hex(rand(3))}.txt`, utf8('from another device')); }
      if (!this.commits.has(body.sha)) return say(422, 'Object does not exist');
      if (!this.history(body.sha).includes(this.head)) return say(422, 'Update is not a fast forward');
      this.before = this.head;
      this.head = body.sha;
      if (on.loseAnswer) { on.loseAnswer = false; return say(502, 'Server Error'); }
      return json(200, { object: { sha: this.head } });
    }
    if (method === 'GET' && (m = /^\/compare\/(\w+)\.\.\.(\w+)$/.exec(rest))) {
      if (!this.commits.has(m[1]) || !this.commits.has(m[2])) return say(404, 'Not Found');
      const status = m[1] === m[2] ? 'identical' : this.history(m[2]).includes(m[1]) ? 'ahead'
        : this.history(m[1]).includes(m[2]) ? 'behind' : 'diverged';
      return json(200, { status });
    }
    if (method === 'GET' && rest === '/commits') {
      if (!this.head) return say(409, 'Git Repository is empty.');
      const want = url.searchParams.get('path');
      const pick = (c) => [...(c ? this.files(c) : [])].filter(([p]) => p === want || p.startsWith(want + '/')).join();
      const hit = this.history().find((c) => pick(c) !== pick(this.commits.get(c).parent));
      return json(200, hit ? [{ sha: hit, commit: { message: this.commits.get(hit).message, committer: { date: this.commits.get(hit).date } } }] : []);
    }
    return say(404, 'Not Found');
  }
}
