// The phone layout (lite.html): Today · Health · Plan · Gym, plus Connections behind the gear.
// Same cache, formulas (analytics.js), "bad" rules (standards.js) and storage keys as the full dashboard. Each number lives in one place:
// Today holds what you act on today (the call, readiness, bedtime, what's next); Health holds the detail; nothing repeats.
// Sync: everything goes through the same GitHub repos and calendar bridge as the web version, so both see the same data.
import { getToken, hasToken } from "./auth.js";
import { healthPull, healthPush, healthTrouble, healthPullTrouble } from "./cloud.js";
import { sync, allDays, getMeta, SCHEMA, loadSleepHr } from "./sync.js";
import { mean, sum, sd, ymd, addDays, hm, mmss, clock, dayLabel, esc, n3 } from "./util.js";
import * as A from "./analytics.js";
import { bad, red } from "./standards.js";
import { INFO } from "./info.js";
import { demoDays, demoSleepHr } from "./demo.js";
import { dm } from "./dotfont.js";
import { sleepMonth, earlyOrb, nightFlow, drawLanes, routeDots } from "./widgets.js";
import { runlog, mergedRuns } from "./runlog.js";
import { beat, startBeats } from "./pulse.js";
import { initLiteBody } from "./litebody.js";
import { initLiteDrinks } from "./litedrinks.js";
import { drawNight } from "./sleepchart.js";
import { line, vital } from "./charts.js";
import { gh } from "./ghstore.js";
import { initLiteGym } from "./litegym.js";
import { sunTimes, place as sunPlace } from "./agenda.js";
import { syncwarn } from "./syncwarn.js";
import { getWx, keepHealth, buildFeed } from "./feed.js";
import { initPlan, agenda, evRow } from "./liteplan.js";
import { initTempo } from "./litetempo.js";
import { initBrain } from "./brain.js";
import { initSettings } from "./litesettings.js";
import { haptic, justFired } from "./haptic.js";
import { isNative, hcStatus, hcConnect, hcInstall, hcSync, hcNightHr, hcOrigins, origins } from "./hc.js";

const DEMO = location.port === "8082" || new URLSearchParams(location.search).has("demo");
if (DEMO) A.gymTracking.start = "2000-01-01";
const $ = id => document.getElementById(id);
let days = [], byDate = {}, today = ymd(new Date()), nightIdx = -1, busy = false, signedOut = !DEMO, busyText = "", hsub = "sleep", hc = null, hcBad = "", M = null;

// ---- data access (same conventions as main.js) ----
const get = (d, k) => { const r = byDate[d]; if (!r) return null; if (k === "azm") return r.azm ?? (r.restingHr != null || r.hrv != null || r.sleepMin != null ? 0 : null); return r[k] ?? null; };
const series = (k, n, end = today) => [...Array(n)].map((_, i) => { const d = addDays(end, -(n - 1 - i)); return { d, v: get(d, k) }; });
const win = (k, n, back = 0) => series(k, n, addDays(today, -back)).map(x => x.v);
const monday = d => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ymd(x); };
const try_ = (fn, dflt = null) => { try { return fn(); } catch (e) { console.error(e); return dflt; } };
const ib = k => (k && INFO[k] ? `<button class="i" type="button" data-i="${k}" aria-label="More information">i</button>` : "");
const hhmm = at => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
const sigma = z => (z >= 0 ? "+" : "−") + n3(Math.abs(z));
const row = (k, v, unit, { key = "", isBad = false, note = "", sub = "" } = {}) => `<div class="row"><span class="k">${k}${ib(key)}${sub ? `<small>${sub}</small>` : ""}</span><span class="v"><span class="num ${v == null ? "gap" : isBad ? "bad" : ""}">${v ?? "—"}</span><span class="u">${v == null ? "" : unit}</span>${note ? `<span class="note">${note}</span>` : ""}</span></div>`;

function model() {
  const m = {};
  m.nights = days.filter(d => d.sleepStages?.length);
  m.last = m.nights[m.nights.length - 1] || null;
  const endD = [today, addDays(today, -1)].find(d => byDate[d]?.sleepMin != null) || addDays(today, -1);
  m.sf = try_(() => A.shortfall7(byDate, endD, addDays), { hours: 0, nights: 0 });
  m.rd = try_(() => A.readiness(byDate, today, addDays), { z: null });
  m.lb = try_(() => A.banister(d => A.dayLoad(get(d, "azm"), A.gymLog.sets[d] || 0), today, addDays));
  m.bed = try_(() => A.bedtimePlan(m.sf.hours, days, m.lb?.ratio ?? null));
  m.sq = m.last ? try_(() => A.sleepQuality(m.last, days)) : null;
  m.st = m.last ? try_(() => A.nightStats(m.last)) : null;
  m.signs = try_(() => A.earlySigns(byDate, today, addDays), { composite: null, status: "Insufficient data" });
  const fresh = A.recentNight(m.last, today, addDays);   // an old night does not steer today
  m.call = try_(() => A.trainingCall({ rd: m.rd, signs: m.signs, lastQuality: fresh ? m.sq?.score ?? null : null, lastTst: fresh ? m.st?.tst ?? null : null, ratio: m.lb?.ratio ?? null }));
  return m;
}

// =============================== Today: only what you act on today ===============================
function renderToday() {
  faceState();
  const m = M, el = pane("today"), now = new Date(); if (!m) return;
  const c = m.call, rz = m.rd?.z, mon = monday(today), wk = [...Array(7)].map((_, i) => addDays(mon, i)), done = wk.filter(d => A.gymLog.days.has(d)).length;
  const sick = m.signs.composite != null && bad("illnessScore", m.signs.composite);
  // next up: what is left today, or tomorrow's first events once today is over
  let next = [], nextLbl = "Next up";
  if (agenda.events) { const td = agenda.on(today); next = td.filter(e => !e.allDay && e.e > now).concat(td.filter(e => e.allDay)).slice(0, 3); if (!next.length) { next = agenda.on(addDays(today, 1)).slice(0, 2); nextLbl = "Tomorrow"; } }
  el.innerHTML = `
  <div class="card hero">
    <div class="kick">Today's call ${ib("today")}</div>
    <div class="call ${c ? red("trainingCall", c.call) : "gap"}">${dm(c ? c.call.toUpperCase() : "—")}</div>
    <div class="why">${c ? c.reasons.map(esc).join(" · ") : "Not enough data yet"}</div>
    <div class="meta"><span class="tag">Planned: ${esc(A.plannedFor(today))}</span>${m.last && m.last.date < addDays(today, -1) ? `<span class="tag">Data from ${dayLabel(m.last.date)}</span>` : ""}</div>
  </div>
  ${sick ? `<button class="card tap alert" type="button" data-to="health:body"><span class="kick">Body check</span><b>${esc(m.signs.status)}</b></button>` : ""}
  <div class="duo">
    <div class="card stat"><div class="lb"><span>Readiness</span>${ib("readiness")}</div><div class="big ${rz == null ? "gap" : bad("readinessZ", rz) ? "bad" : ""}">${dm(rz == null ? "—" : sigma(rz))}${rz == null ? "" : "<small>σ</small>"}</div></div>
    <div class="card stat"><div class="lb"><span>Bed by</span>${ib("bedtime")}</div><div class="big">${dm(m.bed ? clock(m.bed.minutes) : "—")}</div>${m.bed && (m.bed.extra || m.bed.loadExtra) ? `<div class="sub">+${m.bed.extra + m.bed.loadExtra} min catch-up</div>` : ""}</div>
  </div>
  ${agenda.events && next.length ? `<button class="card tap" type="button" data-to="plan"><div class="kick">${nextLbl}<span class="go">Plan ›</span></div><div style="margin-top:6px">${next.map(e => evRow(e, now)).join("")}</div></button>` : ""}
  <div class="card" id="wx"></div>
  <button class="card tap" type="button" data-to="gym"><div class="kick">Gym this week<span class="go"><span class="num" style="color:var(--tx);font-size:13px">${done}</span> of 6 ›</span></div>
    <div class="week">${wk.map((d, i) => `<div class="${A.gymLog.days.has(d) ? "on" : ""} ${d > today ? "fut" : ""} ${d === today ? "now" : ""}"><i></i><span>${"MTWTFSS"[i]}</span></div>`).join("")}</div></button>`;
  drawWeather();
}

const WMO = c => c === 0 ? "Clear" : c <= 2 ? "Partly cloudy" : c === 3 ? "Overcast" : c === 45 || c === 48 ? "Fog" : c <= 57 ? "Drizzle" : c <= 67 ? "Rain" : c <= 77 ? "Snow" : c <= 82 ? "Showers" : c <= 86 ? "Snow showers" : "Thunderstorm";
const jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
// The watch face (CORE · INSTRUMENT, on the Galaxy Watch) shows today's call, readiness, bed-by time, the weather, sunrise and
// sunset and the next 12 hours of events. Sent after anything here changes; the watch keeps the last copy.
let faceT = 0;
function faceState() {
  if (!isNative || DEMO) return; clearTimeout(faceT);
  faceT = setTimeout(() => { sendFeed(); try {
    const m = M || {}, c = m.call?.call, rz = m.rd?.z, bed = m.bed?.minutes, w = jget("lite.wx"), loc = sunPlace();
    const { rise, set } = sunTimes(today, loc);
    const now = new Date(), evs = [...agenda.on(today), ...agenda.on(addDays(today, 1))].filter(e => !e.allDay && !e.done && e.e > now).slice(0, 12).map(e => ({ s: +e.s, e: +e.e, t: e.title }));
    const json = JSON.stringify({ v: 1, at: Date.now(), call: c ? c.toUpperCase() : "", readiness: rz == null ? "" : sigma(rz).replace("−", "-"), bedBy: bed == null ? "" : clock(bed), wake: clock(A.TARGET.wakeMin),
      weather: w?.d?.now == null ? "" : Math.round(w.d.now) + "°", place: (w?.name || "").toUpperCase(), sunrise: rise == null ? "" : clock(rise), sunset: set == null ? "" : clock(set), events: evs });
    const C = window.Capacitor, P = C.Plugins?.HealthConnect; (P?.wearPut ? P.wearPut({ path: "/face/state", json }) : C.nativePromise("HealthConnect", "wearPut", { path: "/face/state", json })).catch(() => {});
  } catch (e) { console.warn("watch face data", e); } }, 600);
}
// The phone's widgets (LockWidgets.kt, HomeWidget.kt): the next days worked out ahead (feed.js), so they stay right while the app is closed.
async function sendFeed() {
  try {
    const m = M || {}, fresh = A.recentNight(m.last, today, addDays);
    if (m.last) keepHealth({ call: fresh ? m.call?.call || null : null, plan: A.plannedFor(today), bed: m.bed?.minutes ?? null });
    const json = JSON.stringify(await buildFeed()), C = window.Capacitor, P = C.Plugins?.HealthConnect; await (P?.widgetPut ? P.widgetPut({ json }) : C.nativePromise("HealthConnect", "widgetPut", { json }));
    syncwarn.seen("widgets", "Widgets", "github", 200);
  } catch (e) { console.warn("widgets", e); syncwarn.broken("widgets", "Widgets", null, "The widgets did not get today's data: " + (e.message || e)); }
}
// tiny line icons for the forecast strip (currentColor, so the theme colours them)
const WXI = c => { const sun = `<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>`, cloud = `<path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z"/>`;
  const g = c === 0 || c === 1 ? sun : c === 2 ? `<circle cx="8" cy="8" r="3"/><path d="M8 2.5v1M2.5 8h1M4.2 4.2l.7.7"/><path d="M9 19h8a3.5 3.5 0 0 0 0-7 4.6 4.6 0 0 0-8.7 1.3A2.9 2.9 0 0 0 9 19z"/>` : c === 3 || c === 45 || c === 48 ? cloud
    : c >= 71 && c <= 77 || c === 85 || c === 86 ? cloud.replace("18h", "14h").replace("0 0 7 18z", "0 0 7 14z") + `<path d="M8 18v.01M12 20v.01M16 18v.01"/>` : c >= 95 ? cloud.replace("18h", "14h").replace("0 0 7 18z", "0 0 7 14z") + `<path d="m12 15-2 4h4l-2 4"/>` : cloud.replace("18h", "14h").replace("0 0 7 18z", "0 0 7 14z") + `<path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>`;
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${g}</svg>`; };
async function drawWeather() {
  const el = $("wx"); if (!el) return;
  const city = DEMO ? { name: "Demo city", lat: 0, lon: 0 } : jget("weather.city"), F = (jget("weather.unit") || "C") === "F";
  if (!city || city.lat == null) { el.outerHTML = `<button class="row card tap" type="button" data-connect="weather" id="wx"><span class="k"><b>Add a weather city</b></span><span class="chev">›</span></button>`; return; }
  let w = jget("lite.wx");
  const paintW = () => { const d = w.d, T = c => (c == null ? "—" : Math.round(F ? c * 9 / 5 + 32 : c) + "°"), W = k => (F ? Math.round(k * .621) + " mph" : Math.round(k) + " km/h");
    if (!$("wx")) return; $("wx").innerHTML = `<div class="wx"><div class="t">${dm(T(d.now))}</div><div class="d"><b>${esc(city.name)}</b>${WMO(d.code)} · <span class="num">${T(d.hi)} / ${T(d.lo)}</span></div>
      <div class="m"><span>Rain</span><span class="num">${d.rain ?? "—"}%</span><span>UV</span><span class="num ${red("uv", d.uv)}">${d.uv == null ? "—" : Math.round(d.uv)}</span><span>Wind</span><span class="num ${red("wind", d.wind)}">${d.wind == null ? "—" : W(d.wind)}</span>${bad("heat", d.feel) ? `<span>Feels</span><span class="num bad">${T(d.feel)}</span>` : ""}</div></div>
      ${w.days?.length ? `<div class="fc">${w.days.map(x => `<div title="${WMO(x.code)}"><span>${new Date(x.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}</span>${WXI(x.code)}<b class="num">${T(x.hi)}</b><i class="num">${T(x.lo)}</i><small class="num">${x.rain ?? 0}%</small></div>`).join("")}</div>` : ""}`; };
  if (DEMO) w = { d: { now: 9.4, hi: 12.8, lo: 4.1, feel: 11.2, rain: 60, uv: 2.1, wind: 18, code: 61 }, days: [[1, 14, 6, 10, 2], [2, 16, 7, 0, 0], [3, 13, 8, 70, 63], [4, 11, 5, 90, 95], [5, 12, 4, 20, 3], [6, 15, 6, 0, 1]].map(([k, hi, lo, rain, code]) => ({ date: addDays(today || ymd(new Date()), k), hi, lo, rain, code })) };
  if (w && (DEMO || w.name === city.name)) paintW(); else el.innerHTML = `<div class="empty">Weather…</div>`;
  if (DEMO || (w && w.name === city.name && w.days && w.hours && Date.now() - w.at < 30 * 60e3)) return;
  try {
    w = await getWx(); paintW(); faceState();
  } catch { if (!w && $("wx")) $("wx").innerHTML = `<div class="empty">Weather unavailable offline.</div>`; }
}

// =============================== Health: Sleep | Body ===============================
function renderHealth() {
  const el = pane("health"); if (!M) return;
  el.innerHTML = `<div class="stickw"><div class="seg" id="hSeg"><button type="button" data-h="sleep" class="${hsub === "sleep" ? "on" : ""}">Sleep</button><button type="button" data-h="body" class="${hsub === "body" ? "on" : ""}">Body</button></div></div><div id="hBody"></div>`;
  (hsub === "body" ? renderBody : renderSleep)($("hBody"));
}
let drinksOpen = false, drinksErr = "";   // folded every time you come to Health; a sync failure still shows on the folded row
let hrToken = 0;
async function nightHr(n) {
  if (DEMO) return demoSleepHr(n);
  if (isNative) return hcNightHr(n);   // keeps the night once it is complete, re-reads it while readings are still arriving
  return loadSleepHr(n);   // the shared series from the phone, or Google if signed in

}
async function drawSleepChart(n) {
  const my = ++hrToken; let hr = null; try { hr = await nightHr(n); } catch (e) { console.warn("night heart rate", e); }
  const el = $("hyp"); if (my !== hrToken || !el) return;
  if (hr?.length) { $("sleepStats").innerHTML = ""; drawLanes(el, $("tip"), nightFlow(n, hr), { W: 500, dots: false, mL: 54 }); $("sleepInfo").dataset.i = "nightFlow"; }
  else { drawNight(n, { restKnown: false, W: 520 }); $("sleepInfo").dataset.i = "stages"; }
}
function renderSleep(el) {
  const m = M, N = m.nights; if (nightIdx < 0 || nightIdx >= N.length) nightIdx = N.length - 1;
  const n = N[nightIdx]; if (!n) { el.innerHTML = `<div class="card"><div class="empty">No sleep data yet.</div></div>`; return; }
  const s = try_(() => A.nightStats(n)), q = try_(() => A.sleepQuality(n, days)), avg = mean(win("sleepMin", 14)), last = nightIdx === N.length - 1;
  const debtV = m.sf.nights < 3 ? null : m.sf.hours < 0.1 ? "None" : hm(m.sf.hours * 60);
  el.innerHTML = `
  <div class="card night">
    <div class="nnav"><button type="button" id="nPrev" ${nightIdx <= 0 ? "disabled" : ""} aria-label="Earlier night">‹</button><span class="lbl">${n.date === today ? "Last night" : dayLabel(n.date)}<small>${s ? `${clock(s.onsetMin)} → ${clock(s.wakeMin)}` : ""}</small></span><button type="button" id="nNext" ${last ? "disabled" : ""} aria-label="Later night">›</button></div>
    <div class="big ${s && bad("sleepTime", s.tst) ? "bad" : ""}">${dm(s ? hm(s.tst) : "—")}</div>
    <div class="chartbox"><div id="hyp"></div><div id="tip"></div></div><div id="sleepStats"></div>
    <div style="text-align:right;margin-top:4px"><button class="i" type="button" id="sleepInfo" data-i="nightFlow" aria-label="About this chart">i</button></div>
  </div>
  <div class="list">
    ${row("Quality", q ? Math.round(q.score) : null, "/100", { key: "sleepQuality", isBad: q ? bad("sleepQuality", q.score) : false })}
    ${row("Efficiency", s ? Math.round(s.se) : null, "%")}
    ${row("Sleep debt", debtV, "", { sub: debtV && debtV !== "None" ? "behind your need" : "", key: "debt", isBad: bad("sleepDebtHours", m.sf.hours) })}
    ${row("14-night average", avg == null ? null : hm(avg), "", { isBad: bad("sleepTime", avg) })}
  </div>
  <div class="kick sec">Sleep Month ${ib("sleepMonth")}</div>
  <div class="card"><div id="sleepMonth"></div></div>`;
  drawSleepChart(n);
  try { sleepMonth($("sleepMonth"), byDate, days, today); } catch (e) { console.error(e); }
  $("nPrev").onclick = () => { nightIdx--; renderSleep(el); };
  $("nNext").onclick = () => { nightIdx++; renderSleep(el); };
}
function vitalRow(k, name, unit, dec) {   // the original vital row: latest value against its own usual range (30 days before it, mean ± 1 sd)
  const l = [...series(k, 14)].reverse().find(x => x.v != null); if (!l) return vital(name, null, unit, null, dec);
  const base = series(k, 31, addDays(l.d, -1)).map(x => x.v), mu = mean(base), s = sd(base);
  return vital(name, l.v, unit, s == null ? null : [mu - s, mu + s], dec, l.d === today ? "" : ` · from ${dayLabel(l.d)}`);
}
const pace = mmss;
function runsHTML() {
  const runs = mergedRuns(days.flatMap(d => (d.workouts || []).filter(w => /RUN/i.test(w.type || "")).map(w => ({ ...w, date: new Date(w.start + (w.offset || 0) * 1000).toISOString().slice(0, 10) }))));
  const r = runs[0]; let target = 0; try { target = +localStorage.getItem("run.paceTarget") || 0; } catch {}
  const last = !r ? `<div class="note" style="margin:6px 2px 4px">No runs yet. Runs from the watch and the band show here.</div>` : `
    <div class="kick" style="margin:0">${new Date(r.start + (r.offset || 0) * 1000).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}${r.source === "watch" ? " · watch" : ""}</div>
    <div class="rn-big">${dm(r.distanceM == null ? "—" : (r.distanceM / 1000).toFixed(2))}<small>km</small></div>
    <div class="rn-stats"><div><span>Pace</span><b>${r.paceSecPerKm ? pace(r.paceSecPerKm) : "—"}<i>/km</i></b></div><div><span>Time</span><b>${r.seconds ? pace(r.seconds) : "—"}</b></div><div><span>Avg HR</span><b>${r.avgHr ? Math.round(r.avgHr) : "—"}<i>bpm</i></b></div></div>
    ${r.route?.length > 3 ? routeDots(r.route, { w: 340, h: 170, dot: 1.8 }) : ""}
    ${r.avgHr ? beat(r.avgHr, { h: 44 }) : ""}`;
  const rows = runs.slice(1, 5).map(x => `<div class="row"><div class="k">${dayLabel(x.date)}</div><div class="v"><span class="num">${x.distanceM ? (x.distanceM / 1000).toFixed(2) : "—"}</span><span class="u">km</span></div></div>`).join("");
  return `<div class="kick sec">Run ${ib("lastRun")}</div><div class="card rn">${last}</div>${rows ? `<div class="list">${rows}</div>` : ""}
    <div class="list"><div class="row pt"><div class="k">Pace target<small>your watch buzzes you back onto it</small></div>
      <div class="ptc">${target ? `<button type="button" data-pt="-5" aria-label="Faster target">−</button><span class="num">${pace(target)}</span><button type="button" data-pt="5" aria-label="Slower target">+</button><button type="button" class="pt-off" data-pt="off">Off</button>` : `<button type="button" class="pt-on" data-pt="on">Set</button>`}</div></div></div>`;
}
function renderBody(el) {
  const m = M, a7 = sum(win("azm", 7)), gymLast = try_(() => A.gymDaysInWeek(byDate, monday(addDays(today, -7)), addDays));
  const hrv7 = mean(win("hrv", 7)), hrv30 = win("hrv", 30, 7), hs = sd(hrv30), hmu = mean(hrv30), hrvOut = hs != null && hrv7 != null && Math.abs(hrv7 - hmu) > hs;
  const vo2 = A.vo2Trend(d => get(d, "vo2max"), today, addDays), vo2Chg = vo2?.pct ?? null;
  el.innerHTML = `
  <div class="card"><div class="kick">Body check ${ib("early")}</div><div id="orb"></div></div>
  <div class="kick sec">Body ${ib("bodyLog")}</div>
  <div id="bodyBox"></div>
  <div class="list"><button class="row dk-fold" type="button" id="drinkFold" aria-expanded="${drinksOpen}"><span class="k">Drinks<small class="bad" id="drinkErr">${esc(drinksErr)}</small></span><span class="go" aria-hidden="true">›</span></button></div>
  <div id="drinkBox"></div>
  <div class="kick sec">Vitals ${ib("vitals")}</div>
  ${(() => { const l = [...series("restingHr", 14)].reverse().find(x => x.v != null); return l ? `<div class="card hb"><div class="kick" style="margin:0">Heart ${ib("vitals")}</div><div class="hb-row">${beat(l.v)}<div class="hb-n">${dm(String(Math.round(l.v)))}<small>bpm at rest</small></div></div></div>` : ""; })()}
  <div class="list vitals">${vitalRow("restingHr", "Resting HR", "bpm", 0)}${vitalRow("hrv", "HRV", "ms", 0)}${vitalRow("breathing", "Breathing", "br/min", 1)}${vitalRow("spo2", "SpO2", "%", 1)}${vitalRow("skinTempDelta", "Skin temp Δ", "°C", 2)}</div>
  <div class="card"><div class="kick">Resting heart rate · 90 days</div><div class="lchart" id="lrhr" style="margin-top:8px"></div></div>
  <div class="kick sec">Training load</div>
  <div class="list">
    ${row("Load balance", m.lb ? "×" + m.lb.ratio.toFixed(2) : null, "", { key: "load", isBad: m.lb ? bad("loadRatio", m.lb.ratio) : false, note: m.lb ? `fatigue ${Math.round(m.lb.fatigue)} · fitness ${Math.round(m.lb.fitness)}` : "needs 28 days" })}
    ${row("Active zone minutes", a7 == null ? null : Math.round(a7), "min", { sub: "last 7 days", isBad: bad("azmWeek", a7) })}
    ${row("Gym", gymLast ?? null, "/6", { sub: "days last week", key: "gymDays", isBad: bad("workouts", gymLast) })}
    ${row("HRV", hrv7 == null ? null : Math.round(hrv7), "ms", { sub: "7-day average", key: "hrvStatus", isBad: hrvOut })}
    ${row("Cardio fitness", vo2 ? vo2.v.toFixed(1) : null, "", { sub: "VO2 max", key: "vo2", note: vo2Chg == null ? "" : `<span class="${red("vo2Change", vo2Chg)}">${vo2Chg >= 0 ? "▲" : "▼"} ${n3(Math.abs(vo2Chg))}% in 30 days</span>` })}
  </div>
  ${runsHTML()}`;
  try { earlyOrb($("orb"), m.signs, try_(() => A.earlySigns(byDate, addDays(today, -1), addDays))); } catch (e) { console.error(e); }
  try { line($("lrhr"), series("restingHr", 90), { h: 78 }); } catch (e) { console.error(e); }
  try { body.mount($("bodyBox")); } catch (e) { console.error(e); }
  const fold = () => { const b = $("drinkBox"); $("drinkFold").setAttribute("aria-expanded", drinksOpen); b.hidden = !drinksOpen; if (drinksOpen) try { drinks.mount(b); } catch (e) { console.error(e); } };
  $("drinkFold").onclick = () => { drinksOpen = !drinksOpen; fold(); }; fold();
  startBeats();
}

// =============================== frame: tabs, sync pill, connections ===============================
const TABS = ["today", "health", "plan", "gym", "brain"];
let cur = "today";
const trail = [];
const pane = k => document.querySelector(`.pane[data-p="${k}"]`);
function show(k, { push = true, sub } = {}) {
  if (!TABS.includes(k)) return; if (push && k !== cur) trail.push(cur);
  cur = k; TABS.forEach(t => (pane(t).hidden = t !== k)); [...$("tabs").children].forEach(b => b.classList.toggle("on", b.dataset.p === k));
  if (k !== "health") drinksOpen = false; pop.hidden = true; try { localStorage.setItem("lite.tab", k); } catch {}
  paint(k); scrollTo(0, 0);
  if (k === "brain") brain.show(sub); else brain.hide();
  if (k === "gym") gym.shown();   // the weight ruler can only be positioned once its tab is visible
}
function paint(k = cur) {
  try { if (k === "today") renderToday(); else if (k === "health") renderHealth(); else if (k === "plan") plan.paint(); }
  catch (e) { console.error(k, e); }
}
$("tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.p === cur) scrollTo({ top: 0, behavior: "smooth" }); else show(b.dataset.p); };
const pop = $("pop");
document.addEventListener("click", e => {
  const b = e.target.closest(".i");   // "i" popovers first, so they never also trigger the card they sit on
  if (b) { e.stopPropagation(); e.preventDefault(); haptic("press"); if (!pop.hidden && pop.dataset.k === b.dataset.i) { pop.hidden = true; return; } pop.innerHTML = INFO[b.dataset.i] || ""; pop.dataset.k = b.dataset.i; pop.hidden = false; pop.scrollTop = 0; return; }
  if (!e.target.closest(".pop")) pop.hidden = true;
}, true);
document.addEventListener("click", e => {
  const to = e.target.closest("[data-to]"), cn = e.target.closest("[data-connect]"), h = e.target.closest("[data-h]");
  if (to) { const [t, sub] = to.dataset.to.split(":"); if (sub) hsub = sub; if (t === cur) paint(); else show(t); }
  else if (cn) settings.open(cn.dataset.connect);
  else if (h) { hsub = h.dataset.h; drinksOpen = false; renderHealth(); }
});
// haptics everywhere: any press on a control gets a light tap (a segmented switch a toggle), unless the screen already gave a
// more specific one (a detent, a confirm, a reject). Runs last, on the way up, so it can see whether one fired.
document.addEventListener("click", e => {
  const c = e.target.closest('button, [role="button"], [role="tab"], a[href], summary, select, label, input[type="checkbox"], input[type="radio"], [data-to], [data-fd], .er');
  if (!c || c.disabled || justFired(e)) return;
  haptic(c.closest(".seg, .sw, [role=tablist], #tabs") ? "select" : c.matches('input[type="checkbox"], input[type="radio"]') ? "toggle" : "press");
});
// pace target (Body → Run): seconds per km, 0 = off; the watch gets it with the next update
document.addEventListener("click", e => {
  const b = e.target.closest("[data-pt]"); if (!b) return;
  let t = 0; try { t = +localStorage.getItem("run.paceTarget") || 0; } catch {}
  const v = b.dataset.pt; t = v === "on" ? 360 : v === "off" ? 0 : Math.max(150, Math.min(900, t + +v));
  try { localStorage.setItem("run.paceTarget", String(t)); } catch {}
  haptic(v === "on" || v === "off" ? "toggle" : "select"); dispatchEvent(new Event("wear:push")); renderHealth();
});
addEventListener("runs:changed", () => { if (cur === "health") renderHealth(); });
if (!DEMO) runlog.pull().then(() => { if (cur === "health") renderHealth(); });   // runs from the watch, through GitHub
addEventListener("connections", e => settings.open(e.detail || "main"));
addEventListener("goto", e => settings.open(e.detail === "notes" ? "notes" : "github"));   // the red sync bar's "Fix it"
$("gear").onclick = () => settings.open("main");
$("sheet").addEventListener("click", e => { if (e.target.closest("[data-close]")) settings.close(); });
let tt = 0; const toast = msg => { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 2200); };

// ---- health source: Health Connect in the app, the Google Health API on the web ----
const health = {
  state() {
    if (DEMO) return { text: "Demo data", ok: true };
    if (isNative) return !hc ? { text: "Checking…", ok: null } : !hc.available ? { text: "Not installed", ok: false } : !hc.all ? { text: "Needs permission", ok: false } : hcBad ? { text: hcBad, ok: false } : { text: "Reading automatically", ok: true };
    return { text: gh.on ? "From the phone, via GitHub" : "Connect GitHub first", ok: gh.on ? true : null };
  },
  html() {
    if (isNative) return `<p class="lead">The band's data is read from Health Connect whenever the app opens, then shared with the web through GitHub. Only data written by ${esc(origins().join(", "))} is used.</p>
      ${!hc?.available ? `<button class="btn" type="button" data-hc="install">Get Health Connect</button>` : !hc.all ? `<button class="btn" type="button" data-hc="connect">Allow access</button>` :
        `<div class="btns"><button class="btn ghost" type="button" data-hc="sources">Check sources</button><button class="btn" type="button" data-hc="read">Read now</button></div>`}<div class="msg" id="hcMsg"></div>`;
    return `<p class="lead">On the web, health data comes from the phone app through GitHub. Nothing to tap here.</p>
      <details class="adv"><summary>Advanced: Google Health fallback</summary><p class="lead">Only for when Health Connect on the phone is not working. Google's numbers are calculated a little differently, and a Google sync can replace days the phone filled in.${window.CONFIG?.CLIENT_ID ? "" : " Set up the Google client ID in the full dashboard first."}</p>
      ${window.CONFIG?.CLIENT_ID ? `<button class="btn ghost" type="button" data-hc="signin">${signedOut ? "Sign in with Google" : "Sync from Google now"}</button>` : ""}</details>`;
  },
  async act(a) {
    if (a === "install") return hcInstall();
    if (a === "connect") { try { await hcConnect(); } catch (e) { console.error(e); } return hcRefresh(true); }
    if (a === "read") { settings.close(); return hcRefresh(true); }
    if (a === "signin") { settings.close(); return refreshWeb(true); }
    if (a === "sources") { const m = document.getElementById("hcMsg"); m.textContent = "Reading…"; try { const o = await hcOrigins(), use = origins(); m.innerHTML = Object.keys(o).length ? Object.entries(o).map(([p, n]) => `${use.includes(p) ? "● " : "○ "}${esc(p)} · ${n}`).join("<br>") + "<br>● = used" : "No apps have written data in the last 30 days."; } catch (e) { m.textContent = e.message || String(e); } }
  },
};

// ---- the sync pill: one honest status for everything ----
async function pill() {
  const b = $("sync"), t = $("syncTxt"); b.className = "sync";
  if (DEMO) { t.textContent = "Demo"; return; }
  if (busy) { b.classList.add("busy"); t.textContent = busyText || "Syncing"; return; }
  const needHealth = isNative && hc && (!hc.available || !hc.all);
  if (needHealth || !gh.on) { b.classList.add("go"); t.textContent = "Connect"; return; }
  const at = await getMeta("lastSyncedAt"); t.textContent = at ? hhmm(at) : "Sync";
  if (settings.status.gh === false || hcBad) b.classList.add("err"); else if (at && Date.now() - at < 36 * 36e5) b.classList.add("ok");
}
$("sync").onclick = () => {
  if (DEMO || busy) return;
  if ($("sync").classList.contains("go")) return settings.open(isNative && hc && (!hc.available || !hc.all) ? "health" : "github");
  fullSync(true);
};

// ---- loading and syncing ----
async function load() {
  const onLast = nightIdx < 0 || nightIdx >= (M?.nights.length || 0) - 1; let rows = [];
  if (!DEMO) { try { await healthPull(); } catch (e) { healthPullTrouble(e); } }   // the other device may have newer health data
  if (DEMO) rows = demoDays();
  else if ((await getMeta("schema")) === SCHEMA) rows = (await allDays()).sort((a, b) => a.date.localeCompare(b.date));
  days = rows.map(r => ({ ...r, workouts: (r.workouts || []).filter(w => Number.isFinite(w.start) && Number.isFinite(w.offset)), sleepStages: Array.isArray(r.sleepStages) ? r.sleepStages.filter(x => Array.isArray(x) && x.length >= 3) : r.sleepStages }));
  byDate = Object.fromEntries(days.map(d => [d.date, d])); today = ymd(new Date()); M = model(); if (onLast) nightIdx = -1;   // stay on the newest night when a newer one arrives
  if (cur === "today" || cur === "health") paint();
}
async function hcRefresh(force = false) {
  if (busy) return;
  try { hc = await hcStatus(); } catch (e) { console.error(e); hc = { available: false }; }
  if (!hc.available || !hc.all) return pill();
  const at = await getMeta("lastSyncedAt"); if (!force && at && Date.now() - at < 5 * 60e3 && (await getMeta("device")) === "Health Connect") return pill();
  busy = true; busyText = "Reading"; pill(); let r = null; hcBad = "";
  try { r = await hcSync(t => { busyText = t.split(" ")[0]; pill(); }); } catch (e) { console.error(e); hcBad = "Reading failed"; toast("Health Connect read failed"); }
  if (r?.errors.length) { hcBad = "Not read: " + r.errors.map(x => x.split(":")[0]).join(", "); console.warn("Health Connect", r.errors); }
  busy = false; try { await load(); } catch (e) { console.error(e); } pill();
}
async function refreshWeb(interactive) {
  if (DEMO || busy || !window.CONFIG?.CLIENT_ID) return load();
  busy = true; busyText = "Syncing"; pill();
  try { if (!interactive && !hasToken()) throw new Error("sign-in needed"); await getToken({ interactive }); signedOut = false; } catch { signedOut = true; }
  if (!signedOut) { try { await sync(t => { busyText = t.replace(/^daily-/, "").split("-")[0]; pill(); }); healthPush().catch(healthTrouble); } catch (e) { if (e.auth) signedOut = true; } }
  busy = false; try { await load(); } catch (e) { console.error(e); } pill();
}
async function fullSync(force = false) {   // everything the phone shares with the web: health, gym, calendar
  const healthP = isNative ? hcRefresh(force) : hasToken() ? refreshWeb(false) : load();
  await Promise.allSettled([healthP, gym.pull(), agenda.load(force), settings.check(), brain.pull()]);
  if (cur === "today" || cur === "plan") paint(); pill();
}

// ---- modules ----
const settings = initSettings({ sheet: $("sheet"), body: $("sheetBody"), demo: DEMO, native: isNative, health, toast, onChange: what => { if (what === "weather") { if (cur === "today") drawWeather(); } else fullSync(true); pill(); } });
const plan = initPlan(pane("plan"), { toast });
pane("gym").innerHTML = `<div id="tempoBox"></div><div id="gymBox"></div>`;   // the rep metronome sits above the log
const gym = initLiteGym($("gymBox"), { demo: DEMO, toast, onChange: entries => {
  A.gymLog.days = new Set(entries.map(e => e.date)); A.gymLog.sets = {}; entries.forEach(e => (A.gymLog.sets[e.date] = (A.gymLog.sets[e.date] || 0) + (e.sets || 1)));
  if (days.length || DEMO) { M = model(); if (cur === "today" || cur === "health") paint(); }
} });
const tempo = initTempo($("tempoBox"));
const brainBox = document.createElement("div"); pane("brain").append(brainBox);
const brain = initBrain(brainBox, { demo: DEMO });   // 成語, math, chess, sudoku, reader: synced as brain-log.json
const body = initLiteBody({ demo: DEMO, toast });   // body weight and body fat: logged on Health → Body, synced as body-log.json
const drinks = initLiteDrinks({ demo: DEMO, toast, bodyEntries: () => body.entries, onTrouble: t => { drinksErr = t; const e = $("drinkErr"); if (e) e.textContent = t; } });   // drinks and the blood-alcohol estimate: Health → Body, synced as alcohol-log.json

// Android Back: popover → sheet → note editor / folder → previous tab → leave the app (MainActivity asks this)
window.__back = () => {
  if (!pop.hidden) { pop.hidden = true; return true; }
  if (settings.back()) return true;
  if (tempo.back()) return true;
  if (drinks.back()) return true;
  if (cur === "plan" && plan.back()) return true;
  if (cur === "brain" && brain.back()) return true;
  if (trail.length) { show(trail.pop(), { push: false }); return true; }
  if (cur !== "today") { show("today", { push: false }); return true; }
  return false;
};
window.__open = k => { const [t, sub] = k.split(":"); settings.close(); show(t, { sub }); return true; };   // a tap on a part of the home widget (MainActivity)

// ---- start: paint from the cache at once, then sync in the background ----
{ const q = new URLSearchParams(location.search), saved = localStorage.getItem("lite.tab"); if (q.get("h")) hsub = q.get("h"); show(TABS.includes(q.get("tab")) ? q.get("tab") : TABS.includes(saved) ? saved : "today", { push: false }); }
try { await load(); } catch (e) { console.error(e); }
agenda.load().then(() => { if (cur === "today" || cur === "plan") paint(); faceState(); });
if (isNative && !DEMO) hcStatus().then(s => { hc = s; pill(); }, () => {});
pill();
if (!DEMO) fullSync();
brain.start();
{ const b = isNative && jget("bg"); if (b?.fails >= 3) syncwarn.broken("bg", "Widgets", null, `The widgets could not refresh in the background ${b.fails} times in a row${b.err ? ": " + b.err : ""}.`); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && !DEMO) fullSync(); });
