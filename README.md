<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
    <img src="docs/logo.webp" alt="DropYourFiles" width="560">
  </picture>
</h1>

<p align="center"><strong>Your files. Your repo. No server.</strong><br>
Leave a file on one device and pick it up on another, through your own private GitHub repo.</p>

Open your own page on one computer and drop files. Open the same page on your phone or another
computer, unlock it, and download them. The page runs in your browser and talks straight to GitHub.

[![tests](../../actions/workflows/test.yml/badge.svg)](../../actions/workflows/test.yml)

**Status: new.** It passes its automated tests against a pretend GitHub. Only parts of it were tried on
the real one (see [Tested on the real GitHub](#tested-on-the-real-github)), so treat it as a trial.

This project was called **dropnest** until December 2026. Setups made before that keep working: see
[The old name](#the-old-name).

**Contents:** [Who should not use it](#who-should-not-use-it) ·
[Set it up](#set-it-up) · [Every day](#every-day) · [What it does](#what-it-does) ·
[Getting in](#getting-in-and-getting-back-in) · [Sharing](#if-someone-else-had-access) ·
[Limits](#limits) · [Full repo](#when-the-files-repo-gets-full) ·
[How it works](#how-it-works) · [Questions](#questions) · [Check it yourself](#check-it-yourself)

**Full documentation:** [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md), with setup, daily use, security, a code guide
and troubleshooting.

## Who should not use it

- Not for passwords, identity documents, or an employer's files. Not on an employer's device.
- Not as a backup. Whoever steals the token can delete everything. Keep your original until you
  have picked the file up.
- GitHub, the company, can read your files, unless you turn on file encryption at setup.

The full list of limits is in [SECURITY.md](SECURITY.md). Please read it before you rely on this.

## Set it up

You need a GitHub account with two-step login turned on. You make two repos: a **public** one for the
page, and a **private** one for the files.

1. **Put the page on GitHub.** Make a new **public** repo, for example `dropyourfiles`. In it choose
   "Add file", "Upload files", and drag in everything in this folder, sub-folders included.
   Choose "Commit directly to the main branch" and commit. Check that the empty file `.nojekyll`
   arrived too; without it the page cannot unlock. If you use Git instead: your commits show your
   e-mail address in public, unless you set GitHub's no-reply address first.
2. **Turn on Pages.** In that repo: Settings, Pages. Source "Deploy from a branch", branch
   `main`, folder `/ (root)`, Save. (If you pushed with Git, the branch may be called `master`.) Tick
   "Enforce HTTPS". After a minute or two the page is at `https://YOUR-NAME.github.io/dropyourfiles/`.
3. **Open the page.** It walks you through five steps:
   1. Make sure this site is yours.
   2. Make a private repo for the files, for example `my-drops`.
   3. Make a token for that repo only, with "Contents: Read and write".
   4. Choose your lock: six random words, words of your own, or a passkey. Here you can also turn on
      file encryption. The recovery code is ticked already.
   5. Save one small file, `dropnest-config.json`, on your site. GitHub opens with the file filled in,
      and you press "Commit changes".
4. **Unlock**, and add a passkey on your own devices if you like.

Want to look first? Add `?demo=1` to the address. The demo needs no account and uploads nothing.

More help is in [docs/GUIDES.md](docs/GUIDES.md): a new token, a lost passphrase, a true wipe,
a stronger setup, updating.

## Every day

1. Open your page and unlock it, with your passkey or your six words.
2. **Drop your files:** choose files or a folder, drag them in, paste a picture, or type text. Give the
   drop a name if you want, and press "Drop".
3. On the other device, open **View your files**, open the drop, and download.
4. Delete the drop when you have it.

## What it does

**Sending**
- Files, whole folders, pasted pictures, text and links. Each drop is one folder and one commit.
- The chosen files are listed before you send, and each can be removed again.
- "Compress into one .zip", if you want to, with an undo. Text, code and data shrink well; photos,
  videos and most PDFs do not. The size limit counts after compressing.
- Three small files go up at a time. Pause, continue or cancel; a cancelled
  drop leaves nothing behind. If GitHub asks for a pause or the internet
  drops, it waits and goes on by itself, as long as the page stays open.
- File names that Windows cannot hold are cleaned: `a:b` becomes `a-b`. A `.git` folder is left out.

**Receiving**
- Preview of pictures, PDF, video (MP4, WebM), sound and text. Search by name. Sort by date,
  name or size.
- Edit a text file (notes, code, CSV) in the page: "Preview", then "Edit". If another device changed the
  file meanwhile, nothing is overwritten. Git keeps the old version.
- Download one file, the whole drop as a .zip, or "Download, then remove".
- Shows whether a drop was picked up. Drops expire after 7 days unless you press "Keep". Nothing is
  removed without a click.

**Safety**
- Unlock with six words, a passphrase of your own, or a passkey, with one passkey for each device.
- Get back in with a recovery code if you forget your words. No new token is needed.
- Optional: encrypt files and their names before upload, so that GitHub cannot read them.
- "Check my setup" tests the repo, the token and the site's files at any time. There you also change
  your passphrase, turn the recovery code on or off, and shut others out.
- "Questions and answers" on the page itself, before and after unlocking.
- Works in light and dark mode, and on small phone screens.

## Getting in, and getting back in

| You want to | Do this | New token? |
|---|---|---|
| Unlock fast on your own device | "Add a passkey on this device" on the unlock screen | No |
| Get back in with forgotten words | "Forgot your passphrase?", then your passkey or your recovery code | No |
| Change your words | "Check my setup", "Change my passphrase" | No |
| Shut someone out | "Check my setup", "Shut everyone else out" | Yes |
| Go on when the token has ended | "Forgot your passphrase?", "Start again with a new token" | Yes |

**The recovery code** is one long line of text that holds your token, locked, together with its own key.
Setup saves it by itself in your private files repo, as `.dropnest/recovery.txt`, unless you untick it.
If you forget your words, log in to GitHub, copy it, paste it on the page, and get new words. Whoever can
open your GitHub account can use it too, so keep two-step login on. There is none with file encryption, or
when other people can open the files repo.

**Passkeys** are saved as small files on your site (`dropnest-passkey-1.json`, `-2` and so on, up to 8).
GitHub opens with the file filled in, and the passkey counts only after you press "Commit changes". It works
only at the web address where it was made. One that is saved in Google Password Manager needs a browser
that is signed in to that Google account. On a device without a passkey, cancel the question and use your words.

**With file encryption on**, lost words and no passkey mean that the files are lost for good.

## If someone else had access

Everything that opens DropYourFiles holds the token: your words, your passkeys and the recovery code. So one
step ends all of them at once:

1. If you shared the files repo, remove that person on GitHub (Settings, Collaborators).
2. In DropYourFiles: "Check my setup", "Shut everyone else out", and make a new token.
3. **Delete the old token on GitHub.** At that moment every old copy stops working.

Removing the person alone is not enough: a copied recovery code works until its token is deleted. Files
that were already downloaded cannot be taken back.

## Limits

| Limit | Value |
|---|---|
| Largest file | 500 MiB (over 25 MiB it is stored in parts) |
| Uploads in one drop | 300 |
| Preview | Pictures and text up to 20 MiB; video, sound and PDF up to 200 MiB |
| Editing | Text files up to 1 MiB |
| Space in the files repo | GitHub advises under 1 GB. The page warns at 800 MB |
| Lock after no use | 5 minutes |
| Lock after switching to another tab or app | 2 minutes (5 while edited text is not saved yet) |
| Lock when the page is closed or left | At once |
| "Stay unlocked" | Switches the automatic locks off for 15 minutes |

A running upload finishes before the page locks. The size limits are careful guesses. They were not
measured on the real GitHub yet.

## When the files repo gets full

GitHub advises [less than 1 GB per repo](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github),
and strongly less than 5 GB. **Deleting drops does not free space:** Git keeps the old copies.
View your files shows the size at the bottom. To free the space, move to a fresh repo:

1. In DropYourFiles, download every file you still need, and check that you have it.
2. On GitHub, rename `my-drops` to `my-drops-old` (Settings, General). Do not use
   DropYourFiles until step 4 is done.
3. Make a new, empty, **private** repo named `my-drops`.
4. Edit your token (Settings, Developer settings, Personal access tokens, Fine-grained tokens) and
   pick only the new repo. Then unlock DropYourFiles. The passphrase stays the same. Turn the recovery code
   on again, because it was in the old repo.
5. Drop the files you want to keep again. When you are sure nothing is missing, delete
   `my-drops-old`. Only this frees the space, and **it cannot be undone**.

If step 4 gives an error, run setup again. DropYourFiles is for passing files on, not for storing them.

## How it works

| | Where it is | Who can see it |
|---|---|---|
| The page | Your public site repo | Everyone |
| `dropnest-config.json` and the passkey files: your token, **locked** | Your public site repo | Everyone, but only your words or your passkey open them |
| Your files, and the recovery code | Your private files repo | You, people you add, and GitHub |
| The unlocked token | The memory of the open page | Nobody else. It is gone when the page locks |

At setup the page locks a GitHub token with your passphrase (Argon2id, then AES-256-GCM). On any computer
the page fetches the locked file, your passphrase opens it, and the page talks to GitHub with the token.
Because the locked file is public, anyone can try guesses against it without limit, so **your passphrase
must be strong**. That is why the page prefers to pick it for you.

The token reaches only the files repo, never the site. So a stolen token cannot change the page itself.
That is also why you press "Commit changes" yourself for the few files that belong on the site.

## Questions

<details><summary><strong>How do I change my passphrase?</strong></summary>

Unlock, press "Check my setup", then "Change my passphrase". Write the six new words down, and replace the
text of `dropnest-config.json` on GitHub with the new one. Your token, passkeys, recovery code and files stay.
</details>

<details><summary><strong>Can I choose my own password?</strong></summary>

Yes, during setup: "Choose your own", at least 16 characters. Six random words are safer, because anyone can
try guesses against the locked token. "Change my passphrase" always gives six random words.
</details>

<details><summary><strong>I forgot my passphrase. Are my files lost?</strong></summary>

No, unless you turned file encryption on. Press "Forgot your passphrase?" and use your passkey or your
recovery code. Without either, start again with a new token. With file encryption on, the files are lost if
you have neither the passphrase nor a passkey.
</details>

<details><summary><strong>Someone may have seen my passphrase. Is changing it enough?</strong></summary>

No. The old words still open the old locked file in the history of your site repo. Use "Shut everyone else
out", and delete the old token on GitHub.
</details>

<details><summary><strong>Windows asks for a phone or a security key. Why?</strong></summary>

This browser has no passkey that your site knows. Press "Cancel", use your words, and choose "Add a passkey on
this device".
</details>

<details><summary><strong>Can GitHub read my files?</strong></summary>

Yes, unless you turn on file encryption at setup.
</details>

<details><summary><strong>Can I share it with a friend?</strong></summary>

It is made for one person. Anyone who can unlock the page can read and delete everything. It is better if your
friend sets up their own copy.
</details>

<details><summary><strong>Does an upload go on after I close the page?</strong></summary>

No. Keep the page open until the drop is done.
</details>

<details><summary><strong>Do my files disappear after 7 days?</strong></summary>

No. An expired drop is only marked. You decide whether to remove it.
</details>

More questions and a troubleshooting table are in the [documentation](docs/DOCUMENTATION.md#frequently-asked-questions).

## Check it yourself

No framework and no build step: the files you read are the files that run. About 3,400 lines of
JavaScript, plus one frozen library in `vendor/`.

- `SHA256SUMS` lists a hash of every file the site loads.
- `node dev/unit.mjs` runs the checks that need no browser.
- `node dev/e2e.mjs` runs the page in a real Chrome against a pretend GitHub. It needs
  Playwright (`npm install playwright`) and `openssl`. The page under test is the published
  code, with its real content policy; the browser is only told that `api.github.com` is this
  computer.
- GitHub runs all of this by itself at every push (`.github/workflows/test.yml`).
- `node dev/server.mjs` serves the page on your own computer.
- `dev/real-test.html` measures the real GitHub with a throwaway repo and token.

### Tested on the real GitHub

By one person, from a Windows computer and a phone, on GitHub Pages:

- 2026-12-25: the token check, the first save into an empty private repo, the config file, and dropping
  a PDF.
- 2026-12-28: making a passkey, and saving its file on GitHub from the filled-in page.

### Not tried on the real GitHub yet

The recovery code, changing the passphrase, shutting others out, a file over 25 MiB, moving to a fresh
repo, conflicts between two devices. Also Firefox, Safari and a screen reader.

### Not built

Resuming an upload after the page was closed or locked, several nests on one site, cleaning
removed files out of Git history, other languages.

## The old name

DropYourFiles was called dropnest. The old name is still in the files `dropnest-config.json` and
`dropnest-passkey-1.json`, in the folder `.dropnest`, and in the recovery code. It stays there on purpose:
it is part of how the lock works, and changing it would lock out everyone who set it up before. Do not
rename these files.

## Outside files

| What | Where from | Licence |
|---|---|---|
| Argon2id, `vendor/noble-hashes-2.5.1/` | `@noble/hashes` 2.5.1 on npm, unchanged | MIT |
| Word list, `vendor/wordlist/` | EFF Large Wordlist for Passphrases | CC BY 4.0 |
| Common passwords, `vendor/passwords/` | SecLists, `10k-most-common.txt` | MIT |

## Similar projects

The idea is not new, and other projects have a similar design. DropYourFiles was written on its own and
uses none of their code. Some that also lock a token in public:
[contexter_frontend](https://github.com/o-ludvik/contexter_frontend),
[barasch/notes](https://github.com/barasch/notes),
[dotlit.org](https://dotlit.org/testing/web_crypto_api.html).
[StatiCrypt](https://github.com/robinmoisson/staticrypt) explains well why such a passphrase must
be long.

Licence: [MIT](LICENSE).
