<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
    <img src="docs/logo.webp" alt="DropYourFiles" width="480">
  </picture>
</h1>

<p align="center">
Drop a file on one device and pick it up on another, through your own private GitHub repo.<br>
No server, no app to install.
</p>

<p align="center">
<a href="https://vspk7.github.io/dropyourfiles/?demo=1"><strong>Try the demo</strong></a> ·
<a href="https://vspk7.github.io/dropyourfiles/">Get your own</a> ·
<a href="docs/DOCUMENTATION.md">Documentation</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens-dark.webp">
  <img src="docs/screens-light.webp" alt="Three files chosen on a phone, and the same three files ready to download on a computer">
</picture>

[![tests](../../actions/workflows/test.yml/badge.svg)](../../actions/workflows/test.yml)

## What you can do

- **Send** files, folders, pictures and text, up to 500 MiB a file
- **Preview** pictures, PDF, video and sound, and edit text files in the page
- **Unlock** with six words, or with your fingerprint, face or PIN
- **Get back in** with a recovery code if you forget your words
- **Encrypt** your files before upload, if you want to hide them from GitHub too

## Set it up

**[Start here](https://vspk7.github.io/dropyourfiles/).** The page opens the right place on GitHub for each step:

1. Make your copy (a fork)
2. Switch it on
3. Open your page

Prefer to do it by hand? The same steps are [here](docs/DOCUMENTATION.md#set-it-up-from-zero).

## How it works

The page runs in your browser and talks straight to GitHub. Your files go into a **private** repo. The
GitHub token that opens it is locked with your passphrase or passkey, and is only ever unlocked in the
memory of the open page.

## Before you use it

- **It is new.** Nobody has audited it, and not every part has been tried on the real GitHub.
- **It is not a backup.** Keep the original until you have picked the file up.
- **Do not send passwords or identity documents.** GitHub can read your files unless you turn encryption on.

More in [SECURITY.md](SECURITY.md).

## Help

Questions such as "How do I change my passphrase?" are answered in the
[FAQ](docs/DOCUMENTATION.md#frequently-asked-questions), and on the page itself under "Questions and answers".

## For developers

Plain JavaScript, with no framework and no build step. The [code guide](docs/DOCUMENTATION.md#code-guide)
explains every file, and [this part](docs/DOCUMENTATION.md#testing-and-publishing-changes) the tests.

## Licence

[MIT](LICENSE). The outside files it includes are listed
[here](docs/DOCUMENTATION.md#outside-files-and-licence).
