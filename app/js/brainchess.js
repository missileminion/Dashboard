// Chess and 象棋 inside Brain. The day's chess puzzle, with an answer to every move, and full games against an engine (engine.js).
import * as CH from "./chessrules.js";
import * as XQ from "./xqrules.js";
import { chessBoard, xqBoard, NAME } from "./boards.js";
import { engine, LEVELS } from "./engine.js";
import { dayNo } from "./daily.js";
import { haptic } from "./haptic.js";

// 象棋 plays against our own engine (xqengine.js) in a worker; same questions as the chess one, one at a time.
function xqEngine() {
  let w = null, id = 0; const wait = new Map(), end = e => { for (const x of wait.values()) x.no(e); wait.clear(); w?.terminate(); w = null; };
  const boot = () => { if (w) return; w = new Worker(new URL("./xqengine.js", import.meta.url), { type: "module" }); w.onmessage = e => { const x = wait.get(e.data.id); wait.delete(e.data.id); if (x) e.data.err ? x.no(new Error(e.data.err)) : x.ok(e.data.r); }; w.onerror = e => end(new Error(e.message || "the engine could not start")); };
  return { async boot() { boot(); }, move: (from, moves, lv) => { boot(); return new Promise((ok, no) => { wait.set(++id, { ok: r => ok(r?.m), no }); w.postMessage({ id, fen: null, moves: [...moves], lv }); }); }, stop() {}, close() { end(new Error("closed")); } };
}
const GAMES = {
  chess: { R: CH, draw: chessBoard, king: s => s.b.indexOf(s.w ? "K" : "k"), sides: ["White", "Black"], make: () => engine("vendor/stockfish/stockfish-19-lite-single.js", { init: ["setoption name Hash value 16"] }) },
  xq: { R: XQ, draw: xqBoard, king: s => s.b.indexOf(s.w ? "K" : "k"), sides: ["Light", "Dark"], make: xqEngine },
};
const engines = {}, eng = g => (engines[g] = engines[g] || GAMES[g].make());
const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// ---------- the puzzle of the day: Monday easiest, Sunday hardest ----------
const IDEA = {
  mateIn1: "", mateIn2: "The first move leaves the king without a good answer, and the second one mates.", mateIn3: "Every move forces the reply, so the king never gets a free moment.",
  fork: "That's a fork: one move attacks two things, and only one can be saved.", pin: "That's a pin: a piece can't move without exposing something more valuable behind it.", skewer: "That's a skewer: the more valuable piece has to move away, and the one behind it is lost.",
  discoveredAttack: "That's a discovered attack: moving one piece opens the line of the one behind it, so two threats come at once.", discoveredCheck: "That's a discovered check: the piece that moves is free to do damage, because the check has to be answered first.", doubleCheck: "Two pieces give check at once, so the king has to move.",
  deflection: "That's a deflection: a defender is forced away from the thing it was guarding.", attraction: "That's a decoy: a piece is lured onto a square where it can be hit.", trappedPiece: "The piece has no safe square left, so it can be won.", hangingPiece: "The piece wasn't protected, so it could simply be taken.",
  promotion: "The pawn gets through to become a new piece.", backRankMate: "The king is shut in behind its own pawns, so a check on the back row is mate.", smotheredMate: "The king is boxed in by its own pieces, so a knight is enough.", capturingDefender: "Taking the defender leaves what it guarded without protection.",
  clearance: "One piece gets out of the way so another can use its square or line.", intermezzo: "That's an in-between move: a bigger threat first, and the expected recapture can wait.", interference: "A piece lands between two others and cuts the protection.", quietMove: "There's no check and no capture, but the threat behind it can't be stopped.",
  zugzwang: "Every move makes things worse for the other side, and passing isn't allowed.", xRayAttack: "The attack works through another piece on the same line." };
let P = null;
const mv = u => ({ f: CH.IX(u), t: CH.IX(u.slice(2)), p: u[4] }), side = w => (w ? "White" : "Black"), worth = v => (v >= 8 ? "a queen" : v >= 5 ? "a rook" : v >= 2.5 ? "a piece" : v >= 1.5 ? "two pawns" : "a pawn");
const cap = s => s[0].toUpperCase() + s.slice(1);

export function initBoards(paint, { store, today }) {
  let Z = null, zt = 0, G = null, tab = "puzzle", token = 0;
  const alive = f => { const k = token; return (...a) => { if (k === token) f(...a); }; };
  // ----- puzzle -----
  async function puzzles() { if (!P) { const r = await fetch("data/puzzles.json"); if (!r.ok) throw new Error("puzzles " + r.status); P = await r.json(); } return P; }
  async function load(n = 0) {   // n = 0: the day's own; then further ones from the same level
    const L = await puzzles(), wd = (new Date(today() + "T12:00:00").getDay() + 6) % 7, week = Math.floor(dayNo(today()) / 7), set = L[wd], [id, fen, line, rating, th] = set[(week * 7 + n * 11) % set.length], [l, ...sol] = line.split(" ");
    const s0 = CH.fromFen(fen), s = CH.make(s0, mv(l)); token++; clearTimeout(zt);
    Z = { n, d: today(), id, s, me: s.w, sol, k: 0, last: mv(l), sel: -1, th, rating, base: CH.material(s), msg: "", busy: false, done: false, bad: false, clean: true, fen: CH.START && fen, played: [l], pick: null }; eng("chess").boot().catch(() => {});
  }
  const solvedToday = () => store.entries.some(e => e.k === "chess" && e.d === today());
  function log(ok) { if (Z.n === 0 && !Z.logged) { Z.logged = true; store.add({ id: "chess-" + Z.d, d: Z.d, k: "chess", p: Z.id, ok }); } }
  const go1 = x => { Z.s = CH.make(Z.s, x); Z.played.push(CH.uci(x)); Z.last = x; Z.sel = -1; };
  // Take the wrong move back, also while its answer is still being worked out. Touching the board does it too, so it never seems stuck.
  const back = () => { if (Z.busy) eng("chess").stop(); token++; clearTimeout(zt); [Z.s, Z.last, Z.played] = Z.back; Z.back = null; Z.sel = -1; Z.bad = Z.busy = false; Z.msg = ""; };
  function tapPuzzle(i) {
    if (Z.back) { back(); paint(); } if (Z.busy || Z.done || Z.pick) return; const p = Z.s.b[i], own = p && (p < "a") === Z.me; if (own) { Z.sel = Z.sel === i ? -1 : i; haptic("select"); return paint(); } if (Z.sel < 0) return;
    const L = CH.moves(Z.s).filter(x => x.f === Z.sel && x.t === i); if (!L.length) { Z.sel = -1; return paint(); } if (L.length > 1) { Z.pick = L; return paint(); } play1(L[0]);
  }
  async function play1(x) {
    const w = mv(Z.sol[Z.k]), n = CH.make(Z.s, x), mate = CH.check(n) && !CH.moves(n).length; haptic("press");
    if (mate || CH.uci(x) === Z.sol[Z.k]) {
      go1(x); Z.k++; if (mate || Z.k >= Z.sol.length) return won(mate); Z.msg = "Right."; Z.busy = true; paint();
      zt = setTimeout(alive(() => { const a = mv(Z.sol[Z.k]), pc = NAME[Z.s.b[a.f].toLowerCase()], hit = Z.s.b[a.t]; Z.msg = `Right. ${side(!Z.me)} answers with the ${pc}${hit ? ", taking your " + NAME[hit.toLowerCase()] : ""}. What now?`; go1(a); Z.k++; Z.busy = false; paint(); }), 650); return;
    }
    // not the move: show the best answer to it, from the engine, or from a short search of our own if the engine does not come up
    Z.clean = false; Z.back = [Z.s, Z.last, [...Z.played]]; const before = Z.s; go1(x); Z.busy = true; Z.msg = "Not the best."; paint(); const k = token, at = performance.now();
    let r = null; try { r = await Promise.race([eng("chess").think("fen " + Z.fen, Z.played, { depth: 13 }), new Promise(ok => setTimeout(ok, 4000))]); } catch {}
    if (k !== token) return; const l = r?.lines?.[0]; let e = null, d, mated;
    if (l) { e = CH.moves(n).find(m => CH.uci(m) === l.m); mated = l.cp > 9000; d = -l.cp / 100 - 0; } else { const a = CH.search(n, 2); e = a.line[0]; mated = a.v > 900; d = -a.v; }
    const pc = e && NAME[n.b[e.f].toLowerCase()], hit = e && n.b[e.t], ans = e ? `${side(!Z.me)}'s ${pc} ${hit ? "takes your " + NAME[hit.toLowerCase()] : `goes to ${CH.SQ(e.t)}`}` : "", chk = e && CH.check(CH.make(n, e)) ? " with check" : "";
    zt = setTimeout(alive(() => { if (e) go1(e); Z.busy = false; Z.bad = true;
      Z.msg = !e ? "Not that one: that's a draw." : mated ? `Not that one. ${ans}${chk}, and you can't stop the mate.` : l ? (d < -1 ? `Not that one. After ${ans.replace(/^./, c => c)}${chk}, ${side(!Z.me)} is clearly better.` : d < 1 ? `Not that one. After ${ans}${chk}, the game is about even. There is a stronger move.` : `You'd still be better after ${ans}${chk}, but there is something much stronger.`) : `Not that one. ${ans}${chk}. There is a stronger move.`;
      haptic("reject"); paint(); }), Math.max(0, 650 - (performance.now() - at)));
  }
  function won(mate) { const g = -CH.search(Z.s, 2).v - Z.base; Z.done = true; Z.msg = ((mate ? "Checkmate. " : g > .5 ? `Right, you win ${worth(g)}. ` : "Right. ") + (IDEA[Z.th] || "")).trim(); log(Z.clean); haptic("confirm"); paint(); }
  function puzzleAct(a) {
    if (a === "next") return load(Z.n + 1).then(paint);
    if (Z.back) back();
    if (a === "show") { Z.busy = true; log(false); paint(); const run = alive(() => { if (Z.k >= Z.sol.length) { Z.busy = false; Z.done = true; Z.msg = IDEA[Z.th] || ""; return paint(); } go1(mv(Z.sol[Z.k++])); paint(); zt = setTimeout(run, 900); }); zt = setTimeout(run, 400); return; } paint();
  }
  const promo = L => `<div class="promo">${L.map(x => `<button type="button" class="btn" data-pr="${x.p}" aria-label="${NAME[x.p]}">${cap(NAME[x.p])}</button>`).join("")}</div>`;
  function puzzleHTML() {
    const to = Z.sel >= 0 ? CH.moves(Z.s).filter(x => x.f === Z.sel).map(x => x.t) : [];
    return `<div class="kick sp"><span>${Z.n ? "Practice" : "Today's puzzle"}</span><span>${Z.done ? "" : `${side(Z.me)} · move ${(Z.k + 1 >> 1) + 1} of ${Z.sol.length + 1 >> 1}`}</span></div>${chessBoard({ b: Z.s.b, me: Z.me, sel: Z.sel, to, last: Z.last, check: CH.check(Z.s) ? GAMES.chess.king(Z.s) : -1 })}
      ${Z.pick ? promo(Z.pick) : `<p class="fb" aria-live="polite">${Z.msg}</p>`}${Z.done ? `<button type="button" class="btn go" data-z="next">Another puzzle</button>` : Z.bad ? `<div class="two"><button type="button" class="btn" data-z="again">Try again</button><button type="button" class="btn" data-z="show">Show me</button></div>` : ""}`;
  }
  // ----- a full game -----
  const save = () => jset("brain." + G.g, { m: G.m, me: G.me, lv: G.lv });
  function openGame(g) {
    const o = jget("brain." + g) || {}, { R } = GAMES[g]; G = { g, m: [], hist: [R.first()], me: o.me !== false, lv: Math.min(LEVELS.length - 1, o.lv ?? 1), sel: -1, last: null, over: null, busy: false, err: "", pick: null };
    for (const u of o.m || []) { const x = R.moves(G.hist.at(-1)).find(y => R.uci(y) === u); if (!x) break; push(x); } G.over = R.over(G.hist); reply();
  }
  const push = x => { const { R } = GAMES[G.g]; G.m.push(R.uci(x)); G.hist.push(R.make(G.hist.at(-1), x)); G.last = x; G.sel = -1; G.over = R.over(G.hist); };
  async function reply() {
    const { R } = GAMES[G.g], s = G.hist.at(-1), me = G; if (G.over || s.w === G.me) return; G.busy = true; G.err = ""; const n = G.m.length, at = performance.now();
    try { const u = await eng(G.g).move("startpos", G.m, G.lv); if (G !== me || G.m.length !== n) return; const x = R.moves(s).find(y => R.uci(y) === u); if (!x) throw new Error("no move"); await new Promise(r => setTimeout(r, Math.max(0, 350 - (performance.now() - at)))); if (G !== me || G.m.length !== n) return; push(x); save(); haptic(G.over ? "confirm" : "minor"); }
    catch (e) { console.error("engine", e); if (G !== me) return; G.err = "The opponent did not start."; } G.busy = false; if (visible()) paint();
  }
  let shown = null; const visible = () => shown === "game" || shown === "xq";
  function tapGame(i) {
    const { R } = GAMES[G.g], s = G.hist.at(-1); if (G.busy || G.over || G.pick || s.w !== G.me) return; const p = s.b[i], own = p && (p < "a") === G.me; if (own) { G.sel = G.sel === i ? -1 : i; haptic("select"); return paint(); } if (G.sel < 0) return;
    const L = R.moves(s).filter(x => x.f === G.sel && x.t === i); if (!L.length) { G.sel = -1; return paint(); } if (L.length > 1) { G.pick = L; return paint(); } mine(L[0]);
  }
  const mine = x => { G.pick = null; push(x); haptic(G.over ? "confirm" : "press"); save(); reply(); paint(); };
  function gameAct(a) {
    if (a === "undo") { eng(G.g).stop(); let n = G.m.length; if (!n) return; do n--; while (n > 0 && (n % 2 === 0) !== G.me); G.m.length = n; G.hist.length = n + 1; const u = G.m.at(-1); G.last = u ? { f: GAMES[G.g].R.IX(u), t: GAMES[G.g].R.IX(u.slice(2)) } : null; G.over = null; G.busy = false; G.sel = -1; G.pick = null; }
    else if (a === "new" || a === "side") { eng(G.g).stop(); const g = G.g; jset("brain." + g, { m: [], me: a === "side" ? !G.me : G.me, lv: G.lv }); openGame(g); }
    else if (a === "retry") G.err = ""; else { G.lv = Math.max(0, Math.min(LEVELS.length - 1, G.lv + +a)); }
    save(); reply(); paint();
  }
  function gameHTML() {
    const { R, draw, king, sides } = GAMES[G.g], s = G.hist.at(-1), to = G.sel >= 0 ? R.moves(s).filter(x => x.f === G.sel).map(x => x.t) : [], o = G.over;
    const say = G.err ? G.err : o ? `${o.why}. ${o.win === null ? "Draw." : o.win === G.me ? "You win." : "You lose."}` : G.busy ? "Thinking…" : "";
    return `<div class="kick sp"><span>You are ${sides[G.me ? 0 : 1]}</span><span class="lvl"><button type="button" data-g="-1" aria-label="Easier" ${G.lv ? "" : "disabled"}>−</button>Level ${G.lv + 1}<button type="button" data-g="1" aria-label="Harder" ${G.lv < LEVELS.length - 1 ? "" : "disabled"}>+</button></span></div>${draw({ b: s.b, me: G.me, sel: G.sel, to, last: G.last, check: R.check(s) ? king(s) : -1 })}
      ${G.pick ? promo(G.pick) : `<p class="fb one" aria-live="polite">${say}</p>`}<div class="three">${G.err ? `<button type="button" class="btn" data-g="retry">Try again</button>` : `<button type="button" class="btn" data-g="undo" ${G.m.length > (G.me ? 0 : 1) ? "" : "disabled"}>Undo</button>`}<button type="button" class="btn" data-g="side">Switch sides</button><button type="button" class="btn${o ? " go" : ""}" data-g="new">New game</button></div>`;
  }
  // small still pictures of where things stand, for the desktop page
  const still = h => h.replace(/<(\/?)button/g, "<$1span").replace(/ (?:data-q|type|role|aria-label)="[^"]*"/g, "");
  async function pictures() {
    const L = await puzzles(), wd = (new Date(today() + "T12:00:00").getDay() + 6) % 7, set = L[wd], [, fen, line] = set[Math.floor(dayNo(today()) / 7) * 7 % set.length], l = mv(line.split(" ")[0]), s = CH.make(CH.fromFen(fen), l), o = jget("brain.xq") || {}; let x = XQ.first();
    for (const u of o.m || []) { const m = XQ.moves(x).find(y => XQ.uci(y) === u); if (!m) break; x = XQ.make(x, m); } return { chess: still(chessBoard({ b: s.b, me: s.w })), xq: still(xqBoard({ b: x.b, me: o.me !== false })) };
  }
  return {
    pictures, solvedToday, get tab() { return tab; },
    async open(k) { shown = k === "xq" ? "xq" : tab; if (shown === "puzzle") { if (!Z || Z.d !== today()) await load(0); } else if (!G || G.g !== (k === "xq" ? "xq" : "chess")) openGame(k === "xq" ? "xq" : "chess"); },
    leave() { shown = null; }, html: () => (shown === "xq" ? gameHTML() : `<div class="seg s2">${[["puzzle", "Puzzle"], ["game", "Play"]].map(([v, n]) => `<button type="button" data-ct="${v}" class="${tab === v ? "on" : ""}">${n}</button>`).join("")}</div>${tab === "puzzle" ? puzzleHTML() : gameHTML()}`),
    async act(d) { if (d.ct) { tab = d.ct; await this.open("chess"); paint(); } else if (d.q !== undefined) (shown === "puzzle" ? tapPuzzle : tapGame)(+d.q); else if (d.z) puzzleAct(d.z); else if (d.g) gameAct(d.g); else if (d.pr) { const Q = shown === "puzzle" ? Z : G, x = Q.pick.find(y => y.p === d.pr); Q.pick = null; shown === "puzzle" ? play1(x) : mine(x); } },
  };
}
