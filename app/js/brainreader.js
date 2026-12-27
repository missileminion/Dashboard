// The reader: full screen, nothing but the text. A soft light glides through the words at your speed; the text around it stays readable.
// A tap pauses and brings the controls; tapping a word while paused carries on from there. It lives on <body>, above every other layer.
import { esc } from "./util.js";
const FROM = 80, TO = 700, KEY = "brain.wpm";
const cut = t => /[\u4e00-\u9fff]/.test(t) ? [...new Intl.Segmenter("zh-Hant", { granularity: "word" }).segment(t)].reduce((a, x) => { if (x.isWordLike || !a.length) a.push(x.segment); else a[a.length - 1] += x.segment; return a; }, []) : t.match(/\S+\s*/g) || [];
export const words = t => cut(t).length;
// longer words and the ends of sentences take a little longer; the whole text still averages the chosen speed
const load = w => { const c = w.trim(); return .75 + Math.min(c.length, 14) * .05 + (/[.!?。！？][”"'’」)]*$/.test(c) ? .6 : /[,;:，、；：]$/.test(c) ? .25 : 0) + (/\n\s*$/.test(w) ? .5 : 0); };
export const speed = { get v() { try { return +localStorage.getItem(KEY) || 230; } catch { return 230; } }, set v(n) { try { localStorage.setItem(KEY, String(Math.max(FROM, Math.min(TO, Math.round(n / 10) * 10)))); } catch {} } };
let R = null;
const dur = () => R.w.length / speed.v * 60000, wordAt = a => { let lo = 0, hi = R.c.length - 1; while (lo < hi) { const k = lo + hi >> 1; R.c[k] > a ? hi = k : lo = k + 1; } return lo; };
export function closeReader() { if (!R) return false; cancelAnimationFrame(R.raf); R.el.remove(); document.body.style.overflow = ""; const r = R; R = null; r.lock?.release?.().catch(() => {}); r.onClose?.(r.ended); return true; }
export const readerOpen = () => !!R;
export function openReader(text, { onClose } = {}) {
  closeReader(); const w = cut(text.trim()); if (!w.length) return false; const l = w.map(load), sum = l.reduce((a, b) => a + b, 0); let c = 0;
  const el = document.createElement("div"); el.className = "br fo"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Reader");
  el.innerHTML = `<div class="fi">${w.map((x, i) => `<span data-i="${i}">${esc(x)}</span>`).join("")}</div><div class="ft"><button type="button" class="back" data-f="close">‹ Close</button><span class="num"></span></div><div class="fc"><button type="button" class="btn" data-f="-10" aria-label="Slower">−</button><button type="button" class="btn go" data-f="tap">Go on</button><button type="button" class="btn" data-f="10" aria-label="Faster">+</button></div>`;
  document.body.append(el); document.body.style.overflow = "hidden";
  R = { el, w, c: l.map(v => (c += v) / sum), at: 0, on: false, raf: 0, y: null, lit: [], onClose, ended: false, txt: el.querySelector(".fi"), e: null };
  R.e = [...R.txt.children]; R.top = R.e.map(e => e.offsetTop);
  el.onclick = e => { const b = e.target.closest("[data-f]"), s = e.target.closest("[data-i]"); if (b) { const k = b.dataset.f; if (k === "close") closeReader(); else if (k === "tap") toggle(); else { speed.v = speed.v + +k; paint(0); } return; } if (!R.on && s) R.at = +s.dataset.i ? R.c[s.dataset.i - 1] : 0; toggle(); };
  navigator.wakeLock?.request("screen").then(l => { if (R?.el === el) R.lock = l; else l.release(); }, () => {});
  play(); return true;
}
function paint(dt) {
  const i = wordAt(R.at), a = i ? R.c[i - 1] : 0, p = i + Math.min(1, Math.max(0, (R.at - a) / (R.c[i] - a))), now = [];
  for (let k = Math.max(0, i - 6); k < Math.min(R.e.length, i + 8); k++) { const d = k + .5 - p, x = Math.max(0, Math.abs(d) - .6) / (d > 0 ? 4.6 : 3.6), v = x >= 1 ? 0 : .5 + .5 * Math.cos(Math.PI * x); R.e[k].style.opacity = .27 + .73 * v; now.push(k); }
  for (const k of R.lit) if (k < now[0] || k > now.at(-1)) R.e[k].style.opacity = ""; R.lit = now;
  const want = R.el.clientHeight * .4 - R.top[i]; R.y = R.y === null || !dt ? want : R.y + (want - R.y) * (1 - Math.exp(-dt / 420)); R.txt.style.transform = `translateY(${R.y.toFixed(2)}px)`;
  R.el.classList.toggle("run", R.on); const s = Math.round((1 - R.at) * dur() / 1000); R.el.querySelector(".ft .num").textContent = speed.v + " wpm · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function play() { const me = R; R.on = true; let t = performance.now(); const f = n => { if (R !== me || !R.on) return; const dt = Math.max(0, n - t); t = n; R.at += dt / dur(); if (R.at >= 1) { R.ended = true; return closeReader(); } paint(dt); R.raf = requestAnimationFrame(f); }; R.raf = requestAnimationFrame(f); paint(0); }
const halt = () => { cancelAnimationFrame(R.raf); R.on = false; paint(0); }, toggle = () => (R.on ? halt() : play());
document.addEventListener("visibilitychange", () => { if (document.hidden && R?.on) halt(); });
addEventListener("resize", () => { if (R) { R.top = R.e.map(e => e.offsetTop); paint(0); } });
addEventListener("keydown", e => { if (!R) return; if (e.key === "Escape") closeReader(); else if (e.key === " ") { e.preventDefault(); toggle(); } else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); speed.v = speed.v + (e.key === "ArrowUp" ? 10 : -10); paint(0); } else return; e.stopImmediatePropagation(); }, true);
