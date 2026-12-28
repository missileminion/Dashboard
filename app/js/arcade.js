// Pong and Lunar Lander: two small arcade games drawn on a canvas. The rules are plain step functions (tested without a screen); the
// stage below runs them, scales the picture, and stops everything as soon as the page is left or hidden, so nothing runs in the background.
import { haptic } from "./haptic.js";
import { esc } from "./util.js";
const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- sound ----------
let AC = null; const ac = () => { AC = AC || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" }); if (AC.state !== "running") AC.resume(); return AC; };
const blip = (f, ms = 45, g = .07, type = "square") => { try { const a = ac(), o = a.createOscillator(), v = a.createGain(), t = a.currentTime; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000); o.connect(v).connect(a.destination); o.start(t); o.stop(t + ms / 1000); } catch {} };

// ---------- pong ----------
// The court is 100 across and L long, you at the bottom (turned on its side on a wide screen). First to 7. Winning makes the computer one level better.
export const PW = 17, PONG_TO = 7;
export const pongNew = (level = 1, L = 150) => ({ L, level, me: 50, ai: 50, x: 50, y: L / 2, vx: 0, vy: 0, n: 0, s: [0, 0], wait: .8, serve: 1, aim: 50, over: false, ev: "" });
export function pongStep(g, dt, target, rnd = Math.random) {
  g.ev = ""; if (g.over) return g; if (target != null) g.me = clamp(g.me + clamp(target - g.me, -420 * dt, 420 * dt), PW / 2, 100 - PW / 2);
  const v0 = Math.hypot(g.vx, g.vy), reach = 26 + g.level * 8, off = Math.max(3, 13 - g.level) * Math.max(1, v0 / 130); if (g.vy < 0) { if (g.y < g.L * .72) { const t = (g.y - 6) / -g.vy; let x = g.x + g.vx * t; x = Math.abs(((x - 1.5) % 194 + 194) % 194); x = (x > 97 ? 194 - x : x) + 1.5; g.ai += clamp(x + g.miss * off - g.ai, -reach * dt, reach * dt); } } else g.ai += clamp(50 - g.ai, -reach * .4 * dt, reach * .4 * dt); g.ai = clamp(g.ai, PW / 2, 100 - PW / 2);
  if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) { g.vy = g.serve * (56 + g.level * 3); g.vx = (rnd() - .5) * 50; g.miss = (rnd() - .5) * 2; g.n = 0; } return g; }
  const ox = g.x, oy = g.y; g.x += g.vx * dt; g.y += g.vy * dt; if (g.x < 1.5 || g.x > 98.5) { g.x = g.x < 1.5 ? 3 - g.x : 197 - g.x; g.vx = -g.vx; g.ev = "wall"; }
  const hit = (py, px, dir) => { if ((g.y - py) * dir < 0 || (oy - py) * dir > 0) return false; const k = (py - oy) / (g.y - oy || 1), x = ox + (g.x - ox) * k; if (Math.abs(x - px) > PW / 2 + 1.5) return false; g.n++; const v = Math.min(290, (56 + g.level * 3) * Math.pow(1.04, g.n)), a = clamp((x - px) / (PW / 2 + 1.5), -1, 1) * .95; g.vx = v * Math.sin(a); g.vy = -dir * v * Math.cos(a); g.y = py; g.miss = (rnd() - .5) * 2; g.ev = dir > 0 ? "me" : "ai"; return true; };
  if (g.vy > 0) hit(g.L - 6, g.me, 1); else hit(6, g.ai, -1);
  if (g.y > g.L + 4 || g.y < -4) { const i = g.y < 0 ? 0 : 1; g.s[i]++; g.ev = i ? "lost" : "won"; g.serve = i ? 1 : -1; g.x = 50; g.y = g.L / 2; g.vx = g.vy = 0; g.wait = 1; if (g.s[i] >= PONG_TO) { g.over = true; g.ev = "end"; } }
  return g;
}
function pong(S) {
  let g, tgt = null, key = 0, last = jget("brain.pong") || { lv: 1 }; const wide = () => S.w > S.h * 1.1, start = () => { g = pongNew(last.lv, wide() ? 165 : clamp(100 * S.h / S.w, 120, 175)); tgt = null; S.say(""); };
  const box = () => { const L = g.L, k = wide() ? Math.min(S.w / L, S.h / 100) : Math.min(S.w / 100, S.h / L); return { k, x: (S.w - (wide() ? L : 100) * k) / 2, y: (S.h - (wide() ? 100 : L) * k) / 2 }; };
  return {
    start, point(x, y, t) { if (t === "up") return; const b = box(); tgt = wide() ? (y - b.y) / b.k : (x - b.x) / b.k; }, keys: { ArrowUp: "l", ArrowDown: "r", ArrowLeft: "l", ArrowRight: "r", w: "l", s: "r", a: "l", d: "r" }, key(k, on) { key = on ? (k === "l" ? -1 : 1) : 0; },
    step(dt) { if (key) tgt = clamp((tgt ?? g.me) + key * 130 * dt, 0, 100); pongStep(g, dt, tgt); const e = g.ev; if (e === "me") { blip(300 + g.n * 6); haptic("minor"); } else if (e === "ai") blip(230); else if (e === "wall") blip(170, 30, .04); else if (e === "won") blip(520, 160); else if (e === "lost") blip(110, 220);
      if (e === "end") { const won = g.s[0] > g.s[1]; if (won) { last.lv = Math.min(12, g.level + 1); jset("brain.pong", last); } haptic(won ? "confirm" : "reject"); S.say(won ? `You win, ${g.s[0]} to ${g.s[1]}.` : `You lose, ${g.s[0]} to ${g.s[1]}.`, won && last.lv > g.level ? `Level ${last.lv}` : "Again"); } },
    draw(c) { const b = box(), q = Math.max(1, Math.round(b.k)), R = (x, y, w, h, f) => { c.fillStyle = f; const [X, Y, A, B] = wide() ? [g.L - y - h, x, h, w] : [x, y, w, h]; c.fillRect(Math.round(b.x + X * b.k), Math.round(b.y + Y * b.k), Math.max(q, Math.round(A * b.k)), Math.max(q, Math.round(B * b.k))); };
      c.globalAlpha = .5; for (let i = 1; i < 100; i += 5) R(i, g.L / 2 - .4, 2.4, .8, S.dim); c.globalAlpha = 1; c.fillStyle = S.dim; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 ${Math.round(17 * b.k)}px ${S.mono}`; const T = (n, y) => { const [X, Y] = wide() ? [g.L - y, 17] : [14, y]; c.fillText(n, b.x + X * b.k, b.y + Y * b.k); }; T(g.s[1], g.L / 2 - 18); T(g.s[0], g.L / 2 + 19);
      R(g.ai - PW / 2, 3.4, PW, 2.6, S.mid); R(g.me - PW / 2, g.L - 6, PW, 2.6, S.ink); if (g.wait <= 0 || g.wait * 6 % 2 < 1.3) R(g.x - 1.5, g.y - 1.5, 3, 3, S.ink); }, info: () => `Level ${g.level}`, get g() { return g; },
  };
}

// ---------- lunar lander ----------
// Real Moon gravity. The world is 100 high; each landing gives a rougher ground, a smaller pad and less fuel.
export const SAFE = { vx: 1.4, vy: 2.6, a: .16 }, MOON = 1.62;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function landerNew(level = 1, W = 160) {
  const r = seeded(level * 7919 + 13); for (let i = 0; i < 5; i++) r(); const n = Math.max(10, Math.round(W / 8)), pw = Math.max(1, Math.round((level < 4 ? 14 : level < 9 ? 11 : 8) / (W / n))), at = 1 + Math.floor(r() * (n - pw - 2)), rough = Math.min(34, 10 + level * 2.4), h = []; let y = 14; for (let i = 0; i <= n; i++) { y = clamp(y + (r() - .5) * rough, 5, 24 + Math.min(22, level * 2)); h.push(y); } for (let i = at; i <= at + pw; i++) h[i] = h[at];
  const side = (at + pw / 2) / n > .5 ? .14 : .86; return { W, level, h, n, pad: [at * W / n, (at + pw) * W / n, h[at]], x: W * side, y: 88, vx: (side < .5 ? 1 : -1) * (3 + Math.min(5, level * .5)), vy: 0, a: 0, fuel: Math.round((52 + W * .25) * Math.max(.72, 1.06 - level * .02)), max: Math.round((52 + W * .25) * Math.max(.72, 1.06 - level * .02)), burn: false, over: null, t: 0 };
}
export const groundAt = (g, x) => { const k = clamp(x / g.W * g.n, 0, g.n - 1e-6), i = Math.floor(k); return g.h[i] + (g.h[i + 1] - g.h[i]) * (k - i); };
export function landerStep(g, dt, turn, thrust) {
  if (g.over) return g; g.t += dt; g.a = clamp(g.a + turn * 1.9 * dt, -1.5, 1.5); if (!turn) g.a *= Math.pow(.55, dt); g.burn = thrust && g.fuel > 0; if (g.burn) { g.fuel = Math.max(0, g.fuel - 3.6 * dt); g.vx += Math.sin(g.a) * 4.6 * dt; g.vy += Math.cos(g.a) * 4.6 * dt; } g.vy -= MOON * dt; g.x += g.vx * dt; g.y += g.vy * dt; if (g.x < 1) { g.x = 1; g.vx = Math.abs(g.vx) * .4; } if (g.x > g.W - 1) { g.x = g.W - 1; g.vx = -Math.abs(g.vx) * .4; } if (g.y > 99) { g.y = 99; g.vy = Math.min(0, g.vy); }
  const foot = [-2.1, 2.1].map(d => [g.x + d * Math.cos(g.a), g.y - 2 - Math.abs(d) * 0 + d * -Math.sin(g.a)]); if (foot.some(([x, y]) => y <= groundAt(g, x))) { const on = foot.every(([x]) => x >= g.pad[0] - .3 && x <= g.pad[1] + .3), soft = Math.abs(g.vx) <= SAFE.vx && -g.vy <= SAFE.vy, up = Math.abs(g.a) <= SAFE.a; g.over = on && soft && up ? "ok" : !on ? "off" : !up ? "tilt" : "hard"; g.burn = false; } return g;
}
function lander(S) {
  let g, L = false, R = false, U = false, hum = null, bits = [], lv = jget("brain.lander") || 1; const start = () => { g = landerNew(lv, clamp(Math.round(100 * S.w / S.h), 62, 190)); L = R = U = false; bits = []; S.say(""); };
  const noiseOn = on => { try { if (on && !hum) { const a = ac(), b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 240; v.gain.value = .12; s.connect(f).connect(v).connect(a.destination); s.start(); hum = s; } else if (!on && hum) { hum.stop(); hum = null; } } catch { hum = null; } };
  const WHY = { off: "You missed the pad.", hard: "Too fast.", tilt: "Too tilted." };
  return {
    start, stop() { noiseOn(false); }, keys: { ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", a: "l", d: "r", w: "u", " ": "u" }, key(k, on) { if (k === "l") L = on; else if (k === "r") R = on; else U = on; }, pads: [["l", "‹", "Turn left"], ["u", "Thrust", "Thrust"], ["r", "›", "Turn right"]],
    step(dt) { if (g.over) { for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= MOON * dt; } return; } landerStep(g, dt, (R ? 1 : 0) - (L ? 1 : 0), U); noiseOn(g.burn); if (g.over) { noiseOn(false); const ok = g.over === "ok"; if (ok) { lv = g.level + 1; jset("brain.lander", lv); blip(520, 120); setTimeout(() => blip(780, 180), 130); } else { blip(70, 400, .16, "sawtooth"); bits = [...Array(9)].map((_, i) => ({ x: g.x, y: g.y, vx: (i - 4) * 1.7, vy: 3 + (i * 7 % 5), r: i })); } haptic(ok ? "confirm" : "reject"); S.say(ok ? "Landed." : WHY[g.over], ok ? "Next landing" : "Try again", ok ? `${g.fuel.toFixed(1)} of ${g.max.toFixed(1)} fuel left.` : ""); } },
    draw(c) { const k = Math.min(S.w / g.W, S.h / 100), X = x => (S.w - g.W * k) / 2 + x * k, Y = y => S.h - y * k; c.lineJoin = c.lineCap = "round"; c.strokeStyle = S.ink; c.lineWidth = 1.6; const r = seeded(99); c.fillStyle = S.dim; for (let i = 0; i < 46; i++) { const x = r() * S.w, y = r() * S.h * .7; c.fillRect(Math.round(x), Math.round(y), 1.5, 1.5); }
      c.beginPath(); c.moveTo(-9, Y(g.h[0])); g.h.forEach((h, i) => c.lineTo(X(i * g.W / g.n), Y(h))); c.lineTo(S.w + 9, Y(g.h.at(-1))); c.lineTo(S.w + 9, S.h + 9); c.lineTo(-9, S.h + 9); c.closePath(); c.fillStyle = S.bg; c.fill(); c.stroke(); c.lineWidth = 5; c.strokeStyle = S.acc; c.beginPath(); c.moveTo(X(g.pad[0]), Y(g.pad[2])); c.lineTo(X(g.pad[1]), Y(g.pad[2])); c.stroke(); c.strokeStyle = S.ink; c.lineWidth = 1.8;
      if (!g.over || g.over === "ok") { c.save(); c.translate(X(g.x), Y(g.y)); c.rotate(g.a); const u = Math.max(k, 3.4) , P = (...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x * u, -y * u) : c.moveTo(x * u, -y * u))); c.stroke(); }; c.translate(0, (2 * k - 2 * u)); c.fillStyle = S.bg; c.beginPath(); [[-1.3, .2], [-1.3, 1.5], [-.6, 2.2], [.6, 2.2], [1.3, 1.5], [1.3, .2]].forEach(([x, y], i) => (i ? c.lineTo(x * u, -y * u) : c.moveTo(x * u, -y * u))); c.closePath(); c.fill(); c.stroke(); P([-1.6, .2], [1.6, .2], [1.2, -.7], [-1.2, -.7], [-1.6, .2]); P([-1.3, -.2], [-2.1, -2], [-2.6, -2]); P([1.3, -.2], [2.1, -2], [2.6, -2]); P([-.5, -.7], [-.8, -1.3], [.8, -1.3], [.5, -.7]); if (g.burn) { c.strokeStyle = S.acc; const f = 2.4 + (g.t * 23 % 1) * 1.8; P([-.6, -1.4], [0, -1.4 - f], [.6, -1.4]); } c.restore(); }
      else for (const b of bits) { c.save(); c.translate(X(b.x), Y(b.y)); c.rotate(b.r + b.vx); c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.stroke(); c.restore(); }
      const T = (n, v, bad, i) => { c.font = `500 14px ${S.mono}`; c.textBaseline = "top"; c.textAlign = "left"; const x = g.pad[0] < g.W / 2 ? 16 : S.w - 148, y = 14 + i * 21; c.fillStyle = S.tx2; c.fillText(n, x, y); c.fillStyle = bad ? S.bad : S.ink; c.textAlign = "right"; c.fillText(v, x + 132, y); }; T("Down", (-g.vy).toFixed(1), -g.vy > SAFE.vy && g.y - groundAt(g, g.x) < 30, 0); T("Sideways", Math.abs(g.vx).toFixed(1), Math.abs(g.vx) > SAFE.vx && g.y - groundAt(g, g.x) < 30, 1); T("Fuel", g.fuel.toFixed(1), g.fuel < g.max * .15, 2); },
    info: () => `Landing ${g.level}`, get g() { return g; },
  };
}

// ---------- the stage ----------
const GAMES = { pong, lander };
export function openArcade(root, name) {
  root.innerHTML = `<div class="ar ar-${name}"><div class="ar-top"></div><div class="ar-c"><canvas aria-label="${{ pong: "Pong", lander: "Lunar Lander" }[name]}"></canvas><div class="ar-say" aria-live="polite"></div></div><div class="ar-pads"></div></div>`;
  const el = root.firstElementChild, cv = el.querySelector("canvas"), c = cv.getContext("2d"), box = el.querySelector(".ar-c"), sayEl = el.querySelector(".ar-say"), top = el.querySelector(".ar-top"); let raf = 0, prev = 0, gone = false, idle = true, sig = "", hold = true;   // hold: Pong and the lander wait for the first touch or key
  const css = getComputedStyle(root), v = (n, d) => css.getPropertyValue(n).trim() || d, S = { w: 0, h: 0, ink: v("--tx", "#eef0f5"), tx2: v("--tx2", "#a3abb9"), mid: v("--tx2", "#a3abb9"), dim2: v("--tx3", "#6b7484"), dim: v("--line2", v("--line", "#2a2d36")), acc: v("--b-ac", "#8fa2dc"), bad: v("--bad", v("--worse", "#ff3b3b")), pan: v("--b-card", "transparent"), bg: v("--ar-bg", "#05060a"), mono: v("--mono", "monospace"), sans: v("--sans", "sans-serif"), fine: matchMedia("(pointer:fine)").matches,
    say(t, btn = "", sub = "") { sayEl.innerHTML = t || btn ? `${t ? `<b>${esc(t)}</b>` : ""}${sub ? `<p>${esc(sub)}</p>` : ""}${btn ? `<button type="button" class="btn go" data-ar="go">${esc(btn)}</button>` : ""}` : ""; idle = !!btn; bars(); } };
  const size = () => { const w = box.clientWidth, h = box.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (!w || !h) return false; if (S.w !== w || S.h !== h || cv.width !== Math.round(w * d)) { S.w = w; S.h = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); } c.setTransform(d, 0, 0, d, 0, 0); return true; };
  function bars() { if (!G) return; const h = `<span>${G.info()}</span>`; if (h !== sig) { sig = h; top.innerHTML = h; } }
  let G = null; const loop = t => { raf = 0; if (gone) return; const dt = Math.min(.05, (t - prev) / 1000 || 0); prev = t; if (size()) { const n = Math.max(1, Math.ceil(dt / .008)); if (!hold) for (let i = 0; i < n; i++) G.step(dt / n); c.clearRect(0, 0, S.w, S.h); G.draw(c); bars(); } if (!document.hidden) raf = requestAnimationFrame(loop); };
  size(); G = GAMES[name](S); G.start(); if (G.pads && !S.fine) el.querySelector(".ar-pads").innerHTML = G.pads.map(([k, t, a]) => `<button type="button" data-pad="${k}" aria-label="${a}">${t}</button>`).join("");
  const go = () => { if (idle) { G.start(); } }, xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { e.preventDefault(); hold = false; G.point?.(...xy(e), "down", e.timeStamp); }; cv.onpointermove = e => { if (name === "pong") hold = false; G.point?.(...xy(e), "move", e.timeStamp); };
  el.addEventListener("click", e => { if (!e.target.closest("[data-ar]")) return; e.stopPropagation(); go(); });
  const pads = el.querySelector(".ar-pads"), press = (e, on) => { const b = e.target.closest?.("[data-pad]"); if (!b) return; e.preventDefault(); if (on) { hold = false; b.setPointerCapture?.(e.pointerId); } b.classList.toggle("on", on); G.key(b.dataset.pad, on); }; pads.addEventListener("pointerdown", e => press(e, true)); for (const x of ["pointerup", "pointercancel", "lostpointercapture"]) pads.addEventListener(x, e => press(e, false)); pads.addEventListener("contextmenu", e => e.preventDefault());
  const vis = () => { if (document.hidden) { G.stop?.(); if (raf) cancelAnimationFrame(raf); raf = 0; AC?.suspend(); } else if (!raf && !gone) { prev = performance.now(); raf = requestAnimationFrame(loop); } }; document.addEventListener("visibilitychange", vis); prev = performance.now(); raf = requestAnimationFrame(loop);
  return { G, S, release() { for (const k of new Set(Object.values(G.keys))) G.key(k, false, performance.now()); }, key(e, down) { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (down && idle && (k === "Enter" || k === " ")) { go(); return true; } if (!(k in G.keys)) return false; hold = false; if (down && e.repeat) return true; G.key(G.keys[k], down, e.timeStamp); return true; }, close() { gone = true; if (raf) cancelAnimationFrame(raf); G.stop?.(); document.removeEventListener("visibilitychange", vis); AC?.suspend(); } };
}
