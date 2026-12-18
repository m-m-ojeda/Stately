// Text style presets and ASS (libass) subtitle generation.
// Every preset here is documented in references/typography-and-captions.md; keep both in sync.

import { FORMATS } from './formats.mjs';

const COLORS = {
  white: '#FFFFFF',
  black: '#000000',
  cream: '#F2EFE6', // Clay: the brand's preferred "white" for type
  charcoal: '#212121',
  darkCitrus: '#E1EB75',
};

// font: libass family name; bold/italic select the face inside that family.
// tracking: letter spacing in % of font size. outline/shadow in px.
export const STYLES = {
  // ---------- Native / UGC ----------
  'native-caption': {
    mode: 'native', font: 'HK Grotesk', bold: true, size: 62, color: COLORS.white,
    outline: 4, outlineColor: COLORS.black, shadow: 3, shadowAlpha: 0.5,
    maxChars: 24, maxLines: 2, position: 'lower', allowCaps: true,
  },
  'native-word': {
    mode: 'native', font: 'HK Grotesk', bold: true, size: 78, color: COLORS.white,
    outline: 5, outlineColor: COLORS.black, shadow: 4, shadowAlpha: 0.5,
    maxChars: 14, maxLines: 1, position: 'lower', allowCaps: true,
  },
  'native-hook': {
    mode: 'native', font: 'HK Grotesk', bold: true, size: 72, color: COLORS.white,
    outline: 5, outlineColor: COLORS.black, shadow: 4, shadowAlpha: 0.5,
    maxChars: 20, maxLines: 3, position: 'upper', allowCaps: true,
  },
  'native-label': {
    mode: 'native', font: 'HK Grotesk', bold: true, size: 56, color: COLORS.black,
    box: true, boxColor: COLORS.white, boxPadding: 14,
    maxChars: 24, maxLines: 3, position: 'upper', allowCaps: true,
  },
  'native-title': {
    mode: 'native', font: 'HK Grotesk', bold: true, italic: true, size: 76, color: COLORS.white,
    outline: 5, outlineColor: COLORS.black, shadow: 4, shadowAlpha: 0.5,
    maxChars: 18, maxLines: 2, position: 'top', allowCaps: true,
  },
  // ---------- Branded ----------
  'brand-headline': {
    mode: 'branded', font: 'HK Grotesk Medium', size: 92, color: COLORS.cream, tracking: 3,
    softShadow: true, maxChars: 18, maxLines: 2, position: 'upper-left',
    sub: { font: 'HK Grotesk', size: 46 },
  },
  'brand-caption': {
    mode: 'branded', font: 'HK Grotesk', size: 60, color: COLORS.cream, tracking: 3,
    softShadow: true, maxChars: 28, maxLines: 3, position: 'center', emphasis: true,
  },
  'brand-dark-caption': {
    mode: 'branded', font: 'HK Grotesk', size: 60, color: COLORS.charcoal, tracking: 3,
    maxChars: 28, maxLines: 3, position: 'center', emphasis: true,
  },
  'brand-statement': {
    mode: 'branded', font: 'HK Grotesk Medium', size: 78, color: COLORS.cream, tracking: 3,
    softShadow: true, maxChars: 26, maxLines: 2, position: 'center', emphasis: true,
  },
  'brand-dark-statement': {
    mode: 'branded', font: 'HK Grotesk Medium', size: 78, color: COLORS.charcoal, tracking: 3,
    maxChars: 26, maxLines: 2, position: 'center', emphasis: true,
  },
  'brand-eyebrow': {
    mode: 'branded', font: 'HK Grotesk', size: 32, color: COLORS.darkCitrus, tracking: 7,
    uppercase: true, allowCaps: true, maxChars: 32, maxLines: 1, position: 'top',
  },
  'brand-signature': {
    mode: 'branded', font: 'HK Grotesk', size: 42, color: COLORS.cream, tracking: 3,
    softShadow: true, maxChars: 24, maxLines: 1, position: 'lower-right',
  },
};

// IvyOra emphasis face for *words* in branded styles.
const EMPHASIS = { font: 'IvyOra Display Light', italic: true, scale: 1.2 };

// '#RRGGBB' + alpha (0 = opaque, 1 = transparent) -> ASS '&HAABBGGRR'
function assColor(hex, transparency = 0) {
  const h = hex.replace('#', '');
  const a = Math.round(transparency * 255).toString(16).padStart(2, '0');
  return `&H${a}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase();
}

function assTime(t) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

const visible = (s) => s.replace(/\*/g, '');

function greedy(words, width) {
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && visible(line + ' ' + word).length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? line + ' ' + word : word;
    }
  }
  lines.push(line);
  return lines;
}

// Balanced word wrap: same number of lines as a greedy wrap at maxChars, but lines of
// similar length (no orphan word on the last line). Explicit "\n" is always kept.
export function wrapText(text, maxChars) {
  const out = [];
  for (const para of String(text).split(/\\n|\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    const lines = greedy(words, maxChars);
    if (lines.length < 2) { out.push(...lines); continue; }
    let w = Math.max(...words.map((x) => visible(x).length));
    while (w < maxChars && greedy(words, w).length > lines.length) w++;
    out.push(...greedy(words, w));
  }
  return out;
}

const escapeAss = (s) => s.replace(/\\/g, '').replace(/\{/g, '(').replace(/\}/g, ')');

// Converts one line to ASS text, turning *word* into IvyOra italic for styles with emphasis.
// `extra` override tags are re-applied after every reset (used by the soft-shadow layer).
function lineToAss(line, style, extra = '') {
  const parts = line.split('*');
  if (!style.emphasis) return escapeAss(parts.join(''));
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return escapeAss(p);
      const size = Math.round(style.size * EMPHASIS.scale);
      return `{\\fn${EMPHASIS.font}\\i1\\b0\\fs${size}${extra}}${escapeAss(p)}{\\r${extra}}`;
    })
    .join('');
}

export function resolvePosition(item, style, fmt) {
  const pos = item.position ?? style.position;
  if (typeof pos === 'string') {
    const a = fmt.anchors[pos];
    if (!a) throw new Error(`Unknown position "${pos}" on text "${item.id}". Use one of: ${Object.keys(fmt.anchors).join(', ')}`);
    return a;
  }
  const xy = pos?.[fmt.id];
  if (!Array.isArray(xy)) throw new Error(`Text "${item.id}": custom position needs a [x, y] for ${fmt.id}`);
  return { x: xy[0], y: xy[1], v: item.valign ?? 'middle', h: item.align ?? 'center' };
}

function alignmentCode(v, h) {
  const row = { bottom: 0, middle: 3, top: 6 }[v];
  const col = { left: 1, center: 2, right: 3 }[h];
  return row + col; // ASS numpad: 1-3 bottom, 4-6 middle, 7-9 top
}

// Lines of a text item after wrapping (and uppercasing where the preset demands it).
export function textLines(item, style) {
  let text = item.text;
  if (style.uppercase) text = text.toUpperCase();
  return wrapText(text, style.maxChars);
}

function styleLine(name, s) {
  const bold = s.bold ? -1 : 0;
  const italic = s.italic ? -1 : 0;
  const spacing = ((s.tracking ?? 0) / 100) * s.size;
  let borderStyle = 1, outline = s.outline ?? 0, shadow = s.shadow ?? 0;
  let outlineColor = assColor(s.outlineColor ?? COLORS.black);
  let backColor = assColor(COLORS.black, 1 - (s.shadowAlpha ?? 0.5));
  if (s.box) {
    borderStyle = 3; outline = s.boxPadding; shadow = 0;
    outlineColor = assColor(s.boxColor); backColor = assColor(s.boxColor);
  }
  return `Style: ${name},${s.font},${s.size},${assColor(s.color)},${assColor(s.color)},${outlineColor},${backColor},${bold},${italic},0,0,100,100,${spacing.toFixed(2)},0,${borderStyle},${outline},${shadow},5,0,0,0,1`;
}

// Builds an ASS document for the given text items in one format.
// timeOffset shifts all events (used to render a single item starting at 0).
export function buildAss(items, fmt, { timeOffset = 0 } = {}) {
  const used = [...new Set(items.map((i) => i.style))];
  const head = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${fmt.width}`,
    `PlayResY: ${fmt.height}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    'YCbCr Matrix: TV.709',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...used.map((n) => styleLine(n, getStyle(n))),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const events = [];
  for (const item of items) {
    const style = getStyle(item.style);
    const a = resolvePosition(item, style, fmt);
    const an = alignmentCode(a.v, a.h);
    const makeBody = (extra = '') => {
      let body = textLines(item, style).map((l) => lineToAss(l, style, extra)).join('\\N');
      if (item.sub && style.sub) {
        body += `\\N{\\fn${style.sub.font}\\b0\\fs${style.sub.size}${extra}}${escapeAss(item.sub)}`;
      }
      return body;
    };
    const start = assTime(item.start - timeOffset);
    const end = assTime(item.end - timeOffset);
    if (style.softShadow) {
      // A blurred, offset copy underneath for legibility without a hard drop shadow.
      const sh = '\\1c&H000000&\\1a&H70&\\3a&HFF&\\4a&HFF&\\blur10';
      events.push(`Dialogue: 0,${start},${end},${item.style},,0,0,0,,{\\an${an}\\pos(${a.x},${a.y + 3})${sh}}${makeBody(sh)}`);
    }
    events.push(`Dialogue: 1,${start},${end},${item.style},,0,0,0,,{\\an${an}\\pos(${a.x},${a.y})}${makeBody()}`);
  }
  return [...head, ...events, ''].join('\n');
}

export function getStyle(name) {
  const s = STYLES[name];
  if (!s) throw new Error(`Unknown text style "${name}". Use one of: ${Object.keys(STYLES).join(', ')}`);
  return s;
}

export { FORMATS };
