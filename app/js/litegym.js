// Lite gym log: a thumb-sized set logger for the phone layout. Same data as gymlog.js: entries {id, date, day, exercise, weight (lb, always), reps, sets},
// the same browser copy (gymlog.mirror) and the same GitHub file (gym-log.json, {version, entries, deleted}). Two copies merge as a union minus deletions,
// so the full dashboard and this page can both be used. Demo mode keeps everything in memory and never writes.
import { haptic, detent } from "./haptic.js";
import { runlog } from "./runlog.js";
import { PROGRAM } from "./gymlog.js";
import { loadProfile } from "./macros.js";
import { gh, ghRead, ghWrite, ghMessage } from "./ghstore.js";
import { syncwarn } from "./syncwarn.js";
import { esc, ymd, addDays } from "./util.js";
import { dm } from "./dotfont.js";
import { initBody3d } from "./body3d.js";
import { MUSCLE, MUSCLES } from "./muscles.js";

const KEY = "gymlog.mirror", GHPATH = "gym-log.json", KG = 0.45359237, WEEK = ["Pull", "Legs", "Push", null, "Pull", "Legs", "Push"];   // Sun..Sat; Wed is rest
const fmt = n => String(+n.toFixed(2));
const short = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function initLiteGym(root, { runView = null, demo = false, toast = () => {}, onChange = () => {} } = {}) {
  let entries = [], deleted = new Set(), sha = null, unit = "lb", step = 1, day = "Pull", ex = null, weight = 45, reps = 8, sets = 3, armed = null, status = "", statusBad = false, timer = 0, saving = false, again = false;
  try { const u = localStorage.getItem("gymlog.unit"); if (u === "kg" || u === "lb") unit = u; const d = localStorage.getItem("gymlog.day"); if (PROGRAM[d]) day = d; step = +localStorage.getItem("lite.step") || 1; } catch {}
  // open on the workout your schedule has for today; on the run/rest day (Wednesday) on the next one (Thursday's pull)
  const scheduled = () => { const g = new Date().getDay(); for (let k = 0; k < 7; k++) { const w = WEEK[(g + k) % 7]; if (w && PROGRAM[w]) return w; } return day; };
  day = scheduled(); let shownOn = ymd(new Date());
  const today = () => ymd(new Date());
  const toDisp = lb => (unit === "kg" ? lb * KG : lb), toLb = v => (unit === "kg" ? Math.round(v / KG * 100) / 100 : v);
  const lastOf = name => entries.filter(e => e.exercise === name).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0];

  // ---- storage and sync ----
  const persist = () => { if (demo) return; try { localStorage.setItem(KEY, JSON.stringify({ entries, deleted: [...deleted] })); } catch {} };
  const parse = t => { const j = JSON.parse(t || "[]"); return Array.isArray(j) ? { entries: j, deleted: [] } : { entries: j.entries || [], deleted: j.deleted || [] }; };
  function merge(rem) {
    rem.deleted.forEach(id => deleted.add(id)); const have = new Set(entries.map(e => e.id)); let n = 0;
    rem.entries.forEach(e => { if (!have.has(e.id) && !deleted.has(e.id)) { entries.push(e); n++; } });
    const before = entries.length; entries = entries.filter(e => !deleted.has(e.id)); return n > 0 || entries.length !== before;
  }
  const behind = rem => entries.some(e => !rem.entries.some(r => r.id === e.id)) || [...deleted].some(id => !rem.deleted.includes(id));
  const setStatus = (t, b = false) => { status = t; statusBad = b; const el = root.querySelector("#gSt"); if (el) { el.textContent = t; el.classList.toggle("bad", b); } };
  async function push() {
    if (demo || !gh.on) return setStatus(demo ? "Demo: nothing is saved" : "Saved on this phone");
    if (saving) { again = true; return; } saving = true;
    try {
      for (let i = 0; i < 2; i++) {
        try { sha = await ghWrite(GHPATH, JSON.stringify({ version: 1, entries, deleted: [...deleted] }, null, 1), sha, "Update gym log"); setStatus("Synced"); break; }
        catch (e) { if ((e.status !== 409 && e.status !== 422) || i) throw e; const r = await ghRead(GHPATH); sha = r?.sha ?? null; if (r && merge(parse(r.text))) { persist(); changed(false); } }
      }
    } catch (e) { setStatus(ghMessage(e), true); if (e.status !== 401 && e.status !== 403) syncwarn.broken("gh", "The gym log", "gym", "The gym log is not syncing: " + ghMessage(e)); }
    saving = false; if (again) { again = false; push(); }
  }
  async function pull() {
    if (demo || !gh.on) return push();
    try { const r = await ghRead(GHPATH); sha = r?.sha ?? null; const rem = r ? parse(r.text) : { entries: [], deleted: [] }; if (merge(rem)) { persist(); changed(false); } if (behind(rem)) push(); else setStatus("Synced"); }
    catch (e) { setStatus(ghMessage(e), true); }
  }
  function changed(save = true) { if (save) { persist(); clearTimeout(timer); timer = setTimeout(push, 700); } onChange(entries); draw(); wearState(); }

  // ---- Galaxy Watch link (Android app only; see android/native/WearSync.kt) ----
  // Sets logged on the watch wait in a native inbox until this page takes them; the watch gets the program, unit, step,
  // the latest set of every exercise and today's sets after every change here.
  const W = !demo && window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null;
  const wcall = (m, o = {}) => (W.Plugins?.HealthConnect?.[m] ? W.Plugins.HealthConnect[m](o) : W.nativePromise("HealthConnect", m, o));
  let wearT = 0;
  function wearState() {
    if (!W) return; clearTimeout(wearT);
    wearT = setTimeout(() => {
      const latest = {}; for (const e of entries) { const l = latest[e.exercise]; if (!l || e.date > l.date || (e.date === l.date && e.id > l.id)) latest[e.exercise] = e; }
      const out = new Map(Object.values(latest).map(e => [e.id, e])); entries.filter(e => e.date === today()).forEach(e => out.set(e.id, e));
      let paceTarget = 0; try { paceTarget = +localStorage.getItem("run.paceTarget") || 0; } catch {}   // seconds per km, 0 = off (set in Fitness → Run)
      wcall("wearState", { json: JSON.stringify({ v: 1, unit, step, week: WEEK, program: PROGRAM, entries: [...out.values()], paceTarget, hrMax: 220 - (loadProfile().age || 22) }) }).catch(() => {});
    }, 400);
  }
  async function wearDrain() {
    if (!W) return; let ops = [];
    try { ops = (await wcall("wearDrain")).ops || []; } catch { return; }
    let n = 0;
    for (const o of ops) {
      if (o.op === "add" && o.entry && !deleted.has(o.entry.id) && !entries.some(e => e.id === o.entry.id)) { entries.push(o.entry); n++; }
      else if (o.op === "del" && !deleted.has(o.id)) { deleted.add(o.id); entries = entries.filter(e => e.id !== o.id); n++; }   // kept even if its "add" has not arrived yet, so a set undone on the watch cannot come back
      else if (o.op === "run" && o.run) { if (runlog.add([o.run])) { toast(`Run from your watch: ${(o.run.distanceM / 1000).toFixed(2)} km`); dispatchEvent(new Event("runs:changed")); } }
    }
    if (n) { toast(`${n} ${n === 1 ? "change" : "changes"} from your watch`); changed(); }
  }
  if (W) { try { (W.Plugins?.HealthConnect?.addListener?.("wear", wearDrain)); } catch {} }
  addEventListener("wear:push", () => wearState());   // Connections → Galaxy Watch → Send to watch

  // ---- view ----
  // The body on top picks the muscle, a button picks the exercise, then its weight and reps open; logging closes them again.
  // The body is made once and never redrawn with the rest, so a sync cannot interrupt it. Without WebGL the day's whole list shows instead.
  let mus = "", open = false, body = null;
  const runDay = () => !!runView && WEEK[new Date().getDay()] === null;   // Wednesday opens on Run, like the watch
  let runOn = runDay();
  const paintRun = () => { if (runOn) runView($g("gRun")); };
  root.innerHTML = `<div id="gTop"></div><div class="b3" id="gBody"></div><div id="gRest"></div><div id="tempoBox"></div><div id="gHist"></div><div id="gRun"></div>`;   // the rep metronome sits between the log and the lists
  const $g = id => root.querySelector("#" + id), cap = s => s[0].toUpperCase() + s.slice(1);
  function load(name) { ex = name; const l = lastOf(ex); if (l) { weight = l.weight; reps = l.reps || reps; sets = l.sets || sets; } }
  function pickEx() { open = false; load(PROGRAM[day][0][0]); mus = MUSCLE[ex]; body?.day(day, PROGRAM[day].map(x => MUSCLE[x[0]]), mus); }
  function choices() { if (body && !body.ok) return PROGRAM[day]; const f = l => l.filter(x => MUSCLE[x[0]] === mus), l = f(PROGRAM[day]); return l.length ? l : f(Object.values(PROGRAM).flat()); }   // a muscle that is not on today's list: its exercises from the other days
  const toTop = log => scrollTo({ top: log ? $g("gBody").getBoundingClientRect().top + scrollY - (document.querySelector("header")?.offsetHeight || 0) : 0, behavior: "smooth" });   // while logging, the day buttons scroll away so that the Log button is on the screen
  const setText = l => (l ? `${fmt(toDisp(l.weight))} × ${l.reps}` : "");
  function draw() {
    const target = (Object.values(PROGRAM).flat().find(x => x[0] === ex) || [])[1] || "", l = lastOf(ex), todays = entries.filter(e => e.date === today()).sort((a, b) => b.id - a.id);
    $g("gTop").innerHTML = `<div class="seg" id="gDay">${Object.keys(PROGRAM).map(k => `<button type="button" data-d="${k}" class="${k === day && !runOn ? "on" : ""}">${k}</button>`).join("")}${runView ? `<button type="button" data-run="1" class="${runOn ? "on" : ""}">Run</button>` : ""}</div>`;
    root.classList.toggle("run", runOn);
    $g("gBody").classList.toggle("small", open);
    $g("gRest").innerHTML = `${open || (body && !body.ok) ? "" : `<div class="gb-nm">${esc(cap(mus))}</div>`}
    <div class="gb-opt">${open ? `<button type="button" class="on" data-back="1" aria-label="${esc(ex)}: choose another"><span>${esc(ex)}</span><i>✕</i></button>` : choices().map(([n]) => `<button type="button" data-ex="${esc(n)}"><span>${esc(n)}</span><small>${setText(lastOf(n))}</small></button>`).join("")}</div>
    ${open ? `
    <div class="glinfo"><span>${esc(target)}</span><span>${l ? `last ${fmt(toDisp(l.weight))} × ${l.reps} · ${short(l.date)}` : "first time"}</span></div>
    <div class="wt solo"><div class="big" id="gW">${dm(fmt(toDisp(weight)))}<small>${unit}</small></div></div>
    <div class="rwrap" aria-hidden="true"><div class="ruler" id="gR"><i class="sp"></i><div class="rtrack" id="gRT">${ticks()}</div><i class="sp"></i></div></div>
    <div class="opts"><div class="seg sm" id="gStep">${[.25, 1, 5].map(s => `<button type="button" data-s="${s}" class="${s === step ? "on" : ""}">${s === .25 ? ".25" : s}</button>`).join("")}</div>
      <div class="seg sm" id="gUnit">${["lb", "kg"].map(u => `<button type="button" data-u="${u}" class="${u === unit ? "on" : ""}">${u}</button>`).join("")}</div></div>
    <div class="steps">${[["reps", "Reps", reps], ["sets", "Sets", sets]].map(([k, lb, v]) => `<div class="step"><div class="lb">${lb}</div><div class="ctl"><button type="button" data-k="${k}" data-d="-1" aria-label="Fewer ${k}">−</button><span class="n">${v}</span><button type="button" data-k="${k}" data-d="1" aria-label="More ${k}">+</button></div></div>`).join("")}</div>
    <button class="log" type="button" id="gLog">Log set</button>` : ""}
    <div class="sub ${statusBad ? "bad" : ""}" id="gSt" style="text-align:center;margin-top:10px">${esc(status)}</div>
    ${!demo && !gh.on ? `<button class="row card tap" type="button" data-connect="github" style="margin-top:12px"><span class="k"><b>Sync the gym log with the web</b></span><span class="chev">›</span></button>` : ""}`;
    $g("gHist").innerHTML = `
    <div class="kick sec">Today ${todays.length ? `· ${todays.reduce((s, e) => s + (e.sets || 1), 0)} sets` : ""}</div>
    <div class="list sets">${todays.length ? todays.map(e => `<div class="row"><span class="ex">${esc(e.exercise)}</span><span class="num">${fmt(toDisp(e.weight))}<span class="u">${unit}</span> × ${e.reps} × ${e.sets || 1}</span><button type="button" class="x ${armed === e.id ? "arm" : ""}" data-x="${e.id}" aria-label="${armed === e.id ? "Tap again to delete" : "Delete"}">✕</button></div>`).join("") : `<div class="row"><span class="k">Nothing logged today.</span></div>`}</div>
    ${history()}`;
    rulerInit();
  }
  // ---- the weight ruler: drag sideways to pick a weight; it settles on the chosen step ----
  const MAX = () => (unit === "kg" ? 270 : 600), PX = () => (unit === "kg" ? 22 : 10), LBL = () => (unit === "kg" ? 5 : 10);
  function ticks() { let h = ""; for (let v = 0; v <= MAX(); v += LBL()) h += `<span style="left:${v * PX()}px">${v}</span>`; return h; }
  let rulerSet = false, rulerT = 0, lastBuzz = null;
  function rulerTo(smooth = false) {   // move the ruler to the current weight without treating it as a drag
    const r = root.querySelector("#gR"); if (!r) return; rulerSet = true;
    r.scrollTo({ left: toDisp(weight) * PX(), behavior: smooth ? "smooth" : "auto" }); setTimeout(() => (rulerSet = false), smooth ? 350 : 60);
  }
  function rulerInit() {
    const r = root.querySelector("#gR"), t = root.querySelector("#gRT"); if (!r) return;
    t.style.width = MAX() * PX() + "px"; t.style.setProperty("--px", PX() + "px"); rulerTo();
    let seen = 0; new ResizeObserver(() => { const w = r.clientWidth; if (w && w !== seen) { seen = w; requestAnimationFrame(() => rulerTo()); } }).observe(r);   // the tab may be hidden when this runs: centre once it shows
    r.addEventListener("scroll", () => {
      if (rulerSet) return;
      const v = Math.max(0, Math.min(MAX(), Math.round(r.scrollLeft / PX() / step) * step));
      if (v !== lastBuzz) { lastBuzz = v; weight = toLb(v); paintW(); haptic(v === 0 || v === MAX() ? "limit" : detent(v)); }   // the ends of the scale bump   // a tick per marker: whole numbers major, quarters minor
      clearTimeout(rulerT); rulerT = setTimeout(() => rulerTo(true), 140);   // settle exactly on the step
    }, { passive: true });
  }
  const paintW = () => { const w = root.querySelector("#gW"); if (w) w.innerHTML = dm(fmt(toDisp(weight))) + `<small>${unit}</small>`; };
  function history() {   // the last few sessions, one line each
    const ds = [...new Set(entries.map(e => e.date))].filter(d => d < today()).sort().reverse().slice(0, 6); if (!ds.length) return "";
    return `<div class="kick sec">Recent</div><div class="list">${ds.map(d => { const es = entries.filter(e => e.date === d), n = es.reduce((s, e) => s + (e.sets || 1), 0); return `<div class="row"><div class="k">${short(d)} · ${esc(es[0].day || "")}</div><div class="v"><span class="num">${n}</span><span class="u">sets</span></div></div>`; }).join("")}</div>`;
  }

  // ---- input: one listener for the whole pane ----
  root.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t || t.closest("#tempoBox, #gBody")) return;   // the metronome and the body have their own
    if (t.dataset.ex) { load(t.dataset.ex); mus = MUSCLE[ex]; open = true; armed = null; haptic("major"); body.look(mus, body.side); draw(); toTop(true); }
    else if (t.dataset.back) { open = false; draw(); toTop(); }
    else if (t.dataset.run) { runOn = true; open = false; armed = null; draw(); paintRun(); }
    else if (t.dataset.d && !t.dataset.k) { runOn = false; day = t.dataset.d; try { localStorage.setItem("gymlog.day", day); } catch {} pickEx(); armed = null; draw(); }
    else if (t.dataset.s) { step = +t.dataset.s; try { localStorage.setItem("lite.step", step); } catch {} draw(); wearState(); }
    else if (t.dataset.u) { unit = t.dataset.u; try { localStorage.setItem("gymlog.unit", unit); } catch {} draw(); wearState(); }
    else if (t.dataset.k) { const d = +t.dataset.d; if (t.dataset.k === "reps") reps = Math.max(0, reps + d); else sets = Math.max(1, sets + d); t.parentNode.querySelector(".n").textContent = t.dataset.k === "reps" ? reps : sets; haptic("major"); }
    else if (t.id === "gLog") { entries.push({ id: Date.now() + Math.floor(Math.random() * 1000), date: today(), day, exercise: ex, weight, reps, sets }); armed = null; open = false; body.home(); haptic("confirm"); toast(`Logged ${ex.split(" (")[0]}`); changed(); toTop(); }
    else if (t.dataset.x) { const id = +t.dataset.x; if (armed === id) { entries = entries.filter(x => x.id !== id); deleted.add(id); armed = null; changed(); } else { armed = id; draw(); setTimeout(() => { if (armed === id) { armed = null; draw(); } }, 3000); } }
  });

  // ---- start ----
  if (demo) entries = demoEntries();
  else { try { const m = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(m)) entries = m; else if (m) { entries = m.entries || []; (m.deleted || []).forEach(id => deleted.add(id)); } } catch {} entries = entries.filter(e => !deleted.has(e.id)); }
  body = initBody3d($g("gBody"), { mine: MUSCLES, onTap: m => { if (m) { mus = m; haptic("major"); } if (m || open) { open = false; draw(); } }, onFail: () => draw() });
  pickEx(); onChange(entries); draw(); pull(); wearDrain(); wearState();
  document.addEventListener("visibilitychange", () => { if (document.hidden) return; wearDrain(); if (ymd(new Date()) !== shownOn) { shownOn = ymd(new Date()); day = scheduled(); runOn = runDay(); pickEx(); draw(); paintRun(); } pull(); });   // a new day: back to that day's workout
  return { get entries() { return entries; }, pull, shown: () => rulerTo(), paintRun, body };
}

// demo only: five weeks of the split, with weights creeping up
function demoEntries() {
  const out = [], t = ymd(new Date()); let id = 1;
  for (let i = 35; i >= 1; i--) { const d = addDays(t, -i), w = WEEK[new Date(d + "T12:00:00").getDay()]; if (!w || i % 9 === 4) continue;
    PROGRAM[w].slice(0, 5).forEach(([name], k) => out.push({ id: id++, date: d, day: w, exercise: name, weight: 60 + k * 15 + (35 - i) * .5, reps: 8 + (i % 3), sets: 3 })); }
  const w = WEEK[new Date().getDay()]; if (w) PROGRAM[w].slice(0, 2).forEach(([name], k) => out.push({ id: id++, date: t, day: w, exercise: name, weight: 80 + k * 20, reps: 8, sets: 3 }));
  return out;
}
