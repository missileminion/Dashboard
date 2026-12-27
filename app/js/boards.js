// How the two boards are drawn. Chess: flat 8-bit pieces in one tone (black, white and grey only). 象棋: smooth round pieces with serif
// characters, ivory. All colours are variables in brain.css.
const m2 = a => a.map(r => r + [...r].reverse().join("")), PX = {   // o = a detail line
  P: m2(["....##", "...###", "...###", "....##", "..oooo", "....##", "....##", "...###", "..####", "..####"]),
  R: m2([".##.##", ".#####", ".#####", "..oooo", "...###", "...###", "...###", "..oooo", ".#####", ".#####"]),
  Q: m2([".....#", "#..#.#", "##.###", ".#####", ".#####", "..####", "..oooo", "...###", "...###", "..####", ".#####", ".#####"]),
  K: m2([".....#", "....##", ".....#", ".##..#", "######", "######", ".#####", "..####", "..oooo", "...###", "..####", ".#####", ".#####"]),
  B: [".....##.....", "....####....", "...####o#...", "..####o###..", "..###o####..", "..########..", "...######...", "...oooooo...", "....####....", "...######...", "..########..", "..########.."],
  N: ["....#.#.....", "...######...", "..########..", ".##o#######.", "###########.", "####.######.", ".##..######.", "....######..", "...######...", "...oooooo...", "..########..", "..########.."] }, SP = {};
export function piece(p) {
  if (SP[p]) return SP[p]; const L = PX[p.toUpperCase()], oy = 15 - L.length, d = { "#": "", o: "" };
  L.forEach((row, y) => { for (const m of row.matchAll(/#+|o+/g)) d[m[0][0]] += `M${m.index + 2} ${y + oy}h${m[0].length}v1h-${m[0].length}z`; });
  return (SP[p] = `<svg class="${p < "a" ? "pw" : "pb"}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="${d["#"]}"/><path class="o" d="${d.o}"/></svg>`);
}
export const NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
// v: { b, me (White below), sel, to: [squares], last: { f, t }, check: square or -1 }
export function chessBoard({ b, me, sel = -1, to = [], last = null, check = -1 }) {
  return `<div class="ch">${[...Array(64).keys()].map(q => { const i = me ? q : 63 - q, p = b[i];
    return `<button type="button" data-q="${i}" aria-label="${"abcdefgh"[i & 7]}${8 - (i >> 3)}${p ? (p < "a" ? " white " : " black ") + NAME[p.toLowerCase()] : ""}" class="${(i + (i >> 3)) % 2 ? "dk" : ""}${sel === i ? " sl" : last && (last.f === i || last.t === i) ? " ls" : ""}${to.includes(i) ? (p ? " cp" : " to") : ""}${check === i ? " ck" : ""}">${p ? piece(p) : ""}</button>`; }).join("")}</div>`;
}
const HAN = { R: "俥", N: "傌", B: "相", A: "仕", K: "帥", C: "炮", P: "兵", r: "車", n: "馬", b: "象", a: "士", k: "將", c: "砲", p: "卒" };
export function xqBoard({ b, me, sel = -1, to = [], last = null, check = -1 }) {
  const X = c => 20 + c * 40, L = (a, b, c, d) => `M${a} ${b}L${c} ${d}`; let s = "", z = "";
  for (let r = 0; r < 10; r++) s += L(20, X(r), 340, X(r)); for (let c = 0; c < 9; c++) s += c % 8 ? L(X(c), 20, X(c), X(4)) + L(X(c), X(5), X(c), X(9)) : L(X(c), 20, X(c), X(9));
  for (const y of [0, 7]) s += L(X(3), X(y), X(5), X(y + 2)) + L(X(5), X(y), X(3), X(y + 2));
  for (let q = 0; q < 90; q++) { const i = me ? q : 89 - q, p = b[i], x = X(q % 9), y = X(q / 9 | 0), lit = last && (last.f === i || last.t === i);
    z += `<g data-q="${i}" role="button" aria-label="${"abcdefghi"[i % 9]}${9 - (i / 9 | 0)}${p ? " " + HAN[p] : ""}"><rect x="${x - 20}" y="${y - 20}" width="40" height="40" fill="transparent"/>${lit && !p ? `<circle class="ls" cx="${x}" cy="${y}" r="5"/>` : ""}${p ? `<circle class="${p < "a" ? "mine" : "theirs"}" cx="${x}" cy="${y}" r="17.5"/><text class="${p < "a" ? "tm" : "tt"}" x="${x}" y="${y + 7}">${HAN[p]}</text>` : ""}${sel === i || check === i || (lit && p) || (p && to.includes(i)) ? `<circle class="${sel === i ? "sl" : to.includes(i) ? "cp" : check === i ? "ck" : "lp"}" cx="${x}" cy="${y}" r="19"/>` : ""}${!p && to.includes(i) ? `<circle class="to" cx="${x}" cy="${y}" r="5.5"/>` : ""}</g>`; }
  return `<svg class="xq" viewBox="0 0 360 400"><path class="ln" d="${s}"/>${z}</svg>`;
}
