// What the phone's widgets get (LockWidgets.kt, HomeWidget.kt), built the same way whether the app is open (lite.js) or refreshing in
// the background (bg.js). In the background only the weather and the calendar are fetched again; the health figures are the ones the app
// last worked out, and only while they are today's.
import { addDays, ymd } from "./util.js";
import { dailyLists } from "./daily.js";
import { lockSlots, homeSlots } from "./lockslots.js";
import { agenda } from "./liteplan.js";
import { TARGET } from "./analytics.js";
const MIN = 6e4, jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// the forecast for the chosen city, kept in lite.wx; asked for again once it is older than maxAge
export async function getWx(maxAge = 30 * MIN) {
  const city = jget("weather.city"), old = jget("lite.wx"); if (!city || city.lat == null) return null;
  if (old && old.name === city.name && old.days && old.hours && Date.now() - old.at < maxAge) return old;
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,uv_index_max,wind_speed_10m_max&hourly=temperature_2m,uv_index,precipitation_probability&timezone=auto&forecast_days=7`);
  if (!r.ok) throw new Error("weather " + r.status);
  const j = await r.json(), D = k => j.daily[k][0], H = j.hourly;
  const w = { at: Date.now(), name: city.name, hours: H.time.slice(0, 72).map((t, i) => ({ t: Date.parse(t + ":00Z") - j.utc_offset_seconds * 1000, temp: H.temperature_2m[i], uv: H.uv_index[i], rain: H.precipitation_probability[i] })),
    d: { now: j.current.temperature_2m, code: j.current.weather_code, hi: D("temperature_2m_max"), lo: D("temperature_2m_min"), feel: D("apparent_temperature_max"), rain: D("precipitation_probability_max"), uv: D("uv_index_max"), wind: D("wind_speed_10m_max") },
    days: j.daily.time.slice(1).map((date, i) => ({ date, code: j.daily.weather_code[i + 1], hi: j.daily.temperature_2m_max[i + 1], lo: j.daily.temperature_2m_min[i + 1], rain: j.daily.precipitation_probability_max[i + 1] })) };
  jset("lite.wx", w); return w;
}
export const keepHealth = h => jset("lite.face", { date: ymd(new Date()), ...h });   // { call, plan, bed }, for the lock screen

// When a refresh could next change what a widget shows. Never sooner than an hour from now, never between bedtime and half an hour before
// waking. Otherwise the earliest of: before the morning, 75 min before an event (did it move?), 90 min before an hour whose rain is still
// undecided (30 to 69 %), and at the latest after five quiet hours.
export function nextRefresh({ now, events = [], hours = [], bed = null }) {
  const day = ymd(new Date(now)), at = (d, m) => +new Date(d + "T00:00:00") + m * MIN, min = now + 60 * MIN, up = TARGET.wakeMin - 30, bedMin = bed == null ? 1380 : bed < 720 ? bed + 1440 : bed;
  const c = [now + 300 * MIN, at(day, up), at(addDays(day, 1), up)];
  for (const e of events) if (!e.allDay && !e.done) c.push(+e.s - 75 * MIN);
  const maybe = hours.find(h => h.t > min + 90 * MIN && h.rain >= 30 && h.rain < 70); if (maybe) c.push(maybe.t - 90 * MIN);
  const t = Math.min(...c.filter(x => x >= min)), d = ymd(new Date(t)), awake = x => x >= at(d, up) && x < at(d, Math.min(bedMin, 1440)) - 60 * MIN;
  return awake(t) ? t : t < at(d, up) ? at(d, up) : at(addDays(d, 1), up);
}
export async function buildFeed(now = Date.now()) {
  const w = jget("lite.wx"), city = jget("weather.city"), h = jget("lite.face"), H = h && h.date === ymd(new Date(now)) ? h : {}, events = agenda.events || [];
  const hours = w && city && w.name === city.name ? w.hours || [] : [], o = { now, lists: await dailyLists(), events, hours, F: (jget("weather.unit") || "C") === "F", call: H.call || null, plan: H.plan || "", bed: H.bed ?? null };
  return { ...lockSlots(o), home: homeSlots(o), next: nextRefresh({ now, events, hours, bed: H.bed ?? null }) };
}
