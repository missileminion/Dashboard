// Body log: body weight and body-fat percentage, logged on the phone (litebody.js), shown everywhere.
// Stored in the data repo as body-log.json: {version: 1, entries: [{id, date, t, weightKg} | {id, date, t, bodyFat}], deleted: [ids]}.
// Two copies merge as a union minus deletions, like gym-log.json. The phone keeps a mirror in localStorage (bodylog.mirror).
//
// The trend system. A scale or a watch reading moves a lot from day to day (water, food, the time of day, and for body fat the
// measurement itself), so what is shown is the trend, never a single reading:
//   * each day's readings are averaged into one value per day;
//   * the trend is an exponential moving average that respects the gaps between days: after dt days it moves the fraction
//     1 - exp(-dt / tau) of the way to the new day's value (tau: 10 days for weight, 21 for body fat, which is noisier);
//   * the rate is the slope of a straight line fitted to the last 28 days of daily values, per week. It only counts as a change
//     when it is more than twice its own standard error; otherwise the trend is "steady". Fewer than 4 days, or under 10 days
//     between the first and the last, is "building";
//   * with both a weight and a body-fat trend: fat mass = weight trend × body-fat trend, lean mass = the rest, and their change
//     over 28 days (what recomposition looks like: lean up, fat down, weight maybe flat).
import { gh, ghRead, ghWrite, ghMessage } from "./ghstore.js";
import { ymd, addDays } from "./util.js";

export const GHPATH = "body-log.json", KG = 0.45359237;
export const METRICS = { weightKg: { tau: 10 }, bodyFat: { tau: 21 } };
const DAY = 864e5, dayMs = d => Date.parse(d + "T12:00:00");

export const parseLog = t => { const j = JSON.parse(t || "{}"); return { entries: Array.isArray(j.entries) ? j.entries : [], deleted: Array.isArray(j.deleted) ? j.deleted : [] }; };
export async function readBodyLog() { if (!gh.on) return null; const r = await ghRead(GHPATH); return r ? parseLog(r.text) : { entries: [], deleted: [] }; }   // for display-only pages

// one value per day for a metric: [{date, v}] oldest first
export function daily(entries, key) {
  const by = {}; for (const e of entries) if (Number.isFinite(e[key])) (by[e.date] ||= []).push(e[key]);
  return Object.keys(by).sort().map(date => ({ date, v: by[date].reduce((s, x) => s + x, 0) / by[date].length }));
}
// the trend at each logged day: [{date, v (that day's value), trend}]
export function trendSeries(entries, key) {
  const tau = METRICS[key].tau; let tr = null, last = null;
  return daily(entries, key).map(p => { const t = dayMs(p.date); tr = tr == null ? p.v : tr + (1 - Math.exp(-(t - last) / DAY / tau)) * (p.v - tr); last = t; return { ...p, trend: tr }; });
}
// the trend on a given day (the last one at or before it), or null
export const trendAt = (series, date) => { let out = null; for (const p of series) { if (p.date > date) break; out = p.trend; } return out; };
// rate per week over the last 28 days, and whether it is a real change
export function rate(series, today = ymd(new Date())) {
  const from = addDays(today, -28), pts = series.filter(p => p.date >= from && p.date <= today);
  if (pts.length < 4 || (dayMs(pts.at(-1).date) - dayMs(pts[0].date)) / DAY < 10) return { state: "building" };
  const xs = pts.map(p => (dayMs(p.date) - dayMs(pts[0].date)) / DAY), ys = pts.map(p => p.v), n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0), slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
  const res = ys.reduce((s, y, i) => s + (y - (my + slope * (xs[i] - mx))) ** 2, 0), se = Math.sqrt(res / Math.max(1, n - 2) / sxx);
  return { state: Math.abs(slope) > 2 * se ? (slope > 0 ? "up" : "down") : "steady", perWeek: slope * 7, sePerWeek: se * 7 };
}
// everything a page needs to show the body log
export function summary(entries, today = ymd(new Date())) {
  const out = {};
  for (const key of Object.keys(METRICS)) {
    const s = trendSeries(entries, key), last = [...entries].filter(e => Number.isFinite(e[key])).sort((a, b) => b.t - a.t)[0];
    out[key] = s.length ? { series: s, trend: s.at(-1).trend, last: last ? { v: last[key], date: last.date } : null, rate: rate(s, today) } : null;
  }
  const w = out.weightKg, f = out.bodyFat, then = addDays(today, -28);
  if (w && f) {
    const comp = d => { const wt = trendAt(w.series, d), bf = trendAt(f.series, d); return wt == null || bf == null ? null : { fat: wt * bf / 100, lean: wt * (1 - bf / 100) }; };
    const now = comp(today), old = comp(then);
    out.comp = now ? { ...now, dFat: old ? now.fat - old.fat : null, dLean: old ? now.lean - old.lean : null } : null;
  }
  return out;
}

// ---- the synced store (the phone writes; other pages only read) ----
export function bodyStore({ demo = false, onChange = () => {}, onStatus = () => {} } = {}) {
  const KEY = "bodylog.mirror";
  let entries = [], deleted = new Set(), sha = null, saving = false, again = false, timer = 0;
  const persist = () => { if (demo) return; try { localStorage.setItem(KEY, JSON.stringify({ entries, deleted: [...deleted] })); } catch {} };
  function merge(rem) {
    rem.deleted.forEach(id => deleted.add(id)); const have = new Set(entries.map(e => e.id)); let n = 0;
    rem.entries.forEach(e => { if (!have.has(e.id) && !deleted.has(e.id)) { entries.push(e); n++; } });
    const before = entries.length; entries = entries.filter(e => !deleted.has(e.id)); return n > 0 || entries.length !== before;
  }
  const behind = rem => entries.some(e => !rem.entries.some(r => r.id === e.id)) || [...deleted].some(id => !rem.deleted.includes(id));
  async function push() {
    if (demo || !gh.on) return onStatus(demo ? "Demo: nothing is saved" : "Saved on this phone");
    if (saving) { again = true; return; } saving = true;
    try {
      for (let i = 0; i < 2; i++) {
        try { sha = await ghWrite(GHPATH, JSON.stringify({ version: 1, entries, deleted: [...deleted] }, null, 1), sha, "Update body log"); onStatus("Synced"); break; }
        catch (e) { if ((e.status !== 409 && e.status !== 422) || i) throw e; const r = await ghRead(GHPATH); sha = r?.sha ?? null; if (r && merge(parseLog(r.text))) { persist(); onChange(); } }
      }
    } catch (e) { onStatus(ghMessage(e), true); }
    saving = false; if (again) { again = false; push(); }
  }
  async function pull() {
    if (demo || !gh.on) return push();
    try { const r = await ghRead(GHPATH); sha = r?.sha ?? null; const rem = r ? parseLog(r.text) : { entries: [], deleted: [] }; if (merge(rem)) { persist(); onChange(); } if (behind(rem)) push(); else onStatus("Synced"); }
    catch (e) { onStatus(ghMessage(e), true); }
  }
  const save = () => { persist(); onChange(); clearTimeout(timer); timer = setTimeout(push, 700); };
  if (demo) entries = demoEntries();
  else { try { const m = JSON.parse(localStorage.getItem(KEY) || "null"); if (m) { entries = m.entries || []; (m.deleted || []).forEach(id => deleted.add(id)); } } catch {} entries = entries.filter(e => !deleted.has(e.id)); }
  return {
    get entries() { return entries; }, pull,
    add(field, value) { const t = Date.now(); entries.push({ id: t * 1000 + Math.floor(Math.random() * 1000), date: ymd(new Date(t)), t, [field]: value }); save(); },
    remove(id) { entries = entries.filter(e => e.id !== id); deleted.add(id); save(); },
  };
}

// demo only: ten weeks of noisy readings, weight flat-ish, body fat drifting down
function demoEntries() {
  const out = [], today = ymd(new Date()); let id = 1, seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - .5);
  for (let i = 70; i >= 0; i--) { const d = addDays(today, -i), t = dayMs(d) - 4 * 36e5;
    if (i % 3 !== 1) out.push({ id: id++, date: d, t, weightKg: 77.2 - i * -.004 + rnd() * 1.4 });
    if (i % 4 === 0) out.push({ id: id++, date: d, t: t + 6e4, bodyFat: 16 + i * .012 + rnd() * 2.2 }); }
  return out;
}
