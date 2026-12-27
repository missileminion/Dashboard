// Rep tempo metronome (above the gym log), in a fixed-size card (it never grows or collapses: settings open in a bottom sheet, and Start
// only changes the readout). It works like a drummer's metronome: one steady click at a BPM, from a four-beat count-in to Stop, and each
// phase of the rep lasts a whole number of beats: lower (eccentric), bottom pause, lift (concentric), top pause. The first beat of
// lowering and of lifting is accented, pauses keep clicking, and an optional voice says "down" / "up" on the beat.
// Clicks are put on the audio clock 1.5 s ahead, so a busy page cannot make one late.
//
// Music: everything plays through Web Audio, which does not ask Android for audio focus, so Spotify or YouTube Music keep playing
// underneath (no pause, no ducking). A screen wake lock keeps it running; Android mutes web audio once the app is in the background.
import { dm } from "./dotfont.js";
import { haptic, detent } from "./haptic.js";
import { bad } from "./standards.js";

const KEY = "repmetro", AHEAD = 1.5, COUNT = 4;
const S = { v: 2, bpm: 60, ecc: 3, bot: 1, con: 1, top: 0, vol: 8, kind: "digital", mode: "sound", ticks: true };
try { const o = JSON.parse(localStorage.getItem(KEY) || "{}");
  if (o.v !== 2) for (const k of ["ecc", "bot", "con", "top"]) if (k in o) o[k] = Math.max(k === "ecc" || k === "con" ? 1 : 0, Math.round(o[k]));   // the old settings were in seconds: at 60 BPM a beat is a second
  Object.assign(S, o, { v: 2 }); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const STEPS = [["ecc", "Lower", 1, 12, 1], ["bot", "Pause", 0, 12, 1], ["con", "Lift", 1, 12, 1], ["top", "Pause", 0, 12, 1]], BPM = [30, 200];
const FREQ = { digital: { ecc: 880, con: 1480, tick: 1175 }, wood: { ecc: 620, con: 980, tick: 800 }, clave: { ecc: 1700, con: 2600, tick: 2100 } };
const NAMES = { ecc: "Lower", bot: "Hold", con: "Lift", top: "Hold", in: "Count-in" };
const keepOn = on => { const C = window.Capacitor; if (!C?.isNativePlatform?.()) return; try { const P = C.Plugins?.HealthConnect; (P?.keepScreenOn ? P.keepScreenOn({ on }) : C.nativePromise("HealthConnect", "keepScreenOn", { on })).catch(() => {}); } catch {} };   // same call path as hc.js
const beats = () => S.ecc + S.bot + S.con + S.top, secs = () => beats() * 60 / S.bpm;

export function initTempo(root) {
  let ctx = null, master = null, noise = null, timer = 0, raf = 0, queue = [], next = 0, pos = 0, rep = [], running = false, lock = null, clips = null, made = null, taps = [];
  const buffers = {};

  // ---------- audio: every source goes in "made" while a beat is being scheduled, so a beat still ahead can be taken back ----------
  function initAudio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
      const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = nb;
    }
    master.gain.value = S.vol / 10; if (ctx.state === "suspended") ctx.resume();
  }
  function osc(type, f, t, peak, decay, f2) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + decay * .6);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + .001); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + decay + .02); made?.push(o);
  }
  function burst(f, t, peak, dur) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; b.type = "bandpass"; b.frequency.value = f; b.Q.value = 1.2;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b); b.connect(g); g.connect(master); s.start(t); s.stop(t + dur + .02); made?.push(s);
  }
  function click(which, t) {
    const f = FREQ[S.kind][which], p = which === "tick" ? .38 : .95;
    if (S.kind === "digital") osc("sine", f, t, p, .05);
    else if (S.kind === "wood") { osc("sine", f, t, p, .1, f * .86); osc("triangle", f * 2.4, t, p * .35, .035); burst(f * 1.6, t, p * .3, .015); }
    else { osc("sine", f, t, p, .13); osc("sine", f * 2.7, t, p * .25, .04); burst(f, t, p * .15, .01); }
  }
  const onset = b => { const d = b.getChannelData(0); let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); const i = d.findIndex(x => Math.abs(x) > pk * .12); return Math.max(0, i / b.sampleRate - .004); };   // seconds of silence before the word
  function loadClips() {   // "down" and "up", decoded once
    if (!clips) clips = Promise.all(["down", "up"].map(w => fetch(`audio/rep-${w}.wav`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => (buffers[w] = { buf, on: onset(buf) })))).catch(() => {});
    return clips;
  }
  function say(w, t) { const c = buffers[w]; if (S.mode === "sound" || !c) return; const s = ctx.createBufferSource(); s.buffer = c.buf; s.connect(master); s.start(t, c.on); made?.push(s); }
  // ---------- the beat ----------
  const newRep = () => STEPS.flatMap(([k]) => Array.from({ length: S[k] }, (_, i) => ({ name: k, n: i + 1 })));
  function schedule(b, t) {
    made = [];
    if (b.name === "in") click("tick", t);
    else { const head = b.n === 1 && (b.name === "ecc" || b.name === "con"); if (S.mode !== "voice" && (head || S.ticks)) click(head ? b.name : "tick", t); if (head) say(b.name === "ecc" ? "down" : "up", t); }
    queue.push({ ...b, t, src: made }); made = null;
  }
  function pump() {
    if (!running) return;
    if (next < ctx.currentTime) next = ctx.currentTime + .05;   // the page was frozen for longer than the look-ahead: carry on, never a burst of late clicks
    while (next < ctx.currentTime + AHEAD) {
      if (pos < 0) schedule({ name: "in", n: COUNT + pos + 1, at: pos }, next);
      else { if (pos >= rep.length) { rep = newRep(); pos = 0; } schedule({ ...rep[pos], at: pos, len: rep.length, rep }, next); }   // new phase lengths start with the next rep
      pos++; next += 60 / S.bpm;
    }
  }
  function retime() {   // a new BPM counts from the last beat heard: take back what is still ahead and lay it out again
    if (!running) return; const now = ctx.currentTime, i = queue.findIndex(q => q.t > now + .02); if (i < 0) return;
    const last = queue[i - 1]; pos = queue[i].at; if (queue[i].rep) rep = queue[i].rep;
    queue.splice(i).forEach(q => q.src.forEach(o => { try { o.stop(); } catch {} }));
    next = Math.max(now + .03, (last ? last.t : now) + 60 / S.bpm); pump();
  }
  // ---------- screen ----------
  const $ = id => root.querySelector("#" + id);
  function frame() {   // only text, a class and one offset change while running, so the card never moves
    if (!running) return; const now = ctx.currentTime - (ctx.outputLatency || 0);   // what is being heard, not what is being sent
    while (queue.length > 1 && queue[1].t <= now) queue.shift();
    const q = queue[0];
    if (q && q.t <= now) {
      const card = root.firstElementChild, id = q.name + q.n;
      if (card.dataset.ph !== q.name) { card.dataset.ph = q.name; $("tpPh").textContent = NAMES[q.name]; }
      if (card.dataset.b !== id) { card.dataset.b = id; $("tpBig").innerHTML = dm(String(q.n)); }
      $("tpHead").style.left = (q.name === "in" ? 0 : Math.min(1, (q.at + Math.min(1, (now - q.t) * S.bpm / 60)) / q.len) * 100).toFixed(2) + "%";
    }
    raf = requestAnimationFrame(frame);
  }
  async function start() {
    initAudio(); if (S.mode !== "sound") await loadClips(); stop(true);
    running = true; rep = newRep(); pos = -COUNT; queue = []; next = ctx.currentTime + .15;
    draw(); pump(); timer = setInterval(pump, 100); raf = requestAnimationFrame(frame);
    keepOn(true);   // the Android app: keep the screen on natively
    try { lock = await navigator.wakeLock?.request("screen"); } catch {}
  }
  function stop(silent) {
    running = false; clearInterval(timer); cancelAnimationFrame(raf); queue.forEach(q => q.src.forEach(o => { try { o.stop(); } catch {} })); queue = [];
    try { lock?.release(); } catch {} lock = null; keepOn(false);
    if (!silent) draw();
  }
  const tempoStr = () => STEPS.map(([k]) => S[k]).join("·");
  // the scale: one rep, a mark on every beat, taller where a phase starts
  function scale() {
    const t = beats(); let x = 0, bands = "", ticks = ""; const heads = new Set([t]);
    for (const [k] of STEPS) { if (S[k] > 0) { bands += `<i class="b-${k}" style="left:${(x / t * 100).toFixed(2)}%;width:${(S[k] / t * 100).toFixed(2)}%"></i>`; heads.add(x); } x += S[k]; }
    const lab = t > 24 ? 4 : t > 12 ? 2 : 1;
    for (let v = 0; v <= t; v++) { const p = (v / t * 100).toFixed(2); ticks += `<i class="${heads.has(v) ? "mj" : "mn"}" style="left:${p}%"></i>` + (v < t && v % lab === 0 ? `<span style="left:${p}%">${v + 1}</span>` : ""); }
    return `<div class="tp-scale"><div class="tp-bands">${bands}</div><div class="tp-ticks">${ticks}</div><b id="tpHead"></b></div>`;
  }
  const seg = (attr, cur, opts) => `<div class="seg sm">${opts.map(([v, l]) => `<button type="button" data-${attr}="${v}" class="${String(cur) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const ctl = (k, val, name) => `<div class="ctl"><button type="button" data-k="${k}" data-d="-1" aria-label="${name} down">−</button><span class="n num">${val}</span><button type="button" data-k="${k}" data-d="1" aria-label="${name} up">+</button></div>`;
  // the card: readout, rep scale, Start and a settings button. Settings live in a bottom sheet, so the card never changes size.
  const sheet = document.createElement("div"); sheet.className = "sheet"; sheet.hidden = true;
  sheet.innerHTML = `<div class="sheet-bg" data-close></div><div class="sheet-card tp-sheet" role="dialog" aria-modal="true" aria-label="Tempo settings"><div class="sheet-grip" data-close></div><div class="tp-sb"></div></div>`;
  document.body.appendChild(sheet);
  const sb = sheet.querySelector(".tp-sb");
  const SLIDERS = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>`;
  const long = () => bad("repLength", secs());
  function draw() {
    root.innerHTML = `<div class="card tp${running ? " on" : ""}" data-ph="">
      <div class="tp-head"><span class="kick">Tempo <button class="i" type="button" data-i="tempo" aria-label="About the tempo">i</button></span>
        <span class="tp-read"><span id="tpPh">${running ? NAMES.in : tempoStr()}</span><span class="tp-big" id="tpBig">${dm(running ? "1" : String(S.bpm))}</span>${running ? "" : "<small>BPM</small>"}</span></div>
      ${scale()}
      <div class="tp-btns"><button type="button" class="btn tp-go" data-tp="go">${running ? "Stop" : "Start"}</button><button type="button" class="btn ghost tp-set" data-tp="set" aria-label="Tempo settings">${SLIDERS}</button></div></div>`;
    if (!sheet.hidden) drawSheet();
  }
  function drawSheet() {
    sb.innerHTML = `<h2>Tempo <span class="num tp-sum${long() ? " bad" : ""}">${secs().toFixed(1)} s a rep</span></h2>
      <div class="tp tp-in">
      <div class="tp-bpm"><button type="button" data-b="-5">−5</button><button type="button" data-b="-1" aria-label="Slower">−</button><b class="num">${S.bpm}<small>BPM</small></b><button type="button" data-b="1" aria-label="Faster">+</button><button type="button" data-b="5">+5</button></div>
      <button type="button" class="btn ghost tp-tap" data-tp="tap">Tap tempo</button>
      ${scale()}
      <div class="tp-steps">${STEPS.map(([k, name]) => `<div class="step s-${k}"><div class="lb">${name}</div>${ctl(k, S[k], name)}</div>`).join("")}</div>
      <div class="tp-opt"><span>Sound</span>${seg("kind", S.kind, [["digital", "Click"], ["wood", "Wood"], ["clave", "Clave"]])}</div>
      <div class="tp-opt"><span>Cues</span>${seg("mode", S.mode, [["sound", "Sound"], ["both", "+ Voice"], ["voice", "Voice"]])}</div>
      <div class="tp-opt"><span>Clicks</span>${seg("ticks", S.ticks, [[true, "Every beat"], [false, "Accents"]])}</div>
      <div class="tp-opt"><span>Volume</span>${ctl("vol", S.vol * 10 + "%", "Volume")}</div>
      <button type="button" class="btn tp-done" data-close>Done</button></div>`;
  }
  function setBpm(v) { const n = Math.max(BPM[0], Math.min(BPM[1], Math.round(v))); haptic(n !== Math.round(v) ? "limit" : n % 5 ? "minor" : "major"); if (n === S.bpm) return; S.bpm = n; save(); draw(); retime(); }
  function tap(now) {   // the average gap over the last taps; a pause of two seconds starts over
    if (taps.length && now - taps.at(-1) > 2000) taps = []; taps.push(now); if (taps.length > 8) taps.shift();
    if (taps.length > 2) setBpm(60000 * (taps.length - 1) / (now - taps[0])); else haptic("press");
  }
  const openSheet = () => { drawSheet(); sheet.hidden = false; document.body.style.overflow = "hidden"; };
  const closeSheet = () => { if (sheet.hidden) return false; sheet.hidden = true; document.body.style.overflow = ""; return true; };
  function onClick(e) {
    if (e.target.closest("[data-close]")) { closeSheet(); return; }
    const b = e.target.closest("button"); if (!b || b.classList.contains("i")) return;
    const tp = b.dataset.tp;
    if (tp === "go") { running ? stop() : start(); return; }
    if (tp === "set") { openSheet(); return; }
    if (tp === "tap") { tap(e.timeStamp); return; }
    if (b.dataset.b) { setBpm(S.bpm + +b.dataset.b); return; }
    if (b.dataset.k) {
      const k = b.dataset.k, d = +b.dataset.d, st = STEPS.find(x => x[0] === k), [min, max, step] = st ? st.slice(2) : [1, 10, 1];
      S[k] = Math.max(min, Math.min(max, S[k] + d * step)); save(); if (master) master.gain.value = S.vol / 10;
      draw();   // while running, the new tempo starts with the next rep; a new BPM starts at once (retime)
      haptic(k === "vol" ? "minor" : detent(S[k])); return;   // phase lengths are whole beats: major detents
    }
    if (b.dataset.kind) { S.kind = b.dataset.kind; save(); draw(); initAudio(); click("ecc", ctx.currentTime + .03); return; }
    if (b.dataset.mode) { S.mode = b.dataset.mode; save(); draw(); if (S.mode !== "sound") { initAudio(); loadClips(); } return; }
    if (b.dataset.ticks) { S.ticks = b.dataset.ticks === "true"; save(); draw(); return; }
  }
  root.addEventListener("click", onClick); sheet.addEventListener("click", onClick);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && running && !lock) navigator.wakeLock?.request("screen").then(l => (lock = l), () => {}); });
  draw();
  return { stop: () => running && stop(), back: closeSheet, get running() { return running; } };
}
