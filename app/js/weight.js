// Body weight and body fat, display only. They are logged on the phone (body-log.json in the data repo); this reads them through the
// same GitHub connection as the gym log and shows the trend maths from bodylog.js. The web never writes the file.
import { ymd, addDays } from "./util.js";
import { readBodyLog, summary, daily, parseLog } from "./bodylog.js";

const KEY = "bodylog.web";   // the last copy read, so the page has something to show before GitHub answers
let log = (() => { try { const j = JSON.parse(localStorage.getItem(KEY) || "null"); return j ? parseLog(JSON.stringify(j)) : { entries: [], deleted: [] }; } catch { return { entries: [], deleted: [] }; } })();
const live = () => { const gone = new Set(log.deleted); return log.entries.filter(e => !gone.has(e.id)); };

export async function refreshBody() {
  try { const r = await readBodyLog(); if (!r) return; log = r; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch {} dispatchEvent(new Event("weight:change")); } catch {}
}
// one weight per day, in kg (the day's average of the readings): [{date, kg}] oldest first
export const loadWeights = () => daily(live(), "weightKg").map(p => ({ date: p.date, kg: p.v }));
// the number the rest of the page uses: the weight trend, not the last reading
export const latestWeight = () => summary(live()).weightKg?.trend ?? null;

const f1 = v => v.toFixed(1), sg = (v, u) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + u;
function rateText(r, unit) {
  if (!r || r.state === "building") return `<span class="basis">building</span>`;
  if (r.state === "steady") return `<span class="basis">steady</span>`;
  return `<span class="basis">${r.state === "up" ? "▲" : "▼"} ${Math.abs(r.perWeek).toFixed(2)} ${unit} / week</span>`;
}
function chart(s, label, today, color, dp) {
  const from = addDays(today, -90), pts = s.series.filter(p => p.date >= from);
  if (pts.length < 2) return "";
  const W = 600, H = 150, L = 40, R = 10, top = 10, bot = 22, tm = d => new Date(d + "T12:00").getTime(), t0 = tm(pts[0].date), t1 = tm(pts.at(-1).date) || t0 + 1;
  const vs = pts.flatMap(p => [p.v, p.trend]), lo = Math.floor(Math.min(...vs) - 0.5), hi = Math.ceil(Math.max(...vs) + 0.5);
  const x = p => L + ((tm(p.date) - t0) / Math.max(1, t1 - t0)) * (W - L - R), y = v => top + (1 - (v - lo) / (hi - lo)) * (H - top - bot);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="jr-svg" role="img" aria-label="${label} over 90 days">`;
  for (let i = 0; i <= 3; i++) { const v = lo + (hi - lo) * i / 3; svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid-minor)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--tx2)">${v.toFixed(dp)}</text>`; }
  svg += `<text x="${L}" y="${H - 5}" font-size="10.5" fill="var(--tx3)">${pts[0].date.slice(5)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end" font-size="10.5" fill="var(--tx3)">${pts.at(-1).date.slice(5)}</text>`;
  svg += pts.map(p => `<circle cx="${x(p).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="2" fill="${color}" opacity=".45"><title>${p.date}: ${p.v.toFixed(dp)}</title></circle>`).join("");
  svg += `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)},${y(p.trend).toFixed(1)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="2"/></svg>`;
  return `<div class="jr-chart">${svg}</div>`;
}

export function weightHTML(today) {
  const S = summary(live(), today), w = S.weightKg, f = S.bodyFat;
  if (!w && !f) return `<div class="basis">No body readings yet. Log your weight and body fat on the phone and the trend shows up here.</div>`;
  const stat = (l, v, sub) => `<div><div class="basis">${l}</div><div class="num jr-big">${v}</div><div>${sub}</div></div>`;
  const stats = [];
  if (w) stats.push(stat("Weight trend", `${f1(w.trend)}<small> kg</small>`, rateText(w.rate, "kg")));
  if (f) stats.push(stat("Body fat trend", `${f1(f.trend)}<small> %</small>`, rateText(f.rate, "pts")));
  let html = (w ? chart(w, "Weight trend", today, "#ffc060", 1) : "") + (f ? chart(f, "Body fat trend", today, "#9db6ff", 1) : "");
  html += `<div class="jr-stats wl-stats" style="grid-template-columns:repeat(${stats.length},1fr)">${stats.join("")}</div>`;
  if (S.comp) {
    const c = S.comp, d = v => (v == null ? "" : ` <span class="basis">${sg(v, " kg")} in 28 days</span>`);
    html += `<div class="jr-stats wl-stats" style="grid-template-columns:repeat(2,1fr)">${stat("Lean mass", `${f1(c.lean)}<small> kg</small>`, d(c.dLean))}${stat("Fat mass", `${f1(c.fat)}<small> kg</small>`, d(c.dFat))}</div>`;
  }
  const lw = w?.last;
  return html + `<div class="basis">The big numbers are the trend; the dots are single readings${lw ? `, the last was ${f1(lw.v)} kg on ${lw.date}` : ""}. Logged on the phone.</div>`;
}
