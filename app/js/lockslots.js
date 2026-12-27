// What the two lock screen widgets show, and when. All the rules are here; the phone's native side (LockWidgets.kt) only draws the
// slot that covers the present moment, so it stays right while the app is closed. Two jobs that never repeat each other:
//   one (1x1), a number : rain about to start or falling, else UV from 3 up, else bed-by time, else the temperature
//   two (1x2), words    : an event from an hour before until 20 minutes in, else the morning's call, else the 成語 (詩詞名言 from 17:00)
// Without data for a rule (no city, an old forecast, no night from the band) that rule is skipped, and the 成語 is always there.
import { rows } from "./dotfont.js";
import { addDays, ymd, clock } from "./util.js";
import { short, idiomOf, verseOf } from "./daily.js";
import { bad } from "./standards.js";
const MIN = 6e4, STEP = 5, HOT = 48 * 60, DAYS = 60;   // minute by minute detail for two days, then only the daily words
export const RULES = { rainAt: 50, uvFrom: 3, before: 60, into: 20, bedLead: 75, morning: [300, 510], verseFrom: 1020 };
const midnight = d => +new Date(d + "T00:00:00");
const num = (v, l) => ({ k: "num", v, d: rows(v), l });
// [time, card] pairs of the daily words, in order; and the full list: every change in the first two days, then only those
const daily = (today, f) => { const a = []; for (let n = 0; n < DAYS; n++) { const d = addDays(today, n); a.push(...f(d, midnight(d))); } return a; };
const ahead = (t0, f, words) => {
  const out = [], end = t0 + HOT * MIN; let last = "";
  const add = (t, c) => { const j = JSON.stringify(c); if (j !== last) { out.push({ t, c }); last = j; } };
  for (let t = t0; t < end; t += STEP * MIN) add(t, f(t));
  add(end, words.filter(([t]) => t <= end).at(-1)[1]); words.filter(([t]) => t > end).forEach(([t, c]) => add(t, c));
  return out;
};
// wx: { hours: [{ t, temp, uv, rain }] } (t in ms), F: Fahrenheit, events: [{ s, e, title, allDay, done }], call/plan/bed: today's, or null
export function lockSlots({ now, lists, events = [], hours = [], F = false, call = null, plan = "", bed = null }) {
  const today = ymd(new Date(now)), t0 = Math.floor(now / (STEP * MIN)) * STEP * MIN, evs = events.filter(e => !e.allDay && !e.done && +e.e > now).sort((a, b) => a.s - b.s);
  const hour = t => hours.find(h => h.t <= t && t < h.t + 36e5), wet = h => h && h.rain >= RULES.rainAt, bedAt = bed == null ? null : midnight(today) + (bed < 720 ? bed + 1440 : bed) * MIN;
  const hm = t => { const d = new Date(t); return clock(d.getHours() * 60 + d.getMinutes()); }, mins = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  const idiomCard = d => { const x = idiomOf(lists, d); return { k: "han", v: x.w, t: short(x) }; }, verseCard = d => { const x = verseOf(lists, d); return { k: "verse", v: x.s, t: x.a }; };
  const one = t => {
    const h = hour(t), nx = hour(t + 36e5);
    if (wet(h)) { let e = h; while (wet(hour(e.t + 36e5))) e = hour(e.t + 36e5); return num(hm(e.t + 36e5), "Rain until"); }
    if (wet(nx)) return num(hm(nx.t), "Rain from");
    if (h && h.uv != null && Math.round(h.uv) >= RULES.uvFrom) return num(String(Math.round(h.uv)), "UV");
    if (bedAt != null && t >= bedAt - RULES.bedLead * MIN && t < bedAt + 30 * MIN) return num(hm(bedAt), "Bed by");
    if (h && h.temp != null) return num(Math.round(F ? h.temp * 9 / 5 + 32 : h.temp).toString().replace("-", "−") + "°", "");
    return { k: "grid", v: idiomOf(lists, ymd(new Date(t))).w };
  };
  const two = t => {
    const d = ymd(new Date(t)), m = mins(t), ev = evs.find(e => +e.s - t > 0 && +e.s - t <= RULES.before * MIN) || evs.find(e => +e.s <= t && t < Math.min(+e.e, +e.s + RULES.into * MIN));
    const evCard = e => { const n = Math.ceil((+e.s - t) / MIN); return { k: "event", v: hm(e.s), d: rows(hm(e.s)), n: n <= 0 ? "now" : n <= RULES.before ? n + " min" : "", t: e.title || "(no title)" }; };   // n: how long until it, beside the time
    if (ev) return evCard(ev);
    if (m >= RULES.morning[0] && m < RULES.morning[1]) { if (d === today && call) return { k: "call", v: call.toUpperCase(), d: rows(call.toUpperCase()), t: plan }; const f = evs.find(e => +e.s > t && ymd(new Date(e.s)) === d); if (f) return evCard(f); }
    return m >= RULES.verseFrom ? verseCard(d) : idiomCard(d);
  };
  return { v: 1, at: now, one: ahead(t0, one, daily(today, (d, z) => [[z, { k: "grid", v: idiomOf(lists, d).w }]])), two: ahead(t0, two, daily(today, (d, z) => [[z, idiomCard(d)], [z + RULES.verseFrom * MIN, verseCard(d)]])) };
}

// The large home screen widget. Everything on it moves with the day:
//   weather : the temperature now, when today's rain starts or stops, and the next ten hours in five steps of two (per step a bad UV, else
//             rain from 30 %, else UV from 3; the worst of the two hours)
//   lead    : the event that matters now. One starting within the hour, else the one going on, else the next one. "to" is a moment the
//             phone counts down to by itself, second by second, in the last hour before the start and before the end.
//   ev      : the others still to come today; with nothing left today, tomorrow's
// A figure that standards.js calls bad carries b: 1 and is drawn red.
export function homeSlots({ now, lists, events = [], hours = [], F = false }) {
  const today = ymd(new Date(now)), t0 = Math.floor(now / (STEP * MIN)) * STEP * MIN, evs = events.filter(e => !e.allDay && !e.done).sort((a, b) => a.s - b.s), HR = 60 * MIN;
  const hm = t => { const d = new Date(t); return clock(d.getHours() * 60 + d.getMinutes()); }, fig = v => ({ v, d: rows(v) }), day = t => ymd(new Date(t)), name = e => e.title || "(no title)";
  const deg = c => Math.round(F ? c * 9 / 5 + 32 : c).toString().replace("-", "−") + "°", hour = t => hours.find(h => h.t <= t && t < h.t + HR), wet = h => h && h.rain >= RULES.rainAt;
  const base = d => { const D = new Date(d + "T12:00:00"), x = idiomOf(lists, d), dd = D.toLocaleDateString("en-US", { month: "short" }).toUpperCase() + " " + D.getDate(); return { wd: D.toLocaleDateString("en-US", { weekday: "long" }), day: fig(dd), w: x.w, g: short(x) }; };
  const away = ms => { const h = Math.max(2, Math.round(ms / (30 * MIN))); return "In " + (h >> 1) + " h" + (h % 2 ? " 30" : ""); };   // to the half hour
  const lead = (e, t) => {
    const s = +e.s, z = +e.e, c = { t: name(e), r: hm(s) + " – " + hm(z), p: e.pri ? 1 : 0 };
    if (s - t > HR) return { ...c, l: day(s) !== day(t) ? "Tomorrow" : away(s - t), f: fig(hm(s)) };
    if (s > t) return { ...c, l: "Starts in", to: s };
    return z - t > HR ? { ...c, l: "Now, until", f: fig(hm(z)) } : { ...c, l: "Ends in", to: z };
  };
  const card = t => {
    const d = day(t), c = base(d), h = hour(t);
    if (h && h.temp != null) {
      c.temp = deg(h.temp);
      let e = h; if (wet(h)) { while (wet(hour(e.t + HR))) e = hour(e.t + HR); c.rain = "Rain until " + hm(e.t + HR); } else if ((e = hours.find(x => x.t > t && day(x.t) === d && wet(x)))) c.rain = "Rain from " + hm(e.t);
      const wx = [1, 3, 5, 7, 9].map(n => { const a = hour(h.t + n * HR), b = hour(h.t + (n + 1) * HR); if (!a || a.temp == null) return null;
        const uv = Math.round(Math.max(a.uv ?? 0, b?.uv ?? 0)), r = Math.max(a.rain ?? 0, b?.rain ?? 0), B = bad("uv", uv); return { h: hm(a.t), t: deg(a.temp), x: B ? "UV " + uv : r >= 30 ? r + "%" : uv >= RULES.uvFrom ? "UV " + uv : "", b: B ? 1 : 0 }; });
      if (wx.every(Boolean)) c.wx = wx;
    }
    let list = evs.filter(e => +e.e > t && day(e.s) <= d); if (!list.length) list = evs.filter(e => day(e.s) === addDays(d, 1));
    if (list.length) { const m = list.find(e => +e.s > t && +e.s - t <= HR) || list.filter(e => +e.s <= t).at(-1) || list[0]; c.lead = lead(m, t); c.ev = list.filter(e => e !== m).slice(0, 4).map(e => ({ v: +e.s <= t ? "now" : hm(e.s), t: name(e), p: e.pri ? 1 : 0 })); }
    return c;
  };
  return ahead(t0, card, daily(today, (d, z) => [[z, base(d)]]));
}
