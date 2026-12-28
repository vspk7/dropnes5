<img src="logo.svg" alt="" width="96">

# dropnest

Send a file to yourself. Open your own page on one computer, drop files; open the same page on
another computer, type your passphrase, download them.

There is no server. The page runs in your browser and talks straight to GitHub. Your files go
into **your own private GitHub repo**.

**Status: new. It passes its automated tests against a pretend GitHub. Little of it was tried on the
real one yet (see "Tested on the real GitHub" below), so treat it as a trial.**

## Who should not use it

- Not for passwords, identity documents, or an employer's files. Not on an employer's device.
- Not as a backup. Whoever steals the token can delete everything. Keep your original until you
  have picked the file up.
- GitHub, the company, can read your files, unless you turn on file encryption at setup.

The full list of limits is in [SECURITY.md](SECURITY.md). Please read it before you rely on this.

## Set it up

You need a GitHub account with two-step login turned on. You make two repos: a public one for the
page, and a private one for the files.

1. **Put the page on GitHub.** Make a new **public** repo, for example `dropnest`. In it choose
   "Add file", "Upload files", and drag in everything in this folder, sub-folders included.
   Choose "Commit directly to the main branch" and commit. Check that the empty file `.nojekyll`
   arrived too; without it the page cannot unlock. If you use Git instead: your commits show your
   e-mail address in public, unless you set GitHub's no-reply address first.
2. **Turn on Pages.** In that repo: Settings, Pages. Source "Deploy from a branch", branch
   `main`, folder `/ (root)`, Save. (If you pushed with Git, the branch may be called `master`.) Tick "Enforce HTTPS". After a minute or two the page is at
   `https://YOUR-NAME.github.io/dropnest/`.
3. **Open the page.** It walks you through the rest: the private repo, the token, your
   passphrase, and one small file (`dropnest-config.json`) to add to the public repo. GitHub opens
   with that file filled in, and you press "Commit changes".

Want to look first? Add `?demo=1` to the address. The demo needs no account and uploads nothing.

More help is in [docs/GUIDES.md](docs/GUIDES.md): a new token, a lost passphrase, a true wipe,
a stronger setup, updating.

## What it does

- Files, whole folders, pasted pictures, text and links. Each drop is one folder and one commit.
- Drops expire after 7 days unless you press "Keep". Nothing is removed without a click.
- Shows whether a drop was picked up. Search by name. Preview of pictures, PDF, video (MP4, WebM), sound
  and text.
- Sends three small files at a time. If GitHub asks for a pause or the internet drops, it waits and
  goes on by itself, as long as the page stays open.
- "Download, then remove". Pause and continue.
- "Compress into one .zip" before sending, if you want to, with an undo. Nothing is compressed unless you
  press it. The size limit counts after compressing.
- File names that Windows cannot hold are cleaned: `a:b` becomes `a-b`. A `.git` folder is left out.
- Three locks: six random words (recommended), a passphrase of your own that passes a strength
  check, or a passkey. Passkeys can also be **added beside the passphrase**, one for each of your
  devices, for quick unlock and for making new words when the old ones are forgotten. GitHub opens
  with the file filled in, so saving one is a press on "Commit changes".
- Optional: a **recovery code** in your private files repo. If you forget your passphrase, log in to
  GitHub, copy the code, and you are back in. Off until you turn it on;
  a reminder after unlocking offers it.
- Optional: encrypt files and names before upload.
- "Check my setup" tests the repo, the token and the site's files at any time.

| Limit | Value |
|---|---|
| Largest file | 500 MiB (over 25 MiB it is stored in parts) |
| Uploads in one drop | 300 |
| Space in the files repo | GitHub advises under 1 GB. The page warns at 800 MB |
| Lock after no use | 5 minutes, or 2 minutes after you switch to another tab or app. Leaving or closing the page locks at once. A running upload finishes first. "Stay unlocked" switches this off for 15 minutes |

The size limits are careful guesses. They were not measured on the real GitHub yet.

## When the files repo gets full

GitHub advises [less than 1 GB per repo](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github),
and strongly less than 5 GB. **Deleting drops does not free space:** Git keeps the old copies.
View your files shows the size at the bottom. To free the space, move to a fresh repo:

1. In dropnest, download every file you still need, and check that you have it.
2. On GitHub, rename `dropnest-files` to `dropnest-files-old` (Settings, General). Do not use
   dropnest until step 4 is done.
3. Make a new, empty, **private** repo named `dropnest-files`.
4. Edit your token (Settings, Developer settings, Personal access tokens, Fine-grained tokens) and
   pick only the new repo. Then unlock dropnest. The passphrase stays the same.
5. Drop the files you want to keep again. When you are sure nothing is missing, delete
   `dropnest-files-old`. Only this frees the space, and **it cannot be undone**.

If step 4 gives an error, run setup again. dropnest is for passing files on, not for storing them.

## How the lock works

The page needs a GitHub token for your files repo. At setup it locks that token with your
passphrase (Argon2id, then AES-256-GCM) and puts the result in `dropnest-config.json`, which is
public. On any computer the page fetches that file, your passphrase opens it, and the token stays
in memory until the page locks. Because the locked file is public, **your passphrase is the only
protection**. That is why the page prefers to pick it for you.

## Check it yourself

No framework and no build step: the files you read are the files that run. About 3,000 lines of
JavaScript, plus one frozen library in `vendor/`.

- `SHA256SUMS` lists a hash of every file the site loads.
- `node dev/unit.mjs` runs the checks that need no browser.
- `node dev/e2e.mjs` runs the page in a real Chrome against a pretend GitHub. It needs
  Playwright (`npm install playwright`) and `openssl`. The page under test is the published
  code, with its real content policy; the browser is only told that `api.github.com` is this
  computer.
- `node dev/server.mjs` serves the page on your own computer.
- `dev/real-test.html` measures the real GitHub with a throwaway repo and token.

### Tested on the real GitHub

2026-12-25: one person set it up on GitHub Pages from a Windows computer. The token check, the first
save into an empty private repo and the config file worked. Moving to a fresh repo, conflicts between
two devices and large files were not tried.

### Never tried

A phone, Firefox, Safari, a screen reader, a real passkey, a real file over 25 MiB.

### Not built

Resuming an upload after the page was closed or locked, several nests on one site, cleaning
removed files out of Git history, other languages.

## Outside files

| What | Where from | Licence |
|---|---|---|
| Argon2id, `vendor/noble-hashes-2.5.1/` | `@noble/hashes` 2.5.1 on npm, unchanged | MIT |
| Word list, `vendor/wordlist/` | EFF Large Wordlist for Passphrases | CC BY 4.0 |
| Common passwords, `vendor/passwords/` | SecLists, `10k-most-common.txt` | MIT |

## Similar projects

The idea is not new, and other projects have a similar design. dropnest was written on its own and
uses none of their code. Some that also lock a token in public:
[contexter_frontend](https://github.com/o-ludvik/contexter_frontend),
[barasch/notes](https://github.com/barasch/notes),
[dotlit.org](https://dotlit.org/testing/web_crypto_api.html).
[StatiCrypt](https://github.com/robinmoisson/staticrypt) explains well why such a passphrase must
be long.

Licence: [MIT](LICENSE).
