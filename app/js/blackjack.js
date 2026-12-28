// Blackjack with play money that teaches: after every move it says whether it was the best one and what it is worth.
// Casino rules: six decks, dealer stands on every 17 and checks for blackjack first, blackjack pays 3 to 2, insurance pays 2 to 1,
// double on any two cards (also after a split), split up to four hands, split aces get one card each and are split once.
// odds() is quick and makes the chart. exact() is what the advice uses: every card that is drawn leaves the shoe, as on a real table.
export const val = c => Math.min(10, c.r);
export const total = cs => { let t = cs.reduce((a, c) => a + val(c), 0), s = cs.some(c => c.r === 1) && t <= 11; return { t: s ? t + 10 : t, s }; };
const add = (t, s, c) => { if (c === 1 && t + 11 <= 21) { t += 11; s = true; } else t += c; if (t > 21 && s) { t -= 10; s = false; } return [t, s]; };
export function odds(cards, up, can = {}) {
  const w = Array(11).fill(24); w[0] = 0; w[10] = 96; for (const c of [...cards, up]) w[val(c)]--; const n = w.reduce((a, b) => a + b), p = w.map(x => x / n), u = val(up), D = {}, H = {};
  const deal = (t, s) => { if (t >= 17) return t > 21 ? { b: 1 } : { [t]: 1 }; const k = t + (s ? "s" : ""); if (D[k]) return D[k]; const o = {}; for (let c = 1; c < 11; c++) { const r = deal(...add(t, s, c)); for (const x in r) o[x] = (o[x] || 0) + p[c] * r[x]; } return D[k] = o; };
  const no = u === 1 ? 10 : u === 10 ? 1 : 0, live = 1 - (no ? p[no] : 0), end = {}, a = u === 1 ? [11, true] : [u, false];
  for (let c = 1; c < 11; c++) if (c !== no) { const r = deal(...add(...a, c)); for (const x in r) end[x] = (end[x] || 0) + p[c] / live * r[x]; }
  const stand = t => t > 21 ? -1 : (end.b || 0) + [17, 18, 19, 20, 21].reduce((e, d) => e + (end[d] || 0) * Math.sign(t - d), 0);
  const hit = (t, s) => { const k = t + (s ? "s" : ""); if (H[k] != null) return H[k]; let e = 0; for (let c = 1; c < 11; c++) { const [x, y] = add(t, s, c); e += p[c] * (x > 21 ? -1 : Math.max(stand(x), hit(x, y))); } return H[k] = e; };
  const dbl = (t, s) => { let e = 0; for (let c = 1; c < 11; c++) e += p[c] * stand(add(t, s, c)[0]); return 2 * e; };
  const { t, s } = total(cards), ev = { stand: stand(t), hit: hit(t, s) }; if (can.double) ev.double = dbl(t, s);
  if (can.split) { const v = val(cards[0]), b = v === 1 ? [11, true] : [v, false]; let e = 0; for (let c = 1; c < 11; c++) { const [x, y] = add(...b, c); e += p[c] * (v === 1 ? stand(x) : Math.max(stand(x), hit(x, y), dbl(x, y))); } ev.split = 2 * e; }
  const best = Object.keys(ev).reduce((x, y) => ev[y] > ev[x] + 1e-9 ? y : x); return { ev, best, bust: end.b || 0 };
}

export function exact(cards, up, can = {}) {
  const w = Array(11).fill(24); w[0] = 0; w[10] = 96; let n = 312; for (const c of [...cards, up]) { w[val(c)]--; n--; } const u = val(up), no = u === 1 ? 10 : u === 10 ? 1 : 0, D = new Map(), H = new Map();
  const dealer = () => { const k = w.join(); let o = D.get(k); if (o) return o; o = Array(23).fill(0); const go = (t, s, p, first) => { if (t >= 17 && !first) { o[t > 21 ? 22 : t] += p; return; } const m = first && no ? n - w[no] : n; for (let c = 1; c < 11; c++) { if (!w[c] || (first && c === no)) continue; const q = p * w[c] / m; w[c]--; n--; go(...add(t, s, c), q, false); w[c]++; n++; } }; go(u === 1 ? 11 : u, u === 1, 1, true); D.set(k, o); return o; };
  const stand = t => { if (t > 21) return -1; const o = dealer(); let e = o[22]; for (let d = 17; d < 22; d++) e += o[d] * Math.sign(t - d); return e; };
  const p = c => (!no ? w[c] / n : c === no ? w[c] / (n - 1) : w[c] / n * (n - 1 - w[no]) / (n - 1) * n / (n - w[no])), each = f => { let e = 0; for (let c = 1; c < 11; c++) if (w[c]) { const q = p(c); w[c]--; n--; e += q * f(c); w[c]++; n++; } return e; };   // the dealer's hidden card is known not to make blackjack
  const hit = (t, s) => { const k = w.join() + t + s; let v = H.get(k); if (v == null) H.set(k, v = each(c => { const [x, y] = add(t, s, c); return x > 21 ? -1 : x === 21 ? stand(21) : Math.max(stand(x), hit(x, y)); })); return v; }, dbl = (t, s) => 2 * each(c => stand(add(t, s, c)[0]));
  const { t, s } = total(cards), ev = { stand: stand(t), hit: hit(t, s) }; if (can.double) ev.double = dbl(t, s);
  if (can.split) { const v = val(cards[0]); ev.split = 2 * each(c => { const [x, y] = add(v === 1 ? 11 : v, v === 1, c); return v === 1 || x === 21 ? stand(x) : Math.max(stand(x), hit(x, y), dbl(x, y)); }); }
  const best = Object.keys(ev).reduce((x, y) => ev[y] > ev[x] + 1e-9 ? y : x); return { ev, best, bust: dealer()[22] };
}

// ---------- one hand, with the money ----------
// Pure rules, no screen: g.bank is what is left after the bets on the table are taken from it.
export const MIN = 10, MAX = 1000, START = 1000;
export const newShoe = (rnd = n => { const m = 4294967296 - 4294967296 % n; let x; do x = crypto.getRandomValues(new Uint32Array(1))[0]; while (x >= m); return x % n; }) => { const a = []; for (let d = 0; d < 6; d++) for (let s = 0; s < 4; s++) for (let r = 1; r < 14; r++) a.push({ r, s }); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const take = g => ({ ...g.shoe.pop() });
export const needShuffle = g => !g.shoe || g.shoe.length < 78;   // the cut card is a quarter of the shoe from the end; after a shuffle the first card is burned
export function dealHand(g, bet) { if (needShuffle(g)) { g.shoe = newShoe(g.rnd); g.shoe.pop(); } g.bank -= bet; const a = take(g), d = take(g), b = take(g), e = take(g); g.D = [d, e]; g.H = [{ c: [a, b], bet }]; g.cur = 0; g.ins = 0; g.up = false; g.pay = null; g.at = val(d) === 1 ? "ins" : "play"; if (g.at === "play") peek(g); return g; }
export function insure(g, yes) { if (yes) { g.ins = g.H[0].bet / 2; g.bank -= g.ins; } g.at = "play"; peek(g); }
function peek(g) { if (total(g.D).t === 21) { g.at = "over"; g.up = true; pay(g); } else if (total(g.H[0].c).t === 21) { g.at = "over"; g.up = true; pay(g); } }
export const moves = g => { const h = g.H[g.cur], two = h.c.length === 2 && !h.ace && g.bank >= h.bet; return { double: two, split: two && g.H.length < 4 && val(h.c[0]) === val(h.c[1]) }; };
export function move(g, a) { const h = g.H[g.cur]; if (a === "split") { g.bank -= h.bet; const [x, y] = h.c, ace = x.r === 1; h.c = [x, take(g)]; h.ace = ace; g.H.splice(g.cur + 1, 0, { c: [y, take(g)], bet: h.bet, ace }); return skip(g); } if (a === "double") { g.bank -= h.bet; h.bet *= 2; h.c.push(take(g)); h.done = true; } else if (a === "hit") h.c.push(take(g)); else h.done = true; skip(g); }
function skip(g) { while (g.cur < g.H.length) { const h = g.H[g.cur]; if (!h.done && !h.ace && total(h.c).t < 21) return; g.cur++; } g.cur = g.H.length - 1; g.at = "dealer"; }
export const dealerDraws = g => g.H.some(h => total(h.c).t <= 21) && total(g.D).t < 17;
export const dealerCard = g => g.D.push(take(g));
export function pay(g) { const d = total(g.D).t, dbj = d === 21 && g.D.length === 2; g.at = "over"; g.up = true; g.insPay = g.ins && dbj ? g.ins * 3 : 0; g.bank += g.insPay;
  g.pay = g.H.map(h => { const t = total(h.c).t, bj = t === 21 && h.c.length === 2 && g.H.length === 1, back = t > 21 ? 0 : bj ? (dbj ? 1 : 2.5) : dbj ? 0 : d > 21 || t > d ? 2 : t === d ? 1 : 0; g.bank += back * h.bet; return (back - 1) * h.bet; }); return g; }

// ---------- the table ----------
// Hearts and diamonds are blue: red is kept for things that are wrong.
const SUIT = ["M12 2C9 7 3 10 3 15a4.6 4.6 0 0 0 8 3c0 2-.8 3-2 4h6c-1.200-1-2-2-2-4a4.600 4.600 0 0 0 8-3c0-5-6-8-9-13z", "M12 21.500C5 16 2 12.500 2 8.500A5.200 5.200 0 0 1 12 6a5.200 5.200 0 0 1 10 2.500c0 4-3 7.500-10 13z", "M12 1.500 20 12l-8 10.500L4 12z", "M12 2a4.700 4.700 0 0 0-4 7.200A4.700 4.700 0 1 0 11 17c0 2.500-.8 4-2 5h6c-1.200-1-2-2.500-2-5a4.700 4.700 0 1 0 3-7.800A4.700 4.700 0 0 0 12 2z"], RK = r => ["", "A", 2, 3, 4, 5, 6, 7, 8, 9, 10, "J", "Q", "K"][r];
export const cardH = (c, x = "", st = "") => { const s = `<svg viewBox="0 0 24 24"><path d="${SUIT[c.s]}"/></svg>`; return `<div class="pc ${c.s === 1 || c.s === 2 ? "b" : ""} ${x}"${st ? ` style="${st}"` : ""}><span>${RK(c.r)}${s}</span>${s}<span>${RK(c.r)}${s}</span></div>`; };
const KEY = "brain.bj", cash = n => Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0 });
export function openBlackjack(root) {
  let sv = null; try { sv = JSON.parse(localStorage.getItem(KEY)); } catch {} const g = { bank: START, bet: 25, right: 0, asked: 0, at: "bet", H: [], D: [], shoe: null, ...sv }, save = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch {} };
  let chart = false, gone = false, busy = false, veil = null, say = ["", ""], note = "", idn = Date.now(), nth = 0, warm = 0, known = {}; const seen = new Set(), $ = s => root.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
  root.innerHTML = `<div class="bj"><div class="tb"><div class="hn" id="dl"></div><div class="say" id="sy" aria-live="polite"></div><div class="hd" id="me"></div><div class="act" id="ac"></div><div class="mny" id="mn"></div></div><div class="sde" id="sd"></div></div>`;
  const NM = { hit: "Hit", stand: "Stand", double: "Double", split: "Split" }, ING = { hit: "hitting", stand: "standing", double: "doubling", split: "splitting" }, out = () => g.H.reduce((a, h) => a + h.bet, 0) + (BJ() ? 0 : g.ins || 0), open = () => g.at === "bet" || g.at === "over";
  const lab = c => { const t = total(c); return t.t > 21 ? `${t.t}, bust` : (t.s && t.t < 21 ? `${t.t - 10} or ${t.t}` : t.t); };
  const cardIn = (c, hide) => { const key = c.id = c.id || ++idn, fresh = !seen.has(key); seen.add(key); const st = fresh ? `animation-delay:${veil ? order(c) * STEP : nth++ * 110}ms` : ""; return hide ? `<div class="pc bk ${fresh ? "in" : peeking ? "pk" : ""}" style="${st}"></div>` : cardH(c, fresh || c.turn ? (c.turn = 0, "in") : "", st); };
  // The dealer's hands: one card at a time, you, dealer, you, dealer's face-down card; a look under an ace or a ten before you may play.
  const STEP = 300, order = c => [g.H[0].c[0], g.D[0], g.H[0].c[1], g.D[1]].indexOf(c), BJ = () => g.H.length === 1 && g.H[0].c.length === 2 && total(g.H[0].c).t === 21; let peeking = false;
  async function peekUnder() { peeking = true; paint(); await wait(1000); peeking = false; return !gone; }
  const best = () => { const h = g.H[g.cur], c = moves(g), k = [h.c.map(val).sort().join(), val(g.D[0]), c.double, c.split].join("|"); return known[k] = known[k] || exact(h.c, g.D[0], c); };
  function paint() {
    nth = 0; clearTimeout(warm); if (g.at === "play" && !busy) warm = setTimeout(() => !gone && g.at === "play" && best(), 700);   // worked out while you think
    $("#me").innerHTML = g.H.map((h, i) => `<div class="hn ${g.at === "play" && g.H.length > 1 && i !== g.cur ? "off" : ""}"><div class="cs">${h.c.map(c => cardIn(c)).join("")}</div><p>${veil && !peeking ? "" : lab(h.c)}</p></div>`).join(""); $("#me").dataset.n = g.H.length;
    $("#dl").innerHTML = g.D.length ? `<div class="cs">${g.D.map((c, i) => cardIn(c, i === 1 && (!g.up || !!veil))).join("")}</div><p>${g.up && !veil ? lab(g.D) : ""}</p>` : ""; $("#sy").innerHTML = say[0] ? `<b>${say[0]}</b>${say[1] ? `<p>${say[1]}</p>` : ""}` : "";
    const B = (a, t, no) => `<button type="button" class="btn" data-a="${a}"${busy || no ? " disabled" : ""}>${t}</button>`; let h = "";
    if (open() && !veil) { g.bet = Math.min(g.bet, MAX, Math.floor(g.bank / 5) * 5); h = g.bank < MIN ? `<div class="one">${B("new", `Start again with ${cash(START)}`)}</div>` : `<div class="chp">${[5, 25, 100, 500].map(n => `<button type="button" class="chip c${n}" data-a="+${n}"${busy || g.bet + n > Math.min(MAX, g.bank) ? " disabled" : ""} aria-label="Add ${n}">${n}</button>`).join("")}</div><div class="two">${B("clear", "Clear", !g.bet)}${B("deal", g.bet ? `Deal for ${cash(g.bet)}` : "Deal", g.bet < MIN).replace('"btn"', '"btn go"')}</div>`; }
    else if (g.at === "ins" && !veil) h = `<div class="two">${BJ() ? B("yes", `Take ${cash(g.H[0].bet)}`) : B("yes", `Insure for ${cash(g.H[0].bet / 2)}`, g.bank < g.H[0].bet / 2)}${B("no", BJ() ? "No" : "No insurance")}</div>`;
    else { const c = g.at === "play" && !veil ? moves(g) : {}; h = `<div class="four">${["hit", "stand", "double", "split"].map(a => B(a, NM[a], g.at !== "play" || veil || (a !== "hit" && a !== "stand" && !c[a]))).join("")}</div>`; } $("#ac").innerHTML = h;
    $("#mn").innerHTML = `<span>Chips <b>${cash(veil ? veil.bank : g.bank)}</b></span>${open() && !veil ? "" : `<span>Bet <b>${cash(out())}</b></span>`}`;
    $("#sd").innerHTML = `<div>${g.asked ? `${g.right} of ${g.asked} right` : ""}</div><button type="button" class="lnk" data-a="chart">${chart ? "Hide the chart" : "Show the chart"}</button>${chart ? table() + `<p class="rul">Six decks. Dealer stands on 17. Blackjack pays 3 to 2. Bets from ${MIN} to ${cash(MAX)}.</p>` : ""}`; save();
  }
  const per = (o, a) => { const v = o.ev[a] * 100, n = Math.abs(v); return `${ING[a]} ${v < 0 ? "loses" : "wins"} ${n >= 99.95 ? n.toFixed(0) : n >= 9.995 ? n.toFixed(1) : n.toFixed(2)}`; };
  async function deal() {
    if (g.bet < MIN || g.bet > g.bank) return; busy = true; seen.clear(); note = ""; if (g.shoe && needShuffle(g)) { g.H = []; g.D = []; say = ["Shuffling.", ""]; paint(); await wait(1800); if (gone) return; }
    veil = { bank: g.bank - g.bet }; dealHand(g, g.bet); say = ["", ""]; paint(); await wait(STEP * 3 + 480); if (gone) return; if (g.at !== "ins" && val(g.D[0]) === 10 && !await peekUnder()) return;
    veil = null; busy = false; ask(); if (g.at === "over") { g.D[1].turn = 1; result(); } paint();
  }
  const ask = () => { if (g.at === "ins") say = [BJ() ? "Even money?" : "Insurance?", ""]; };
  function result() {
    const d = total(g.D).t, dbj = d === 21 && g.D.length === 2, ins = g.ins ? (g.insPay ? ` Insurance pays ${cash(g.ins * 2)}.` : ` The insurance costs ${cash(g.ins)}.`) : "", one = (h, p) => { const t = total(h.c).t; return t > 21 ? `Bust, you lose ${cash(p)}` : `${d > 21 ? "Dealer busts" : p ? `Dealer has ${d}` : `Push at ${d}`}. ${p > 0 ? `You win ${cash(p)}` : p < 0 ? `You lose ${cash(p)}` : "Your bet comes back"}`; };
    const h = g.H[0], bj = g.H.length === 1 && h.c.length === 2 && total(h.c).t === 21, sum = g.pay.reduce((a, b) => a + b, 0);
    const even = bj && g.ins; say = [even ? `Even money. You win ${cash(h.bet)}.` : dbj ? (bj ? "Blackjack for both. Push, your bet comes back." : `The dealer has blackjack. You lose ${cash(h.bet)}.`) : bj ? `Blackjack. You win ${cash(g.pay[0])}.` : g.H.length > 1 ? (g.H.every(h => total(h.c).t > 21) ? "" : d > 21 ? "Dealer busts. " : `Dealer has ${d}. `) + (sum ? `You ${sum > 0 ? "win" : "lose"} ${cash(sum)} over ${g.H.length} hands.` : "You break even.") : one(h, g.pay[0]) + ".", (note + (even ? "" : ins)).trim()];
  }
  async function guard(yes) { const w = 312 - 3, tens = 96 - [g.D[0], ...g.H[0].c].filter(c => val(c) === 10).length, ev = 3 * tens / w - 1; g.asked++; if (!yes) g.right++; note = BJ() ? `${yes ? "Better to say no" : "Right"}: On 100 bets like this, saying no wins ${(150 * (1 - tens / w)).toFixed(0)} and even money wins 100.` : `${yes ? "Better without insurance" : "Right"}: 100 on insurance loses ${(-ev * 100).toFixed(2)} on average.`; busy = true; veil = { bank: g.bank - (yes ? g.H[0].bet / 2 : 0) }; if (yes && BJ()) veil.bank = g.bank; insure(g, yes); say = ["", ""]; if (!await peekUnder()) return;
    veil = null; busy = false; say = [note.split(": ")[0] + ".", note.split(": ")[1].replace(/^./, c => c.toUpperCase())]; if (g.at === "over") { g.D[1].turn = 1; result(); } paint(); }
  function play(a) {
    const c = moves(g); if ((a === "double" || a === "split") && !c[a]) return; const h = g.H[g.cur], o = best(), gap = o.ev[o.best] - o.ev[a], good = gap < 1e-3; g.asked++; if (good) g.right++;
    const alt = good ? Object.keys(o.ev).filter(x => x !== a).sort((x, y) => o.ev[y] - o.ev[x])[0] : a, close = good && Math.abs(o.ev[a] - o.ev[alt]) < 1e-3, u = val(g.D[0]), why = o.best === "stand" && u > 1 && u < 7 && total(h.c).t < 17 ? ` The dealer goes bust ${(o.bust * 100).toFixed(1)}% of the time with a ${u} showing.` : "";
    say = [close ? "A close call, either is fine." : good ? "Right." : `Better to ${o.best}.`, `On 100 bets like this, ${per(o, good ? a : o.best)} and ${per(o, alt)}.${why}`]; note = say.join(" "); move(g, a); if (g.at === "dealer") finish(); else paint();
  }
  async function finish() { busy = true; paint(); await wait(650); if (gone) return; g.up = true; g.D[1].turn = 1; const live = g.H.some(h => total(h.c).t <= 21), call = () => { const t = total(g.D); if (live) say = [t.t > 21 ? `Dealer has ${t.t}, bust.` : `Dealer has ${t.s && t.t < 17 ? "soft " : ""}${t.t}.`, note]; }; call(); paint(); while (dealerDraws(g)) { await wait(900); if (gone) return; dealerCard(g); call(); paint(); } await wait(live ? 800 : 300); if (gone) return; pay(g); busy = false; result(); paint(); }
  const ROW = [[10, 7], [10, 6], [10, 5], [10, 4], [10, 3], [10, 2], [6, 5], [6, 4], [5, 4], [5, 3], [1, 8], [1, 7], [1, 6], [1, 5], [1, 4], [1, 3], [1, 2], [1, 1], [10, 10], [9, 9], [8, 8], [7, 7], [6, 6], [4, 4], [3, 3], [2, 2]]; let cache = null;
  function table() { const U = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1], nm = x => (x === 1 ? "A" : x), L = { hit: "H", stand: "S", double: "D", split: "P" }; cache = cache || ROW.map(([a, b]) => U.map(u => L[odds([{ r: a }, { r: b }], { r: u }, { double: true, split: a === b }).best]));
    return `<table class="bjt"><tr><th></th>${U.map(u => `<th>${nm(u)}</th>`).join("")}</tr>${ROW.map(([a, b], i) => `<tr><th>${a === b ? `${nm(a)} ${nm(b)}` : a === 1 ? `A ${b}` : a + b === 17 ? "17+" : a + b === 8 ? "8–" : a + b}</th>${cache[i].map(x => `<td class="s${x}">${x}</td>`).join("")}</tr>`).join("")}</table><div class="key"><span><i class="sH"></i>Hit</span><span><i class="sS"></i>Stand</span><span><i class="sD"></i>Double</span><span><i class="sP"></i>Split</span></div>`; }
  const act = a => {
    if (a === "chart") { chart = !chart; return paint(); } if (busy) return; if (open()) { if (a === "deal") return deal(); if (a === "clear") g.bet = 0; else if (a === "new") { if (g.bank >= MIN) return; Object.assign(g, { bank: START, bet: 25, at: "bet", H: [], D: [] }); say = ["", ""]; } else if (a[0] === "+" && g.bet + +a <= Math.min(MAX, g.bank)) g.bet += +a; return paint(); }
    if (g.at === "ins") { if (a === "no" || (a === "yes" && (BJ() || g.bank >= g.H[0].bet / 2))) guard(a === "yes"); return; } if (g.at === "play" && NM[a]) play(a);
  }; $(".bj").onclick = e => { e.stopPropagation(); const b = e.target.closest("[data-a]"); if (b && !b.disabled) act(b.dataset.a); };
  if (g.at === "dealer") finish(); else { ask(); paint(); }   // a hand you left half-played is still on the table
  return { key(e, down) { if (!down) return false; const k = e.key.toLowerCase(), a = { h: "hit", s: "stand", d: "double", p: "split", " ": "deal", enter: "deal" }[k]; if (!a || (a === "deal") !== open()) return false; act(a); return true; }, close() { gone = true; clearTimeout(warm); }, g, paint };
}
