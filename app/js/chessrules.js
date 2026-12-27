// Chess rules: legal moves, the state of a game, and a short material search used for puzzle feedback when the engine is not ready.
// Squares 0..63 from a8 to h1. A position: { b: 64 letters, w: White to move, c: castling, e: en passant square or -1, h: half-moves since a capture or pawn move }.
export const SQ = i => "abcdefgh"[i & 7] + (8 - (i >> 3)), IX = s => "abcdefgh".indexOf(s[0]) + 8 * (8 - +s[1]);
const isW = p => p >= "A" && p <= "Z", N = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]], D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], O = [[1, 0], [-1, 0], [0, 1], [0, -1]], K = [...D, ...O];
export function fromFen(f) { const [p, t, c, e, h] = f.split(" "), b = []; for (const x of p.replace(/\//g, "")) /\d/.test(x) ? b.push(...Array(+x).fill("")) : b.push(x); return { b, w: t === "w", c: c === "-" ? "" : c, e: !e || e === "-" ? -1 : IX(e), h: +h || 0 }; }
export function attacked(b, s, byW) {
  const x = s & 7, y = s >> 3, at = (i, j) => (i < 0 || j < 0 || i > 7 || j > 7 ? null : b[j * 8 + i]), me = (p, k) => p && isW(p) === byW && k.includes(p.toLowerCase());
  for (const [i, j] of N) if (me(at(x + i, y + j), "n")) return true; for (const [i, j] of K) if (me(at(x + i, y + j), "k")) return true;
  for (const i of [-1, 1]) if (me(at(x + i, y + (byW ? 1 : -1)), "p")) return true;
  for (const [ds, k] of [[D, "bq"], [O, "rq"]]) for (const [i, j] of ds) { let a = x + i, c = y + j, p; while ((p = at(a, c)) === "") { a += i; c += j; } if (me(p, k)) return true; } return false;
}
const king = (b, w) => b.indexOf(w ? "K" : "k"); export const check = s => attacked(s.b, king(s.b, s.w), !s.w);
export function make(s, m) {
  const b = [...s.b], p = b[m.f], P = p.toLowerCase(); let e = -1; b[m.f] = ""; if (P === "p" && m.t === s.e) b[m.t + (s.w ? 8 : -8)] = ""; b[m.t] = m.p ? (s.w ? m.p.toUpperCase() : m.p) : p;
  if (P === "p" && Math.abs(m.t - m.f) === 16) e = (m.t + m.f) / 2; if (P === "k" && Math.abs(m.t - m.f) === 2) { const r = m.t > m.f; b[(m.t + m.f) / 2] = b[r ? m.t + 1 : m.t - 2]; b[r ? m.t + 1 : m.t - 2] = ""; }
  let c = s.c; for (const [q, k] of [[60, "KQ"], [4, "kq"], [63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.f === q || m.t === q) for (const z of k) c = c.replace(z, ""); return { b, w: !s.w, c, e, h: P === "p" || s.b[m.t] ? 0 : (s.h || 0) + 1 };
}
function pseudo(s, caps) {
  const out = [], { b, w } = s, add = (f, t) => { if ((b[f] === "P" && t < 8) || (b[f] === "p" && t > 55)) for (const p of "qrbn") out.push({ f, t, p }); else out.push({ f, t }); };
  for (let f = 0; f < 64; f++) { const p = b[f]; if (!p || isW(p) !== w) continue; const x = f & 7, y = f >> 3, P = p.toLowerCase();
    if (P === "p") { const d = w ? -1 : 1, t = f + 8 * d; if (b[t] === "" && (!caps || t < 8 || t > 55)) { add(f, t); if (!caps && y === (w ? 6 : 1) && b[t + 8 * d] === "") add(f, t + 8 * d); } for (const i of [-1, 1]) if (x + i >= 0 && x + i < 8) { const q = t + i; if ((b[q] && isW(b[q]) !== w) || (q === s.e && !b[q])) add(f, q); } continue; }
    const slide = "bqr".includes(P); for (const [i, j] of P === "n" ? N : P === "b" ? D : P === "r" ? O : K) { let a = x + i, c = y + j; while (a >= 0 && c >= 0 && a < 8 && c < 8) { const t = c * 8 + a; if (b[t] && isW(b[t]) === w) break; if (b[t] || !caps) add(f, t); if (b[t] || !slide) break; a += i; c += j; } }
    if (P === "k" && !caps && !attacked(b, f, !w)) for (const [k, q, d] of [[w ? "K" : "k", f + 3, 1], [w ? "Q" : "q", f - 4, -1]]) if (s.c.includes(k) && b[f + d] === "" && b[f + 2 * d] === "" && (d > 0 || b[f - 3] === "") && !attacked(b, f + d, !w)) add(f, f + 2 * d);
  } return out;
}
export const moves = (s, caps) => pseudo(s, caps).filter(m => { const n = make(s, m); return !attacked(n.b, king(n.b, s.w), n.w); });
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const material = s => s.b.reduce((a, p) => a + (p ? (isW(p) === s.w ? 1 : -1) * VAL[p.toLowerCase()] : 0), 0);   // for the side to move
const order = (s, L) => L.sort((a, b) => (VAL[(s.b[b.t] || "k").toLowerCase()] * 10 - VAL[s.b[b.f].toLowerCase()]) - (VAL[(s.b[a.t] || "k").toLowerCase()] * 10 - VAL[s.b[a.f].toLowerCase()]));
export function search(s, d, a = -1e4, z = 1e4) {   // material only; captures are played out to the end. { v, line }
  const chk = check(s), L = d > 0 || chk ? moves(s) : null; if (L && !L.length) return { v: chk ? -1000 - d : 0, line: [] };
  let best = { v: -1e5, line: [] }; if (d <= 0 && !chk) { const v = material(s); if (v >= z) return { v, line: [] }; best = { v, line: [] }; a = Math.max(a, v); } if (d < -5) return { v: material(s), line: [] };
  for (const m of order(s, d <= 0 && !chk ? moves(s, true) : L)) { const r = search(make(s, m), d - 1, -z, -a), v = -r.v; if (v > best.v) best = { v, line: [m, ...r.line] }; a = Math.max(a, v); if (a >= z) break; } return best;
}
export const perft = (s, d) => (d ? moves(s).reduce((a, m) => a + perft(make(s, m), d - 1), 0) : 1);

// ---- a whole game ----
export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", uci = m => SQ(m.f) + SQ(m.t) + (m.p || ""), first = () => fromFen(START);
export const key = s => s.b.map(p => p || ".").join("") + s.w + s.c + (s.e >= 0 && moves(s).some(m => m.t === s.e && s.b[m.f].toLowerCase() === "p") ? s.e : "");
export function over(hist) {   // hist: every position so far. null, or { win: true White, false Black, null a draw; why }
  const s = hist.at(-1); if (!moves(s).length) return check(s) ? { win: !s.w, why: "Checkmate" } : { win: null, why: "Stalemate" };
  if (s.h >= 100) return { win: null, why: "Fifty moves without a capture or pawn move" };
  const k = key(s); if (hist.filter(x => key(x) === k).length >= 3) return { win: null, why: "The same position three times" };
  const P = s.b.map((p, i) => [p.toLowerCase(), i]).filter(x => x[0] && x[0] !== "k"), shade = i => (i + (i >> 3)) % 2;
  if (!P.length || (P.length === 1 && "bn".includes(P[0][0])) || (P.every(x => x[0] === "b") && new Set(P.map(x => shade(x[1]))).size === 1)) return { win: null, why: "Not enough pieces left to mate" };
  return null;
}
