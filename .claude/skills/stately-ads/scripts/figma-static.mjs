#!/usr/bin/env node
// Builds a static ad in Figma from static.json. A script cannot call the Figma connector itself, so this
// script checks the spec against the static rules and writes the code and files for the connector calls:
//
//   1. figma/.work/<base>_build.js   run with use_figma: builds one frame per format (replaces older ones)
//   2. figma/.work/upload/*          upload each file onto its layer with upload_assets (list printed)
//   3. figma/.work/<base>_focus.js   run with use_figma: crops each photo around its focus point
//
// Usage:
//   node figma-static.mjs <static.json> [--format 4x5|9x16]
//
// See references/static-ads.md for the spec, the rules and the full workflow.

import fs from 'node:fs';
import path from 'node:path';
import { FORMATS } from './lib/formats.mjs';
import { ASSETS, die, probe, run } from './lib/common.mjs';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--format');
if (!file) die('Usage: node figma-static.mjs <static.json> [--format 4x5|9x16]');
const onlyFormats = args.flatMap((a, i) => (a === '--format' ? [args[i + 1]] : []));
const specPath = path.resolve(file);
if (!fs.existsSync(specPath)) die(`Not found: ${specPath}`);
const dir = path.dirname(specPath);
let spec;
try { spec = JSON.parse(fs.readFileSync(specPath, 'utf8')); } catch (e) { die(`${specPath} is not valid JSON: ${e.message}`); }

// ---------------------------------------------------------------- brand values
export const PALETTE = {
  'dark-citrus': '#E1EB75', olive: '#3C4239', 'dark-blue': '#2C3841', 'medium-green': '#25564D',
  clay: '#F2EFE6', charcoal: '#212121', orange: '#FF623C', 'light-blue': '#BCE1F1', cream: '#FFFCF2',
  sand: '#EEEAE0', 'medium-blue': '#3C485C', white: '#FFFFFF', black: '#000000',
};
const LOGO_COLORS = ['charcoal', 'clay', 'dark-citrus', 'medium-green', 'olive', 'black', 'white'];
const SANS = 'Hanken Grotesk'; // HK Grotesk in Figma
const SERIF = 'Newsreader'; // IvyOra Display in Figma

// Text roles. Sizes are px on the 1080-wide canvas. Caps roles are set in Light, +7%, upper case.
const ROLES = {
  eyebrow: { font: SANS, style: 'Light', size: 34, tracking: 7, line: 120, caps: true, maxWords: 5 },
  headline: { font: SANS, style: 'Regular', size: 104, tracking: 0, line: 108 },
  sub: { font: SANS, style: 'Regular', size: 40, tracking: 3, line: 135 },
  note: { font: SERIF, style: 'Light Italic', size: 40, tracking: 3, line: 120, italic: true },
  cta: { font: SANS, style: 'Light', size: 32, tracking: 7, line: 100, caps: true, maxWords: 5, pill: true },
  code: { font: SANS, style: 'Light', size: 30, tracking: 7, line: 100, caps: true, maxWords: 5, pill: true },
  tag: { font: SANS, style: 'Light', size: 26, tracking: 7, line: 100, caps: true, maxWords: 5 },
};
const EMPHASIS = { font: SERIF, style: 'Light Italic', scale: 1.1 }; // *words* in a text
const SERIF_HEADLINE = { font: SERIF, style: 'Light', scale: 1.08 }; // "font": "serif" on a headline
const GAP_BEFORE = { eyebrow: 0, headline: 18, sub: 30, note: 18, cta: 48, code: 24, tag: 20 };

// ---------------------------------------------------------------- checks
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const colorOf = (name, where) => {
  if (!name) return null;
  if (!PALETTE[name]) err(`${where}: "${name}" is not a brand color. Use one of: ${Object.keys(PALETTE).join(', ')}.`);
  return PALETTE[name] ?? '#FF00FF';
};
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

if (!spec.ad || !spec.version) err('static.json needs "ad" and "version".');
const formats = (onlyFormats.length ? onlyFormats : spec.formats ?? ['4x5', '9x16']);
for (const f of formats) if (!FORMATS[f]) err(`Unknown format "${f}". Statics ship as 4x5 and 9x16.`);

// Images: local files, re-encoded as JPG for upload (Figma takes up to 10 MB a file).
const work = path.join(dir, 'figma', '.work');
const uploadDir = path.join(work, 'upload');
fs.mkdirSync(uploadDir, { recursive: true });
const images = {};
for (const [name, im] of Object.entries(spec.images ?? {})) {
  const src = path.resolve(dir, im.src ?? '');
  if (!im.src || !fs.existsSync(src)) { err(`images.${name}: file not found (${im.src}).`); continue; }
  const info = probe(src);
  const out = path.join(uploadDir, `${name}.jpg`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', "scale='min(2400,iw)':-2", '-q:v', '2', out]);
  images[name] = { file: out, w: info.width, h: info.height, focus: im.focus ?? [0.5, 0.5] };
}
const logo = spec.logo;
if (logo) {
  const c = logo.color ?? 'clay';
  if (!LOGO_COLORS.includes(c)) err(`logo.color "${c}" is not an approved logo color: ${LOGO_COLORS.join(', ')}.`);
  const src = path.join(ASSETS, 'logos', `stately-wordmark-${c}.png`);
  if (fs.existsSync(src)) {
    const info = probe(src);
    fs.copyFileSync(src, path.join(uploadDir, 'logo.png'));
    images.logo = { file: path.join(uploadDir, 'logo.png'), w: info.width, h: info.height, focus: [0.5, 0.5], fit: true };
  }
}

function checkText(t, where) {
  const role = ROLES[t.role];
  if (!role) { err(`${where}: unknown role "${t.role}". Roles: ${Object.keys(ROLES).join(', ')}.`); return; }
  const plain = String(t.text ?? '').replace(/\*/g, '');
  if (!plain.trim()) err(`${where}: empty text.`);
  if (/\b(bold|semibold|extrabold|black)\b/i.test(String(t.weight ?? ''))) err(`${where}: no bold weights in statics.`);
  if (t.weight && !['light', 'regular'].includes(String(t.weight).toLowerCase())) err(`${where}: weight must be "light" or "regular".`);
  const letters = plain.replace(/[^A-Za-z]/g, '');
  const typedCaps = letters.length > 3 && letters === letters.toUpperCase();
  if (role.caps) {
    const words = plain.trim().split(/\s+/).length;
    if (words > role.maxWords) err(`${where}: ${words} words. Caps labels are about ${role.maxWords} words max; set longer text in sentence case (role "sub").`);
    if (/\*/.test(t.text)) err(`${where}: no italic in a caps label.`);
  } else if (typedCaps) {
    err(`${where}: all caps only for short labels (eyebrow, cta, code, tag), in Hanken Grotesk Light. Write "${plain}" in sentence or title case.`);
  }
  if (t.font === 'serif' && t.role !== 'headline') err(`${where}: "font": "serif" is for headlines only.`);
  if (t.font === 'serif' && /\*/.test(t.text)) warn(`${where}: a serif headline already reads as the emphasis voice; *italic* words inside it are set in Newsreader Light Italic.`);
  if ((t.text.match(/\*/g) ?? []).length % 2) err(`${where}: unmatched * (emphasis is *word*).`);
  const emph = [...t.text.matchAll(/\*([^*]+)\*/g)].map((m) => m[1]);
  if (emph.join(' ').split(/\s+/).length > 4) warn(`${where}: italic is for one or two words of emphasis.`);
  if (t.color) colorOf(t.color, `${where}.color`);
}

const textList = (fmt) => (spec.perFormat?.[fmt]?.text ?? spec.text ?? []);
for (const fmt of formats) textList(fmt).forEach((t, i) => checkText(t, `${fmt} text[${i}] (${t.role})`));
const hasCta = formats.some((f) => textList(f).some((t) => t.role === 'cta'));
if (hasCta && !logo) err('There is a CTA, so the logo must appear: add "logo": { "color": ..., "position": "top" | "bottom" }.');

// ---------------------------------------------------------------- layout per format
function layoutFor(fmt) {
  const F = FORMATS[fmt];
  const pf = spec.perFormat?.[fmt] ?? {};
  const bg = { ...spec.background, ...pf.background };
  const stack = { anchor: 'center', align: 'center', ...spec.stack, ...pf.stack };
  const lg = logo ? { position: 'bottom', width: 300, ...logo, ...pf.logo } : null;
  const S = F.safe;
  // Region for the text: the safe zone, or its part over the color panel in a split layout.
  let region = { x0: S.x0, x1: S.x1, y0: S.y0, y1: S.y1 };
  let panel = null;
  let photoBox = { x: 0, y: 0, w: F.width, h: F.height };
  if (bg.type === 'split') {
    const side = bg.panel ?? 'top';
    const size = bg.size ?? 0.42;
    if (side === 'top' || side === 'bottom') {
      const ph = Math.round(F.height * size);
      panel = { x: 0, y: side === 'top' ? 0 : F.height - ph, w: F.width, h: ph };
      photoBox = { x: 0, y: side === 'top' ? ph : 0, w: F.width, h: F.height - ph };
      region = { ...region, y0: Math.max(S.y0, panel.y + 40), y1: Math.min(S.y1, panel.y + ph - 40) };
    } else {
      const pw = Math.round(F.width * size);
      panel = { x: side === 'left' ? 0 : F.width - pw, y: 0, w: pw, h: F.height };
      photoBox = { x: side === 'left' ? pw : 0, y: 0, w: F.width - pw, h: F.height };
      region = { ...region, x0: Math.max(S.x0, panel.x + 48), x1: Math.min(S.x1, panel.x + pw - 48) };
    }
  } else if (bg.type !== 'photo' && bg.type !== 'color') {
    err(`${fmt}: background.type must be "photo", "color" or "split".`);
  }
  if ((bg.type === 'photo' || bg.type === 'split') && !images[bg.image]) err(`${fmt}: background.image "${bg.image}" is not in "images".`);
  const panelHex = bg.type === 'color' ? colorOf(bg.color, `${fmt} background.color`) : bg.type === 'split' ? colorOf(bg.color, `${fmt} background.color`) : null;
  // Text color: Cream on dark, Charcoal on light.
  const under = panelHex ?? (bg.overlay === undefined || bg.overlay > 0 ? '#202020' : '#808080');
  const textHex = colorOf(spec.textColor, 'textColor') ?? (lum(under) > 0.5 ? PALETTE.charcoal : PALETTE.clay);
  if (lg) {
    const logoH = Math.round(lg.width * (images.logo?.h ?? 1) / (images.logo?.w ?? 4));
    lg.h = logoH;
    const lx = stack.align === 'left' ? region.x0 : stack.align === 'right' ? region.x1 - lg.width : Math.round((region.x0 + region.x1 - lg.width) / 2);
    lg.x = lx;
    if (lg.position === 'top') { lg.y = region.y0; region = { ...region, y0: region.y0 + logoH + 56 }; }
    else { lg.y = region.y1 - logoH; region = { ...region, y1: region.y1 - logoH - 56 }; }
  }
  const texts = textList(fmt).map((t) => {
    const R = ROLES[t.role] ?? ROLES.sub;
    const serif = t.font === 'serif';
    const base = serif ? { font: SERIF_HEADLINE.font, style: SERIF_HEADLINE.style } : { font: R.font, style: t.weight === 'light' ? 'Light' : R.style };
    // Narrow areas (a split panel) scale the headline and sub down; 877 px is the 4x5 safe width.
    const narrow = Math.min(1, Math.sqrt((region.x1 - region.x0) / 877));
    const size = t.size ?? (R.pill || R.caps
      ? Math.max(24, Math.round(R.size * narrow))
      : Math.round(R.size * (serif ? SERIF_HEADLINE.scale : 1) * narrow));
    // Runs: plain text and *emphasis*.
    const runs = [];
    String(t.text).split(/(\*[^*]+\*)/).filter(Boolean).forEach((part) => {
      const em = part.startsWith('*') && part.endsWith('*');
      runs.push(em
        ? { text: part.slice(1, -1), font: EMPHASIS.font, style: EMPHASIS.style, size: Math.round(size * (serif ? 1 : EMPHASIS.scale)) }
        : { text: part, font: base.font, style: base.style, size });
    });
    return {
      role: t.role, runs, caps: !!R.caps, padX: Math.round(40 * Math.min(1, Math.sqrt((region.x1 - region.x0) / 877))), tracking: R.tracking, line: R.line, pill: !!R.pill,
      gap: t.gap ?? GAP_BEFORE[t.role] ?? 20,
      color: t.role === 'cta' || t.role === 'code' ? PALETTE.charcoal : (t.color ? PALETTE[t.color] : textHex),
      pillColor: R.pill ? (PALETTE[t.color ?? (t.role === 'cta' ? 'dark-citrus' : 'clay')] ?? PALETTE['dark-citrus']) : null,
    };
  });
  // A pill's text color follows its fill.
  for (const t of texts) if (t.pill) t.color = lum(t.pillColor) > 0.5 ? PALETTE.charcoal : PALETTE.clay;
  return {
    fmt, name: `${spec.ad}_${spec.version}_${fmt}`, width: F.width, height: F.height, safe: S,
    bg: { type: bg.type, image: bg.image ?? null, overlay: bg.overlay ?? (bg.type === 'photo' ? 0.3 : 0), color: panelHex, photoBox, panel },
    border: spec.border ? { color: colorOf(spec.border.color, 'border.color'), width: spec.border.width ?? 32 } : null,
    stack: { ...stack, region }, texts, logo: lg ? { x: lg.x, y: lg.y, w: lg.width, h: lg.h } : null,
  };
}

const layouts = formats.filter((f) => FORMATS[f]).map(layoutFor);
for (const w of warnings) console.log(`WARN  ${w}`);
if (errors.length) {
  // The same problem in both formats is reported once.
  const seen = new Set();
  for (const e of errors) { const k = e.replace(/^(4x5|9x16) /, ""); if (!seen.has(k)) { seen.add(k); console.log(`FAIL  ${e.startsWith("4x5 ") || e.startsWith("9x16 ") ? k : e}`); } }
  die(`${seen.size} problem(s) in ${path.relative(process.cwd(), specPath)}. Fix them and run this again.`);
}

// ---------------------------------------------------------------- Figma code
const base = `${spec.ad}_${spec.version}`;
const fonts = [...new Set(layouts.flatMap((l) => l.texts.flatMap((t) => t.runs.map((r) => `${r.font}|${r.style}`))))]
  .map((s) => ({ family: s.split('|')[0], style: s.split('|')[1] }));

const buildJs = `// Generated by figma-static.mjs from ${path.basename(specPath)}. Run with use_figma.
const L = ${JSON.stringify(layouts)};
const FONTS = ${JSON.stringify(fonts)};
await Promise.all(FONTS.map((f) => figma.loadFontAsync(f)));
const hex = (h) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
const solid = (h, opacity) => [{ type: 'SOLID', color: hex(h), opacity: opacity ?? 1 }];
const out = { frames: {}, imageNodes: [], reusedImages: [], warnings: [], replaced: 0 };
// Images already uploaded to an earlier build of these frames are reused, so a text change needs no upload.
const oldFills = {}, oldPos = {};

// Replace frames from an earlier build of the same ad and version.
for (const l of L) for (const old of figma.currentPage.children.filter((n) => n.type === 'FRAME' && n.name === l.name)) {
  for (const r of old.findAll((n) => n.type === 'RECTANGLE' && n.name.startsWith('Image: '))) {
    const f = Array.isArray(r.fills) ? r.fills.find((p) => p.type === 'IMAGE') : null;
    if (f) oldFills[l.name + '|' + r.name] = f;
  }
  oldPos[l.name] = { x: old.x, y: old.y };
  old.remove(); out.replaced++;
}
const imageLayer = (fr, l, node, image) => {
  const f = oldFills[l.name + '|' + node.name];
  if (f) { node.fills = [f]; out.reusedImages.push({ id: node.id, image, fmt: l.fmt }); }
  else out.imageNodes.push({ id: node.id, image, fmt: l.fmt });
};
let x = figma.currentPage.children.reduce((m, n) => Math.max(m, n.x + n.width), 0);
x = x ? x + 200 : 0;

for (const l of L) {
  const fr = figma.createFrame();
  fr.name = l.name; fr.resize(l.width, l.height); fr.clipsContent = true;
  if (oldPos[l.name]) { fr.x = oldPos[l.name].x; fr.y = oldPos[l.name].y; } else { fr.x = x; fr.y = 0; x += l.width + 160; }
  fr.fills = solid(l.bg.color ?? '#808080');
  out.frames[l.fmt] = fr.id;
  const add = (n) => { fr.appendChild(n); return n; };

  if (l.bg.type === 'photo' || l.bg.type === 'split') {
    const p = add(figma.createRectangle());
    p.name = 'Image: ' + l.bg.image; p.resize(l.bg.photoBox.w, l.bg.photoBox.h); p.x = l.bg.photoBox.x; p.y = l.bg.photoBox.y;
    p.fills = solid('#9A9A9A');
    imageLayer(fr, l, p, l.bg.image);
    if (l.bg.overlay > 0) {
      const o = add(figma.createRectangle());
      o.name = 'Overlay'; o.resize(l.bg.photoBox.w, l.bg.photoBox.h); o.x = l.bg.photoBox.x; o.y = l.bg.photoBox.y;
      o.fills = solid('#212121', l.bg.overlay);
    }
  }
  if (l.bg.panel) {
    const pn = add(figma.createRectangle());
    pn.name = 'Panel'; pn.resize(l.bg.panel.w, l.bg.panel.h); pn.x = l.bg.panel.x; pn.y = l.bg.panel.y; pn.fills = solid(l.bg.color);
  }
  if (l.border) {
    const b = add(figma.createRectangle());
    b.name = 'Border'; b.resize(l.width, l.height); b.x = 0; b.y = 0; b.fills = [];
    b.strokes = solid(l.border.color); b.strokeWeight = l.border.width; b.strokeAlign = 'INSIDE';
  }

  // Text stack: one vertical auto-layout column inside the safe region.
  const R = l.stack.region;
  const col = figma.createAutoLayout('VERTICAL', { name: 'Copy' });
  add(col);
  col.fills = [];
  col.clipsContent = false;
  col.itemSpacing = 0;
  col.counterAxisAlignItems = l.stack.align === 'left' ? 'MIN' : l.stack.align === 'right' ? 'MAX' : 'CENTER';
  col.resize(R.x1 - R.x0, 10);
  col.counterAxisSizingMode = 'FIXED';
  col.primaryAxisSizingMode = 'AUTO';
  const align = l.stack.align === 'left' ? 'LEFT' : l.stack.align === 'right' ? 'RIGHT' : 'CENTER';
  l.texts.forEach((t, i) => {
    if (i > 0 && t.gap > 0) {
      const sp = figma.createFrame(); sp.name = 'space'; sp.fills = []; sp.resize(1, t.gap); col.appendChild(sp);
    }
    const tx = figma.createText();
    tx.fontName = { family: t.runs[0].font, style: t.runs[0].style };
    tx.characters = t.runs.map((r) => r.text).join('');
    let at = 0;
    for (const r of t.runs) {
      const end = at + r.text.length;
      tx.setRangeFontName(at, end, { family: r.font, style: r.style });
      tx.setRangeFontSize(at, end, r.size);
      at = end;
    }
    tx.letterSpacing = { unit: 'PERCENT', value: t.tracking };
    tx.lineHeight = { unit: 'PERCENT', value: t.line };
    if (t.caps) tx.textCase = 'UPPER';
    tx.fills = solid(t.color);
    tx.name = t.role;
    if (t.pill) {
      const pill = figma.createAutoLayout('HORIZONTAL', { name: t.role + ' pill' });
      pill.paddingLeft = pill.paddingRight = t.padX; pill.paddingTop = pill.paddingBottom = 20;
      pill.cornerRadius = 999; pill.fills = solid(t.pillColor);
      pill.appendChild(tx);
      col.appendChild(pill);
    } else {
      col.appendChild(tx);
      tx.textAlignHorizontal = align;
      tx.layoutSizingHorizontal = 'FILL';
      tx.textAutoResize = 'HEIGHT';
    }
  });
  // Place the column at its anchor inside the region.
  for (const c of col.children) if (c.width > col.width + 1) out.warnings.push(l.fmt + ': "' + c.name + '" is ' + Math.round(c.width) + ' px wide and does not fit the ' + Math.round(col.width) + ' px column. Shorten it.');
  const h = col.height;
  col.x = R.x0;
  col.y = l.stack.anchor === 'top' ? R.y0 : l.stack.anchor === 'bottom' ? R.y1 - h : Math.round((R.y0 + R.y1 - h) / 2);
  if (col.y < R.y0 || col.y + h > R.y1) out.warnings.push(l.fmt + ': the copy is ' + Math.round(h) + ' px tall and does not fit its area (' + (R.y1 - R.y0) + ' px). Shorten it or lower sizes.');

  if (l.logo) {
    const lg = add(figma.createRectangle());
    lg.name = 'Image: logo'; lg.resize(l.logo.w, l.logo.h); lg.x = l.logo.x; lg.y = l.logo.y; lg.fills = [];
    imageLayer(fr, l, lg, 'logo');
  }

  // Safe zone check on every text and pill.
  const S = l.safe;
  for (const n of col.findAll((n) => n.type === 'TEXT')) {
    const b = n.absoluteBoundingBox, f = fr.absoluteBoundingBox;
    const bx = b.x - f.x, by = b.y - f.y;
    if (bx < S.x0 - 1 || by < S.y0 - 1 || bx + b.width > S.x1 + 1 || by + b.height > S.y1 + 1) out.warnings.push(l.fmt + ': "' + n.name + '" is outside the safe zone.');
  }
  // Guide layer with the safe zone, hidden (turn it on to check).
  const g = add(figma.createRectangle());
  g.name = 'Safe zone (guide, hidden)'; g.resize(S.x1 - S.x0, S.y1 - S.y0); g.x = S.x0; g.y = S.y0;
  g.fills = []; g.strokes = solid('#C77DFF'); g.strokeWeight = 4; g.visible = false; g.locked = true;
}
return out;
`;

const focusJs = `// Generated by figma-static.mjs. Run with use_figma after the uploads: crops each photo around its focus point.
const L = ${JSON.stringify(layouts.map((l) => ({ name: l.name, w: l.bg.photoBox.w, h: l.bg.photoBox.h, image: l.bg.image })))};
const IM = ${JSON.stringify(Object.fromEntries(Object.entries(images).map(([k, v]) => [k, { w: v.w, h: v.h, focus: v.focus, fit: !!v.fit }])))};
const done = [], missing = [];
for (const l of L) {
  const fr = figma.currentPage.children.find((n) => n.type === 'FRAME' && n.name === l.name);
  if (!fr) { missing.push(l.name); continue; }
  for (const node of fr.findAll((n) => n.type === 'RECTANGLE' && n.name.startsWith('Image: '))) {
    const key = node.name.slice(7), im = IM[key];
    const fill = Array.isArray(node.fills) ? node.fills.find((f) => f.type === 'IMAGE') : null;
    if (!im || !fill) { missing.push(l.name + ' / ' + node.name); continue; }
    if (im.fit) { node.fills = [{ ...fill, scaleMode: 'FIT' }]; done.push(node.id); continue; }
    const s = Math.max(node.width / im.w, node.height / im.h);
    const fx = node.width / (im.w * s), fy = node.height / (im.h * s);
    const tx = Math.min(Math.max(im.focus[0] - fx / 2, 0), 1 - fx), ty = Math.min(Math.max(im.focus[1] - fy / 2, 0), 1 - fy);
    node.fills = [{ type: 'IMAGE', imageHash: fill.imageHash, scaleMode: 'CROP', imageTransform: [[fx, 0, tx], [0, fy, ty]] }];
    done.push(node.id);
  }
}
return { mutatedNodeIds: done, missing };
`;

const buildFile = path.join(work, `${base}_build.js`);
const focusFile = path.join(work, `${base}_focus.js`);
fs.writeFileSync(buildFile, buildJs);
fs.writeFileSync(focusFile, focusJs);
const rel = (p) => path.relative(process.cwd(), p);
console.log(`OK  ${layouts.length} format(s): ${layouts.map((l) => l.name).join(', ')}`);
console.log(`1. use_figma with ${rel(buildFile)} (${Math.round(buildJs.length / 1024)} KB). It returns imageNodes (to upload) and reusedImages (already there).`);
console.log(`2. If imageNodes is not empty: upload_assets with nodeIds = those ids, then POST each file as raw bytes (curl --data-binary, Content-Type image/jpeg or image/png; a multipart upload renames the layer):`);
for (const [k, v] of Object.entries(images)) console.log(`     Image: ${k.padEnd(10)} ${rel(v.file)}`);
console.log(`3. use_figma with ${rel(focusFile)}.`);
if (spec.figma?.fileKey) console.log(`Figma file: https://www.figma.com/design/${spec.figma.fileKey}`);
else console.log('No figma.fileKey in static.json yet: create the file (Designs team) and save its key there.');
