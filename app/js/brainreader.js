// The reader: full screen, nothing but the text. A soft light glides through the words at your speed; the text around it stays readable.
// A tap pauses and brings the controls; tapping a word while paused carries on from there. It lives on <body>, above every other layer.
import { esc } from "./util.js";
const FROM = 80, TO = 700, KEY = "brain.wpm";
const NONE = /^[^\p{L}\p{N}]+$/u;   // a mark standing alone, like " – ", belongs to the word before it; an opening quote or bracket to the one after
const OPEN = /^[「『（《〈【“‘(\[]+$/;
const cut = t => (/[\u4e00-\u9fff]/.test(t) ? [...new Intl.Segmenter("zh-Hant", { granularity: "word" }).segment(t)].map(x => x.segment) : t.match(/[^\s—]+—?\s*|—\s*/g) || []).reduce((a, x) => { if (OPEN.test(x)) a.pre += x; else if (a.length && !a.pre && NONE.test(x)) a[a.length - 1] += x; else { a.push(a.pre + x); a.pre = ""; } return a; }, Object.assign([], { pre: "" }));
export const words = t => cut(t).length;
// Time, in beats: one beat is about one average word. A longer word takes a little more. Punctuation is a rest after the word:
export const REST = { comma: .5, colon: .75, stop: 1, para: 2 };   // , 、  ·  ; : dash  ·  . ? ! …  ·  the end of a paragraph
const ABBR = /^[^\p{L}]*(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|e\.g|i\.e|cf|ca|c|No|Vol|pp?|Fig|approx|(?:\p{Lu}\.)*\p{Lu})\.$/u;
const long = w => .75 + Math.min(w.replace(/[^\p{L}\p{N}]/gu, "").length, 14) * .05;
function rest(w, next) {
  if (/\n\s*$/.test(w)) return REST.para; const c = w.trim().replace(/["'”’」』)\]】》〉]+$/u, "");
  if (/[?!。？！…]$/.test(c)) return REST.stop; if (/\.$/.test(c)) return ABBR.test(c) || /^[^\p{L}\p{N}]*\p{Ll}/u.test(next || "") ? 0 : REST.stop;   // "Dr." or "approx. 3 km" is not the end of a sentence
  return /[;:；：—–]$|\s-$/.test(c) ? REST.colon : /[,，、]$/.test(c) ? REST.comma : 0;
}
// The whole text laid out from 0 to 1: c = when each word is over (its rest included), pos(a) = where the light is, in words. Rests are part of
// the chosen speed, so the text still ends on time. The light eases to the end of the word, almost stands still for the rest, and eases on.
export function layout(text) {
  const w = cut(text), word = w.map(long), gap = w.map((x, i) => (i < w.length - 1 ? rest(x, w[i + 1]) : 0)), sum = word.reduce((a, b) => a + b, 0) + gap.reduce((a, b) => a + b, 0), X = [0], Y = [0], c = [], at = []; let t = 0;
  w.forEach((_, i) => { at.push(X.length - 1); t += word[i]; if (gap[i]) { X.push(t / sum); Y.push(i + .9); t += gap[i]; } X.push(t / sum); Y.push(i + 1); c.push(t / sum); });
  const d = X.slice(1).map((x, k) => (Y[k + 1] - Y[k]) / (x - X[k])), m = X.map((_, k) => (k === 0 ? d[0] : k === d.length ? d[k - 1] : 2 / (1 / d[k - 1] + 1 / d[k])));   // a curve through the points that never runs backwards
  const pos = (a, i) => { let k = at[i]; while (k < d.length - 1 && a > X[k + 1]) k++; const h = X[k + 1] - X[k], u = Math.min(1, Math.max(0, (a - X[k]) / h)), v = 1 - u; return Y[k] * v * v * (1 + 2 * u) + Y[k + 1] * u * u * (3 - 2 * u) + h * u * v * (m[k] * v - m[k + 1] * u); };
  return { w, c, pos, word, gap, sum };
}
export const speed = { get v() { try { return +localStorage.getItem(KEY) || 230; } catch { return 230; } }, set v(n) { try { localStorage.setItem(KEY, String(Math.max(FROM, Math.min(TO, Math.round(n / 10) * 10)))); } catch {} } };
let R = null;
const GLIDE = 700;   // ms, half the time a change of line takes
const turns = top => top.flatMap((y, k) => (k && y !== top[k - 1] ? [[k, y - top[k - 1]]] : []));   // the words that begin a line, and how far down it is
const dur = () => R.w.length / speed.v * 60000, wordAt = a => { let lo = 0, hi = R.c.length - 1; while (lo < hi) { const k = lo + hi >> 1; R.c[k] > a ? hi = k : lo = k + 1; } return lo; };
export function closeReader() { if (!R) return false; cancelAnimationFrame(R.raf); R.el.remove(); document.body.style.overflow = ""; const r = R; R = null; r.lock?.release?.().catch(() => {}); r.onClose?.(r.ended); return true; }
export const readerOpen = () => !!R;
export const readerAt = () => R && { at: R.at, y: R.y, dur: dur(), turns: R.turns, c: R.c };   // for tests
export function openReader(text, { onClose } = {}) {
  closeReader(); const { w, c, pos } = layout(text.trim()); if (!w.length) return false;
  const el = document.createElement("div"); el.className = "br rd-full"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Reader");
  el.innerHTML = `<div class="rd-text">${w.map((x, i) => `<span data-i="${i}">${esc(x)}</span>`).join("")}</div><div class="rd-top"><button type="button" class="back" data-f="close">‹ Close</button><span class="num"></span></div><div class="rd-ctl"><button type="button" class="btn" data-f="-10" aria-label="Slower">−</button><button type="button" class="btn go" data-f="tap">Go on</button><button type="button" class="btn" data-f="10" aria-label="Faster">+</button></div>`;
  document.body.append(el); document.body.style.overflow = "hidden";
  R = { el, w, c, pos, at: 0, on: false, raf: 0, y: null, lit: [], onClose, ended: false, txt: el.querySelector(".rd-text"), e: null };
  R.e = [...R.txt.children]; R.top = R.e.map(e => e.offsetTop); R.turns = turns(R.top); R.off = 0;
  el.onclick = e => { const b = e.target.closest("[data-f]"), s = e.target.closest("[data-i]"); if (b) { const k = b.dataset.f; if (k === "close") closeReader(); else if (k === "tap") toggle(); else { speed.v = speed.v + +k; paint(0); } return; } if (!R.on && s) R.at = +s.dataset.i ? R.c[s.dataset.i - 1] : 0; toggle(); };
  navigator.wakeLock?.request("screen").then(l => { if (R?.el === el) R.lock = l; else l.release(); }, () => {});
  play(); return true;
}
function paint(dt) {
  const i = wordAt(R.at), p = R.pos(R.at, i), now = [];
  for (let k = Math.max(0, i - 6); k < Math.min(R.e.length, i + 8); k++) { const d = k + .5 - p, x = Math.max(0, Math.abs(d) - .6) / (d > 0 ? 4.6 : 3.6), v = x >= 1 ? 0 : .5 + .5 * Math.cos(Math.PI * x); R.e[k].style.opacity = .27 + .73 * v; now.push(k); }
  for (const k of R.lit) if (k < now[0] || k > now.at(-1)) R.e[k].style.opacity = ""; R.lit = now;
  // The page glides to the next line: it starts before the line is over, is halfway as the light crosses, and settles as the next line begins.
  const T = dur(), now0 = R.at * T; let y = R.el.clientHeight * .4 - R.top[0]; for (const [k, dy] of R.turns) { const u = (now0 - R.c[k - 1] * T) / (2 * GLIDE) + .5; if (u <= 0) break; const v = Math.min(1, u); y -= dy * v * v * v * (v * (v * 6 - 15) + 10); }
  if (R.y === null) R.off = 0; else if (!dt) R.off = R.y - y; else R.off *= Math.exp(-dt / 350); R.y = y + R.off;   // a tap elsewhere or a new speed: stay put, then drift there
  R.txt.style.transform = `translateY(${R.y.toFixed(2)}px)`;
  R.el.classList.toggle("run", R.on); const s = Math.round((1 - R.at) * dur() / 1000); R.el.querySelector(".rd-top .num").textContent = speed.v + " wpm · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function play() { const me = R; R.on = true; let t = performance.now(); const f = n => { if (R !== me || !R.on) return; const dt = Math.max(0, n - t); t = n; R.at += dt / dur(); if (R.at >= 1) { R.ended = true; return closeReader(); } paint(dt); R.raf = requestAnimationFrame(f); }; R.raf = requestAnimationFrame(f); paint(0); }
const halt = () => { cancelAnimationFrame(R.raf); R.on = false; paint(0); }, toggle = () => (R.on ? halt() : play());
document.addEventListener("visibilitychange", () => { if (document.hidden && R?.on) halt(); });
addEventListener("resize", () => { if (R) { R.top = R.e.map(e => e.offsetTop); R.turns = turns(R.top); R.y = null; paint(0); } });
addEventListener("keydown", e => { if (!R) return; if (e.key === "Escape") closeReader(); else if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); speed.v = speed.v + (e.key === "ArrowUp" ? 10 : -10); paint(0); } else return; e.stopImmediatePropagation(); }, true);
