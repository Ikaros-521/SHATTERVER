/**
 * Base64 → binary string, without `atob`.
 *
 * The blocklist blobs are generated as standard base64 (`Buffer.toString('base64')`) and are
 * decoded once at module load — which runs on every platform the shell boots on. The WeChat
 * mini-game runtime is a bare JS environment (JavaScriptCore / V8 with `wx` injected): it has
 * no `window` and no `atob`, so a bare `atob` call kills the whole bundle at import time —
 * the devtools simulator (Chromium) has it and hides exactly this class of bug. `core/savecodec`
 * already avoids atob for the same reason (see its header); this decoder gives the word lists
 * the same property.
 *
 * Same output contract as `atob`: each byte of the decoded payload becomes one character
 (`String.fromCharCode`). The lists are lowercase ASCII, so nothing above U+007F ever appears.
 * Padding `=` and stray newlines are tolerated and skipped; trailing bits are discarded, as
 * `atob` does.
 */

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function fromBase64(text: string): string {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '=' || ch === '\n' || ch === '\r') continue;
    const value = ALPHA.indexOf(ch);
    if (value < 0) continue; // atob ignores characters outside the alphabet
    acc = (acc << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((acc >> bits) & 0xff);
    }
  }
  return out;
}
