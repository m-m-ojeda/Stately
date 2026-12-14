#!/usr/bin/env node
// Exports a Stately ad timeline to Premiere Pro as Final Cut Pro 7 XML (xmeml v4), one sequence per format.
//
// Usage: node export-premiere.mjs <timeline.json> [--format 9x16] [--no-graphics]
//
// Writes to <project>/exports/premiere/:
//   <ad>_<ver>_<fmt>.xml           File > Import in Premiere (2026/2027)
//   <ad>_<ver>_<fmt>_captions.srt  all on-screen text as an SRT (import as captions if wanted)
//   graphics/*.mov                 each text item as ProRes 4444 with alpha, placed on V3
//
// Tracks: V1 clips + endcard · V2 overlays · V3 text graphics · V4 safe-zone guide (disabled)
//         A1 clip audio + dialogue · A2 voiceover · A3 music

import fs from 'node:fs';
import path from 'node:path';
import { FORMATS } from './lib/formats.mjs';
import { buildAss, textLines, getStyle } from './lib/styles.mjs';
import {
  FONTS_DIR, SAFE_ZONE_PNG, run, probe, die, filterPath, loadTimeline, requireValid, exportsDir, outName, framingFor, motionFor, round3,
} from './lib/common.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^(9x16|4x5)$/.test(a));
if (!file) die('Usage: node export-premiere.mjs <timeline.json> [--format 9x16|4x5] [--no-graphics]');
const onlyFormats = args.flatMap((a, i) => (a === '--format' ? [args[i + 1]] : []));
const withGraphics = !args.includes('--no-graphics');

const loaded = loadTimeline(file);
requireValid(loaded);
const { tl, dir } = loaded;
const FPS = tl.fps;
const formats = onlyFormats.length ? tl.formats.filter((f) => onlyFormats.includes(f)) : tl.formats;
const outDir = path.join(exportsDir(dir), 'premiere');
const gfxDir = path.join(outDir, 'graphics');
fs.mkdirSync(gfxDir, { recursive: true });


// ---------------------------------------------------------------- helpers
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fr = (sec) => Math.round(sec * FPS);

function pathUrl(abs) {
  const p = path.resolve(abs).replace(/\\/g, '/');
  const m = p.match(/^([A-Za-z]):\/(.*)$/);
  const enc = (s) => s.split('/').map(encodeURIComponent).join('/');
  return m ? `file://localhost/${m[1]}%3a/${enc(m[2])}` : `file://localhost${enc(p)}`;
}

function rateXml(fps = FPS) {
  const ntsc = Math.abs(fps - Math.round(fps)) > 0.01;
  return `<rate><timebase>${Math.round(fps)}</timebase><ntsc>${ntsc ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
}

// One <file> element per media path; later references use the id only.
function makeFileRegistry() {
  const ids = new Map();
  return (abs) => {
    if (ids.has(abs)) return `<file id="${ids.get(abs)}"/>`;
    const id = `file-${ids.size + 1}`;
    ids.set(abs, id);
    const i = probe(abs);
    const still = i.isImage;
    const durFrames = still ? 108000 : fr(i.duration);
    const video = i.width ? `<video><samplecharacteristics>${rateXml(i.fps || FPS)}<width>${i.width}</width><height>${i.height}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></video>` : '';
    const audio = i.hasAudio ? `<audio><samplecharacteristics><depth>16</depth><samplerate>${i.sampleRate || 48000}</samplerate></samplecharacteristics><channelcount>${i.channels || 2}</channelcount></audio>` : '';
    return `<file id="${id}"><name>${esc(path.basename(abs))}</name><pathurl>${pathUrl(abs)}</pathurl>${rateXml(i.fps || FPS)}<duration>${durFrames}</duration><timecode>${rateXml(FPS)}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode><media>${video}${audio}</media></file>`;
  };
}

function motionFilter(scalePct, horiz = 0, vert = 0) {
  return `<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>`
    + `<parameter authoringApp="PremierePro"><parameterid>scale</parameterid><name>Scale</name><valuemin>0</valuemin><valuemax>1000</valuemax><value>${round3(scalePct)}</value></parameter>`
    + `<parameter authoringApp="PremierePro"><parameterid>center</parameterid><name>Center</name><value><horiz>${round3(horiz)}</horiz><vert>${round3(vert)}</vert></value></parameter>`
    + `</effect></filter>`;
}

// Zoom/pan of a still as Scale and Position keyframes, so the editor can retime or change the move.
// A straight move needs two keyframes; eased or combined moves get one every 5 frames.
function motionKeyframes(mo, frames, W, H) {
  const last = Math.max(1, frames - 1), whens = [0];
  if (!mo.linear) for (let f = 5; f < last; f += 5) whens.push(f);
  whens.push(last);
  const keys = whens.map((when) => {
    const s = mo.at(when / last);
    return { when, scale: s.scale * 100, horiz: (s.w / 2 - s.left - W / 2) / W, vert: (s.h / 2 - s.top - H / 2) / H };
  });
  const k0 = keys[0];
  const center = (k) => `<value><horiz>${k.horiz.toFixed(5)}</horiz><vert>${k.vert.toFixed(5)}</vert></value>`;
  return `<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>`
    + `<parameter authoringApp="PremierePro"><parameterid>scale</parameterid><name>Scale</name><valuemin>0</valuemin><valuemax>1000</valuemax><value>${round3(k0.scale)}</value>${keys.map((k) => `<keyframe><when>${k.when}</when><value>${round3(k.scale)}</value></keyframe>`).join('')}</parameter>`
    + `<parameter authoringApp="PremierePro"><parameterid>center</parameterid><name>Center</name>${center(k0)}${keys.map((k) => `<keyframe><when>${k.when}</when>${center(k)}</keyframe>`).join('')}</parameter>`
    + `</effect></filter>`;
}

function levelFilter(db) {
  const lin = Math.pow(10, db / 20);
  return `<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype><parameter authoringApp="PremierePro"><parameterid>level</parameterid><name>Level</name><valuemin>0</valuemin><valuemax>3.98109</valuemax><value>${round3(lin)}</value></parameter></effect></filter>`;
}

let clipCounter = 0;
function clipitem({ name, fileXml, srcDurFrames, start, end, inF, outF, filters = '', enabled = true, audioTrack = null }) {
  clipCounter++;
  const st = audioTrack ? `<sourcetrack><mediatype>audio</mediatype><trackindex>${audioTrack}</trackindex></sourcetrack>` : '';
  return `<clipitem id="clipitem-${clipCounter}"><name>${esc(name)}</name><enabled>${enabled ? 'TRUE' : 'FALSE'}</enabled><duration>${srcDurFrames}</duration>${rateXml()}<start>${start}</start><end>${end}</end><in>${inF}</in><out>${outF}</out>${fileXml}${st}${filters}</clipitem>`;
}

const track = (items, extra = '') => `<track>${items.join('')}${extra}</track>`;

// ---------------------------------------------------------------- per format
function exportFormat(fmt) {
  clipCounter = 0;
  const W = fmt.width, H = fmt.height;
  const fileXml = makeFileRegistry();
  const name = outName(tl, fmt.id);
  const total = tl.totalFrames;

  // V1: clips + endcard
  const v1 = [];
  const a1 = [];
  for (const c of tl.clips) {
    const { abs, info } = c.files[fmt.id];
    const mo = motionFor(c, fmt);
    const f = framingFor(c, fmt);
    // Offset of the source's center from the frame center, as a fraction of the frame size.
    const horiz = (f.w / 2 - f.cx - W / 2) / W;
    const vert = (f.h / 2 - f.cy - H / 2) / H;
    const srcDur = info.isImage ? 108000 : fr(info.duration);
    const inF = info.isImage ? 0 : fr(c.in);
    v1.push(clipitem({
      name: `${c.id} ${path.basename(abs)}`, fileXml: fileXml(abs), srcDurFrames: srcDur,
      start: c.startFrame, end: c.startFrame + c.frames, inF, outF: inF + c.frames,
      filters: mo ? motionKeyframes(mo, c.frames, W, H) : motionFilter(f.scale * 100, horiz, vert),
    }));
    if (c.audio) {
      a1.push(clipitem({
        name: `${c.id} ${path.basename(abs)}`, fileXml: fileXml(abs), srcDurFrames: srcDur,
        start: c.startFrame, end: c.startFrame + c.frames, inF, outF: inF + c.frames,
        filters: levelFilter(c.gainDb), audioTrack: 1,
      }));
    }
  }
  // Dialogue segments (on-camera audio under B-roll) also go on A1, at their own program times.
  for (const d of tl.dialogue) {
    a1.push(clipitem({
      name: `${d.id} ${path.basename(d.abs)}`, fileXml: fileXml(d.abs), srcDurFrames: fr(d.info.duration),
      start: d.startFrame, end: d.startFrame + d.frames, inF: fr(d.in), outF: fr(d.in) + d.frames,
      filters: levelFilter(d.gainDb), audioTrack: 1,
    }));
  }
  if (tl.endcardFiles) {
    const ec = tl.endcardFiles[fmt.id];
    const i = probe(ec);
    v1.push(clipitem({
      name: `endcard ${path.basename(ec)}`, fileXml: fileXml(ec), srcDurFrames: fr(i.duration),
      start: tl.bodyFrames, end: total, inF: 0, outF: tl.endcardFrames,
      filters: motionFilter(Math.max(W / i.width, H / i.height) * 100),
    }));
  }

  // V2: overlays
  const v2 = tl.overlays.map((o) => {
    const src = o.files[fmt.id];
    const i = probe(src);
    const len = fr(o.end - o.start);
    return clipitem({
      name: `${o.id} ${path.basename(src)}`, fileXml: fileXml(src), srcDurFrames: i.isImage ? 108000 : fr(i.duration),
      start: fr(o.start), end: fr(o.start) + len, inF: 0, outF: len,
      filters: motionFilter(Math.max(W / i.width, H / i.height) * 100),
    });
  });

  // V3: text graphics (ProRes 4444 with alpha)
  const v3 = [];
  if (withGraphics) {
    for (const x of tl.text) {
      const len = fr(x.end) - fr(x.start);
      const mov = path.join(gfxDir, `${name}_${x.id}.mov`);
      renderTextMov(x, fmt, mov, len / FPS);
      v3.push(clipitem({
        name: `${x.id}: ${x.text.replace(/\*/g, '').slice(0, 40)}`, fileXml: fileXml(mov), srcDurFrames: len,
        start: fr(x.start), end: fr(x.start) + len, inF: 0, outF: len, filters: motionFilter(100),
      }));
    }
  }

  // V4: safe-zone guide, disabled (toggle it on to check framing)
  const sz = SAFE_ZONE_PNG[fmt.id];
  const v4 = [clipitem({
    name: `SAFE ZONE GUIDE ${fmt.id} (enable to check, never export)`, fileXml: fileXml(sz), srcDurFrames: 108000,
    start: 0, end: total, inF: 0, outF: total, filters: motionFilter(100), enabled: false,
  })];

  // A2 voiceover, A3 music
  const a2 = [];
  if (tl.voiceover) {
    const v = tl.voiceover;
    const len = Math.min(fr(v.info.duration - v.in), total - fr(v.start));
    a2.push(clipitem({
      name: `VO ${path.basename(v.abs)}`, fileXml: fileXml(v.abs), srcDurFrames: fr(v.info.duration),
      start: fr(v.start), end: fr(v.start) + len, inF: fr(v.in), outF: fr(v.in) + len, filters: levelFilter(v.gainDb), audioTrack: 1,
    }));
  }
  const a3 = [];
  if (tl.music) {
    const m = tl.music;
    const len = Math.min(fr(m.info.duration - m.in), total);
    a3.push(clipitem({
      name: `MUSIC ${path.basename(m.abs)}`, fileXml: fileXml(m.abs), srcDurFrames: fr(m.info.duration),
      start: 0, end: len, inF: fr(m.in), outF: fr(m.in) + len, filters: levelFilter(m.gainDb), audioTrack: 1,
    }));
  }

  // Sequence markers: one per text item, so editors see the copy on the timeline.
  const markers = tl.text.map((x) => `<marker><name>${esc(x.id)}</name><comment>${esc(x.style + ': ' + x.text.replace(/\*/g, ''))}</comment><in>${fr(x.start)}</in><out>-1</out></marker>`).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
<sequence id="sequence-1">
<name>${esc(name)}</name>
<duration>${total}</duration>
${rateXml()}
<timecode>${rateXml()}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>
${markers}
<media>
<video>
<format><samplecharacteristics>${rateXml()}<width>${W}</width><height>${H}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance><colordepth>24</colordepth></samplecharacteristics></format>
${track(v1)}
${track(v2)}
${track(v3)}
${track(v4)}
</video>
<audio>
<numOutputChannels>2</numOutputChannels>
<format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>
${track(a1)}
${track(a2)}
${track(a3)}
</audio>
</media>
</sequence>
</xmeml>
`;
  const xmlFile = path.join(outDir, `${name}.xml`);
  fs.writeFileSync(xmlFile, xml, 'utf8');
  fs.writeFileSync(path.join(outDir, `${name}_captions.srt`), buildSrt(), 'utf8');
  console.log(`${fmt.id}: ${path.relative(process.cwd(), xmlFile)}  (${v1.length} clips, ${v3.length} text graphics, ${round3(total / FPS)} s)`);
}

function renderTextMov(item, fmt, out, dur) {
  const assFile = path.join(gfxDir, `${path.basename(out, '.mov')}.ass`);
  fs.writeFileSync(assFile, buildAss([{ ...item, start: 0, end: dur }], fmt), 'utf8');
  const rel = (p) => path.relative(dir, p) || '.';
  run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=black@0.0:s=${fmt.width}x${fmt.height}:r=${FPS}:d=${round3(dur)},format=rgba`,
    '-vf', `ass=filename=${filterPath(rel(assFile))}:alpha=1:fontsdir=${filterPath(rel(FONTS_DIR))}`,
    '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', out], { cwd: dir });
  fs.unlinkSync(assFile);
}

function srtTime(t) {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function buildSrt() {
  return [...tl.text].sort((a, b) => a.start - b.start).map((x, i) => {
    const lines = textLines(x, getStyle(x.style)).map((l) => l.replace(/\*/g, ''));
    const sub = x.sub ? [x.sub] : [];
    return `${i + 1}\n${srtTime(x.start)} --> ${srtTime(x.end)}\n${[...lines, ...sub].join('\n')}\n`;
  }).join('\n');
}

// ---------------------------------------------------------------- main
for (const f of formats) exportFormat(FORMATS[f]);
console.log('\nImport in Premiere with File > Import and pick the .xml. If media shows offline, use Link Media and point at the project folder.');
