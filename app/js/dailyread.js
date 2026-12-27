// The article of the day: one of Wikipedia's featured articles (data/articles.json, by topic). The topic changes every day; the text comes from
// Wikipedia itself (CC BY-SA: the page shows the credit and a link) and is kept for today and the next two days, so it also opens offline.
import { addDays, ymd } from "./util.js";
import { dayNo } from "./daily.js";
let A = null; const KEY = "brain.read", api = "https://en.wikipedia.org/w/api.php?";
export async function articleOf(d) {
  if (!A) { const r = await fetch("data/articles.json"); if (!r.ok) throw new Error("article list " + r.status); A = await r.json(); }
  const T = Object.keys(A), n = dayNo(d), topic = T[(n * 3 % T.length + T.length) % T.length], L = A[topic], k = Math.floor(n / T.length); let step = Math.floor(L.length * .618) | 1; const gcd = (a, b) => (b ? gcd(b, a % b) : a); while (gcd(step, L.length) > 1) step += 2;
  return { d, topic, title: L[(k * step) % L.length] };
}
const END = /^(see also|references|notes|footnotes|citations|sources|bibliography|further reading|external links|works cited|explanatory notes|notes and references|gallery|discography|cited sources|general references)$/i;
export function tidy(t) {   // plain sentences only: no empty brackets, no formulas that lost their layout, no lists of sources
  const out = []; let skip = false, head = null;
  for (let l of t.split("\n")) {
    const h = l.match(/^(=+)\s*(.+?)\s*=+$/); if (h) { if (h[1].length === 2) skip = END.test(h[2]); head = skip ? null : h[2]; continue; }
    if (skip || !l.trim()) continue; if (/displaystyle|\{\\/.test(l) || /^\s{2,}\S{0,3}\s*$/.test(l)) continue;
    l = l.replace(/\(\s*[;,:\s]*\)/g, "").replace(/\(\s*[;,]\s*/g, "(").replace(/\s+([,.;:)])/g, "$1").replace(/[ \t]{2,}/g, " ").trim(); if (!l) continue;
    if (head) { out.push({ h: head }); head = null; } out.push({ p: l });
  } return out;
}
const kept = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
async function load(a) {
  const r = await fetch(api + new URLSearchParams({ action: "query", prop: "extracts|info", inprop: "url", explaintext: 1, redirects: 1, titles: a.title, format: "json", origin: "*" })); if (!r.ok) throw new Error("Wikipedia " + r.status);
  const p = Object.values((await r.json()).query.pages)[0]; if (!p?.extract) throw new Error("Wikipedia has no text for this one");
  const [open, ...rest] = p.extract.split(/\n(?===)/), text = b => b.map(x => x.h || x.p).join("\n\n"); return { ...a, title: p.title, url: p.canonicalurl || p.fullurl, open: text(tidy(open)), rest: text(tidy(rest.join("\n"))) };
}
export async function readToday(today = ymd(new Date())) { const K = kept(); if (K[today]) return K[today]; const x = await load(await articleOf(today)); keep(today, { [today]: x }); return x; }
function keep(today, add) { const K = { ...kept(), ...add }, last = addDays(today, 2); for (const d in K) if (d < today || d > last) delete K[d]; try { localStorage.setItem(KEY, JSON.stringify(K)); } catch {} }   // no room: it is read from Wikipedia next time
export async function readAhead(today = ymd(new Date())) { for (const n of [0, 1, 2]) { const d = addDays(today, n); if (kept()[d]) continue; try { keep(today, { [d]: await load(await articleOf(d)) }); } catch { return; } } }
