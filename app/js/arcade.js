// Pong, and the stage it shares with Lunar Lander (lander.js): small arcade games drawn on a canvas. The rules are plain step functions (tested without a screen); the
// stage below runs them, scales the picture, and stops everything as soon as the page is left or hidden, so nothing runs in the background.
import { haptic } from "./haptic.js";
import { esc } from "./util.js";
import { lander } from "./lander.js";
import { radioVoice } from "./landercrew.js";
const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- sound ----------
const fast = on => { const C = window.Capacitor; if (!C?.isNativePlatform?.()) return; try { C.nativePromise("HealthConnect", "fastScreen", { on }).catch(() => {}); } catch {} };   // the phone's highest refresh rate, only while a game is open
let AC = null; const ac = () => { AC = AC || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" }); if (AC.state !== "running") AC.resume(); return AC; };
const blip = (f, ms = 45, g = .07, type = "square") => { try { const a = ac(), o = a.createOscillator(), v = a.createGain(), t = a.currentTime; o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000); o.connect(v).connect(a.destination); o.start(t); o.stop(t + ms / 1000); } catch {} };

// Master alarm: 750 and 2,000 Hz in turn, the Command Module's tone as Apollo simulators give it. No source found gives the Lunar Module's own pitch. A real one runs until a crewman presses the light; ours stops by itself
let horn = null; const alarm = (on = true) => { try { if (!on) { horn?.stop(); horn = null; return; } if (horn) return; const a = ac(), o = a.createOscillator(), v = a.createGain(), t = a.currentTime + .02; for (let i = 0; i < 8; i++) o.frequency.setValueAtTime(i % 2 ? 2000 : 750, t + i * .4); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.07, t + .01); v.gain.setValueAtTime(.07, t + 3.18); v.gain.linearRampToValueAtTime(0, t + 3.2); o.connect(v).connect(a.destination); o.onended = () => { if (horn === o) horn = null; }; o.start(t); o.stop(t + 3.21); horn = o; } catch { horn = null; } };
let hum = null; const rumble = on => { try { if (on && !hum) { const a = ac(), b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 170; v.gain.value = .13; s.connect(f).connect(v).connect(a.destination); s.start(); hum = s; } else if (!on && hum) { hum.stop(); hum = null; } } catch { hum = null; } };   // the engine

// ---------- pong ----------
// The court is 100 across and L long, you at the bottom (turned on its side on a wide screen). First to 7. Winning makes the computer one level better.
export const PW = 17, PONG_TO = 7, FACE = 7.5;   // FACE: where the middle of the ball is when its edge touches a paddle
export const pongNew = (level = 1, L = 150) => ({ L, level, me: 50, ai: 50, x: 50, y: L / 2, vx: 0, vy: 0, n: 0, s: [0, 0], wait: .8, serve: 1, aim: 50, over: false, ev: "" });
export function pongStep(g, dt, target, rnd = Math.random) {
  g.ev = ""; if (g.over) return g; if (target != null) g.me = clamp(g.me + clamp(target - g.me, -420 * dt, 420 * dt), PW / 2, 100 - PW / 2);
  const v0 = Math.hypot(g.vx, g.vy), reach = 26 + g.level * 8, off = Math.max(3, 13 - g.level) * Math.max(1, v0 / 130); if (g.vy < 0) { if (g.y < g.L * .72) { const t = (g.y - FACE) / -g.vy; let x = g.x + g.vx * t; x = Math.abs(((x - 1.5) % 194 + 194) % 194); x = (x > 97 ? 194 - x : x) + 1.5; g.ai += clamp(x + g.miss * off - g.ai, -reach * dt, reach * dt); } } else g.ai += clamp(50 - g.ai, -reach * .4 * dt, reach * .4 * dt); g.ai = clamp(g.ai, PW / 2, 100 - PW / 2);
  if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) { g.vy = g.serve * (56 + g.level * 3); g.vx = (rnd() - .5) * 50; g.miss = (rnd() - .5) * 2; g.n = 0; } return g; }
  const ox = g.x, oy = g.y; g.x += g.vx * dt; g.y += g.vy * dt; if (g.x < 1.5 || g.x > 98.5) { g.x = g.x < 1.5 ? 3 - g.x : 197 - g.x; g.vx = -g.vx; g.ev = "wall"; }
  // The ball leaves as from a mirror, turned a little by where it hit: the middle of the paddle is a true mirror, the ends steer.
  const hit = (py, px, dir) => { if ((g.y - py) * dir < 0 || (oy - py) * dir > 0) return false; const k = (py - oy) / (g.y - oy || 1), x = ox + (g.x - ox) * k; if (Math.abs(x - px) > PW / 2 + 1.5) return false; g.n++; const v = Math.min(290, (56 + g.level * 3) * Math.pow(1.04, g.n)), a = clamp(Math.atan2(g.vx, Math.abs(g.vy)) + clamp((x - px) / (PW / 2 + 1.5), -1, 1) * .6, -.95, .95), left = (1 - k) * dt; g.vx = v * Math.sin(a); g.vy = -dir * v * Math.cos(a); g.x = x + g.vx * left; g.y = py + g.vy * left; g.miss = (rnd() - .5) * 2; g.ev = dir > 0 ? "me" : "ai"; return true; };
  if (g.vy > 0) hit(g.L - FACE, g.me, 1); else hit(FACE, g.ai, -1);
  if (g.y > g.L + 4 || g.y < -4) { const i = g.y < 0 ? 0 : 1; g.s[i]++; g.ev = i ? "lost" : "won"; g.serve = i ? 1 : -1; g.x = 50; g.y = g.L / 2; g.vx = g.vy = 0; g.wait = 1; if (g.s[i] >= PONG_TO) { g.over = true; g.ev = "end"; } }
  return g;
}
function pong(S) {
  let g, tgt = null, key = 0, last = jget("brain.pong") || { lv: 1 }; const wide = () => S.w > S.h * 1.1, start = () => { g = pongNew(last.lv, wide() ? 165 : clamp(100 * S.h / S.w, 120, 175)); tgt = null; S.say(""); };
  const box = () => { const L = g.L, k = wide() ? Math.min(S.w / (L + 3), S.h / 103) : Math.min(S.w / 103, S.h / (L + 3)); return { k, x: (S.w - (wide() ? L : 100) * k) / 2, y: (S.h - (wide() ? 100 : L) * k) / 2 }; };
  return {
    start, point(x, y, t) { if (t === "up") return; const b = box(); tgt = wide() ? (y - b.y) / b.k : (x - b.x) / b.k; }, keys: { ArrowUp: "l", ArrowDown: "r", ArrowLeft: "l", ArrowRight: "r", w: "l", s: "r", a: "l", d: "r" }, key(k, on) { key = on ? (k === "l" ? -1 : 1) : 0; },
    step(dt) { if (key) tgt = clamp((tgt ?? g.me) + key * 130 * dt, 0, 100); pongStep(g, dt, tgt); const e = g.ev; if (e === "me") { blip(300 + g.n * 6); haptic("minor"); } else if (e === "ai") blip(230); else if (e === "wall") blip(170, 30, .04); else if (e === "won") blip(520, 160); else if (e === "lost") blip(110, 220);
      if (e === "end") { const won = g.s[0] > g.s[1]; if (won) { last.lv = Math.min(12, g.level + 1); jset("brain.pong", last); } haptic(won ? "confirm" : "reject"); S.say(won ? `You win, ${g.s[0]} to ${g.s[1]}.` : `You lose, ${g.s[0]} to ${g.s[1]}.`, won && last.lv > g.level ? `Level ${last.lv}` : "Again"); } },
    draw(c) { const b = box(), R = (x, y, w, h, f) => { c.fillStyle = f; const [X, Y, A, B] = wide() ? [g.L - y - h, x, h, w] : [x, y, w, h]; c.fillRect(b.x + X * b.k, b.y + Y * b.k, A * b.k, B * b.k); };   // nothing is rounded to whole pixels: that made the ball stutter
      c.globalAlpha = .5; for (let i = 1; i < 100; i += 5) R(i, g.L / 2 - .4, 2.4, .8, S.dim); c.globalAlpha = 1; const row = (len, f) => { const n = Math.round((len - 2.4) / 5), p = (len - 2.4) / n; for (let i = 0; i <= n; i++) f(i * p); }; row(102, d => { R(d - 1, -1, 2.4, .8, S.dim); R(d - 1, g.L + .2, 2.4, .8, S.dim); }); row(g.L + 2, d => { R(-1, d - 1, .8, 2.4, S.dim); R(100.2, d - 1, .8, 2.4, S.dim); });
      c.fillStyle = S.dim; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 ${Math.round(17 * b.k)}px ${S.mono}`; const T = (n, y) => { const [X, Y] = wide() ? [g.L - y, 17] : [14, y]; c.fillText(n, b.x + X * b.k, b.y + Y * b.k); }; T(g.s[1], g.L / 2 - 18); T(g.s[0], g.L / 2 + 19);
      R(g.ai - PW / 2, 3.4, PW, 2.6, S.mid); R(g.me - PW / 2, g.L - 6, PW, 2.6, S.ink); if (g.wait <= 0 || g.wait * 6 % 2 < 1.3) R(g.x - 1.5, g.y - 1.5, 3, 3, S.ink); }, info: () => `Level ${g.level}`, get g() { return g; },
  };
}

// ---------- the stage ----------
const GAMES = { pong, lander: S => lander(S, { sound: rumble, blip, alarm, haptic, get: jget, set: jset, voice: radioVoice(ac, jget, jset) }) };
export function openArcade(root, name) {
  root.innerHTML = `<div class="ar ar-${name}"><div class="ar-top"></div><div class="ar-c"><canvas aria-label="${{ pong: "Pong", lander: "Lunar Lander" }[name]}"></canvas><div class="ar-say" aria-live="polite"></div></div><div class="ar-pads"></div></div>`;
  const el = root.firstElementChild, cv = el.querySelector("canvas"), c = cv.getContext("2d"), box = el.querySelector(".ar-c"), sayEl = el.querySelector(".ar-say"), top = el.querySelector(".ar-top"); let raf = 0, prev = 0, gone = false, idle = true, sig = "", hold = true;   // hold: Pong and the lander wait for the first touch or key
  const css = getComputedStyle(root), v = (n, d) => css.getPropertyValue(n).trim() || d, S = { w: 0, h: 0, ink: v("--tx", "#eef0f5"), tx2: v("--tx2", "#a3abb9"), mid: v("--tx2", "#a3abb9"), dim2: v("--tx3", "#6b7484"), dim: v("--line2", v("--line", "#2a2d36")), acc: v("--b-ac", "#8fa2dc"), bad: v("--bad", v("--worse", "#ff3b3b")), pan: v("--b-card", "transparent"), bg: v("--ar-bg", "#05060a"), mono: v("--mono", "monospace"), sans: v("--sans", "sans-serif"), fine: matchMedia("(pointer:fine)").matches,
    say(t, btn = "", sub = "", btn2 = "") { sayEl.innerHTML = t || btn ? `${t ? `<b>${esc(t)}</b>` : ""}${sub ? `<p>${esc(sub)}</p>` : ""}${btn ? `<div class="ar-go"><button type="button" class="btn go" data-ar="go">${esc(btn)}</button>${btn2 ? `<button type="button" class="btn go2" data-ar="alt">${esc(btn2)}</button>` : ""}</div>` : ""}` : ""; idle = !!btn; bars(); } };
  const size = () => { const w = box.clientWidth, h = box.clientHeight, d = Math.min(2.5, devicePixelRatio || 1); if (!w || !h) return false; if (S.w !== w || S.h !== h || cv.width !== Math.round(w * d)) { S.w = w; S.h = h; cv.width = Math.round(w * d); cv.height = Math.round(h * d); } c.setTransform(d, 0, 0, d, 0, 0); return true; };
  function bars() { if (!G) return; const h = `<span>${G.info()}</span>${(G.bar?.() || []).map(([k, t, on, can]) => `<button type="button" data-ar="${k}" aria-pressed="${on}"${can ? "" : " disabled"}>${esc(t)}</button>`).join("")}`; if (h !== sig) { sig = h; top.innerHTML = h; } }
  let G = null; const loop = t => { raf = 0; if (gone) return; const dt = Math.min(name === "lander" ? .12 : .05, (t - prev) / 1000 || 0); prev = t; if (size()) { const n = Math.max(1, Math.ceil(dt / .008)); if (!hold) for (let i = 0; i < n; i++) G.step(dt / n); c.clearRect(0, 0, S.w, S.h); G.draw(c); bars(); } if (!document.hidden) raf = requestAnimationFrame(loop); };
  size(); G = GAMES[name](S); G.start(); if (G.pads && !S.fine) el.querySelector(".ar-pads").innerHTML = G.pads.map(([k, t, a]) => `<button type="button" data-pad="${k}" aria-label="${a}">${t}</button>`).join("");
  const go = () => { if (idle) { hold = false; G.go ? G.go() : G.start(); } }, xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { e.preventDefault(); hold = false; G.point?.(...xy(e), "down", e.timeStamp); }; cv.onpointermove = e => { if (name === "pong") hold = false; G.point?.(...xy(e), "move", e.timeStamp); };
  el.addEventListener("click", e => { const b = e.target.closest("[data-ar]"); if (!b) return; e.stopPropagation(); const k = b.dataset.ar; if (k === "go") go(); else if (k === "alt") G.alt(); else { G.tap(k); bars(); b.blur(); } });
  const pads = el.querySelector(".ar-pads"), press = (e, on) => { const b = e.target.closest?.("[data-pad]"); if (!b) return; e.preventDefault(); if (on) { hold = false; b.setPointerCapture?.(e.pointerId); } b.classList.toggle("on", on); G.key(b.dataset.pad, on); }; pads.addEventListener("pointerdown", e => press(e, true)); for (const x of ["pointerup", "pointercancel", "lostpointercapture"]) pads.addEventListener(x, e => press(e, false)); pads.addEventListener("contextmenu", e => e.preventDefault());
  const vis = () => { if (document.hidden) { G.stop?.(); if (raf) cancelAnimationFrame(raf); raf = 0; AC?.suspend(); } else if (!raf && !gone) { prev = performance.now(); raf = requestAnimationFrame(loop); } }; document.addEventListener("visibilitychange", vis); prev = performance.now(); raf = requestAnimationFrame(loop); fast(true);
  return { G, S, release() { for (const k of new Set(Object.values(G.keys))) G.key(k, false, performance.now()); }, key(e, down) { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (down && idle && (k === "Enter" || k === " ")) { go(); return true; } if (!(k in G.keys)) return false; hold = false; if (down && e.repeat) return true; G.key(G.keys[k], down, e.timeStamp); return true; }, close() { gone = true; fast(false); if (raf) cancelAnimationFrame(raf); G.stop?.(); document.removeEventListener("visibilitychange", vis); AC?.suspend(); } };
}
