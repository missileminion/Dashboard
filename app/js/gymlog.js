// Gym log, display only: sets are logged on the phone and the watch, which write gym-log.json in the data repo. The web reads it
// (through GitHub, else the local file or the browser's copy) and never writes it.
// Entries are {id, date, day, exercise, weight (lb), reps, sets}. Every refresh fires "gymlog:change" so the Gym cards can update.
import { esc, HOSTED } from "./util.js";
import { gh, ghCheck, ghRead, ghMessage } from "./ghstore.js";

const API = "api/gymlog", KEY = "gymlog.mirror", GHPATH = "gym-log.json";
export const PROGRAM = {
  "Legs": [
    ["Hack squat / pendulum squat", "3 × 6–10"], ["Leg extension", "3 × 10–15"], ["Seated leg curl", "3 × 10–12"],
    ["Standing calf raise", "3 × 8–12"], ["Cable crunch", "4 × 10–15"],
    ["Leg press (feet high & wide)", "3 × 8–12"], ["Hip thrust machine", "3 × 8–12"], ["Seated leg curl / 45° back extension", "3 × 10–12"],
    ["Seated calf raise", "3 × 10–15"], ["Machine lateral raise", "5 × 12–15"], ["Hanging leg raise / weighted decline sit-up", "3 × 10–15"]],
  "Pull": [
    ["Lat pulldown", "3 × 8–12"], ["Chest-supported row machine", "3 × 8–10"], ["Single-arm cable pulldown", "2 × 10–12"],
    ["Reverse pec deck", "3 × 12–15"], ["Bayesian cable curl", "3 × 8–12"], ["Smith machine shrug", "3 × 10–15"], ["Cable reverse curl", "2 × 12–15"],
    ["Neutral-grip pulldown / weighted pull-up", "3 × 6–10"], ["Seated cable row", "3 × 8–12"], ["Cable rear-delt fly", "3 × 12–15"],
    ["Machine preacher curl", "3 × 8–12"], ["Cable shrug", "3 × 10–15"], ["Cable wrist curl", "2 × 12–20"]],
  "Push": [
    ["Incline Smith press (30°)", "3 × 6–10"], ["Machine chest press", "3 × 8–10"], ["Cable lateral raise", "5 × 10–15"],
    ["Pec deck", "2 × 12–15"], ["Overhead cable triceps extension", "3 × 10–12"],
    ["Machine shoulder press", "3 × 6–10"], ["Incline machine press", "3 × 8–12"],
    ["Low-to-high cable fly", "2 × 12–15"], ["Cable triceps pushdown", "3 × 10–12"]],
};
export const e1rm = (w, r) => (r <= 1 ? w : w * (1 + r / 30));   // Epley estimate of a one-rep max
const MAX_W = 600, ITEM = 64, pad = n => String(n).padStart(2, "0"), fmt = n => String(+n.toFixed(2)), KG = 0.45359237, WEEK = ["Pull", "Legs", "Push", null, "Pull", "Legs", "Push"];   // WEEK is indexed by Date.getDay() (Sun..Sat): Sun pull, Mon legs, Tue push, Wed rest, Thu pull, Fri legs, Sat push
const nowDate = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toLocal = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const prettyDate = s => toLocal(s).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
const shortDate = s => toLocal(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const cmpDesc = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

export function initGymLog(root, { demo = false } = {}) {
  let entries = [], deleted = new Set(), unit = "lb", filter = "All", status = "Loading…", statusBad = false;
  try { const u = localStorage.getItem("gymlog.unit"); if (u === "kg" || u === "lb") unit = u; } catch {}
  const toDisp = lb => (unit === "kg" ? lb * KG : lb), show = lb => fmt(toDisp(lb));

  root.innerHTML = `
  <div class="gl-grid">
    <div class="card gl-hist">
      <div style="display:flex;align-items:center;gap:var(--s3)"><div class="lbl" style="flex:1">History</div><div class="gl-seg" id="glUnit"><button data-u="lb" type="button">lb</button><button data-u="kg" type="button">kg</button></div><button class="btn" id="glExport" type="button">Export CSV</button></div>
      <div class="basis" style="margin-top:var(--s2)">Sets are logged on the phone and the watch. This page only shows them.</div>
      <div class="gl-chips" id="glChips"></div><div id="glLog"></div>
      <div class="basis" id="glStatus" style="margin-top:var(--s3)"></div>
      <details class="gl-sync" id="glSync"><summary>GitHub sync</summary><div class="gl-syncbody">
        <div class="basis" id="glSyncInfo"></div>
        <div id="glSyncForm"><input id="glRepo" type="text" placeholder="owner/repo, for example missileminion/dashboard-data" autocomplete="off" spellcheck="false"><input id="glTok" type="password" placeholder="Fine-grained token (kept only in this browser)" autocomplete="off">
          <div class="basis">Create a private repo (add a README), then a token limited to just that repo with Contents: Read and write. Sets logged on the phone then show here; this page only reads them.</div></div>
        <div style="display:flex;gap:var(--s2)"><button class="btn" id="glConnect" type="button">Connect</button><button class="btn" id="glDisconnect" type="button" hidden>Disconnect</button></div>
      </div></details>
    </div>
  </div>`;
  const $$ = id => root.querySelector("#" + id);

  /* ---------- reading: GitHub when connected, else the local file, always with a copy kept in this browser (never written back) ---------- */
  const ghPending = () => gh.on && !demo;
  const persistMirror = () => { try { localStorage.setItem(KEY, JSON.stringify({ entries, deleted: [...deleted] })); } catch {} };
  const nowTime = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const parseRemote = text => { const j = JSON.parse(text || "[]"); return Array.isArray(j) ? { entries: j, deleted: [] } : { entries: j.entries || [], deleted: j.deleted || [] }; };
  function mergeIn(rem) {   // sets are only ever added or deleted, so merging two copies is a union minus the deletions
    rem.deleted.forEach(id => deleted.add(id));
    const have = new Set(entries.map(e => e.id)); let added = 0;
    rem.entries.forEach(e => { if (!have.has(e.id) && !deleted.has(e.id)) { entries.push(e); added++; } });
    const before = entries.length; entries = entries.filter(e => !deleted.has(e.id));
    return added > 0 || entries.length !== before;
  }
  const refreshAll = () => { persistMirror(); render(); dispatchEvent(new CustomEvent("gymlog:change")); };
  async function pull(quiet) {   // bring in sets logged on the phone or watch
    if (!ghPending()) return;
    try {
      const rem = await ghRead(GHPATH); if (!rem) return;
      if (mergeIn(parseRemote(rem.text))) refreshAll();
      if (!quiet) setStatus("Synced with GitHub " + nowTime());
    } catch (e) { if (!quiet) setStatus(ghMessage(e), true); }
  }
  function setStatus(s, bad = false) { status = s; statusBad = bad; const el = $$("glStatus"); el.textContent = s; el.className = "basis" + (bad ? " worse" : ""); paintSync(); }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(true); });
  setInterval(() => { if (!document.hidden) pull(true); }, 90000);

  /* ---------- the GitHub panel (read access) ---------- */
  function paintSync() {
    const on = ghPending();
    $$("glSyncInfo").textContent = on ? `Connected to ${gh.repo}. Sets logged on your phone and watch appear here.` : "Not connected: connect GitHub to see the sets logged on your phone and watch.";
    $$("glSyncForm").hidden = on; $$("glConnect").hidden = on; $$("glDisconnect").hidden = !on;
    $$("glSync").querySelector("summary").textContent = on ? "GitHub · connected" : "GitHub";
  }
  $$("glConnect").onclick = async () => {
    const repo = $$("glRepo").value.trim(), tok = $$("glTok").value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || tok.length < 20) return setStatus("Enter the repo as owner/name and paste the token.", true);
    gh.set(repo, tok); setStatus("Checking…");
    try { const priv = await ghCheck(); if (!priv && !confirm("That repo is PUBLIC, so your sets would be visible to anyone. Connect anyway?")) { gh.clear(); return setStatus("Not connected."); } }
    catch (e) { gh.clear(); return setStatus(ghMessage(e), true); }
    $$("glTok").value = ""; await pull(false);
  };
  $$("glDisconnect").onclick = () => { if (confirm("Disconnect GitHub on this device?")) { gh.clear(); setStatus("Disconnected. Showing this browser's copy."); } };

  /* ---------- history ---------- */
  const dayName = k => k.split(" (")[0];
  const markUnit = () => [...$$("glUnit").children].forEach(x => x.classList.toggle("on", x.dataset.u === unit));
  $$("glUnit").onclick = e => { const b = e.target.closest("button"); if (!b || b.dataset.u === unit) return; unit = b.dataset.u; try { localStorage.setItem("gymlog.unit", unit); } catch {} markUnit(); render(); };
  markUnit();
  function render() {
    const chips = $$("glChips"); chips.innerHTML = "";
    ["All", ...Object.keys(PROGRAM)].forEach(n => { const c = document.createElement("button"); c.type = "button"; c.className = "gl-chip" + (n === filter ? " on" : ""); c.textContent = n === "All" ? "All" : dayName(n); c.onclick = () => { filter = n; render(); }; chips.appendChild(c); });
    const list = entries.filter(e => filter === "All" || e.day === filter).sort(cmpDesc), box = $$("glLog"); box.innerHTML = "";
    if (!list.length) { box.innerHTML = '<div class="basis" style="padding:var(--s5) 0">Nothing logged yet. Sets logged on the phone or watch show up here.</div>'; return; }
    const prev = {}, delta = {};
    [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).forEach(e => { if (prev[e.exercise] !== undefined) delta[e.id] = Math.round(toDisp(e.weight - prev[e.exercise]) * 100) / 100; prev[e.exercise] = e.weight; });
    let curDate = "", shown = 0;
    for (const e of list) {
      if (++shown > 120) break;
      if (e.date !== curDate) { curDate = e.date; box.insertAdjacentHTML("beforeend", `<div class="gl-datehead">${esc(prettyDate(e.date))}</div>`); }
      const dl = delta[e.id], dh = dl > 0 ? `<span class="gl-up">+${fmt(dl)}</span>` : dl < 0 ? `<span class="gl-down">−${fmt(Math.abs(dl))}</span>` : "";
      const row = document.createElement("div"); row.className = "gl-entry";
      row.innerHTML = `<div class="gl-main"><div class="gl-ex">${esc(e.exercise)}</div><div class="basis">${esc(dayName(e.day || ""))}</div></div><div class="gl-w"><b class="num">${show(e.weight)}<span>${unit}</span></b><small class="num">${dh}${e.sets} × ${e.reps}</small></div>`;
      box.appendChild(row);
    }
  }
  $$("glExport").onclick = () => {
    if (!entries.length) return alert("Nothing to export yet.");
    const q = s => `"${String(s).replace(/"/g, '""')}"`, rows = [["Date", "Workout", "Exercise", "Weight (lb)", "Sets", "Reps"].join(",")].concat([...entries].sort(cmpDesc).map(e => [e.date, q(e.day), q(e.exercise), e.weight, e.sets, e.reps].join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = "gym-log.csv"; a.click();
  };

  /* ---------- init ---------- */
  render();
  (async () => {
    let mirror = null, fromFile = null;
    try { mirror = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
    if (mirror && !Array.isArray(mirror)) { (mirror.deleted || []).forEach(id => deleted.add(id)); mirror = mirror.entries || []; }
    if (!HOSTED) try { const r = await fetch(API); if (r.ok) { fromFile = JSON.parse(await r.text() || "[]"); setStatus("Loaded"); } else if (r.status !== 404) throw new Error(r.status); }
    catch { setStatus("Server unreachable: using the copy kept in this browser.", true); }
    entries = Array.isArray(fromFile) ? fromFile : Array.isArray(mirror) ? mirror : [];
    if (Array.isArray(mirror) && Array.isArray(fromFile)) mergeIn({ entries: mirror, deleted: [] });
    entries = entries.filter(e => !deleted.has(e.id));
    if (demo && !entries.length) entries = demoEntries();
    refreshAll(); paintSync();
    if (ghPending()) await pull(false);
    else if (HOSTED && !demo) setStatus("Connect GitHub below to see the sets from your phone and watch.");
  })();
  // read only: the command line can look at sets but never change them
  return { get entries() { return entries; } };
}

// demo only: eight weeks of a push / pull / legs split with slowly rising weights
function demoEntries() {
  const out = []; let id = 1, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const base = {}; Object.values(PROGRAM).flat().forEach(([n], i) => (base[n] = 40 + (i * 13) % 90));
  const days = Object.keys(PROGRAM), today = new Date();
  for (let i = 56; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i); const dow = d.getDay(); if (dow === 0 || dow === 3) continue;
    const day = days[(56 - i) % 3], date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    PROGRAM[day].slice(0, 5).forEach(([n]) => out.push({ id: id++, date, day, exercise: n, weight: Math.round((base[n] + (56 - i) * .22 + rnd() * 5) / 2.5) * 2.5, reps: 6 + Math.floor(rnd() * 6), sets: 3 }));
  }
  return out;
}
