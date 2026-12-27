// Sudoku: random grids with one solution, clues in a symmetric pattern, graded by the hardest step a person needs. Never a guess.
const U = [], P = [...Array(81)].map(() => []);   // the 27 rows, columns and boxes; and which of them each cell is in
for (let k = 0; k < 9; k++) { U.push([...Array(9)].map((_, i) => k * 9 + i)); } for (let k = 0; k < 9; k++) U.push([...Array(9)].map((_, i) => i * 9 + k)); for (let k = 0; k < 9; k++) U.push([...Array(9)].map((_, i) => ((k / 3 | 0) * 3 + (i / 3 | 0)) * 9 + (k % 3) * 3 + i % 3));
U.forEach((u, i) => u.forEach(c => P[c].push(i))); const PEER = P.map((us, c) => [...new Set(us.flatMap(u => U[u]))].filter(x => x !== c)), UN = u => (u < 9 ? "row" : u < 18 ? "column" : "box");
export const peers = PEER; const bits = m => { const o = []; for (let n = 1; n < 10; n++) if (m >> n & 1) o.push(n); return o; }, cnt = m => bits(m).length;
export const cands = g => g.map((v, i) => (v ? 0 : PEER[i].reduce((m, p) => m & ~(1 << g[p]), 1022)));
export function solve(g, max = 2, pick = null) { g = [...g]; let n = 0, first = null; (function go() { const c = cands(g); let b = -1, k = 10; for (let i = 0; i < 81; i++) if (!g[i]) { const x = cnt(c[i]); if (x < k) { k = x; b = i; } } if (b < 0) { n++; first ||= [...g]; return; } const o = bits(c[b]); if (pick) o.sort(() => pick() - .5); for (const v of o) { g[b] = v; go(); g[b] = 0; if (n >= max) return; } })(); return { n, first }; }
const T = (a, k) => (k ? a.flatMap((x, i) => T(a.slice(i + 1), k - 1).map(r => [x, ...r])) : [[]]);
// the easiest next step: { put: [cell, digit] } or { cut: [[cell, digit]...] }, with its level and what to say
export function step(g, c) {
  for (let i = 0; i < 81; i++) if (!g[i] && cnt(c[i]) === 1) return { l: 1, put: [i, bits(c[i])[0]], cells: [i], say: `Every other digit is already in its row, column or box, so this is ${bits(c[i])[0]}.` };
  for (const u of [...Array(27).keys()].sort((a, b) => (b >= 18) - (a >= 18))) for (let n = 1; n < 10; n++) { const w = U[u].filter(x => c[x] >> n & 1); if (w.length === 1) return { l: 0, put: [w[0], n], cells: U[u], say: `This is the only place for ${n} in this ${UN(u)}.` }; }
  for (let u = 0; u < 27; u++) for (let n = 1; n < 10; n++) { const w = U[u].filter(x => c[x] >> n & 1); if (w.length < 2 || w.length > 3) continue; for (const v of P[w[0]]) if (v !== u && w.every(x => P[x].includes(v))) { const cut = U[v].filter(x => !w.includes(x) && c[x] >> n & 1).map(x => [x, n]); if (cut.length) return { l: 2, cut, cells: w, say: `In this ${UN(u)}, ${n} must be in one of these cells. They share a ${UN(v)}, so ${n} can't be anywhere else in it.` }; } }
  for (const k of [2, 3]) for (let u = 0; u < 27; u++) { const e = U[u].filter(x => !g[x]);
    for (const s of T(e.filter(x => cnt(c[x]) <= k), k)) { const m = s.reduce((a, x) => a | c[x], 0); if (cnt(m) !== k) continue; const cut = e.filter(x => !s.includes(x)).flatMap(x => bits(c[x] & m).map(n => [x, n])); if (cut.length) return { l: k === 2 ? 2 : 3, cut, cells: s, say: `These ${k} cells can only hold ${bits(m).join(", ")}, so nothing else in this ${UN(u)} can.` }; }
    if (k === 2) for (const [a, b] of T([1, 2, 3, 4, 5, 6, 7, 8, 9], 2)) { const m = 1 << a | 1 << b, s = e.filter(x => c[x] & m); if (s.length !== 2 || !e.some(x => c[x] >> a & 1) || !e.some(x => c[x] >> b & 1)) continue; const cut = s.flatMap(x => bits(c[x] & ~m).map(n => [x, n])); if (cut.length) return { l: 3, cut, cells: s, say: `${a} and ${b} only fit in these two cells of this ${UN(u)}, so the cells hold nothing else.` }; } }
  for (const [o, q] of [[0, 9], [9, 0]]) for (let n = 1; n < 10; n++) { const L = [...Array(9).keys()].map(i => U[o + i].map((x, j) => (c[x] >> n & 1 ? j : -1)).filter(j => j >= 0)); for (const [a, b] of T([...Array(9).keys()].filter(i => L[i].length === 2), 2)) if (L[a].join() === L[b].join()) { const s = [...L[a].map(j => U[o + a][j]), ...L[b].map(j => U[o + b][j])], cut = L[a].flatMap(j => U[q + j].filter(x => !s.includes(x) && c[x] >> n & 1).map(x => [x, n])); if (cut.length) return { l: 3, cut, cells: s, say: `In these two ${UN(o)}s, ${n} only fits in the same two ${UN(q)}s, so it can't be anywhere else in those ${UN(q)}s.` }; } }
  return null;
}
export function apply(g, c, s) { if (s.put) { const [i, n] = s.put; g[i] = n; c[i] = 0; for (const p of PEER[i]) c[p] &= ~(1 << n); } else for (const [i, n] of s.cut) c[i] &= ~(1 << n); }
export function grade(g) { g = [...g]; const c = cands(g); let l = 0, s; while ((s = step(g, c))) { l = Math.max(l, s.l); apply(g, c, s); } return { l, done: g.every(Boolean), g }; }
// level 1 easy (a digit or a cell with one option), 2 medium (some digits must be ruled out first), 3 hard (pairs hidden, triples, X-wing)
export function make9(R, level) {
  const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, want = level === 1 ? [0, 1] : [level];
  for (let tries = 1; ; tries++) {
    const sol = solve(Array(81).fill(0), 1, R).first, g = [...sol]; let n = 81; const low = level === 1 ? 34 : 22;
    for (const i of sh([...Array(41).keys()])) { if (n <= low) break; const j = 80 - i, a = g[i], b = g[j]; g[i] = g[j] = 0; if (solve(g).n !== 1) { g[i] = a; g[j] = b; } else n -= i === j ? 1 : 2; }
    const q = grade(g); if (q.done && want.includes(q.l)) return { sol, g, clues: n, tries, l: q.l };
  }
}
