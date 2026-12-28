// The 象棋 opponent. Runs in its own worker, a few kilobytes, no download: the strong open source engines need either 50 MB of data (Pikafish)
// or shared memory between threads (Fairy-Stockfish), which neither GitHub Pages nor the phone's web view allows.
// Alpha-beta search, deepening one step at a time, with a table of positions already seen. Its strength was measured against Fairy-Stockfish (see handoff).
const W = 13, N = 14 * W, OFF = 255, K = 1, A = 2, B = 3, H = 4, R = 5, C = 6, P = 7, CODE = { k: K, a: A, b: B, n: H, r: R, c: C, p: P }, MATE = 30000, sq = (x, y) => (y + 2) * W + x + 2, fx = s => s % W - 2, fy = s => (s / W | 0) - 2;
const START = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w", O = [1, -1, W, -W], D = [W + 1, W - 1, -W + 1, -W - 1], JUMP = [[1, W + 2, -W + 2], [-1, W - 2, -W - 2], [W, 2 * W + 1, 2 * W - 1], [-W, -2 * W + 1, -2 * W - 1]];
const uci = m => { const f = m >> 8, t = m & 255, s = q => "abcdefghi"[fx(q)] + (9 - fy(q)); return s(f) + s(t); };
// worth of each piece by place, seen from its own side: the first row is the enemy's back rank. Half the board, mirrored left to right (files a to e).
const T = {
  [R]: [[206, 208, 207, 213, 214], [206, 212, 209, 216, 233], [206, 208, 207, 214, 216], [206, 213, 213, 216, 216], [208, 211, 211, 214, 215], [208, 212, 212, 214, 215], [204, 209, 204, 212, 214], [198, 208, 204, 212, 212], [200, 208, 206, 212, 200], [194, 206, 204, 212, 200]],
  [H]: [[90, 90, 90, 96, 90], [90, 96, 103, 97, 94], [92, 98, 99, 103, 99], [93, 108, 100, 107, 100], [90, 100, 99, 103, 104], [90, 98, 101, 102, 103], [92, 94, 98, 95, 98], [93, 92, 94, 95, 92], [85, 90, 92, 93, 78], [88, 85, 90, 88, 90]],
  [C]: [[100, 100, 96, 91, 90], [98, 98, 96, 92, 89], [97, 97, 96, 91, 92], [96, 99, 99, 98, 100], [96, 96, 96, 96, 100], [95, 96, 99, 96, 100], [96, 96, 96, 96, 96], [97, 96, 100, 99, 101], [96, 97, 98, 98, 98], [96, 96, 97, 99, 99]],
  [P]: [[9, 9, 9, 11, 13], [19, 24, 34, 42, 44], [19, 24, 32, 37, 37], [19, 23, 27, 29, 30], [14, 18, 20, 27, 29], [7, 0, 13, 0, 16], [7, 0, 7, 0, 15], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
  [A]: [...Array(7).fill([0, 0, 0, 0, 0]), [0, 0, 0, 20, 0], [0, 0, 0, 0, 23], [0, 0, 0, 20, 0]], [B]: [...Array(5).fill([0, 0, 0, 0, 0]), [0, 0, 20, 0, 0], [0, 0, 0, 0, 0], [18, 0, 0, 0, 23], [0, 0, 0, 0, 0], [0, 0, 20, 0, 0]],
  [K]: [...Array(7).fill([0, 0, 0, 0, 0]), [0, 0, 0, 1, 1], [0, 0, 0, 2, 2], [0, 0, 0, 11, 15]] };
const PST = Array.from({ length: 16 }, () => new Int16Array(N)), IN = new Uint8Array(N), PAL = new Uint8Array(N), VAL = [0, 5000, 20, 20, 95, 210, 98, 20];
for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) { const s = sq(x, y); IN[s] = 1; if (x > 2 && x < 6 && (y < 3 || y > 6)) PAL[s] = 1; for (let p = 1; p < 8; p++) { const c = x > 4 ? 8 - x : x; PST[p][s] = T[p][y][c]; PST[p | 8][s] = T[p][9 - y][c]; } }
const rnd = (s => () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s | 0; })(0x5eed1234), Z1 = new Int32Array(16 * N).map(rnd), Z2 = new Int32Array(16 * N).map(rnd), ZS1 = rnd(), ZS2 = rnd();
const BITS = 19, MASK = (1 << BITS) - 1, tk = new Int32Array(1 << BITS), tm = new Uint16Array(1 << BITS), tv = new Int16Array(1 << BITS), td = new Int8Array(1 << BITS), tf = new Uint8Array(1 << BITS);

const b = new Uint8Array(N); let red = true, k1 = 0, k2 = 0, score = [0, 0], kings = [0, 0], hist = [], nodes = 0, stopAt = 0, out = false, ply = 0;
const killer = new Uint16Array(256), past = new Int32Array(1 << 16), MV = Array.from({ length: 128 }, () => new Uint16Array(160)), SC = Array.from({ length: 128 }, () => new Int32Array(160));
export function setup(fen, moves = []) {
  b.fill(OFF); for (let i = 0; i < N; i++) if (IN[i]) b[i] = 0; const [p, t] = fen.split(" "); score = [0, 0]; k1 = k2 = 0; hist = []; ply = 0; red = t !== "b"; if (!red) { k1 ^= ZS1; k2 ^= ZS2; }
  p.split("/").forEach((r, y) => { let x = 0; for (const c of r) if (c >= "1" && c <= "9") x += +c; else put(sq(x++, y), CODE[c.toLowerCase()] | (c >= "a" ? 8 : 0)); });
  for (const u of moves) { const f = sq("abcdefghi".indexOf(u[0]), 9 - u[1]), g = sq("abcdefghi".indexOf(u[2]), 9 - u[3]); make(f << 8 | g); } ply = 0;
}
function put(s, p) { b[s] = p; score[p >> 3] += PST[p][s]; k1 ^= Z1[p * N + s]; k2 ^= Z2[p * N + s]; if ((p & 7) === K) kings[p >> 3] = s; }
function make(m) { const f = m >> 8, t = m & 255, p = b[f], q = b[t], h = { m, q, k1, k2, chk: false }; if (q) { score[q >> 3] -= PST[q][t]; k1 ^= Z1[q * N + t]; k2 ^= Z2[q * N + t]; } const c = p >> 3; score[c] += PST[p][t] - PST[p][f]; k1 ^= Z1[p * N + f] ^ Z1[p * N + t] ^ ZS1; k2 ^= Z2[p * N + f] ^ Z2[p * N + t] ^ ZS2; b[f] = 0; b[t] = p; if ((p & 7) === K) kings[c] = t; red = !red; ply++; h.chk = attacked(red ? 0 : 1); hist.push(h); }
function undo() { const h = hist.pop(), f = h.m >> 8, t = h.m & 255, p = b[t], c = p >> 3; score[c] += PST[p][f] - PST[p][t]; b[f] = p; b[t] = h.q; if (h.q) score[h.q >> 3] += PST[h.q][t]; if ((p & 7) === K) kings[c] = f; k1 = h.k1; k2 = h.k2; red = !red; ply--; }
function attacked(c) {   // is this side's general in check (or face to face with the other one)?
  const s = kings[c], e = (1 - c) << 3; for (let i = 0; i < 4; i++) { const d = O[i]; let t = s + d; while (!b[t]) t += d; let p = b[t]; if (p === OFF) continue; if (p === (R | e) || (p === (K | e) && i > 1)) return true; t += d; while (!b[t]) t += d; if (b[t] === (C | e)) return true; }
  const n = H | e; for (let i = 0; i < 4; i++) { const g = D[i]; if (b[s + g]) continue; const v = g > 0 ? W : -W, h = g - v; if (b[s + g + h] === n || b[s + g + v] === n) return true; }
  const p = P | e, v = c ? W : -W; return b[s + 1] === p || b[s - 1] === p || b[s + v] === p;
}
function gen(M, caps) {
  let n = 0; const me = red ? 0 : 8, add = (f, t) => { const q = b[t]; if (q === OFF || (q && (q & 8) === me)) return; if (q || !caps) M[n++] = f << 8 | t; };
  for (let y = 0; y < 10; y++) for (let x = 0, f = sq(0, y); x < 9; x++, f++) { const p = b[f]; if (!p || (p & 8) !== me) continue;
    switch (p & 7) {
      case K: for (let i = 0; i < 4; i++) if (PAL[f + O[i]]) add(f, f + O[i]); break;
      case A: for (let i = 0; i < 4; i++) if (PAL[f + D[i]]) add(f, f + D[i]); break;
      case B: for (let i = 0; i < 4; i++) { const t = f + 2 * D[i]; if (!b[f + D[i]] && IN[t] && (me ? fy(t) < 5 : fy(t) > 4)) add(f, t); } break;
      case H: for (let i = 0; i < 4; i++) { const j = JUMP[i]; if (!b[f + j[0]]) { if (IN[f + j[1]]) add(f, f + j[1]); if (IN[f + j[2]]) add(f, f + j[2]); } } break;
      case P: add(f, f + (me ? W : -W)); if (me ? y > 4 : y < 5) { add(f, f + 1); add(f, f - 1); } break;
      default: { const cn = (p & 7) === C; for (let i = 0; i < 4; i++) { const d = O[i]; let t = f + d; while (!b[t]) { if (!caps) M[n++] = f << 8 | t; t += d; } if (b[t] === OFF) continue; if (cn) { t += d; while (!b[t]) t += d; if (b[t] === OFF) continue; } add(f, t); } }
    } }
  return n;
}
function order(M, S, n, best) { const k = ply & 127; for (let i = 0; i < n; i++) { const m = M[i], q = b[m & 255]; S[i] = m === best ? 1e9 : q ? 1e8 + VAL[q & 7] * 16 - VAL[b[m >> 8] & 7] : m === killer[2 * k] ? 9e7 : m === killer[2 * k + 1] ? 8e7 : past[m]; } }
function pick(M, S, i, n) { let j = i; for (let k = i + 1; k < n; k++) if (S[k] > S[j]) j = k; if (j !== i) { const m = M[i], s = S[i]; M[i] = M[j]; S[i] = S[j]; M[j] = m; S[j] = s; } return M[i]; }
const evaluate = () => (red ? score[0] - score[1] : score[1] - score[0]) + 3;
function again() {   // the same position came back: whoever checked all the way loses, otherwise a draw
  let mine = true, his = true; for (let i = hist.length - 1, me = false; i >= 0; i--, me = !me) { const h = hist[i]; if (h.q) return null; if (me) mine = mine && h.chk; else his = his && h.chk; if (h.k1 === k1 && h.k2 === k2) return mine === his ? 0 : mine ? -MATE + 200 + ply : MATE - 200 - ply; if (hist.length - i > 40) break; } return null;
}
const tick = () => { if ((++nodes & 2047) === 0 && stopAt && performance.now() > stopAt) out = true; };
function quiet(al, be) {
  tick(); if (out) return 0; if (ply > 100) return evaluate(); const chk = hist.length && hist[hist.length - 1].chk; let best = -MATE + ply; if (!chk) { best = evaluate(); if (best >= be) return best; if (best > al) al = best; }
  const M = MV[ply & 127], S = SC[ply & 127], n = gen(M, !chk); order(M, S, n, 0); for (let i = 0; i < n; i++) { const m = pick(M, S, i, n); make(m); if (attacked(red ? 1 : 0)) { undo(); continue; } const v = -quiet(-be, -al); undo(); if (out) return 0; if (v > best) { best = v; if (v > al) { al = v; if (v >= be) return v; } } } return best;
}
function search(d, al, be, nul) {
  if (ply) { const r = again(); if (r !== null) return r; } const chk = hist.length && hist[hist.length - 1].chk; if (chk && ply < 60) d++; if (d <= 0) return quiet(al, be); tick(); if (out) return 0;
  const i0 = k1 & MASK; let hm = 0; if (tk[i0] === k2) { hm = tm[i0]; if (ply && td[i0] >= d) { let v = tv[i0]; if (v > MATE - 500) v -= ply; else if (v < -MATE + 500) v += ply; const f = tf[i0]; if (f === 0 || (f === 1 && v >= be) || (f === 2 && v <= al)) return v; } }
  if (nul && !chk && d > 2 && ply && be < MATE - 500 && score[red ? 0 : 1] > 400 && evaluate() >= be) { hist.push({ m: 0, q: 255, k1, k2, chk: false }); red = !red; k1 ^= ZS1; k2 ^= ZS2; ply++; const v = -search(d - 3, -be, -be + 1, false); ply--; red = !red; k1 ^= ZS1; k2 ^= ZS2; hist.pop(); if (out) return 0; if (v >= be) return v; }
  const M = MV[ply & 127], S = SC[ply & 127], n = gen(M, false), a0 = al; let best = -MATE + ply, bm = 0, c = 0; order(M, S, n, hm);
  for (let i = 0; i < n; i++) {
    const m = pick(M, S, i, n), cap = b[m & 255]; make(m); if (attacked(red ? 1 : 0)) { undo(); continue; } c++; const gives = hist[hist.length - 1].chk; let v;
    if (c === 1) v = -search(d - 1, -be, -al, true); else { const r = d > 2 && c > 4 && !cap && !chk && !gives ? (c > 14 ? 2 : 1) : 0; v = -search(d - 1 - r, -al - 1, -al, true); if (r && v > al) v = -search(d - 1, -al - 1, -al, true); if (v > al && v < be) v = -search(d - 1, -be, -al, true); }
    undo(); if (out) return 0; if (v > best) { best = v; bm = m; if (v > al) { al = v; if (v >= be) { if (!cap) { past[m] += d * d; if (past[m] > 6e7) for (let j = 0; j < past.length; j++) past[j] >>= 1; const k = 2 * (ply & 127); if (killer[k] !== m) { killer[k + 1] = killer[k]; killer[k] = m; } } break; } } }
  }
  let sv = best; if (sv > MATE - 500) sv += ply; else if (sv < -MATE + 500) sv -= ply; tk[i0] = k2; tm[i0] = bm || hm; tv[i0] = sv; td[i0] = d; tf[i0] = best >= be ? 1 : best > a0 ? 0 : 2; return best;
}
export function legal() { const M = new Uint16Array(160), n = gen(M, false), L = []; for (let i = 0; i < n; i++) { make(M[i]); if (!attacked(red ? 1 : 0)) L.push(M[i]); undo(); } return L; }
export const names = L => L.map(uci);
// Levels: the first ones look only a little ahead and choose among the moves with some luck, less and less of it, so they err the way people do. The last thinks for a second and a half.
export const LV = [{ d: 1, t: 34 }, { d: 1, t: 16 }, { d: 2, t: 13 }, { d: 3, t: 10 }, { d: 3, t: 5 }, { d: 4, t: 3 }, { d: 6, t: 1.5 }, { ms: 1500 }];
export function think(fen, moves, lv, rand = Math.random) {
  setup(fen || START, moves); const L = legal(), o = typeof lv === "number" ? LV[lv] : lv; if (!L.length) return null; nodes = 0; out = false; killer.fill(0); past.fill(0); tk.fill(0);
  if (o.t) { stopAt = performance.now() + 2500; const S = []; let top = -MATE; for (const m of L) { make(m); const v = -search(o.d - 1, -MATE, Math.min(MATE, -(top - o.t * 8)), true); undo(); if (out) break; S.push([m, v]); top = Math.max(top, v); } if (!S.length) return { m: uci(L[0]), v: 0, d: 0, nodes }; const e = S.map(x => Math.exp(Math.max(-60, (Math.min(1500, x[1]) - Math.min(1500, top)) / o.t))); let k = rand() * e.reduce((x, y) => x + y, 0); for (let i = 0; i < e.length; i++) if ((k -= e[i]) <= 0) return { m: uci(S[i][0]), v: S[i][1], d: o.d, nodes }; return { m: uci(S[0][0]), v: top, d: o.d, nodes }; }
  const t0 = performance.now(); stopAt = o.ms ? t0 + o.ms : 0; let best = L[0], bv = 0, bd = 0; for (let d = 1; d <= (o.d || 40); d++) { const v = search(d, -MATE, MATE, false); if (out) break; const i = k1 & MASK; if (tk[i] === k2 && L.includes(tm[i])) best = tm[i]; bv = v; bd = d; if (Math.abs(v) > MATE - 500 || L.length === 1 || (o.ms && performance.now() - t0 > o.ms * .55)) break; } return { m: uci(best), v: bv, d: bd, nodes };
}
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) self.onmessage = e => { const { id, fen, moves, lv } = e.data; try { self.postMessage({ id, r: moves ? think(fen, moves, lv) : null }); } catch (x) { self.postMessage({ id, err: String(x.message || x) }); } };
