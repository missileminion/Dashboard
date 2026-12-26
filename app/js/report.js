// Status report: written by rules (no AI), but built to read like advice from someone who looked at your whole picture.
// It does not run down a checklist. It gathers the facts (sleep, recovery, yesterday's training, sleep debt, the gym split, the weather, the time of day),
// scores what matters most, explains each problem with its likely cause where the data points to one, then turns that into a plan for today.
// Paragraph 1 = what stands out and why (and what is going well). Paragraph 2 = what to do, tonight included.
// Phrasing rotates by date so it does not read the same every day.
import * as A from "./analytics.js";
import { clock } from "./util.js";
import { bad } from "./standards.js";

const names = { restingHr: "resting heart rate", hrv: "HRV", breathing: "breathing rate", skinTemp: "skin temperature" };
const mean = a => { a = a.filter(v => v != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
const sum = a => a.reduce((x, y) => x + y, 0);
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const lower = s => (/^[A-Z]{2,}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));   // leave acronyms like HRV alone
const hrs = h => { const m = Math.round(h * 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 >= 10 ? ` ${m % 60} min` : ""}` : `${m} min`; };
const SPLIT = ["Legs", "Pull", "Push"];

export function buildReport(c) {
  const { byDate, days, today, addDays, signs, rd, lb, sq, lastNight, sf, sfPrev = null, bed, call, gymEntries = [], runs = [], wx = null, now = new Date() } = c;
  if (!days.length) return { paras: ["No health data here yet. It comes from the phone app through GitHub, and this report then writes itself from your sleep, recovery, training and gym data."] };
  const LN = !lastNight || lastNight.date === today ? "Last night" : new Date(addDays(lastNight.date, -1) + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }) + " night";   // named by its evening until today's night has arrived
  const st = lastNight ? A.nightStats(lastNight) : null, T = byDate[today] || {}, Y = byDate[addDays(today, -1)] || {};
  if (!st || !sq) return { paras: ["There is no sleep with stage detail for last night yet. Open the dashboard app on your phone once the band has synced, and this report will fill in."] };
  const seed = Math.floor(new Date(today + "T12:00:00").getTime() / 864e5), pick = (arr, salt = 0) => arr[(seed + salt) % arr.length];
  const hourNow = now.getHours() + now.getMinutes() / 60;

  /* ---------- the facts ---------- */
  const need = A.TARGET.needMin, ideal = A.TARGET.idealMin, wakeT = A.TARGET.wakeMin, tst = st.tst, deficit = need - tst;
  const idealBed = (((wakeT - ideal) % 1440) + 1440) % 1440, lateBy = ((st.onsetMin - idealBed + 720) % 1440 + 1440) % 1440 - 720;   // minutes later than the ideal bedtime
  const wakeOff = st.wakeMin - wakeT, q = sq.score;
  const deep = lastNight.deepMin != null ? lastNight.deepMin / tst : null, rem = lastNight.remMin != null ? lastNight.remMin / tst : null;
  const reg = A.regularity(days.slice(0, days.indexOf(lastNight) + 1));
  const iso = w => new Date(w.start + w.offset * 1000).toISOString().slice(0, 10);
  const allWork = days.flatMap(d => (d.workouts || []).map(w => ({ ...w, date: iso(w) })));
  const trained = d => [...allWork.filter(w => A.isGym(w) && w.date === d), ...runs.filter(r => r.date === d)];   // band gym sessions, and runs from the band and the watch
  const yWork = trained(addDays(today, -1)), yMin = sum(yWork.map(w => (w.seconds || 0) / 60));
  const hardYesterday = yMin >= 60 || (lb && lb.ratio > 1.25) || (Y.azm || 0) >= 45;
  const hrvB = A.ewState(d => byDate[d]?.hrv, addDays(today, -1), addDays), rhrB = A.ewState(d => byDate[d]?.restingHr, addDays(today, -1), addDays);
  const dH = T.hrv != null && hrvB ? 100 * (T.hrv - hrvB.mean) / hrvB.mean : null, dR = T.restingHr != null && rhrB ? T.restingHr - rhrB.mean : null;
  const up = signs.parts.filter(p => p.z != null && p.z >= 1.0), drift = signs.parts.filter(p => p.z != null && p.z >= 0.6 && p.z < 1.0);
  const win = (k, end) => mean([...Array(7)].map((_, i) => byDate[addDays(end, -i)]?.[k] ?? null));
  const wkChange = k => { const a = win(k, today), b = win(k, addDays(today, -7)); return a == null || !b ? null : 100 * (a / b - 1); };
  const g7 = A.gymDaysInWindow(byDate, today, 7, addDays);
  // the gym split: what the log says you did last, so today's session is named
  const logDays = {}; gymEntries.forEach(e => { (logDays[e.date] ||= {})[e.day] = (logDays[e.date][e.day] || 0) + 1; });
  const lastLogDate = Object.keys(logDays).filter(d => d <= today).sort().at(-1), lastSplit = lastLogDate ? Object.entries(logDays[lastLogDate]).sort((a, b) => b[1] - a[1])[0][0] : null;
  const planned = A.plannedFor(today), plannedRun = planned === "Run", nextSplit = SPLIT.includes(planned) ? planned : null;   // your fixed weekly plan, not a guess from the log
  const gymToday = A.gymLog.days.has(today), runToday = runs.some(r => r.date === today);
  const trainedToday = gymToday || runToday;
  const lastGymBand = allWork.filter(w => A.isGym(w)).map(w => w.date).sort().at(-1), lastGymDate = lastLogDate;
  const daysSinceGym = lastGymDate ? Math.round((new Date(today) - new Date(lastGymDate)) / 864e5) : null;
  const lastRunDate = runs.map(r => r.date).sort().at(-1), daysSinceRun = lastRunDate ? Math.round((new Date(today) - new Date(lastRunDate)) / 864e5) : null;
  const phase = hourNow < 11 ? "morning" : hourNow < 17 ? "day" : hourNow < 21 ? "evening" : "night";

  /* ---------- 1. where you stand: what moved, with the number, the comparison and the likely cause ---------- */
  // No routine advice and no restating of the plan. Each sentence carries a number from your own data and says what it is measured against.
  const issues = [], good = [];
  const add = (sev, text) => sev > 0.45 && issues.push({ sev, text });
  const mm = v => { const m = Math.round(v); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
  if (deficit > 20) {
    const cause = lateBy > 40 ? `, and you were only asleep by ${clock(st.onsetMin)}, ${hrs(lateBy / 60)} after your ${clock(idealBed)} target` : st.waso > 40 ? `, with ${Math.round(st.waso)} minutes awake in the night` : wakeOff < -40 ? ", and you woke well before your alarm window" : "";
    add(Math.min(3, deficit / 55), `${LN} was ${mm(tst)} of sleep, ${deficit >= 60 ? hrs(deficit / 60) : Math.round(deficit) + " minutes"} short of your ${mm(need)} need${cause}.`);
  }
  if (q < 65) add(1 + (65 - q) / 18, deficit > 20 ? `The quality was ${q < 50 ? "poor" : "mediocre"} too, ${Math.round(q)} out of 100, so those hours did less than they should have.` : `Sleep quality was only ${Math.round(q)} out of 100 even though the night was long enough.`);
  if (deep != null && deep < 0.1 && q >= 65) add(1.0, `Deep sleep was just ${Math.round(deep * 100)}% of the night, which is where most of the physical repair happens.`);
  if (rd.z != null && rd.z < -0.5) {
    const parts = [];
    if (dR != null && Math.abs(dR) >= 1 && T.restingHr != null) parts.push(`resting heart rate is ${T.restingHr.toFixed(1)} bpm against your usual ${rhrB.mean.toFixed(1)}`);
    if (dH != null && Math.abs(dH) >= 5 && T.hrv != null) parts.push(`HRV is ${Math.round(T.hrv)} ms against your usual ${Math.round(hrvB.mean)}`);
    const why = hardYesterday ? `That fits yesterday's ${Math.round(yMin)} minutes of training.` : trainedToday ? "Today's session came after these numbers, so it is not the cause." : deficit > 30 ? "That fits the short night." : "Nothing in your recent training or sleep accounts for it.";
    add(1.2 + Math.min(1.3, -rd.z - 0.5), `Recovery is below your usual${parts.length ? `: ${list(parts)}` : ""}. ${why}`);
  }
  if (signs.composite != null && signs.status !== "All clear =)") add(1.8 + (signs.status === "Strong" ? 1 : signs.status === "Mild" ? .5 : 0), `Body check reads ${signs.status.toLowerCase()}: ${list(up.map(p => names[p.key])) || "small shifts across several signals"} sit off what your training and sleep explain.`);
  else if (signs.strain) add(.7, "Heart rate and HRV are off while breathing and skin temperature are normal, which points to strain rather than illness.");
  else if (drift.length) add(.7, `${cap(list(drift.map(p => names[p.key])))} ${drift.length > 1 ? "are" : "is"} creeping up from your normal, not enough to flag yet.`);
  if (sf.nights >= 3 && sf.hours > 1.5) {
    const move = sfPrev && sfPrev.nights >= 3 && Math.abs(sfPrev.hours - sf.hours) >= 0.2 ? `, ${hrs(Math.abs(sfPrev.hours - sf.hours))} ${sf.hours < sfPrev.hours ? "lower" : "higher"} than yesterday` : "";
    add(Math.min(2.4, sf.hours / 1.6), `Sleep debt stands at ${hrs(sf.hours)}${move}.`);
  }
  const onTarget = lateBy <= 20 && lateBy >= -75;
  if (reg && reg.onsetSd > 60 && !onTarget) add(1.0, `Your bedtime has swung by about ${Math.round(reg.onsetSd)} minutes over the last two weeks, which costs sleep quality on its own.`);
  if (Math.abs(wakeOff) > 45 && wakeOff > 0 && lateBy <= 40) add(.9, `You woke ${Math.round(wakeOff)} minutes after your ${clock(wakeT)} target.`);
  const sleepTrend = wkChange("sleepMin"), hrvTrend = wkChange("hrv"), rhrTrend = wkChange("restingHr");
  const worse = [sleepTrend != null && sleepTrend <= -5 ? `sleep time ${Math.abs(Math.round(sleepTrend))}% lower` : null, hrvTrend != null && hrvTrend <= -5 ? `HRV ${Math.abs(Math.round(hrvTrend))}% lower` : null, rhrTrend != null && rhrTrend >= 5 ? `resting heart rate ${Math.round(rhrTrend)}% higher` : null].filter(Boolean);
  if (worse.length) add(.9 + (worse.length - 1) * .3, `Against the week before, ${list(worse)}.`);
  if (lb && lb.ratio > 1.5) add(1.5, "Your training load is well above what you are adapted to.");
  else if (lb && lb.ratio < 0.6) add(.8, "Your training load has dropped well below your usual.");
  if (bad("gymDays7", g7) && !(daysSinceGym === 0)) add(1.0 + (g7 <= 2 ? .4 : 0), `${g7 ? `Only ${g7} gym day${g7 === 1 ? "" : "s"}` : "No gym days"} in the last 7.`);
  issues.sort((a, b) => b.sev - a.sev);

  // one good thing, and only when it is news
  const debtDrop = sfPrev && sfPrev.nights >= 3 ? sfPrev.hours - sf.hours : 0;
  if (debtDrop >= 0.5 && !(sf.nights >= 3 && sf.hours > 1.5)) good.push(`Your sleep debt fell by ${hrs(debtDrop)} since yesterday.`);
  if (onTarget && deficit <= 20 && q >= 75 && !issues.some(i => /asleep by|bedtime/i.test(i.text))) good.push(`${LN} was a good one: ${mm(tst)}, asleep by ${clock(st.onsetMin)} against your ${clock(idealBed)} target, quality ${Math.round(q)}.`);
  if (rd.z != null && rd.z >= 0.8) good.push("Recovery is well above your usual.");
  const top = issues.slice(0, 3), p1 = top.map(i => i.text);
  // plain snapshots for what the issues did not already cover, so the report always says where last night and your recovery stand
  const said = re => top.some(i => re.test(i.text)) || good.some(g => re.test(g));
  if (!said(new RegExp(LN + "|Sleep quality was"))) p1.unshift(`${LN} you slept ${mm(tst)}${lateBy > 40 || lateBy < -75 ? `, asleep by ${clock(st.onsetMin)}` : ""}${st.waso > 20 ? `, with ${Math.round(st.waso)} minutes awake` : ""}, quality ${Math.round(q)} out of 100.`);
  if (!said(/Recovery is|Body check/) && T.restingHr != null && T.hrv != null && rhrB && hrvB) p1.push(`Resting heart rate is ${T.restingHr.toFixed(1)} bpm (usual ${rhrB.mean.toFixed(1)}) and HRV ${Math.round(T.hrv)} ms (usual ${Math.round(hrvB.mean)}).`);
  if (!top.length) p1.push("Nothing stands out beyond that.");
  if (good.length) p1.push(good[0]);
  const para1 = p1.join(" ");

  /* ---------- 2. today so far, and what to change next: only departures from your plan ---------- */
  const act = [], rainText = r => `${String(r.start).padStart(2, "0")}:00 to ${String(r.end).padStart(2, "0")}:00`;
  const hot = wx && wx.feelsMax >= 30, rainNow = wx?.rain?.find(r => r.end > hourNow && r.peak >= 50);
  const label = k => (k === "Run" ? "run" : k.toLowerCase() + " day");
  const sessionNow = label(planned), tomorrow = A.plannedFor(addDays(today, 1)), tomorrowIsRun = tomorrow === "Run";
  // what you already did today, with the numbers
  const done = trained(today), gymBand = done.some(A.isGym), setsToday = A.gymLog.sets[today] || 0;
  const doneText = done.map(w => /RUN/i.test(w.type || "") ? `a ${w.distanceM != null ? (w.distanceM / 1000).toFixed(2) + " km " : ""}run${w.seconds ? ` in ${Math.round(w.seconds / 60)} minutes` : ""}` : `${Math.round((w.seconds || 0) / 60)} minutes in the gym`);
  if (setsToday && !gymBand) doneText.unshift(`${setsToday} set${setsToday === 1 ? "" : "s"} in the gym`);   // logged, but the band has no session for it (or not yet)
  if (doneText.length) act.push(`Today you did ${list(doneText)}${T.azm ? `, ${Math.round(T.azm)} active zone minutes in all` : ""}. ${plannedRun || gymToday || gymBand ? "" : `That is not what the plan had (${sessionNow}).`}`);
  else if (phase !== "night" && !plannedRun) {   // no advice about running: only the gym days get a call
    if (call?.call === "Rest") act.push(`Your numbers say skip today's ${sessionNow} and keep movement easy; it can wait a day or two without costing you anything.`);
    else if (call?.call === "Steady") act.push(`Today is ${sessionNow}, but your numbers say hold back: ${planned === "Run" ? "keep the pace easy" : "stop a rep or two short of failure and skip any max attempts"}.`);
    else act.push(`Today is ${sessionNow}, and your numbers support going as planned.`);
  }
  // tomorrow, only once today is done or the evening has started, and only with something specific to say
  if (phase === "evening" || phase === "night" || doneText.length) {
    const recDown = rd.z != null && rd.z < -0.5, debtHigh = sf.hours > 3.5, lowRec = recDown || debtHigh;
    if (lowRec && !tomorrowIsRun) act.push(`Tomorrow is ${label(tomorrow)}: with ${list([recDown ? "recovery down" : null, debtHigh ? "the sleep debt still high" : null].filter(Boolean))}, treat the first working set as the test and add weight only if the bar moves well.`);
  }
  // the next three days, and only when the weather would change what you do (rain, heat, cold, wind, or a big swing from today)
  if (wx?.next?.length && wx.highToday != null) {
    const dn = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }), flags = [];
    for (const n of wx.next) {
      const w = [];
      if (n.rainMm >= 0.1) w.push(`rain (${n.rainMm < 1 ? "light" : Math.round(n.rainMm) + " mm"}, ${n.rainProb}% chance)`);   // any rain at all
      if (n.feelsMax != null && n.feelsMax >= 30) w.push(`heat, ${Math.round(n.feelsMax)}° feels-like`);
      if (n.feelsMin != null && n.feelsMin < 15) w.push(`cool, down to ${Math.round(n.feelsMin)}° feels-like`);
      if (n.wind != null && n.wind >= 40) w.push(`strong wind, ${Math.round(n.wind)} km/h`);
      const swing = n.high - wx.highToday; if (Math.abs(swing) >= 8) w.push(`${Math.abs(Math.round(swing))}° ${swing > 0 ? "warmer" : "colder"} than today`);
      if (w.length) flags.push(`${dn(n.date)}: ${list(w)}`);
    }
    if (flags.length) act.push(`Weather ahead: ${flags.join("; ")}.`);
  }
  const usual = (((wakeT - ideal) % 1440) + 1440) % 1440, early = ((usual - bed.minutes + 720) % 1440 + 1440) % 1440 - 720;   // minutes earlier than your usual bedtime
  if (early >= 15) act.push(`Aim to be asleep by ${clock(bed.minutes)}, ${Math.round(early)} minutes earlier than usual: that extra time is what pays the debt down.`);
  if (!byDate[today]) act.push("Nothing from the band is recorded for today yet; sync it for a fuller read.");
  const para2 = act.join(" ");
  return { paras: [para1, para2].filter(Boolean).map(p => p.replace(/\s+/g, " ")) };
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
