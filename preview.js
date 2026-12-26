// Safe preview. The kind of a file is read from its first bytes, never from its name, and only
// the kinds below are shown.
const at = (b, i, text) => Array.from(text).every((c, k) => b[i + k] === c.charCodeAt(0));

const KINDS = {
  png: { show: 'image', type: 'image/png', ext: /^png$/ },
  jpeg: { show: 'image', type: 'image/jpeg', ext: /^(jpe?g|jfif)$/ },
  gif: { show: 'image', type: 'image/gif', ext: /^gif$/ },
  webp: { show: 'image', type: 'image/webp', ext: /^webp$/ },
  wav: { show: 'audio', type: 'audio/wav' },
  mp3: { show: 'audio', type: 'audio/mpeg' },
  ogg: { show: 'video', type: 'video/ogg' },
  pdf: { show: 'pdf', type: 'application/pdf', ext: /^pdf$/ },
  mp4: { show: 'video', type: 'video/mp4' },
  webm: { show: 'video', type: 'video/webm' },
};
const MEDIA_EXT = /^(pdf|png|jpe?g|jfif|gif|webp|avif|heic|bmp|ico|tiff?|wav|mp3|ogg|oga|ogv|opus|flac|m4a|mp4|m4v|mov|webm|mkv|avi)$/;
const MARKUP_EXT = /^(html?|xhtml|xht|shtml|mht|mhtml|svgz?|xml|xsl|xslt|hta)$/;

function magic(b) {
  if (b[0] === 0x89 && at(b, 1, 'PNG\r\n\x1a\n')) return 'png';
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpeg';
  if (at(b, 0, 'GIF87a') || at(b, 0, 'GIF89a')) return 'gif';
  if (at(b, 0, 'RIFF') && at(b, 8, 'WEBP')) return 'webp';
  if (at(b, 0, 'RIFF') && at(b, 8, 'WAVE')) return 'wav';
  if (at(b, 0, 'OggS')) return 'ogg';
  if (at(b, 0, '%PDF-')) return 'pdf';
  if (at(b, 4, 'ftyp')) return /^(heic|heix|avif|mif1|msf1)$/.test(String.fromCharCode(...b.subarray(8, 12))) ? null : 'mp4';
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'webm';
  if (at(b, 0, 'ID3')) return 'mp3';
  // A real MP3 frame header. FF FE is left out: that is how a UTF-16 text file starts.
  if (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0 && (b[1] & 0x06) && b[1] !== 0xFE
    && (b[2] & 0xF0) !== 0xF0 && (b[2] & 0x0C) !== 0x0C) return 'mp3';
  return null;
}

// Kinds that may be large. Only a size limit goes by the name; what is shown never does.
export const mayBeLarge = (name) => /\.(pdf|mp4|m4v|mov|webm|ogg|oga|ogv|mp3|wav)$/i.test(name);

// Returns { show, type } or { show: 'text', text } or null for "no preview".
export function sniff(bytes, name) {
  const ext = (/\.([^.]+)$/.exec(name)?.[1] || '').toLowerCase();
  const kind = magic(bytes);
  if (kind) {
    const k = KINDS[kind];
    if (k.ext && ext && !k.ext.test(ext)) return null; // a picture under a false name
    return { show: k.show, type: k.type };
  }
  if (MEDIA_EXT.test(ext) || MARKUP_EXT.test(ext)) return null;
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return null; }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) return null;
  if (/^\s*<(!doctype|html|head|body|svg|script|\?xml)/i.test(text)) return null; // a web page under any name
  return { show: 'text', text };
}
