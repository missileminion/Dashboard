// 象棋 rules. Points 0..89, row by row from Black's back rank (a9) to Red's (i0). A position: { b: 90 letters, w: Red to move }.
// Letters as in engine notation: R N B A K C P for Red, lower case for Black (車馬象士將砲卒).
export const FILES = 9, SQ = i => "abcdefghi"[i % 9] + (9 - (i / 9 | 0)), IX = s => "abcdefghi".indexOf(s[0]) + 9 * (9 - +s[1]), uci = m => SQ(m.f) + SQ(m.t);
export const START = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w";
export function fromFen(f) { const [p, t] = f.split(" "), b = []; for (const x of p.replace(/\//g, "")) /\d/.test(x) ? b.push(...Array(+x).fill("")) : b.push(x); return { b, w: t !== "b" }; }
export const first = () => fromFen(START), isR = p => p >= "A" && p <= "Z";
export const make = (s, m) => { const b = [...s.b]; b[m.t] = b[m.f]; b[m.f] = ""; return { b, w: !s.w }; };
const O = [[1, 0], [-1, 0], [0, 1], [0, -1]], X = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
function targets(b, f) {
  const p = b[f], r = isR(p), P = p.toLowerCase(), x = f % 9, y = f / 9 | 0, out = [], at = (i, j) => (i < 0 || j < 0 || i > 8 || j > 9 ? null : b[j * 9 + i]), go = (i, j) => { const q = at(i, j); if (q !== null && !(q && isR(q) === r)) out.push(j * 9 + i); };
  const palace = (i, j) => i > 2 && i < 6 && (r ? j > 6 : j < 3), home = j => (r ? j > 4 : j < 5);
  if (P === "k") { for (const [i, j] of O) if (palace(x + i, y + j)) go(x + i, y + j); }
  else if (P === "a") { for (const [i, j] of X) if (palace(x + i, y + j)) go(x + i, y + j); }
  else if (P === "b") { for (const [i, j] of X) if (home(y + 2 * j) && at(x + i, y + j) === "") go(x + 2 * i, y + 2 * j); }
  else if (P === "n") { for (const [i, j] of O) if (at(x + i, y + j) === "") for (const k of [-1, 1]) go(x + 2 * i + (i ? 0 : k), y + 2 * j + (j ? 0 : k)); }
  else if (P === "p") { const d = r ? -1 : 1; go(x, y + d); if (!home(y)) { go(x - 1, y); go(x + 1, y); } }
  else for (const [i, j] of O) { let a = x + i, c = y + j; while (at(a, c) === "") { out.push(c * 9 + a); a += i; c += j; } if (P === "r") go(a, c); else if (at(a, c)) { a += i; c += j; while (at(a, c) === "") { a += i; c += j; } if (at(a, c)) go(a, c); } }
  return out;
}
const face = b => { const k = b.indexOf("K"), l = b.indexOf("k"); if (k < 0 || l < 0 || k % 9 !== l % 9) return false; for (let i = l + 9; i < k; i += 9) if (b[i]) return false; return true; };   // the two generals may not look at each other
export const inCheck = (b, red) => { const k = b.indexOf(red ? "K" : "k"); return face(b) || b.some((p, i) => p && isR(p) !== red && targets(b, i).includes(k)); };
export const check = s => inCheck(s.b, s.w);
export const moves = s => s.b.flatMap((p, f) => (p && isR(p) === s.w ? targets(s.b, f).map(t => ({ f, t })) : [])).filter(m => !inCheck(make(s, m).b, s.w));
export const key = s => s.b.map(p => p || ".").join("") + s.w;
export function over(hist) {   // no move left loses, in check or not. A position three times: whoever gave check on every move of the loop loses, else a draw
  const s = hist.at(-1); if (!moves(s).length) return { win: !s.w, why: check(s) ? "Checkmate" : "No move left" };
  const k = key(s), at = hist.map((x, i) => (key(x) === k ? i : -1)).filter(i => i >= 0);
  if (at.length >= 3) { const loop = hist.slice(at.at(-3) + 1), all = w => loop.filter(x => x.w === w).every(check), r = all(false), b = all(true); if (r !== b) return { win: !r, why: "Checking forever is not allowed" }; return { win: null, why: "The same position three times" }; }
  if (!s.b.some(p => "rncp".includes(p.toLowerCase()) && p)) return { win: null, why: "Nothing left to attack with" };
  return null;
}
export const perft = (s, d) => (d ? moves(s).reduce((a, m) => a + perft(make(s, m), d - 1), 0) : 1);
