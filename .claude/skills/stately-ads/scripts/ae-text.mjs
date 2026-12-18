#!/usr/bin/env node
// Builds the ad's on-screen text as an After Effects project (.aep) for the editor to refine, and
// optionally renders it from After Effects as full-frame ProRes 4444 with alpha, one file per format.
// The text comes from timeline.json and matches the render's presets (styles.mjs): same fonts, sizes,
// colors, tracking, outline and shadow, positions and timing.
//
// Usage:
//   node ae-text.mjs <timeline.json> [--format 9x16|4x5] [--render] [--ae 2026]
//
//   --format  only this format (repeatable); default: the timeline's formats
//   --render  also render each comp to ProRes 4444 with alpha (After Effects' "High Quality with Alpha")
//   --ae      After Effects version to use (2026, 2027, ...); default: 2026, the version the team uses.
//             The .aep opens only in that version or newer.
//
// Writes, in the ad's project folder:
//   graphics/ae/<ad>_<version>_text.aep           one comp per format: TEXT_9x16, TEXT_4x5 (in git)
//   graphics/ae/<ad>_<version>_text_<fmt>.mov     with --render (not in git; rebuild with --render)
//
// After Effects must be closed: the script runs it without its interface and quits it when done.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FORMATS } from './lib/formats.mjs';
import { getStyle, resolvePosition, textLines } from './lib/styles.mjs';
import { brandFonts, postScriptName } from './lib/fontmetrics.mjs';
import { die, loadTimeline, requireValid, outName, probe, round3 } from './lib/common.mjs';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && !['--format', '--ae'].includes(args[i - 1]));
if (!file) die('Usage: node ae-text.mjs <timeline.json> [--format 9x16|4x5] [--render] [--ae 2026]');
const onlyFormats = args.flatMap((a, i) => (a === '--format' ? [args[i + 1]] : []));
const doRender = args.includes('--render');
const aeWanted = args.flatMap((a, i) => (a === '--ae' ? [args[i + 1]] : []))[0];

// ---------------------------------------------------------------- After Effects
const ADOBE = 'C:/Program Files/Adobe';
const installed = fs.existsSync(ADOBE)
  ? fs.readdirSync(ADOBE).map((d) => d.match(/^Adobe After Effects (\d{4})$/)?.[1]).filter(Boolean).sort()
  : [];
if (!installed.length) die('After Effects was not found in C:/Program Files/Adobe. This script needs After Effects on Windows.');
// The team works in After Effects 2026, and a .aep opens only in its own version or newer.
const TEAM_AE = '2026';
let aeYear = aeWanted ?? TEAM_AE;
if (!aeWanted && !installed.includes(TEAM_AE)) {
  aeYear = installed.at(-1);
  console.log(`WARN  After Effects ${TEAM_AE} (the team's version) is not installed here, so this uses ${aeYear}. The team cannot open the .aep in ${TEAM_AE}; run this on a computer with ${TEAM_AE}.`);
}
if (!installed.includes(aeYear)) die(`After Effects ${aeYear} is not installed. Installed: ${installed.join(', ')}.`);
const aeCom = `${ADOBE}/Adobe After Effects ${aeYear}/Support Files/AfterFX.com`;
const running = spawnSync('tasklist', ['/FI', 'IMAGENAME eq AfterFX.exe', '/NH'], { encoding: 'utf8' }).stdout || '';
if (/AfterFX\.exe/i.test(running)) die('After Effects is open. Save your work and close it first: this script runs After Effects in the background and quits it when it finishes.');

// ---------------------------------------------------------------- timeline -> spec
const loaded = loadTimeline(file);
requireValid(loaded);
const { tl, dir } = loaded;
if (!tl.text.length) die('This timeline has no "text" items.');
const formats = (onlyFormats.length ? tl.formats.filter((f) => onlyFormats.includes(f)) : tl.formats).map((f) => FORMATS[f]);
const fonts = brandFonts();
const used = new Set();
const EMPHASIS = { family: 'IvyOra Display Light', italic: true, scale: 1.2 };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

// One run of text in one face. assSize is the libass size; AE sizes come from each font's metrics.
// asc/desc: the run's line box in px as libass lays it out (win metrics scaled to assSize).
function run(text, ps, assSize, style) {
  used.add(ps);
  const f = fonts[ps];
  const size = assSize * f.aeScale;
  const spacingPx = ((style.tracking ?? 0) / 100) * assSize;
  const k = assSize / (f.winAscent + f.winDescent);
  return { text, font: ps, size: round3(size), tracking: Math.round((spacingPx / size) * 1000), asc: f.winAscent * k, desc: f.winDescent * k };
}

// libass puts each baseline at (previous line's descent + this line's ascent) below the last one.
// After Effects uses the largest leading on a line, so every run on line i gets that distance.
function setLeading(runs) {
  const lines = [[]];
  for (const r of runs) (r.text === '\r' ? lines.push([]) && lines[lines.length - 2].push(r) : lines.at(-1).push(r));
  const m = lines.map((l) => {
    const real = l.filter((r) => r.text !== '\r');
    return { asc: Math.max(...real.map((r) => r.asc)), desc: Math.max(...real.map((r) => r.desc)) };
  });
  lines.forEach((l, i) => {
    const lead = round3(i ? m[i - 1].desc + m[i].asc : m[0].asc + m[0].desc);
    for (const r of l) r.leading = r.text === '\r' ? round3(m[i].asc + m[i].desc) : lead;
  });
  for (const r of runs) { delete r.asc; delete r.desc; }
  return runs;
}

function layerSpec(item, fmt) {
  const style = getStyle(item.style);
  const base = postScriptName(style.font, { bold: style.bold, italic: style.italic });
  const emph = postScriptName(EMPHASIS.family, { italic: EMPHASIS.italic });
  const runs = [];
  textLines(item, style).forEach((line, i) => {
    if (i) runs.push(run('\r', base, style.size, style));
    line.split('*').forEach((part, k) => {
      if (!part) return;
      const isEmph = style.emphasis && k % 2 === 1;
      runs.push(isEmph ? run(part, emph, style.size * EMPHASIS.scale, style) : run(part, base, style.size, style));
    });
  });
  if (item.sub && style.sub) {
    runs.push(run('\r', base, style.size, style));
    runs.push(run(item.sub, postScriptName(style.sub.font), style.sub.size, style));
  }
  const a = resolvePosition(item, style, fmt);
  return {
    id: item.id, style: item.style, runs: setLeading(runs),
    color: hex(style.color), justify: a.h,
    anchor: [{ left: 0, center: 0.5, right: 1 }[a.h], { top: 0, middle: 0.5, bottom: 1 }[a.v]],
    position: [a.x, a.y],
    inPoint: item.start, outPoint: item.end,
    // libass draws the outline outward from the glyph: an AE stroke twice as wide, under the fill.
    stroke: style.outline ? { width: style.outline * 2, color: hex(style.outlineColor ?? '#000000') } : null,
    // ASS shadow: the outlined text offset (d, d) in black at shadowAlpha.
    shadow: style.shadow ? { opacity: style.shadowAlpha ?? 0.5, direction: 135, distance: round3(style.shadow * Math.SQRT2), softness: 0 } : null,
    // The branded soft shadow: a blurred black copy 3 px lower at 56%.
    softShadow: style.softShadow ? { opacity: 0.56, direction: 180, distance: 3, softness: 20 } : null,
    box: style.box ? { color: hex(style.boxColor), padding: style.boxPadding } : null,
  };
}

const aeDir = path.join(dir, 'graphics', 'ae');
const work = path.join(aeDir, '.work');
fs.mkdirSync(work, { recursive: true });
const base = `${tl.ad}_${tl.version}_text`;
const aep = path.join(aeDir, `${base}.aep`);
const resultFile = path.join(work, `${base}_result.json`);
const fwd = (p) => path.resolve(p).replace(/\\/g, '/');

const spec = {
  aep: fwd(aep), result: fwd(resultFile), render: doRender, fps: tl.fps, duration: round3(tl.totalDuration),
  comps: formats.map((fmt) => {
    const ref = path.join(dir, 'exports', `${outName(tl, fmt.id)}.mp4`);
    return {
      name: `TEXT_${fmt.id}`, fmt: fmt.id, width: fmt.width, height: fmt.height,
      reference: fs.existsSync(ref) ? fwd(ref) : null,
      output: fwd(path.join(aeDir, `${base}_${fmt.id}.mov`)),
      layers: tl.text.map((item) => layerSpec(item, fmt)),
    };
  }),
  fonts: [...used],
};

// ---------------------------------------------------------------- ExtendScript
const jsx = `// Generated by ae-text.mjs: builds ${base}.aep. Safe to delete.
(function () {
  var S = ${JSON.stringify(spec)};
  var R = { ok: false, missingFonts: [], warnings: [], comps: [] };
  function done() {
    var f = new File(S.result); f.encoding = 'UTF-8'; f.open('w'); f.write(R.toSource ? R.toSource() : ''); f.close();
  }
  try {
    app.beginSuppressDialogs();
    // A headless session starts with an empty project. app.newProject() crashes After Effects 2026 run
    // with -noui, so it is used only if something is already open.
    if (app.project.numItems > 0) app.newProject();
    for (var i = 0; i < S.fonts.length; i++) {
      var found = app.fonts.getFontsByPostScriptName(S.fonts[i]);
      if (!found.length || found[0].isSubstitute) R.missingFonts.push(S.fonts[i]);
    }
    var folder = app.project.items.addFolder('Stately text');
    for (var c = 0; c < S.comps.length; c++) {
      var C = S.comps[c];
      var comp = app.project.items.addComp(C.name, C.width, C.height, 1, S.duration, S.fps);
      comp.parentFolder = folder;
      comp.bgColor = [0, 0, 0];
      for (var l = C.layers.length - 1; l >= 0; l--) addText(comp, C.layers[l]);
      // Check every layer once all exist: each line must share the preset's alignment edge.
      for (var q = 0; q < C.layers.length; q++) {
        var TL = C.layers[q];
        checkAlignment(comp.layer(TL.id + '  [' + TL.style + ']').property('ADBE Text Properties').property('ADBE Text Document').value, TL);
      }
      if (C.reference) {
        var foot = app.project.importFile(new ImportOptions(new File(C.reference)));
        foot.parentFolder = folder;
        var ref = comp.layers.add(foot);
        ref.name = 'REFERENCE (render, text burned in)';
        ref.guideLayer = true; ref.enabled = false; ref.audioEnabled = false;
        ref.moveToEnd(); ref.locked = true;
      }
      if (S.render) {
        var rq = app.project.renderQueue.items.add(comp);
        var om = rq.outputModule(1);
        om.applyTemplate('High Quality with Alpha');
        om.file = new File(C.output);
      }
      R.comps.push(C.name);
    }
    app.project.save(new File(S.aep));
    if (S.render) app.project.renderQueue.render();
    app.project.save(new File(S.aep));
    R.ok = true;
  } catch (e) {
    R.error = e.toString() + ' (line ' + e.line + ')';
  }
  done();
  try { app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES); } catch (e2) {}
  app.quit();

  function addText(comp, L) {
    var full = '';
    for (var i = 0; i < L.runs.length; i++) full += L.runs[i].text;
    var layer = comp.layers.addText(full);
    layer.name = L.id + '  [' + L.style + ']';
    var prop = layer.property('ADBE Text Properties').property('ADBE Text Document');
    var d = prop.value;
    var first = L.runs[0];
    d.resetCharStyle(); d.resetParagraphStyle();
    d.font = first.font; d.fontSize = first.size; d.tracking = first.tracking;
    d.applyFill = true; d.fillColor = L.color;
    d.autoLeading = false; d.leading = first.leading;
    var J = justificationOf(L);
    d.justification = J;
    if (L.stroke) {
      d.applyStroke = true; d.strokeColor = L.stroke.color; d.strokeWidth = L.stroke.width; d.strokeOverFill = false;
      try { d.lineJoinType = LineJoinType.LINE_JOIN_ROUND; } catch (e) {}
    } else d.applyStroke = false;
    var at = 0;
    for (var r = 0; r < L.runs.length; r++) {
      var run = L.runs[r], n = run.text.length;
      if (r > 0) {
        var cr = d.characterRange(at, at + n);
        cr.font = run.font; cr.fontSize = run.size; cr.tracking = run.tracking;
        cr.autoLeading = false; cr.leading = run.leading;
      }
      at += n;
    }
    prop.setValue(d);
    layer.inPoint = L.inPoint; layer.outPoint = L.outPoint;
    var tr = layer.property('ADBE Transform Group');
    tr.property('ADBE Anchor Point').expression =
      '// Keeps the text block anchored like the render preset (' + L.justify + ', ' + L.anchor[1] + ').\\n' +
      'var r = sourceRectAtTime(time, false);\\n[r.left + r.width * ' + L.anchor[0] + ', r.top + r.height * ' + L.anchor[1] + '];';
    tr.property('ADBE Position').setValue(L.position);
    if (L.shadow) addShadow(layer, 'Shadow', L.shadow);
    if (L.softShadow) addShadow(layer, 'Soft shadow', L.softShadow);
    if (L.box) addBox(comp, layer, L);
    return layer;
  }

  // ExtendScript misreads chained ternaries (a ? b : c ? d : e), so this file uses if/else instead.
  function justificationOf(L) {
    if (L.justify === 'left') return ParagraphJustification.LEFT_JUSTIFY;
    if (L.justify === 'right') return ParagraphJustification.RIGHT_JUSTIFY;
    return ParagraphJustification.CENTER_JUSTIFY;
  }

  // baselineLocs holds [x0, y0, x1, y1] per composed line: every line must share its left edge,
  // right edge or midpoint, as the preset's alignment says.
  function checkAlignment(v, L) {
    var b = v.baselineLocs, n = b.length / 4;
    if (n < 2) return;
    var ref = null;
    for (var i = 0; i < n; i++) {
      var x0 = b[i * 4], x1 = b[i * 4 + 2];
      var k = (x0 + x1) / 2;
      if (L.justify === 'left') k = x0;
      else if (L.justify === 'right') k = x1;
      if (ref === null) ref = k;
      else if (Math.abs(k - ref) > 2) { R.warnings.push(L.id + ': line ' + (i + 1) + ' is not aligned ' + L.justify + ' (lines: ' + b.join(',') + ')'); return; }
    }
  }

  function addShadow(layer, name, s) {
    var fx = layer.property('ADBE Effect Parade').addProperty('ADBE Drop Shadow');
    fx.name = name;
    fx.property('ADBE Drop Shadow-0001').setValue([0, 0, 0, 1]);
    var op = fx.property('ADBE Drop Shadow-0002');
    op.setValue(op.maxValue > 100 ? s.opacity * 255 : s.opacity * 100);
    fx.property('ADBE Drop Shadow-0003').setValue(s.direction);
    fx.property('ADBE Drop Shadow-0004').setValue(s.distance);
    fx.property('ADBE Drop Shadow-0005').setValue(s.softness);
  }

  function addBox(comp, textLayer, L) {
    var box = comp.layers.addShape();
    box.name = L.id + '  [box]';
    box.inPoint = L.inPoint; box.outPoint = L.outPoint;
    var grp = box.property('ADBE Root Vectors Group').addProperty('ADBE Vector Group');
    var vec = grp.property('ADBE Vectors Group');
    var rect = vec.addProperty('ADBE Vector Shape - Rect');
    var ref = 'var t = thisComp.layer("' + textLayer.name + '"); var r = t.sourceRectAtTime(time, false); var p = ' + L.box.padding + ';\\n';
    rect.property('ADBE Vector Rect Size').expression = ref + '[r.width + 2 * p, r.height + 2 * p];';
    rect.property('ADBE Vector Rect Position').expression = ref + 't.toComp([r.left + r.width / 2, r.top + r.height / 2]);';
    var fill = vec.addProperty('ADBE Vector Graphic - Fill');
    fill.property('ADBE Vector Fill Color').setValue(L.box.color);
    box.property('ADBE Transform Group').property('ADBE Anchor Point').setValue([0, 0]);
    box.property('ADBE Transform Group').property('ADBE Position').setValue([0, 0]);
    box.moveAfter(textLayer);
  }
})();
`;
const jsxFile = path.join(work, `${base}.jsx`);
fs.writeFileSync(jsxFile, jsx, 'utf8');
fs.rmSync(resultFile, { force: true });

// ---------------------------------------------------------------- run
const missingLocal = spec.fonts.filter((ps) => !fonts[ps]);
if (missingLocal.length) die(`Fonts not in assets/fonts: ${missingLocal.join(', ')}`);
console.log(`After Effects ${aeYear}: building ${path.relative(process.cwd(), aep)}${doRender ? ' and rendering ProRes 4444' : ''} (${spec.comps.length} comp(s), ${tl.text.length} text layer(s) each) ...`);
const t0 = Date.now();
const r = spawnSync(aeCom, ['-noui', '-r', path.resolve(jsxFile)], { encoding: 'utf8', timeout: 30 * 60 * 1000 });
if (r.error) die(`Could not run After Effects: ${r.error.message}`);
if (!fs.existsSync(resultFile)) die(`After Effects finished without a result (exit ${r.status}). Open ${path.relative(process.cwd(), jsxFile)} in After Effects (File > Scripts > Run Script File) to see the error.`);
// The result is written with ExtendScript's toSource(): ({ok:true, ...}).
const result = Function(`"use strict"; return ${fs.readFileSync(resultFile, 'utf8')};`)();
if (!result.ok) die(`After Effects reported an error: ${result.error}`);
console.log(`Done in ${Math.round((Date.now() - t0) / 1000)} s.`);
console.log(`  ${path.relative(process.cwd(), aep)}  (opens in After Effects ${aeYear} or newer)`);

for (const w of result.warnings ?? []) console.log(`WARN  ${w}`);
if (result.missingFonts?.length) {
  console.log(`WARN  Fonts not installed on this computer, so After Effects substituted them: ${result.missingFonts.join(', ')}.`);
  for (const ps of result.missingFonts) console.log(`      Install ${path.relative(process.cwd(), fonts[ps].file)} (right-click > Install), then run this again.`);
}
if (doRender) {
  for (const c of spec.comps) {
    if (!fs.existsSync(c.output)) { console.log(`WARN  ${c.output} was not rendered.`); continue; }
    const info = probe(c.output);
    const ok = info.vcodec === 'prores' && /a/.test(info.pixFmt ?? '');
    console.log(`  ${path.relative(process.cwd(), c.output)}  (${info.width}x${info.height}, ${round3(info.duration)} s, ${info.vcodec} ${info.pixFmt}${ok ? '' : '  <-- expected ProRes 4444 with alpha'})`);
  }
  const ov = Object.fromEntries(spec.comps.map((c) => [c.fmt, path.relative(dir, c.output).replace(/\\/g, '/')]));
  console.log('\nTo use it in the render instead of the built-in text, move the "text" items out of timeline.json and add:');
  console.log(`  "overlays": [{ "id": "ae-text", "src": ${JSON.stringify(ov)}, "start": 0, "end": ${spec.duration} }]`);
}
