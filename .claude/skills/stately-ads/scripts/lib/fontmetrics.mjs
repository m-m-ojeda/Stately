// Reads the brand font files in assets/fonts: PostScript name and vertical metrics.
// Used to translate libass font sizes (render.mjs) into After Effects font sizes (ae-text.mjs).
//
// libass scales a font so that usWinAscent + usWinDescent (OS/2 table) equals the ASS size, while
// After Effects sizes by the em square. So: aeSize = assSize * unitsPerEm / (winAscent + winDescent).

import fs from 'node:fs';
import path from 'node:path';
import { FONTS_DIR } from './common.mjs';

function tables(b) {
  const n = b.readUInt16BE(4);
  const t = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    t[b.toString('ascii', o, o + 4)] = b.readUInt32BE(o + 8);
  }
  return t;
}

function nameRecord(b, off, id) {
  const count = b.readUInt16BE(off + 2), strings = off + b.readUInt16BE(off + 4);
  for (let i = 0; i < count; i++) {
    const r = off + 6 + i * 12;
    if (b.readUInt16BE(r + 6) !== id) continue;
    const pid = b.readUInt16BE(r), len = b.readUInt16BE(r + 8), o = strings + b.readUInt16BE(r + 10);
    const raw = Buffer.from(b.subarray(o, o + len));
    return pid === 0 || pid === 3 ? raw.swap16().toString('utf16le') : raw.toString('latin1');
  }
  return null;
}

let cache = null;
export function brandFonts() {
  if (cache) return cache;
  cache = {};
  for (const f of fs.readdirSync(FONTS_DIR).filter((x) => /\.(ttf|otf)$/i.test(x))) {
    const file = path.join(FONTS_DIR, f);
    const b = fs.readFileSync(file);
    const t = tables(b);
    const ps = nameRecord(b, t.name, 6);
    const upem = b.readUInt16BE(t.head + 18);
    const winAscent = b.readUInt16BE(t['OS/2'] + 74), winDescent = b.readUInt16BE(t['OS/2'] + 76);
    cache[ps] = { ps, file, upem, winAscent, winDescent, aeScale: upem / (winAscent + winDescent) };
  }
  return cache;
}

// Maps a style's libass family + bold/italic to the PostScript name After Effects needs.
export function postScriptName(family, { bold = false, italic = false } = {}) {
  const f = family.replace(/\s+/g, ' ').trim();
  let ps;
  if (/^HK Grotesk/.test(f)) {
    const weight = f.replace('HK Grotesk', '').trim() || (bold ? 'Bold' : '');
    ps = `HKGrotesk-${weight}${italic ? 'Italic' : ''}` || 'HKGrotesk-Regular';
    if (ps === 'HKGrotesk-') ps = 'HKGrotesk-Regular';
    if (ps === 'HKGrotesk-Italic' && !italic) ps = 'HKGrotesk-Regular';
  } else if (/^IvyOra Display/.test(f)) {
    const weight = f.replace('IvyOra Display', '').trim();
    ps = `IvyOraDisplay-${weight}${italic ? 'Italic' : ''}`;
    if (ps === 'IvyOraDisplay-') ps = 'IvyOraDisplay-Regular';
  } else throw new Error(`No PostScript mapping for font family "${family}".`);
  if (!brandFonts()[ps]) throw new Error(`Font ${ps} is not in ${FONTS_DIR}.`);
  return ps;
}
