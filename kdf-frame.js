// Runs inside the sealed frame. Its one job: passphrase in, key out.
// It cannot reach the page around it, the token, or (WebRTC aside, see SECURITY.md) the network.
import { argon2idAsync } from './vendor/noble-hashes-2.5.1/argon2.js';

const page = decodeURIComponent(location.hash.slice(1));
const send = (msg) => parent.postMessage(msg, page);

addEventListener('message', async (e) => {
  if (e.source !== parent || e.origin !== page || e.data?.type !== 'derive') return;
  const { id, pw, salt, m, t } = e.data;
  let last = 0;
  try {
    const key = await argon2idAsync(pw, salt, {
      m, t, p: 1, dkLen: 32,
      onProgress: (p) => { if (p - last >= 0.05) { last = p; send({ type: 'progress', id, p }); } },
    });
    send({ type: 'key', id, key });
    key.fill(0);
  } catch (err) {
    send({ type: 'error', id, message: String(err?.message || err) });
  } finally {
    pw.fill(0);
  }
});
send({ type: 'ready' });
