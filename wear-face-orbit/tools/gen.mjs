// Draws CORE · ORBIT's parts into images for the Watch Face Format face, from the owner's concept (CORE · ORBIT — Galaxy Watch8 face.html):
// the polar halftone screen with minute ticks, the time written on the screen as big digits (hours along the top arc, minutes along
// the bottom), the dotted seconds hand, the soft light, the always-on versions, the 3×5 micro type as bitmap-font glyphs, and a preview.
// Writes watchface.xml too, so sizes and positions stay in step. Run: node wear-face-orbit/tools/gen.mjs
//
// The digits: tools/digits.json.gz holds, for every grid dot, how much each digit in each of the four slots lights it (H) and how much
// its shadow darkens it (S). It was computed in a browser by the concept's own code with its own OrbDigits typeface (fill(field(...)) at
// rest, light at its default), so the dots here are the concept's dots exactly.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), RES = path.join(here, "../app/src/main/res");
const S = 450, K = S / 480, C = 240;            // the face is 450 × 450; the design is drawn in 480 space and scaled
const INK = [0xf4, 0xf3, 0xef];
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
for (const f of fs.readdirSync(path.join(RES, "drawable-nodpi"))) if (f.startsWith("orbit_")) fs.unlinkSync(path.join(RES, "drawable-nodpi", f));

// ---- tiny canvas: alpha plus a premultiplied grey level, so a dot can be ink (1) or black (0, to hide a dot under it)
const canvas = (w = S, h = S) => ({ w, h, a: new Float32Array(w * h), c: new Float32Array(w * h) });
function dot(cv, x, y, r, al, ink = 1) {   // x, y, r in 480 space
  if (al < .01 || r < .06) return; al = Math.min(1, al);
  const X = x * K, Y = y * K, R = r * K, x0 = Math.max(0, Math.floor(X - R - 1)), x1 = Math.min(cv.w - 1, Math.ceil(X + R + 1)), y0 = Math.max(0, Math.floor(Y - R - 1)), y1 = Math.min(cv.h - 1, Math.ceil(Y + R + 1));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const d = Math.hypot(i + .5 - X, j + .5 - Y), cov = clamp(R + .5 - d); if (cov <= 0) continue;
    const k = j * cv.w + i, s = cov * al; cv.a[k] = s + cv.a[k] * (1 - s); cv.c[k] = s * ink + cv.c[k] * (1 - s);
  }
}
const crc = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
// writes the canvas (or the box [x, y, w, h] of it) as a PNG; returns the box
function png(cv, file, { rgb = INK, opaque = false, box = [0, 0, cv.w, cv.h] } = {}) {
  const [bx, by, bw, bh] = box, raw = Buffer.alloc((bw * 4 + 1) * bh);
  for (let j = 0; j < bh; j++) { raw[j * (bw * 4 + 1)] = 0; for (let i = 0; i < bw; i++) {
    const o = j * (bw * 4 + 1) + 1 + i * 4, k = (by + j) * cv.w + bx + i, a = clamp(cv.a[k]), lum = a > 0 ? clamp(cv.c[k] / a) : 0;
    if (opaque) { for (let q = 0; q < 3; q++) raw[o + q] = Math.round(rgb[q] * clamp(cv.c[k])); raw[o + 3] = 255; }
    else { for (let q = 0; q < 3; q++) raw[o + q] = Math.round(rgb[q] * lum); raw[o + 3] = Math.round(a * 255); } } }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(bw, 0); ihdr.writeUInt32BE(bh, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(path.join(RES, "drawable-nodpi", file + ".png"), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
  return box;
}
const bbox = cv => { let x0 = cv.w, y0 = cv.h, x1 = -1, y1 = -1; for (let j = 0; j < cv.h; j++) for (let i = 0; i < cv.w; i++) if (cv.a[j * cv.w + i] > .004) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; };

// ---- the polar halftone screen (exactly as the concept: rings from 48, 7.6 apart; minute ticks on the ring nearest 222.8)
const pts = [], RINGS = []; for (let r = 48; r <= 226; r += 7.6) RINGS.push(r);
const ringNear = v => RINGS.reduce((b, r) => (Math.abs(r - v) < Math.abs(b - v) ? r : b), 48);
const cmDist = (a, b) => { const d = Math.abs(a - b) % 720; return Math.min(d, 720 - d); };
const RT = ringNear(222.8), Lx = C - 60, Ly = C - 90;
for (const r of RINGS) { const n = Math.round(TAU * r / 7.6), half = 720 / n / 2;
  for (let i = 0; i < n; i++) { const a = i / n * TAU - Math.PI / 2, cm = i / n * 720, min = r === RT && cmDist(cm, Math.round(cm / 12) * 12) < half, bx = C + r * Math.cos(a), by = C + r * Math.sin(a);
    pts.push({ r, bx, by, cm, tick: min && cmDist(cm, Math.round(cm / 60) * 60) < half ? 1 : min ? .45 : 0, g: Math.exp(-((bx - Lx) ** 2 + (by - Ly) ** 2) / (2 * 115 * 115)) }); } }
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(here, "digits.json.gz"))));
if (D.n !== pts.length) throw new Error(`grid mismatch: ${D.n} vs ${pts.length}`);
const field = (k, d) => { const h = Buffer.from(D.digits[`${k}${d}`].H, "base64"), s = Buffer.from(D.digits[`${k}${d}`].S, "base64"); return { H: i => h[i] / 255, S: i => s[i] / 255 }; };
// a dot at rest, as the concept sizes it with no digit, hand or event on it
const baseR = p => .58 + p.tick * .9 + p.g * .2, baseA = p => .13 + p.tick * .45 + p.g * .12;

// the screen at rest
{ const cv = canvas(); for (const p of pts) if (p.r >= 62) dot(cv, p.bx, p.by, baseR(p), baseA(p)); png(cv, "orbit_grid"); }
// always-on: only the five-minute ticks stay
{ const cv = canvas(); for (const p of pts) if (p.r >= 62 && p.tick === 1) dot(cv, p.bx, p.by, .8, .3); png(cv, "orbit_ticks_aod"); }
// the light above the glass: a soft highlight (moved by the watch's tilt)
{ const cv = canvas(); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + .5) / K, y = (j + .5) / K, d2 = (x - C) ** 2 + (y - C) ** 2; cv.a[j * S + i] = cv.c[j * S + i] = .07 * Math.exp(-d2 / (2 * 115 * 115)) * (d2 < 226 * 226 ? 1 : 0); } png(cv, "orbit_light"); }

// ---- the digits: one image per slot and digit, cropped to its dots. Each dot the digit or its shadow touches is first hidden (a black
// disc over the screen's own dot) and redrawn as the concept draws it there: swollen and bright inside the digit, dimmed in its shadow.
const digits = {}, digitsAod = {};
for (let k = 0; k < 4; k++) for (let d = 0; d < 10; d++) {
  const f = field(k, d), cv = canvas(), ca = canvas();
  pts.forEach((p, i) => { if (p.r < 62) return; const H = f.H(i), Sh = f.S(i); if (H < .004 && Sh < .004) return;
    dot(cv, p.bx, p.by, baseR(p) + .8, 1, 0);
    dot(cv, p.bx, p.by, .58 * (1 - .62 * Sh) + H * 2.55 + p.tick * .9 + p.g * .2, .13 * (1 - .6 * Sh) + H * (.78 + p.g * .15) + p.tick * .45 + p.g * .12);
    if (H > .4) dot(ca, p.bx, p.by, .4 + H * 1.55, .48); });   // always-on: the digit alone, thinner and dimmer
  digits[`${k}${d}`] = png(cv, `orbit_d${k}${d}`, { box: bbox(cv) });
  digitsAod[`${k}${d}`] = png(ca, `orbit_a${k}${d}`, { box: bbox(ca) });
}

// ---- the seconds hand (as in CORE · INSTRUMENT): the grid's dots at the hand's swollen size, seen through a soft mask shaped like the
// hand's field that turns continuously; four size tiers so dots grow as well as brighten under it
const handField = (x, y, a, w, len, taper, start) => { const dx = x - C, dy = y - C, along = dx * Math.cos(a) + dy * Math.sin(a); if (along < start - 10 || along > len + 12) return 0;
  const perp = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)), we = w * (1 - taper * clamp(along / len)); let v = Math.exp(-(perp * perp) / (2 * we * we));
  if (along > len) v *= Math.exp(-((along - len) ** 2) / 30); if (along < start) v *= Math.exp(-((start - along) ** 2) / 30); return v; };
const up = -Math.PI / 2, secF = (x, y) => Math.max(handField(x, y, up, 2.1, 218, 0, 66), handField(x, y, up + Math.PI, 3.2, 96, 0, 66));
const TIERS = [1, .72, .45, .2], NODES = [0, .2, .45, .72, 1];
const tw = (H, c) => { const k = NODES.indexOf(c), lo = NODES[k - 1], hi = NODES[k + 1]; if (H <= lo) return 0; if (H <= c) return (H - lo) / (c - lo); if (hi == null) return 1; return clamp(1 - (H - c) / (hi - c)); };
TIERS.forEach((c, i) => {
  { const cv = canvas(); for (const p of pts) if (p.r >= 62) dot(cv, p.bx, p.by, .58 + 1.5 * c, .13 + .8 * c); png(cv, `orbit_dots_sec${i}`); }
  { const cv = canvas(); for (let j = 0; j < S; j++) for (let x = 0; x < S; x++) cv.a[j * S + x] = cv.c[j * S + x] = clamp(tw(secF((x + .5) / K, (j + .5) / K), c)); png(cv, `orbit_mask_sec${i}`, { rgb: [255, 255, 255] }); }
});

// ---- the 3×5 micro type as bitmap-font glyphs (big: pitch 3.4 / dot 1.15; small: pitch 2.7 / dot .92)
const MICRO = { A: [".#.", "#.#", "###", "#.#", "#.#"], B: ["##.", "#.#", "##.", "#.#", "##."], C: [".##", "#..", "#..", "#..", ".##"], D: ["##.", "#.#", "#.#", "#.#", "##."], E: ["###", "#..", "##.", "#..", "###"], F: ["###", "#..", "##.", "#..", "#.."], G: [".##", "#..", "#.#", "#.#", ".##"], H: ["#.#", "#.#", "###", "#.#", "#.#"], I: ["###", ".#.", ".#.", ".#.", "###"], J: ["..#", "..#", "..#", "#.#", ".#."], K: ["#.#", "#.#", "##.", "#.#", "#.#"], L: ["#..", "#..", "#..", "#..", "###"], M: ["#.#", "###", "###", "#.#", "#.#"], N: ["##.", "#.#", "#.#", "#.#", "#.#"], O: [".#.", "#.#", "#.#", "#.#", ".#."], P: ["##.", "#.#", "##.", "#..", "#.."], Q: [".#.", "#.#", "#.#", "##.", ".##"], R: ["##.", "#.#", "##.", "#.#", "#.#"], S: [".##", "#..", ".#.", "..#", "##."], T: ["###", ".#.", ".#.", ".#.", ".#."], U: ["#.#", "#.#", "#.#", "#.#", "###"], V: ["#.#", "#.#", "#.#", "#.#", ".#."], W: ["#.#", "#.#", "###", "###", "#.#"], X: ["#.#", "#.#", ".#.", "#.#", "#.#"], Y: ["#.#", "#.#", ".#.", ".#.", ".#."], Z: ["###", "..#", ".#.", "#..", "###"], "0": ["###", "#.#", "#.#", "#.#", "###"], "1": [".#.", "##.", ".#.", ".#.", "###"], "2": ["##.", "..#", ".#.", "#..", "###"], "3": ["##.", "..#", ".#.", "..#", "##."], "4": ["#.#", "#.#", "###", "..#", "..#"], "5": ["###", "#..", "##.", "..#", "##."], "6": [".##", "#..", "###", "#.#", "###"], "7": ["###", "..#", ".#.", ".#.", ".#."], "8": ["###", "#.#", "###", "#.#", "###"], "9": ["###", "#.#", "###", "..#", "##."], ":": [".", "#", ".", "#", "."], "·": [".", ".", "#", ".", "."], "-": ["...", "...", "###", "...", "..."], "+": ["...", ".#.", "###", ".#.", "..."], ".": [".", ".", ".", ".", "#"], "°": ["##", "##", "..", "..", ".."], " ": ["..", "..", "..", "..", ".."] };
const NAMES = { ":": "colon", "·": "mid", "-": "minus", "+": "plus", ".": "dot", "°": "deg", " ": "space" };
const fonts = {};
for (const [font, p, rr, al] of [["big", 3.4, 1.15, .97], ["small", 2.7, .92, .82]]) {
  fonts[font] = [];
  for (const [ch, g] of Object.entries(MICRO)) {
    const cols = g[0].length + 1, pw = Math.ceil(cols * p * K), ph = Math.ceil(5 * p * K) + 2, cv = canvas(pw, ph);
    g.forEach((row, ry) => [...row].forEach((v, rx) => { if (v === "#") dot(cv, (rx * p + p / 2), (ry * p + p / 2 + 1 / K), rr, al); }));
    const res = `orbit_${font}_${NAMES[ch] || ch.toLowerCase()}`; png(cv, res); fonts[font].push({ ch, res, w: pw, h: ph });
  }
}

// ---- preview: 10:08, the seconds hand at 32 s, a sample event and the hub
{ const cv = canvas(), f = [field(0, 1), field(1, 0), field(2, 0), field(3, 8)], sA = 32 / 60 * TAU - Math.PI / 2;
  pts.forEach((p, i) => { if (p.r < 62) return; let H = 0, Sh = 1; f.forEach(q => { H = Math.max(H, q.H(i)); Sh = Math.min(Sh, 1 - q.S(i)); }); Sh = 1 - Sh;
    const SH = Math.max(handField(p.bx, p.by, sA, 2.1, 218, 0, 66), handField(p.bx, p.by, sA + Math.PI, 3.2, 96, 0, 66)), ev = p.r > 204 && p.r < 218 && p.cm >= 300 && p.cm < 390 ? (p.cm < 320 ? 1.1 : .8) : 0;
    dot(cv, p.bx, p.by, .58 * (1 - .62 * Sh) + H * 2.55 + SH * 1.5 + ev * .95 + p.tick * .9 + p.g * .2, .13 * (1 - .6 * Sh) + H * (.78 + p.g * .15) + SH * .8 + ev * .55 + p.tick * .45 + p.g * .12); });
  const txt = (s, top, p, rr, al) => { let col = 0; const cells = []; for (const ch of s) { const g = MICRO[ch]; g.forEach((row, ry) => [...row].forEach((v, rx) => v === "#" && cells.push([(col + rx) * p, ry]))); col += g[0].length + 1; } const w = (col - 2) * p; cells.forEach(([x, ry]) => dot(cv, C - w / 2 + x, top + ry * p, rr, al)); };
  txt("ROCKETRY", C - 13, 3.4, 1.15, .97); txt("AT 14:30", C + 9, 2.7, .92, .82);
  png(cv, "orbit_preview", { opaque: true }); }   // on black, for the face picker

// ---- watchface.xml
const q = v => Math.round(v * K);   // positions are whole pixels in the format
const bitmapFont = (name, list) => `    <BitmapFont name="${name}">\n${list.map(g => `      <Character name="${g.ch === " " ? "&#32;" : g.ch}" resource="${g.res}" width="${g.w}" height="${g.h}" />`).join("\n")}\n    </BitmapFont>`;
// Which digit each slot shows, now and in the minute before (for the change). eq(a, b) is 1 when two whole numbers are equal, else 0.
const H24 = "[HOUR_0_23]", MIN = "[MINUTE]", PH = `((${H24} + 23 * (1 - clamp(${MIN}, 0, 1))) % 24)`, PM = `((${MIN} + 59) % 60)`;
const NOW = [`floor(${H24} / 10)`, `(${H24} % 10)`, `floor(${MIN} / 10)`, `(${MIN} % 10)`], PREV = [`floor(${PH} / 10)`, `(${PH} % 10)`, `floor(${PM} / 10)`, `(${PM} % 10)`];
const eq = (a, d) => `(1 - clamp(abs(${a} - ${d}), 0, 1))`;
// When the minute turns, a changed digit crossfades from the old one to the new over 950 ms, the minutes' last digit first and each
// slot to its left 150 ms later, as in the concept. (A digit that did not change has the same old and new value, so it just stays.)
const fade = k => `clamp(([SECOND] * 1000 + [MILLISECOND] - ${(3 - k) * 150 + 120}) / 950, 0, 1)`;
const digitAlpha = (k, d) => `255 * (${eq(NOW[k], d)} * ${fade(k)} + ${eq(PREV[k], d)} * (1 - ${fade(k)}))`;
const slot = (k, set, aod) => [...Array(10).keys()].map(d => { const [x, y, w, h] = set[`${k}${d}`];
  return `        <PartImage x="${x}" y="${y}" width="${w}" height="${h}">
          <Image resource="orbit_${aod ? "a" : "d"}${k}${d}" />
          <Transform target="alpha" value="${aod ? `${eq(NOW[k], d)} * 255` : digitAlpha(k, d)}" />
        </PartImage>`; }).join("\n");
const hub = { x: q(C - 120), y: q(C - 13), w: q(240) }, smallY = q(C + 9) - hub.y, hubH = smallY + fonts.small[0].h + 2;
const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- CORE · ORBIT. Generated by wear-face-orbit/tools/gen.mjs: edit that, not this. -->
<WatchFace width="${S}" height="${S}">
  <Metadata key="CLOCK_TYPE" value="DIGITAL" />
  <Metadata key="PREVIEW_TIME" value="10:08:32" />
  <BitmapFonts>
${bitmapFont("micro_big", fonts.big)}
${bitmapFont("micro_small", fonts.small)}
  </BitmapFonts>
  <Scene backgroundColor="#ff000000">
    <!-- the light above the glass, moving with the watch's tilt -->
    <PartImage x="0" y="0" width="${S}" height="${S}" alpha="255">
      <Image resource="orbit_light" />
      <Gyro x="[ACCELEROMETER_ANGLE_X] * -1.6" y="[ACCELEROMETER_ANGLE_Y] * -1.6" />
      <Variant mode="AMBIENT" target="alpha" value="0" />
    </PartImage>
    <!-- the screen: halftone rings and minute ticks; always-on keeps the five-minute ticks -->
    <PartImage x="0" y="0" width="${S}" height="${S}" alpha="255">
      <Image resource="orbit_grid" />
      <Variant mode="AMBIENT" target="alpha" value="0" />
    </PartImage>
    <PartImage x="0" y="0" width="${S}" height="${S}" alpha="0">
      <Image resource="orbit_ticks_aod" />
      <Variant mode="AMBIENT" target="alpha" value="255" />
    </PartImage>
    <!-- the time written on the screen: hours along the top arc, minutes along the bottom, one image per slot and digit -->
    <Group name="digits" x="0" y="0" width="${S}" height="${S}">
      <Variant mode="AMBIENT" target="alpha" value="0" />
${[0, 1, 2, 3].map(k => slot(k, digits, false)).join("\n")}
    </Group>
    <Group name="digits_aod" x="0" y="0" width="${S}" height="${S}" alpha="0">
      <Variant mode="AMBIENT" target="alpha" value="255" />
${[0, 1, 2, 3].map(k => slot(k, digitsAod, true)).join("\n")}
    </Group>
    <!-- the event ring and the bed-by crescent: an image the Gym app draws from the phone's calendar -->
    <ComplicationSlot slotId="0" x="0" y="0" width="${S}" height="${S}" supportedTypes="SMALL_IMAGE" isCustomizable="TRUE">
      <DefaultProviderPolicy defaultSystemProvider="EMPTY" defaultSystemProviderType="SMALL_IMAGE" primaryProvider="io.github.missileminion.dashboard/io.github.missileminion.dashboard.OrbitRingSource" primaryProviderType="SMALL_IMAGE" />
      <BoundingArc centerX="${S / 2}" centerY="${S / 2}" width="${S}" height="${S}" startAngle="-90" endAngle="269.9" thickness="${q(40)}" isRoundEdge="FALSE" />
      <Complication type="SMALL_IMAGE">
        <PartImage x="0" y="0" width="${S}" height="${S}">
          <Image resource="[COMPLICATION.SMALL_IMAGE]" />
          <Variant mode="AMBIENT" target="alpha" value="0" />
        </PartImage>
      </Complication>
    </ComplicationSlot>
    <!-- the hub: the current or next event, and when it starts or ends (from the Gym app) -->
    <ComplicationSlot slotId="1" x="${hub.x}" y="${hub.y}" width="${hub.w}" height="${hubH}" supportedTypes="SHORT_TEXT" isCustomizable="TRUE">
      <DefaultProviderPolicy defaultSystemProvider="EMPTY" defaultSystemProviderType="SHORT_TEXT" primaryProvider="io.github.missileminion.dashboard/io.github.missileminion.dashboard.OrbitHubSource" primaryProviderType="SHORT_TEXT" />
      <BoundingBox x="0" y="0" width="${hub.w}" height="${hubH}" />
      <Complication type="SHORT_TEXT">
        <PartText x="0" y="0" width="${hub.w}" height="${fonts.big[0].h}">
          <Text align="CENTER" ellipsis="FALSE">
            <BitmapFont family="micro_big" size="${fonts.big[0].h}" color="#FFFFFFFF">
              <Template>%s<Parameter expression="[COMPLICATION.TEXT]" /></Template>
            </BitmapFont>
          </Text>
          <Variant mode="AMBIENT" target="alpha" value="143" />
        </PartText>
        <PartText x="0" y="${smallY}" width="${hub.w}" height="${fonts.small[0].h + 2}">
          <Text align="CENTER" ellipsis="FALSE">
            <BitmapFont family="micro_small" size="${fonts.small[0].h}" color="#FFFFFFFF">
              <Template>%s<Parameter expression="[COMPLICATION.TITLE]" /></Template>
            </BitmapFont>
          </Text>
          <Variant mode="AMBIENT" target="alpha" value="128" />
        </PartText>
      </Complication>
    </ComplicationSlot>
    <!-- the seconds hand: the grid's dots brightened along the hand, sweeping continuously; hidden in always-on -->
    <Group name="sec" x="0" y="0" width="${S}" height="${S}">
      <Variant mode="AMBIENT" target="alpha" value="0" />
${TIERS.map((c, i) => `      <Group name="sec${i}" x="0" y="0" width="${S}" height="${S}">
        <PartImage x="0" y="0" width="${S}" height="${S}" renderMode="SOURCE"><Image resource="orbit_dots_sec${i}" /></PartImage>
        <PartImage x="0" y="0" width="${S}" height="${S}" pivotX="0.5" pivotY="0.5" renderMode="MASK">
          <Image resource="orbit_mask_sec${i}" />
          <Transform target="angle" value="([SECOND] * 1000 + [MILLISECOND]) * 0.006" />
        </PartImage>
      </Group>`).join("\n")}
    </Group>
  </Scene>
</WatchFace>
`;
fs.writeFileSync(path.join(RES, "raw", "watchface.xml"), xml);
console.log("images and watchface.xml written:", fs.readdirSync(path.join(RES, "drawable-nodpi")).length, "images");
