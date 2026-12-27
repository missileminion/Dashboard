// The Brain log and everything worked out from it: the math streak, how hard the math is, and which 成語 to ask again.
// Stored in the data repo as brain-log.json: {version: 1, entries: [...]}, one entry per thing done:
//   {id, d, k: "math",   r: {"+": [level, asked, median seconds, missed], ...}}     the day's ten, once a day
//   {id, d, k: "recall", w, ok}                                                     a 成語 asked again, known or not
//   {id, d, k: "sudoku", n}                                                       number n of data/sudoku.json solved
//   {id, d, k: "chess",  p, ok}                                                     the day's puzzle, solved at the first try or not
// Nothing is ever changed or deleted and the ids follow from the content, so two copies merge as a plain union.
// The phone writes, the web only shows (house rule 8): on the web `write` is false and what you do there is practice.
import { gh, ghRead, ghWrite, ghMessage } from "./ghstore.js";
import { addDays } from "./util.js";
import { idiomOf } from "./daily.js";

export const GHPATH = "brain-log.json";
export const rng = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const median = a => { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null; };

// ---- streak: days in a row with the day's math done; today not done yet does not break it ----
export function streak(entries, today) {
  const days = new Set(entries.filter(e => e.k === "math").map(e => e.d)); let d = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); } return n;
}

// ---- mental math: ten a day from the date. Each operation has its own level (0 to 2); what you are slowest at or miss is asked more ----
export const OPS = ["+", "−", "×", "÷"];
const R = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const MAKE = {
  "+": [r => [R(r, 18, 89), R(r, 16, 79)], r => [R(r, 120, 499), R(r, 26, 189)], r => [R(r, 260, 989), R(r, 170, 890)]],
  "−": [r => { const a = R(r, 42, 140); return [a, R(r, 13, a - 11)]; }, r => { const a = R(r, 180, 620); return [a, R(r, 37, a - 60)]; }, r => { const a = R(r, 1010, 2400); return [a, R(r, 180, a - 200)]; }],
  "×": [r => [R(r, 6, 19), R(r, 3, 9)], r => [R(r, 16, 69), R(r, 4, 12)], r => [R(r, 13, 48), R(r, 12, 25)]],
  "÷": [r => { const b = R(r, 3, 12); return [b * R(r, 4, 15), b]; }, r => { const b = R(r, 4, 15); return [b * R(r, 12, 35), b]; }, r => { const b = R(r, 11, 25); return [b * R(r, 12, 45), b]; }],
};
const CALC = { "+": (a, b) => a + b, "−": (a, b) => a - b, "×": (a, b) => a * b, "÷": (a, b) => a / b }, FAST = [3.5, 6];   // seconds: this fast for four days, with one miss at most, moves an operation up
const past = (entries, today) => entries.filter(e => e.k === "math" && e.d < today).sort((a, b) => a.d.localeCompare(b.d));
export function levels(entries, today) {
  const L = {};
  for (const o of OPS) {
    let l = 0, run = [];
    for (const e of past(entries, today)) { const x = e.r?.[o]; if (!x) continue; if (x[0] !== l) run = []; l = x[0]; run.push(x);
      const a = run.slice(-4), b = run.slice(-3), miss = q => q.reduce((s, y) => s + y[3], 0), n = q => q.reduce((s, y) => s + y[1], 0);
      if (l < 2 && a.length === 4 && a.every(y => y[2] != null && y[2] <= FAST[l]) && miss(a) <= 1) { l++; run = []; } else if (l > 0 && b.length === 3 && miss(b) >= n(b) / 2) { l--; run = []; } }
    L[o] = l;
  }
  return L;
}
export function shares(entries, today) {   // two of each, and the last two go to the two weakest (seconds against the level's pace, plus misses)
  const last = past(entries, today).slice(-7), w = o => { const x = last.map(e => e.r?.[o]).filter(Boolean); if (!x.length) return { "+": 0, "−": .1, "×": .2, "÷": .3 }[o]; const s = median(x.filter(y => y[2] != null).map(y => y[2] / [3.5, 6, 10][y[0]])) ?? 2; return 1 + s + 3 * x.reduce((a, y) => a + y[3], 0) / x.reduce((a, y) => a + y[1], 0); };
  const top = [...OPS].sort((a, b) => w(b) - w(a)).slice(0, 2); return Object.fromEntries(OPS.map(o => [o, 2 + (top.includes(o) ? 1 : 0)]));
}
export function mathSet(entries, today, more = 0) {   // more: an extra round for practice
  const r = rng("math" + today + (more || "")), L = levels(entries, today), S = shares(entries, today), out = [];
  for (const o of OPS) { const seen = new Set(); while (seen.size < S[o]) { const [a, b] = MAKE[o][L[o]](r), k = a + o + b; if (!seen.has(k)) { seen.add(k); out.push({ o, a, b, x: CALC[o](a, b), l: L[o] }); } } }
  for (let i = out.length - 1; i > 0; i--) { const j = R(r, 0, i); [out[i], out[j]] = [out[j], out[i]]; } return out;
}

// ---- recall: three 成語 a day from the ones already shown. Known: the gap grows; missed: it comes back the next day ----
export const GAPS = [3, 8, 20, 50, 120], AGE = 2, BACK = 45;
export function recallSet(entries, lists, today) {
  const by = {}; for (const e of entries) if (e.k === "recall") (by[e.w] = by[e.w] || []).push(e);
  const done = entries.filter(e => e.k === "recall" && e.d === today), due = [], fresh = [], know = Object.fromEntries(lists.I.map(x => [x.w, x]));
  for (const w in by) { const h = by[w].sort((a, b) => a.d.localeCompare(b.d)), l = h.at(-1); if (l.d === today || !know[w]) continue; let n = 0; for (const e of h) n = e.ok ? n + 1 : 0; const at = addDays(l.d, n ? GAPS[Math.min(n, GAPS.length) - 1] : 1); if (at <= today) due.push([at, w]); }
  for (let i = AGE; i <= BACK && fresh.length < 3; i++) { const w = idiomOf(lists, addDays(today, -i)).w; if (!by[w]) fresh.push(w); }
  const next = [...due.sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]), ...fresh].slice(0, Math.max(0, 3 - done.length));
  return { done: Math.min(3, done.length), next: next.map(w => know[w]) };
}

// ---- the synced store ----
export const parseLog = t => { const j = JSON.parse(t || "{}"); return Array.isArray(j.entries) ? j.entries.filter(e => e && e.id && e.d && e.k) : []; };
export function brainStore({ demo = false, write = true, today, onChange = () => {}, onStatus = () => {} } = {}) {
  const KEY = "brain.mirror"; let E = [], sha = null, saving = false, again = false, timer = 0;
  const text = sp => JSON.stringify({ version: 1, entries: E }, null, sp), byDay = (a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id);
  const persist = () => { if (demo) return; try { localStorage.setItem(KEY, text()); } catch { onStatus("This phone's storage is full", true); } };
  const merge = rem => { const have = new Set(E.map(e => e.id)), add = rem.filter(e => !have.has(e.id)); if (add.length) E = [...E, ...add].sort(byDay); return add.length > 0; };
  async function push() {
    if (demo || !write) return; if (!gh.on) return onStatus("Saved on this phone"); if (saving) { again = true; return; } saving = true;
    try {
      for (let i = 0; i < 2; i++) {
        try { sha = await ghWrite(GHPATH, text(1), sha, "Update brain log"); onStatus("Synced"); break; }
        catch (e) { if ((e.status !== 409 && e.status !== 422) || i) throw e; const r = await ghRead(GHPATH); sha = r?.sha ?? null; if (r && merge(parseLog(r.text))) { persist(); onChange(); } }
      }
    } catch (e) { onStatus(ghMessage(e), true); }
    saving = false; if (again) { again = false; push(); }
  }
  async function pull() {
    if (demo || !gh.on) return;
    try { const r = await ghRead(GHPATH); if (r) sha = r.sha; const rem = r ? parseLog(r.text) : []; if (merge(rem)) { persist(); onChange(); } if (write && E.some(e => !rem.some(x => x.id === e.id))) push(); else onStatus("Synced"); }
    catch (e) { onStatus(ghMessage(e), true); }
  }
  if (demo) for (let i = 1; i < 12; i++) if (i !== 5) E.push({ id: "math-" + addDays(today, -i), d: addDays(today, -i), k: "math", r: { "+": [0, 2, 2.9, 0], "−": [0, 2, 3.8 + i / 20, 0], "×": [0, 3, 4.4 + i / 10, i % 3 ? 0 : 1], "÷": [0, 3, 5.6 + i / 10, i % 4 ? 0 : 1] } });
  if (!demo) { try { E = parseLog(localStorage.getItem(KEY)); } catch {} }
  return { get entries() { return E; }, pull, write, add(e) { if (!write) return; if (E.some(x => x.id === e.id)) return; E = [...E, e].sort(byDay); persist(); onChange(); clearTimeout(timer); timer = setTimeout(push, 700); } };
}
