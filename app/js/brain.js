// Brain: 成語 and 詩詞名言 of the day with recall, ten questions of mental math, chess, sudoku, the reader and the daily article.
// One module for the phone (its fifth tab, lite.js) and the web (its own tab, main.js). The phone writes the log, the web only shows it:
// there, math and recall are practice and the streak is the phone's (brainlog.js).
import { ymd, addDays, esc } from "./util.js";
import { haptic } from "./haptic.js";
import { dailyLists, idiomOf, verseOf, short, sourceOf } from "./daily.js";
import { brainStore, streak, mathSet, median, recallSet, rng, OPS } from "./brainlog.js";
import { readToday, readAhead, articleOf } from "./dailyread.js";
import { openReader, closeReader, readerOpen, speed, words as countWords } from "./brainreader.js";
import { initBoards, XQ_READY } from "./brainchess.js";
import { KINDS, native, prefs, setPref, sendNotes, allowed, ask, openSettings } from "./brainnotes.js";
import * as SD from "./sudoku.js";

const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const ICON = {
  chess: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><circle cx="24" cy="13" r="6"/><path d="M19 19h10l2 16H17zM13 41h22l-3-6H16z"/></svg>',
  xq: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" stroke-width="2.4"/><text x="24" y="32" font-size="23" font-weight="700" text-anchor="middle" fill="currentColor" font-family="Noto Serif TC,Noto Serif CJK TC,Songti TC,serif">帥</text></svg>',
  reader: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 13h34M7 21h12M29 21h12M7 29h34M7 37h20" opacity=".45"/><path d="M21 21h6" stroke-width="5"/></svg>',
  sudoku: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="6" y="6" width="36" height="36" rx="4"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36"/></svg>' };
const UP = { home: null, words: "home", math: "home", chess: "home", xq: "home", sudoku: "home", reader: "home", read: "home", notes: "home", pace: "reader" };

export function initBrain(root, { demo = false, write = true, onTrouble = () => {} } = {}) {
  root.classList.add("br"); let page = "home", L = null, today = ymd(new Date()), shown = false, err = "";
  const store = brainStore({ demo, write, today, onChange: () => { sendNotes(store.entries); if (shown && (page === "home" || page === "words")) paint(); }, onStatus: (t, bad) => { err = bad ? t : ""; onTrouble(err); if (shown && page === "home") paint(); } });
  const paint = () => { if (!shown) return; root.innerHTML = (UP[page] ? `<button type="button" class="back" data-go="${UP[page]}">‹ ${UP[page] === "reader" ? "Reader" : "Brain"}</button>` : "") + PAGE[page](); };
  const boards = initBoards(paint, { store, today: () => today });
  async function go(k, top = true) {
    if (!(k in UP) || (k === "xq" && !XQ_READY) || (k === "notes" && !native())) k = "home"; boards.leave(); page = k;
    const d = ymd(new Date()); if (d !== today) { today = d; M = null; A = null; }
    try { L = L || await dailyLists(); if (k === "chess" || k === "xq") await boards.open(k); if (k === "sudoku") await openS(); if (k === "math") startMath(); if (k === "read") loadRead(); if (k === "notes") allowed().then(x => { perm = x; if (page === "notes") paint(); }, e => { perm = { error: String(e.message || e) }; paint(); }); if (k === "home" && !A) articleOf(today).then(a => { A = A || a; if (page === "home") paint(); }, () => {}); if (k === "words") loadSource(); }
    catch (e) { console.error("brain", e); if (page === k) root.innerHTML = `<button type="button" class="back" data-go="home">‹ Brain</button><p class="bad">Could not load: ${esc(e.message || String(e))}</p>`; return; }
    if (page !== k) return; paint(); if (top) scrollTo(0, 0);
  }

  // ---------- home ----------
  const run = () => { const n = streak(store.entries, today); return n ? `${n}-day streak` : ""; }, mathDone = () => store.entries.some(e => e.k === "math" && e.d === today);
  function home() {
    const i = idiomOf(L, today), v = verseOf(L, today), md = mathDone(), rc = recallSet(store.entries, L, today);
    return `<div class="bh"><button type="button" class="card tap" data-go="words"><span class="kick sp"><span>每日成語</span><span>${write && rc.next.length ? rc.next.length + " to recall ›" : "›"}</span></span><span class="han">${i.w}</span><span class="p">${esc(short(i))}</span></button>
      <button type="button" class="card tap" data-go="words"><span class="kick sp"><span>每日${v.k}</span><span>›</span></span><span class="han v">${esc(v.s).replace(/，/g, "，<wbr>")}</span></button>
      <div class="card"><div class="kick sp"><span>Math</span><span>${run()}</span></div><button type="button" class="btn ${md ? "" : "go"}" data-go="math">${md ? "Done today · practise more" : "Start"}</button></div>
      <button type="button" class="card tap" data-go="read"><span class="kick sp"><span>Daily read</span><span>${A ? esc(A.topic) : ""} ›</span></span><span class="ttl">${A ? esc(A.title) : "&nbsp;"}</span></button></div>
      <div class="g4">${[["chess", "Chess"], ["xq", "象棋"], ["sudoku", "Sudoku"], ["reader", "Reader"]].filter(x => x[0] !== "xq" || XQ_READY).map(([g, n]) => `<button type="button" class="card tap" data-go="${g}">${ICON[g]}${n}</button>`).join("")}</div>
      ${native() ? `<button type="button" class="card tap rowb" data-go="notes"><span>Notifications</span><span${perm && !perm.granted ? ' class="bad">Off' : ">"} ›</span></button>` : ""}${err ? `<p class="bad">Brain log: ${esc(err)}</p>` : ""}`;
  }

  // ---------- words ----------
  let src = null, srcOf = "", openN = false, openX = false, openR = false, ri = -1, rOpen = false, practice = [];
  async function loadSource() { const w = idiomOf(L, today).w; if (srcOf === w) return; src = null; srcOf = w; openN = openX = openR = false; try { src = await sourceOf(L, w); } catch (e) { console.error(e); } if (page === "words") paint(); }
  const lines = t => t.split("\n").map(x => `<p>${esc(x)}</p>`).join("");
  const passage = t => esc(t).replace(/‹‹/g, "<i>").replace(/››/g, "</i>").replace(/\[(\d+)\]/g, "<sup>$1</sup>").split("\n").join("<br>");
  function sourceCard() {
    if (!src) return ""; return `<div class="card"><div class="kick">典源</div><div class="srct">${esc(src.s)}</div>${src.p ? `<div class="psg">${passage(src.p)}</div>` : ""}<div class="two">${src.x ? `<button type="button" class="btn${openX ? " onb" : ""}" data-src="x" aria-expanded="${openX}">典故說明</button>` : ""}${src.n ? `<button type="button" class="btn${openN ? " onb" : ""}" data-src="n" aria-expanded="${openN}">注解</button>` : ""}</div>
      ${openX ? `<div class="more">${lines(src.x)}</div>` : ""}${openN ? `<div class="more">${lines(src.n)}</div>` : ""}${src.r ? `<button type="button" class="lnk" data-src="r" aria-expanded="${openR}">參考資料 ${openR ? "−" : "+"}</button>${openR ? `<div class="more">${lines(src.r)}</div>` : ""}` : ""}</div>`;
  }
  function recallCard() {
    const r = recallSet(store.entries, L, today), done = write ? r.done : practice.length, q = write ? r.next : r.next.filter(x => !practice.includes(x.w)), x = q[0];
    return `<div class="card"><div class="kick sp"><span>Recall</span><span>${x ? `${done + 1} / ${done + q.length}` : ""}</span></div>${x ? `<div class="rc"><div class="han">${x.w}</div><p>${rOpen ? esc(short(x)) : ""}</p></div>${rOpen ? `<div class="two"><button type="button" class="btn" data-r="0">Missed it</button><button type="button" class="btn" data-r="1">Knew it</button></div>` : `<button type="button" class="btn" data-r="s">Show meaning</button>`}` : `<p style="margin-top:10px">Done for today</p>`}</div>`;
  }
  function words() {
    const i = idiomOf(L, today), v = verseOf(L, today);
    return `<div class="col"><div class="card"><div class="kick">每日成語</div><div class="han">${i.w}</div>${lines(i.d)}</div>${sourceCard()}<div class="card"><div class="kick">每日${v.k}</div><div class="han v">${esc(v.s).replace(/，/g, "，<wbr>")}</div><p>${esc(v.a)}〈${esc(v.t)}〉</p><p>${esc(v.m)}</p></div></div><div class="col">${recallCard()}
      <div class="card"><div class="kick" style="margin-bottom:10px">Recent</div>${[1, 2, 3, 4, 5].map(n => { const d = addDays(today, -n), x = idiomOf(L, d); return `<button type="button" class="li" data-o="${n}" aria-expanded="${ri === n}"><span>${n === 1 ? "Yesterday" : new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span><b>${x.w}</b>${ri === n ? `<p>${esc(short(x))}</p>` : ""}</button>`; }).join("")}</div><p class="cr">${esc(L.credit)}</p></div>`;
  }

  // ---------- math ----------
  let M = null, round = 0;
  function startMath() {
    if (M && !M.over) { M.t = performance.now(); return; } const day = !mathDone() && write, saved = day && jget("brain.math"); if (!day) round++;
    M = saved?.d === today && !demo ? { ...saved, s: "", show: false } : { d: today, day, q: mathSet(store.entries, today, day ? 0 : round), i: 0, s: "", miss: [], log: [], run: 0, show: false }; M.t = performance.now();
  }
  const keep = () => { if (M.day && !demo) jset("brain.math", M); };
  function miss(q) { M.show = true; M.run = 0; if (!q.again) M.q.push({ ...q, again: true }); M.miss.push(q); haptic("reject"); }
  function key(k) {
    const q = M?.q[M.i]; if (!q) return; if (M.show) { if (k === "Next") { M.show = false; M.s = ""; M.i++; M.t = performance.now(); finish(); } return paint(); }
    if (k === "Skip") miss(q); else if (k === "⌫") M.s = M.s.slice(0, -1); else if (/^\d$/.test(k)) M.s += k; else return;
    if (!M.show && M.s && +M.s === q.x) { M.run++; if (!q.again) M.log.push({ o: q.o, s: Math.min(60, (performance.now() - M.t) / 1000) }); M.i++; M.s = ""; M.t = performance.now(); haptic("minor"); finish(); }
    else if (!M.show && k !== "⌫" && M.s.length >= String(q.x).length) miss(q); keep(); paint();
  }
  const result = m => Object.fromEntries(OPS.map(o => { const n = m.q.filter(q => q.o === o && !q.again), t = median(m.log.filter(l => l.o === o).map(l => l.s)); return [o, [n[0].l, n.length, t == null ? null : Math.round(t * 10) / 10, m.miss.filter(q => q.o === o && !q.again).length]]; }));
  function finish() { if (M.i < M.q.length) return; M.over = true; M.res = result(M); if (M.day) { store.add({ id: "math-" + today, d: today, k: "math", r: M.res }); try { localStorage.removeItem("brain.math"); } catch {} } haptic("confirm"); }
  const f1 = x => (x == null ? "—" : x.toFixed(1).padStart(4, "0"));
  function math() {
    if (M.over) { const wk = store.entries.filter(e => e.k === "math" && e.d < today && e.d >= addDays(today, -7));
      return `<div class="card"><div class="kick sp"><span>Math</span><span>${run()}</span></div><table><tr><th></th><th>Seconds each</th><th>Last 7 days</th><th>Missed</th></tr>${OPS.map(o => `<tr><td>${o}</td><td>${f1(M.res[o][2])}</td><td>${f1(median(wk.map(e => e.r?.[o]).filter(x => x && x[2] != null && x[0] === M.res[o][0]).map(x => x[2])))}</td><td>${M.res[o][3]}</td></tr>`).join("")}</table></div><div class="two"><button type="button" class="btn" data-m="more">Practise more</button><button type="button" class="btn go" data-go="home">Done</button></div>`; }
    const q = M.q[M.i];
    return `<div class="kick sp"><span>Math</span><span>${M.i + 1} / ${M.q.length}</span></div><div class="q">${q.a} ${q.o} ${q.b}</div><div class="kick mid">${M.run > 2 ? M.run + " in a row" : ""}</div><div class="ans${M.show ? " bad" : ""}" aria-live="polite">${M.show ? q.x : M.s || "&nbsp;"}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "⌫", 0, M.show ? "Next" : "Skip"].map(k => `<button type="button" data-k="${k}"${k === "⌫" ? ' aria-label="Delete"' : ""}>${k}</button>`).join("")}</div>`;
  }

  // ---------- sudoku ----------
  // One line of puzzles, each a little harder. A solved one is never asked again: the phone logs it, and what is solved here also counts here.
  // Number 1 was solved by the owner before there were numbers, so everybody starts at 2.
  let SQ = null, sd = null, here = demo ? 0 : jget("brain.sdn") || 0;
  const solvedS = () => sd.g.every((x, i) => x === sd.sol[i]), lastS = () => store.entries.reduce((n, e) => (e.k === "sudoku" ? Math.max(n, e.n) : n), Math.max(1, here));
  function nextS() {
    const n = lastS() + 1; if (n > SQ.length) { sd = null; return; } const g = [...SQ[n - 1]].map(Number), o = demo ? null : jget("brain.sdg"), was = o?.n === n && o.g?.length === 81 && g.every((x, i) => !x || o.g[i] === x) ? o : null;
    sd = { n, g: was ? was.g : [...g], sol: SD.solve(g, 1).first, given: g.map(Boolean), note: was?.note || Array(81).fill(0), undo: was?.undo || [], sel: -1, pen: !!was?.pen, hint: null };
  }
  async function openS() { if (!SQ) { const r = await fetch("data/sudoku.json"); if (!r.ok) throw new Error("sudoku " + r.status); SQ = await r.json(); } if (!sd || sd.n <= lastS()) nextS(); }
  function winS() { here = Math.max(here, sd.n); if (!demo) jset("brain.sdn", here); store.add({ id: "sudoku-" + sd.n, d: today, k: "sudoku", n: sd.n }); haptic("confirm"); }
  function sudoku() {
    if (!sd) return `<p class="fb">All ${SQ.length} solved.</p>`; const { g, sel, hint } = sd, v = sel >= 0 ? g[sel] : 0, near = sel >= 0 ? new Set(SD.peers[sel]) : new Set(), hc = new Set(hint ? hint.cells : []), full = solvedS();
    return `<div class="sdw"><div class="kick sp"><span>Number ${sd.n}</span><span>of ${SQ.length}</span></div>
      <div class="sd">${g.map((x, i) => `<button type="button" data-c="${i}" aria-label="row ${(i / 9 | 0) + 1} column ${i % 9 + 1}${x ? ", " + x : ""}" class="${sd.given[i] ? "g " : ""}${i % 9 === 2 || i % 9 === 5 ? "r " : ""}${(i / 9 | 0) === 2 || (i / 9 | 0) === 5 ? "b " : ""}${hint ? (hint.at === i ? "on " : hc.has(i) ? "hc " : "") : sel === i ? "on " : v && x === v ? "sm " : near.has(i) ? "nr " : ""}${x && x !== sd.sol[i] ? "bad" : ""}">${x || (sd.note[i] ? `<span class="nt9">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<i>${sd.note[i] >> n & 1 ? n : ""}</i>`).join("")}</span>` : "")}</button>`).join("")}</div>
      <p class="fb" aria-live="polite">${full ? "Solved." : hint ? hint.say : ""}</p>${full ? `<button type="button" class="btn go" data-sx="next">${sd.n < SQ.length ? "Number " + (sd.n + 1) : "Done"}</button>` : hint ? `<div class="two"><button type="button" class="btn" data-sx="fill">${hint.put ? "Fill it in" : "Clear it"}</button><button type="button" class="btn" data-sx="ok">Got it</button></div>` : `<div class="np">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => { const k = 9 - g.filter(x => x === n).length; return `<button type="button" data-n="${n}" class="${k < 1 ? "off" : ""}">${n}<small>${k > 0 ? k : ""}</small></button>`; }).join("")}</div><div class="tools">${[["pen", "Notes"], ["undo", "Undo"], ["del", "Erase"], ["hint", "Hint"]].map(([a, n]) => `<button type="button" class="btn${a === "pen" && sd.pen ? " onb" : ""}" data-sx="${a}"${a === "pen" ? ` aria-pressed="${sd.pen}"` : ""}>${n}</button>`).join("")}</div>`}</div>`;
  }
  const mark = () => sd.undo.push([[...sd.g], [...sd.note]]), sdSave = () => { if (!demo) jset("brain.sdg", { n: sd.n, g: sd.g, note: sd.note, pen: sd.pen, undo: sd.undo.slice(-30) }); };
  const put = (i, n) => { mark(); sd.g[i] = n; sd.note[i] = 0; if (n === sd.sol[i]) for (const p of SD.peers[i]) sd.note[p] &= ~(1 << n); };
  function num(n) { const i = sd.sel; if (sd.hint || i < 0 || sd.given[i] || solvedS()) return; if (sd.pen && !sd.g[i]) { mark(); sd.note[i] ^= 1 << n; } else if (sd.g[i] === n) { mark(); sd.g[i] = 0; } else { put(i, n); if (solvedS()) winS(); } sdSave(); paint(); }
  function sx(a) {
    if (a === "next") { nextS(); paint(); scrollTo(0, 0); return; } if (solvedS()) return;
    const i = sd.sel; if (a === "pen") sd.pen = !sd.pen; else if (a === "undo") { const u = sd.undo.pop(); if (u) [sd.g, sd.note] = u; } else if (a === "del") { if (i >= 0 && !sd.given[i]) { mark(); sd.g[i] = 0; sd.note[i] = 0; } }
    else if (a === "hint") { const wrong = sd.g.findIndex((x, k) => x && x !== sd.sol[k]); if (wrong >= 0) { sd.sel = wrong; sd.hint = { at: wrong, cells: [], say: "This one is wrong. Clear it first.", clear: wrong }; } else { const g = [...sd.g], c = SD.cands(g), why = []; let h; while ((h = SD.step(g, c)) && !h.put) { why.push(h); SD.apply(g, c, h); } if (h) { const w = why.at(-1); sd.hint = { at: h.put[0], put: h.put, cells: w ? w.cells : h.cells, say: w ? w.say + " That leaves one option for the marked cell: " + h.put[1] + "." : h.say }; } } }
    else if (a === "fill") { const h = sd.hint; if (h.put) { put(...h.put); sd.sel = h.put[0]; if (solvedS()) winS(); } else { mark(); sd.g[h.clear] = 0; } sd.hint = null; } else sd.hint = null; sdSave(); paint();
  }

  // ---------- reader and the daily article ----------
  let text = jget("brain.text") || "", t0 = 0, A = null, readErr = "", readEnd = false;
  const wpm = `words a minute`, grab = () => { const x = root.querySelector("textarea"); if (x) { text = x.value; jset("brain.text", text.slice(0, 200000)); } return text.trim(); };
  const pacer = () => `<div class="wp"><button type="button" class="btn" data-w="-10" aria-label="Slower">−</button><b class="num">${speed.v} <small>${wpm}</small></b><button type="button" class="btn" data-w="10" aria-label="Faster">+</button></div>`;
  const reader = () => `<div class="nar"><textarea placeholder="Paste text" aria-label="Text to read">${esc(text)}</textarea>${pacer()}<button type="button" class="btn go" data-rd="go">Read</button><button type="button" class="btn" data-rd="pace" style="margin-top:10px">Find my speed</button></div>`;
  const pace = () => `<div class="nar"><div class="pg">${esc(text.trim())}</div><button type="button" class="btn go" data-rd="done" style="margin-top:14px">Finished reading</button></div>`;
  async function loadRead() { if (A?.open) return; readErr = ""; readEnd = false; try { A = await readToday(today); } catch (e) { readErr = navigator.onLine === false ? "This one needs an internet connection the first time." : "Could not get today's article: " + (e.message || e); } if (page === "read") paint(); }
  const mins = t => { const s = countWords(t) / speed.v; return s < 1 ? "under a minute" : Math.round(s) + " min"; };
  function read() {
    if (!A?.open) return `<div class="nar">${readErr ? `<p class="bad">${esc(readErr)}</p><button type="button" class="btn" data-rd="retry" style="margin-top:12px">Try again</button>` : `<p>Loading…</p>`}</div>`;
    return `<div class="nar"><div class="card"><div class="kick">${esc(A.topic)}</div><div class="ttl big">${esc(A.title)}</div><p class="cl">${esc(A.open.split("\n\n")[0])}</p></div>${pacer()}<button type="button" class="btn ${readEnd ? "" : "go"}" data-rd="open">Read the opening · ${mins(A.open)}</button>${A.rest ? `<button type="button" class="btn ${readEnd ? "go" : ""}" data-rd="rest" style="margin-top:10px">Read the rest · ${mins(A.rest)}</button>` : ""}<p class="cr"><a href="${esc(A.url)}" target="_blank" rel="noopener">Wikipedia</a>, CC BY-SA 4.0</p></div>`;
  }
  function rd(a) {
    if (a === "go") { if (grab()) openReader(text); } else if (a === "pace") { if (grab()) { t0 = performance.now(); page = "pace"; paint(); scrollTo(0, 0); } } else if (a === "done") { speed.v = countWords(text) / ((performance.now() - t0) / 60000); page = "reader"; paint(); }
    else if (a === "retry") { loadRead(); paint(); } else if (a === "open") openReader(A.open, { onClose: end => { if (end) readEnd = true; if (page === "read") paint(); } }); else if (a === "rest") openReader(A.rest, { onClose: () => page === "read" && paint() });
  }

  // ---------- notifications (phone only) ----------
  let perm = null; const hm = m => String(m / 60 | 0).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  function notes() {
    const S = prefs(); return `<div class="nar">${perm && !perm.granted ? `<div class="card"><p class="bad">${perm.error ? esc(perm.error) : "Notifications are off for this app."}</p><button type="button" class="btn go" data-na="${perm.blocked ? "settings" : "ask"}" style="margin-top:12px">${perm.blocked ? "Open Android settings" : "Allow notifications"}</button></div>` : ""}
      <div class="card nl">${KINDS.map(([k, n]) => `<div class="nrow"><span>${n}</span><input type="time" value="${hm(S[k][1])}" data-nt="${k}" aria-label="${n} time" ${S[k][0] ? "" : "disabled"}><button type="button" class="sw${S[k][0] ? " on" : ""}" role="switch" aria-checked="${!!S[k][0]}" aria-label="${n}" data-ns="${k}"><i></i></button></div>`).join("")}</div></div>`;
  }
  async function permit(a) { try { perm = a === "settings" ? (await openSettings(), perm) : await ask(); } catch (e) { perm = { error: String(e.message || e) }; } if (page === "notes" || page === "home") paint(); }

  const PAGE = { home, words, math, chess: () => `<div class="bd">${boards.html()}</div>`, xq: () => `<div class="bd">${boards.html()}</div>`, sudoku, reader, pace, read, notes };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-q],button"); if (!b || b.disabled) return; const d = b.dataset;
    if (d.go) { if (page === "reader") grab(); go(d.go); } else if (d.k) key(d.k); else if (d.m) { startMath(); paint(); }
    else if (d.c) { if (!sd.hint) { sd.sel = sd.sel === +d.c ? -1 : +d.c; paint(); } } else if (d.n) num(+d.n); else if (d.sx) sx(d.sx);
    else if (d.src) { if (d.src === "x") openX = !openX; else if (d.src === "n") openN = !openN; else openR = !openR; paint(); } else if (d.o) { ri = ri === +d.o ? -1 : +d.o; paint(); }
    else if (d.r) { if (d.r === "s") rOpen = true; else { const w = b.closest(".card").querySelector(".han").textContent; rOpen = false; if (write) store.add({ id: `recall-${today}-${w}`, d: today, k: "recall", w, ok: d.r === "1" }); else practice.push(w); } paint(); }
    else if (d.rd) rd(d.rd); else if (d.w) { if (page === "reader") grab(); speed.v = speed.v + +d.w; paint(); } else if (d.ns) { const [on, m] = prefs()[d.ns]; setPref(d.ns, [on ? 0 : 1, m]); haptic("toggle"); sendNotes(store.entries); paint(); if (!on && perm && !perm.granted && !perm.blocked) permit("ask"); } else if (d.na) permit(d.na);
    else boards.act(d);
  });
  root.addEventListener("change", e => { const k = e.target.dataset?.nt; if (!k || !e.target.value) return; const [h, m] = e.target.value.split(":").map(Number); setPref(k, [1, h * 60 + m]); sendNotes(store.entries); });
  addEventListener("keydown", e => {
    if (!shown || readerOpen() || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
    if (page === "math" && !M.over) { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === "Backspace") key("⌫"); else if (e.key === "Enter") { e.preventDefault(); key(M.show ? "Next" : "Skip"); } else return; }
    else if (page === "sudoku" && sd) { const i = sd.sel, mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (/^[1-9]$/.test(e.key)) num(+e.key); else if (e.key === "Backspace" || e.key === "Delete") sx("del"); else if (e.key === "n") sx("pen"); else if (mv && !sd.hint) { sd.sel = i < 0 ? 40 : (i + mv + 81) % 81; paint(); } else return; } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  return {
    show(sub) { shown = true; go(sub && sub in UP ? sub : page, !!sub); }, hide() { shown = false; boards.leave(); closeReader(); },
    back() { if (closeReader()) return true; if (!shown || page === "home") return false; if (page === "reader") grab(); go(UP[page]); return true; },
    pull: () => store.pull(), start() { sendNotes(store.entries); if (!demo) readAhead(today); if (native() && !demo && !jget("brain.asked")) { jset("brain.asked", 1); permit("ask"); } else if (native()) allowed().then(x => { perm = x; if (page === "home") paint(); }, e => console.warn("notifications", e)); },
    get entries() { return store.entries; },
  };
}
