// Lunar Lander from orbit. The flight and the onboard computer, with no screen in it.
// One set of equations from orbit to touchdown: x is the distance along the ground to the planned spot (0), y the height of the feet, over a round Moon.
// Metres, seconds, newtons, kilograms. The ship is the real Lunar Module's size: 45 kN engine that runs at 10 to 100 percent, 8,200 kg of propellant.
// Legs and limits: NASA TN D-6850 (1972), as before. Our own estimates: the resistance to turning, the height of the mass, the springiness.
import { land } from "./landerground.js";
const LB = 4.448, IN = .0254;
export const MOON = 1.62, RM = 1737400, GM = 4.9028e12, FMAX = 45040, FLOW = FMAX / (311 * 9.81), DRY = 6900, TANK = 8200;
const M0 = 7257, I0 = 17000;
export const CG = 3.4, TURN = 4 * 100 * LB * 5.5 * .3048 / I0, PROBE = 5.6 * .3048, BELL = 19 * IN, LEGS = [-3.93, -1.59, 1.59, 3.93], STROKE = 32 * IN;
export const LIMIT = { vy: 10 * .3048, a: 6 * Math.PI / 180, lean: 12 * Math.PI / 180, vx: vy => (vy <= 7 * .3048 ? 4 : Math.max(0, 40 - 4 * vy / .3048) / 3) * .3048 };
const F1 = 4500 * LB, F2 = 9500 * LB, BREAK = 1.35 * F2, K = 8e5, KS = 4e5, MU = .4, crush = s => (s < 10 * IN ? F1 : F2), side = q => q > 0 ? (q < 4 * IN ? 500 : 5000) * LB : 4500 * LB;
const cl = (x, a, b) => Math.max(a, Math.min(b, x)), clamp = cl, seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const gravity = y => GM / (RM + y) ** 2;
export const at = (g, d, u) => { const c = Math.cos(g.a), s = Math.sin(g.a), v = u - CG; return [g.x + d * c + v * s, g.y + CG - d * s + v * c]; };
export const groundAt = (g, x) => land(g.land, x);

// ---------- the onboard computer ----------
// Three legs, like the real one: braking to 2,200 m up and 7.5 km out, the approach to 150 m, then the landing.
export const GATE = [null, { x: -7500, h: 2200, vx: 150, vy: -44 }, { x: -400, h: 150, vx: 16, vy: -5 }], NAMES = ["Orbit", "Braking", "Approach", "Landing"];
// the angle and thrust that bring the ship from where it is now to the end of this leg, at the right speed. Worked out afresh all the time, so it always leads back.
export function guide(g) {
  const h = g.y - g.y0, up = gravity(g.y) - g.vx * g.vx / (RM + g.y); let ax, ay, t = 0, hand = null;
  if (g.leg < 3) { const T = GATE[g.leg || 1]; t = Math.max(5, 2 * (T.x - g.x) / Math.max(5, g.vx + T.vx)); ax = (T.vx - g.vx) / t; ay = 6 * (T.h - h) / (t * t) - 2 * (T.vy + 2 * g.vy) / t; }
  else {
    const d = -g.x, s = Math.sign(d), D = Math.abs(d), want = s * Math.min(D * .11, Math.sqrt(.9 * D) , 25), close = D < 3 || D < h * .25 + 1.5;
    ax = clamp((want - g.vx) * .22 - (D > 74 ? s * .45 : g.vx * .11), -1, 1); if (h < 3) ax = clamp(ax, -.12, .12);
    const sink = close ? -clamp(.75 + h * .045, .75, 6) : -clamp((h - 20) * .042, -1, 5.5); ay = clamp((sink - g.vy) * .4, -.8, 2.2); hand = { vx: want, vy: sink };
  }
  const fy = Math.max(.25, ay + up), f = g.m * Math.hypot(ax, fy) / FMAX; return { a: g.contact ? 0 : Math.atan2(ax, fy), thr: g.contact ? 0 : clamp(f, .1, 1), need: f, t, hand };
}
// what the screens show: the same, eased over half a second so the numbers can be read and followed
const show = (g, dt) => { if (!g.leg && g.sure) { g.cmd = { a: g.sure.a0, thr: toLight(g) > 0 ? 0 : .93, need: 0, t: 0 }; return; } const c = guide(g), k = 1 - Math.exp(-dt / .5); if (g.cmd && g.leg === 1 && c.t < 26) { g.cmd.t = c.t; return; } g.cmd = g.cmd ? { a: g.cmd.a + (c.a - g.cmd.a) * k, thr: g.contact ? 0 : g.cmd.thr + (c.thr - g.cmd.thr) * k, need: g.cmd.need + (c.need - g.cmd.need) * k, t: c.t, hand: c.hand } : c; };
const next = g => { if (g.leg === 1 && (2 * (GATE[1].x - g.x) / Math.max(5, g.vx + 150) < 9 || g.y - g.y0 < GATE[2].h)) g.leg = 2; if (g.leg === 2 && (2 * (GATE[2].x - g.x) / Math.max(5, g.vx + 16) < 7 || g.y - g.y0 < 60)) g.leg = 3; };

export function landerNew(n = 1, { short = false, plan = true } = {}) {
  const r = seeded(n * 7919 + 13); for (let i = 0; i < 6; i++) r(); const hard = Math.min(1, (n - 1) / 14);
  const g = { n, hard, land: { o: [...Array(4)].map(() => [r(), r()]), a: [1 + .8 * hard, 8, 75, 560], f: .1 + .2 * hard }, x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, rcs: 0, eng: 0, thr: 0, over: null, t: 0, leg: 0, still: 0, contact: false, bell: 0, warp: 1, legs: LEGS.map(() => ({ s: 0, q: 0, X: null, F: 0, out: null })) };
  const y0 = g.y0 = groundAt(g, 0);
  // the descent orbit: 110 km at its highest, 15 km where the engine is lit
  const lo = RM + 15000 + y0, hi = RM + 110000, A = (lo + hi) / 2, e = (hi - lo) / (hi + lo); g.orbit = { lo, e, p: lo * (1 + e) }; const vp = Math.sqrt(GM * (2 / lo - 1 / A)); g.m = DRY + TANK; g.fuel = g.max = TANK;
  g.lit = -7500 - (vp + 150) / 2 * ((vp - 150) / (.93 * FMAX / g.m * 1.0));   // where to light it, so that braking starts at 93 percent
  const th = short ? 0 : -100 * vp / RM, rr = g.orbit.p / (1 + e * Math.cos(th)), L = Math.sqrt(GM * g.orbit.p); g.x = g.lit + th * RM; g.y = rr - RM; g.vx = L / rr; g.vy = GM / L * e * Math.sin(th);
  if (plan) { const c = landerNew(n, { plan: false }); c.x = g.lit; c.y = lo - RM; c.vx = vp; c.vy = 0; c.leg = 1; c.a = c.a0 = guide(c).a; c.log = []; autopilot(c); g.plan = c.log; g.sure = c; g.fuel = g.max = Math.min(TANK, Math.round((TANK - c.fuel) * (1.09 - .04 * hard))); g.m = DRY + g.fuel; if (short) { const q = c.log.find(p => p.x > -9500); Object.assign(g, { x: q.x, y: q.y, vx: q.vx, vy: q.vy, a: q.a, thr: q.thr, eng: q.thr, m: q.m, fuel: q.m - DRY - (TANK - g.max), leg: 1, short: true }); g.m = DRY + g.fuel; g.cmd = guide(g); } else g.a = g.sure.a0; }
  return g;
}
// what the plan says the ship should be doing at this distance from the spot
export function planAt(g, x) { const P = g.plan; if (x <= P[0].x) return null; let a = 0, b = P.length - 1; if (x >= P[b].x) return P[b]; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].x <= x) a = m; else b = m; } const u = (x - P[a].x) / Math.max(1e-9, P[b].x - P[a].x), mix = k => P[a][k] + (P[b][k] - P[a][k]) * u; return { y: mix("y"), vx: mix("vx"), vy: mix("vy") }; }
export const toLight = g => (g.lit - g.x) * (RM + g.y) / RM / g.vx;   // seconds until the engine should be lit

// How fast the planner's own trial flight runs. The player's flight runs in real time.
export function pace(g) {
  const h = Math.max(0, g.y - groundAt(g, g.x)), hit = g.vy < -1 ? h / -g.vy : 1e9; let w;
  if (g.leg === 0) { const s = toLight(g); w = s > 0 ? clamp(s / 3, 1, 40) : clamp(-s / 6, 1, 6); } else if (g.leg === 1) w = clamp(guide(g).t / 4, 2.2, 10); else w = clamp((h - 150) / 400, 1, 2.2);
  if (g.leg && g.eng < .05 && !g.fuel) w = 4; return Math.max(1, Math.min(w, hit / 5, h > 150 ? 40 : 1));
}
const HULL = [[-2.3, 1.36], [2.3, 1.36], [-2.6, 5], [2.6, 5], [-1.6, 6.9], [1.6, 6.9]];
// turn: -1, 0, 1. thr: the throttle, 0 or .1 to 1. warp: how fast time runs; turning always runs at the pilot's own time.
export function landerStep(g, dt, turn, thr, warp = 1) {
  if (g.over) return g; const s = dt * warp; g.t += s; g.rcs = Math.sign(turn); g.thr = g.fuel > 0 ? thr : 0; g.eng += (g.thr - g.eng) * (1 - Math.exp(-dt / .12)); if (g.eng < .004) g.eng = 0;
  if (!g.leg && g.eng > .05) { g.leg = 1; g.cmd = null; } next(g); show(g, dt); if ((!g.leg && toLight(g) < -75) || g.y > 130000) { g.over = "past"; return g; } g.fuel = Math.max(0, g.fuel - FLOW * g.eng * s); g.m = DRY + g.fuel; const I = I0 * g.m / M0, push = FMAX * g.eng / g.m, h = g.y - groundAt(g, g.x);
  const free = () => [Math.sin(g.a) * push - g.vx * g.vy / (RM + g.y), Math.cos(g.a) * push - gravity(g.y) + g.vx * g.vx / (RM + g.y)];
  if (h > 25 && (h > 200 || Math.abs(g.a) < 1.2)) {   // nothing to touch: one careful step
    g.w += g.rcs * TURN * I0 / I * dt; g.a += g.w * dt; const [x1, y1] = free(), o = { x: g.x, y: g.y, vx: g.vx, vy: g.vy }; g.x += o.vx * s / 2 * RM / (RM + o.y); g.y += o.vy * s / 2; g.vx += x1 * s / 2; g.vy += y1 * s / 2; const [x2, y2] = free(); g.x = o.x + g.vx * s * RM / (RM + g.y); g.y = o.y + g.vy * s; g.vx = o.vx + x2 * s; g.vy = o.vy + y2 * s;
    if (g.y < groundAt(g, g.x)) { g.y = groundAt(g, g.x); return down(g); } return g;
  }
  const M = Math.max(6, Math.ceil(s / .0028)), e = s / M; for (let k = 0; k < M; k++) {
    const [px, py] = free(); let fx = px * g.m, fy = py * g.m, T = g.rcs * TURN * I0; g.touch = 0;
    for (let i = 0; i < 4; i++) {
      const l = g.legs[i]; l.F = 0; if (l.out) continue; const [x, y] = at(g, LEGS[i], 0), gy = groundAt(g, x), m = (groundAt(g, x + .3) - groundAt(g, x - .3)) / .6, ny = 1 / Math.hypot(1, m), nx = -m * ny, p = (gy - y) * ny; if (p <= l.s) { l.X = null; continue; }
      const rx = x - g.x, ry = y - (g.y + CG), vx = g.vx + g.w * ry, vy = g.vy - g.w * rx, vn = vx * nx + vy * ny; let F = K * (p - l.s) - 1.5e4 * vn, top = crush(l.s);
      if (F > top && l.s < STROKE) { l.s = Math.min(STROKE, Math.max(l.s, p - top / K)); F = top; } F = Math.max(0, F); if (F > BREAK) { l.out = "main"; continue; }
      if (l.X === null) l.X = x + l.q; let u = (l.X - x - l.q) / ny, S = KS * u - 8e3 * (vx * ny - vy * nx), lim = (MU + (1 - MU) * clamp((Math.abs(vx * ny - vy * nx) - 1.22) / 1.8, 0, 1)) * F; if (Math.abs(S) > lim) { S = Math.sign(S) * lim; l.X = x + l.q + S / KS * ny; }
      const o = Math.sign(LEGS[i]), give = side(l.q * o || S * o); if (Math.abs(S) > give) { l.q += (S - Math.sign(S) * give) / KS * ny; S = Math.sign(S) * give; } if (l.q * o > 16 * IN || l.q * o < -12 * IN) { l.out = "side"; continue; }
      l.F = F; g.touch++; const Fx = F * nx + S * ny, Fy = F * ny - S * nx; fx += Fx; fy += Fy; T += Fx * ry - Fy * rx;
    }
    g.vx += fx / g.m * e; g.vy += fy / g.m * e; g.w += T / I * e; g.x += g.vx * e; g.y += g.vy * e; g.a += g.w * e;
    const [bx, by] = at(g, 0, BELL); g.bell = Math.max(g.bell, groundAt(g, bx) - by);
    if (!g.contact && LEGS.some(d => { const [x, y] = at(g, d, -PROBE); return y <= groundAt(g, x); })) g.contact = true;
    if (g.touch && !g.hit) g.hit = { vx: Math.abs(g.vx), vy: -g.vy, a: g.a, w: g.w };
    if (HULL.some(([d, u]) => { const [x, y] = at(g, d, u); return y <= groundAt(g, x); })) return down(g);
  }
  g.still = g.touch > 1 && g.eng < .02 && Math.hypot(g.vx, g.vy) < .08 && Math.abs(g.w) < .02 ? g.still + dt : 0;
  if (g.still > .7) { const b = g.legs.find(l => l.out); g.used = Math.max(...g.legs.map(l => l.s)); g.off = Math.abs(g.x); g.over = b ? b.out : Math.abs(g.a) > LIMIT.lean ? "lean" : "ok"; if (g.over === "ok") g.score = score(g.off); }
  return g;
}
const down = g => { g.hit = g.hit || { vx: Math.abs(g.vx), vy: -g.vy, a: g.a, w: g.w }; g.crash = Math.hypot(g.vx, g.vy); const b = g.legs.find(l => l.out); g.off = Math.abs(g.x); g.over = b ? b.out : "tip"; return g; };
export const score = m => Math.round(100 / (1 + Math.max(0, m - 1) / 15));   // 100 within a metre, 50 at 16 m

// a pilot who follows the numbers. slow: seconds between looks; off: how badly they are read (degrees, percent)
export function follow(g, { off = 0, rnd = Math.random } = {}) { const c = g.cmd || guide(g), j = () => off * (rnd() * 2 - 1); return { a: c.a + j() * Math.PI / 180, thr: g.contact ? 0 : clamp(c.thr + j() / 100, .1, 1) }; }
export const steer = (g, a) => { const T = TURN * M0 / g.m, e = a - g.a - g.w * Math.abs(g.w) / (2 * T) - g.w * .3; return g.touch || Math.abs(e) < .012 ? (Math.abs(g.w) > .004 && !g.touch ? -Math.sign(g.w) : 0) : Math.sign(e); };
export function autopilot(g, { slow = 0, off = 0, rnd = Math.random, dt = 0, late = 0 } = {}) {
  let look = slow ? -1 : 0, c = { a: g.a, thr: 0 }, T = 0, n = 0; while (!g.over && T < 900) { const w = pace(g), d = dt || (g.y - g.y0 > 300 ? 1 / 30 : 1 / 60); if (T >= look) { c = g.leg || toLight(g) <= -late ? follow(g, { off, rnd }) : { a: guide(g).a, thr: 0 }; look = T + slow; } const thr = g.thr + clamp(c.thr - g.thr, -.7 * d, .7 * d); landerStep(g, d, steer(g, c.a), c.thr === 0 ? 0 : g.log && !n ? c.thr : Math.max(thr, .1), w); if (g.log && (n++ % 3 === 0) && !g.touch) g.log.push({ x: g.x, y: g.y, vx: g.vx, vy: g.vy, a: g.a, thr: g.thr, m: g.m, leg: g.leg }); T += d; } g.took = T; return g;
}
