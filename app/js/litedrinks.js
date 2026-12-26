// Drinks on the phone (Health → Body): one tap logs a standard drink, now or some hours ago, on an empty stomach or after food.
// The estimate, its curve and the synced log are in alcohollog.js. "+ Custom" opens a sheet with two wheels; a named drink stays as a button.
import { haptic } from "./haptic.js";
import { drinkStore, session, reading, bodyWater, std, TYPES, FOOD, MIN } from "./alcohollog.js";
import { summary } from "./bodylog.js";
import { loadProfile } from "./macros.js";
import { dm } from "./dotfont.js";
import { esc, n3 } from "./util.js";

const AGO = [[0, "Now"], [30, "−30m"], [60, "−1h"], [120, "−2h"], [180, "−3h"], [240, "−4h"]];
const FOOD_MS = 180 * MIN;   // a snack or meal stops counting for new drinks after 3 hours
const TICK = 8, WHEEL = { ml: { min: 0, max: 1000, step: 5, low: 10, unit: "mL" }, abv: { min: 0, max: 60, step: .5, low: .5, unit: "% alcohol" } };
const hm = t => { const d = new Date(t), c = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); return t - Date.now() > 20 * 36e5 ? d.toLocaleDateString("en-US", { weekday: "short" }) + " " + c : c; };
const agoText = m => (m < 60 ? `${m} min ago` : `${m / 60} h ago`);

export function initLiteDrinks({ demo = false, toast = () => {}, bodyEntries = () => [], onTrouble = () => {} } = {}) {
  let root = null, ago = 0, armed = null, status = "", statusBad = false, f = null;
  const store = drinkStore({ demo, onChange: () => draw(), onStatus: (t, b = false) => { status = t; statusBad = b; const el = root?.querySelector("#dkSt"); if (el) { el.textContent = line(); el.classList.toggle("bad", b); } onTrouble(b ? t : ""); } });

  // the food choice lasts 3 hours, also when Android closes the app in between
  const food = () => { try { const j = JSON.parse(localStorage.getItem("alcohol.food") || "null"); if (j && FOOD[j.k] && Date.now() - j.t < FOOD_MS) return j.k; } catch {} return "empty"; };
  const setFood = k => { try { localStorage.setItem("alcohol.food", JSON.stringify({ k, t: Date.now() })); } catch {} };
  // body water from the weight and body-fat trends; without a logged weight, the saved profile
  function person() { const s = summary(bodyEntries()), p = loadProfile(); return { kg: s.weightKg?.trend ?? p.kg, fat: s.bodyFat?.trend ?? null, sex: p.sex, assumed: !s.weightKg }; }
  const line = () => [person().assumed ? `No weight logged, using ${Math.round(person().kg)} kg` : "", status].filter(Boolean).join(" · ");
  const buttons = () => [...TYPES, ...store.presets];

  function chart(s, now) {
    const W = 320, H = 92, B = 74, c = s.curve, t0 = c[0].t, t1 = c.at(-1).t, top = Math.max(.03, ...c.map(p => p.b)), step = Math.max(1, Math.round(c.length / 90));
    const x = t => 4 + (t - t0) / (t1 - t0) * (W - 8), y = b => 6 + (1 - b / top) * (B - 6);
    const path = a => a.filter((p, i) => i % step === 0 || i === a.length - 1).map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.b).toFixed(1)}`).join("");
    const past = c.filter(p => p.t <= now), next = c.filter(p => p.t >= now), at = past.at(-1) || c[0], nx = x(at.t);
    return `<svg class="dk-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated blood alcohol from the first drink back to zero"><line class="base" x1="4" x2="${W - 4}" y1="${B + 2}" y2="${B + 2}"/>
      <path class="next" d="${path(next)}"/><path class="past" d="${path(past)}"/><circle class="at" cx="${nx.toFixed(1)}" cy="${y(at.b).toFixed(1)}" r="4"/>
      ${nx > 50 ? `<text x="4" y="${H - 2}">${hm(t0)}</text>` : ""}${nx < W - 60 ? `<text x="${Math.max(12, nx).toFixed(1)}" y="${H - 2}" text-anchor="middle">now</text>` : ""}<text x="${W - 4}" y="${H - 2}" text-anchor="end">${hm(t1)}</text></svg>`;
  }

  function draw() {
    if (!root) return;
    const now = Date.now(), s = session(store.entries, bodyWater(person()), now), r = reading(s, now), fd = food();
    const mine = s && (r || now - s.drinks.at(-1).t < 12 * 36e5) ? [...s.drinks].sort((a, b) => b.t - a.t || b.id - a.id) : [], newest = Math.max(...mine.map(d => d.id));
    root.innerHTML = `
    <div class="card">
      <div class="seg sm" aria-label="When">${AGO.map(([m, l]) => `<button type="button" data-ago="${m}" class="${m === ago ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="seg sm" aria-label="Food" style="margin-top:8px">${Object.entries(FOOD).map(([k, v]) => `<button type="button" data-food="${k}" class="${k === fd ? "on" : ""}">${v.label}</button>`).join("")}</div>
      <div class="dk-add">${buttons().map((d, i) => `<button type="button" data-drink="${i}">${esc(d.name)}<small>${d.ml} mL · ${d.abv}%</small></button>`).join("")}<button type="button" data-custom>+ Custom<small>size and strength</small></button></div>
      ${r ? `<div class="bl-head" style="margin-top:18px"><div class="bl-big">${dm(r.bac.toFixed(3))}<small>% BAC ${r.rising ? "by " + hm(r.at) : "now"}, estimate</small></div><div class="dk-zero">about zero by<b>${hm(r.zero)}</b></div></div>${chart(s, now)}`
        : `<div class="bl-last" style="margin:14px 0 0">${mine.length ? "Estimate back to zero" : "No drinks"}</div>`}
    </div>
    ${mine.length ? `<div class="list sets">${mine.map(d => `<div class="row"><span class="ex">${esc(d.k)}${d.food && d.food !== "empty" ? ` <span class="dk-f">${esc(d.food)}</span>` : ""}</span>${d.id === newest ? `<button type="button" class="dk-e" data-earlier="${d.id}">30 min earlier</button>` : ""}<span class="num">${hm(d.t)}</span><button type="button" class="x ${armed === d.id ? "arm" : ""}" data-x="${d.id}" aria-label="${armed === d.id ? "Tap again to delete" : "Delete"}">✕</button></div>`).join("")}</div>` : ""}
    <div class="sub ${statusBad ? "bad" : ""}" id="dkSt" style="text-align:center;margin:0 0 12px">${esc(line())}</div>`;
  }

  function log(d, name) {
    const m = ago; ago = 0; store.add({ t: Date.now() - m * MIN, k: name, ml: d.ml, abv: d.abv, food: food() });   // back to "Now", so the next drink is not backdated by accident
    haptic("confirm"); toast(`${name} logged${m ? ", " + agoText(m) : ""}`);
  }
  function wire(el) {
    el.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.ago) { ago = +d.ago; draw(); }
      else if (d.food) { setFood(d.food); draw(); }
      else if (d.drink) { const p = buttons()[+d.drink]; log(p, p.name); }
      else if (d.custom != null) openSheet();
      else if (d.earlier) { store.move(+d.earlier, -30 * MIN); haptic("select"); }
      else if (d.x) { const id = +d.x; if (armed === id) { armed = null; store.remove(id); haptic("confirm"); } else { armed = id; haptic("reject"); draw(); setTimeout(() => { if (armed === id) { armed = null; draw(); } }, 3000); } }
    });
  }

  // ---- the custom drink sheet ----
  const sheet = document.createElement("div"); sheet.className = "sheet"; sheet.hidden = true;
  sheet.innerHTML = `<div class="sheet-bg" data-close></div><div class="sheet-card dk-sheet" role="dialog" aria-modal="true" aria-label="Custom drink"><div class="sheet-grip" data-close></div><h2>Custom drink</h2>
    <input class="dk-in" maxlength="16" autocomplete="off" placeholder="Name it to keep it as a button" aria-label="Name">
    ${Object.entries(WHEEL).map(([k, w]) => { let t = ""; for (let i = 0; i <= (w.max - w.min) / w.step; i += 10) t += `<span style="left:${i * TICK}px">${w.min + i * w.step}</span>`;
      return `<div class="wt solo"><div class="big" data-v="${k}"></div></div><div class="rwrap" aria-hidden="true"><div class="ruler" data-r="${k}"><i class="sp"></i><div class="rtrack" style="width:${(w.max - w.min) / w.step * TICK}px;--px:${TICK}px">${t}</div><i class="sp"></i></div></div>`; }).join("")}
    <button class="log" type="button"></button><div class="dk-kept"></div></div>`;
  document.body.appendChild(sheet);
  const $s = q => sheet.querySelector(q), wheels = {};
  const paint = k => { $s(`[data-v="${k}"]`).innerHTML = dm(k === "ml" ? String(f.ml) : f.abv.toFixed(1)) + `<small>${WHEEL[k].unit}</small>`; $s(".log").textContent = `Log ${n3(std(f))} std${ago ? ", " + agoText(ago) : ""}`; };
  const kept = () => { $s(".dk-kept").innerHTML = store.presets.length ? `<div class="list sets" style="margin:14px 0 0">${store.presets.map(p => `<div class="row"><span class="ex">${esc(p.name)}</span><span class="num">${p.ml} mL · ${p.abv}%</span><button type="button" class="x" data-rm="${p.id}" aria-label="Remove the ${esc(p.name)} button">✕</button></div>`).join("")}</div>` : ""; };
  for (const [k, w] of Object.entries(WHEEL)) {   // drag sideways; it settles on the nearest mark
    const r = $s(`[data-r="${k}"]`); let setting = false, settle = 0, free = 0;
    const to = smooth => { setting = true; r.scrollTo({ left: (f[k] - w.min) / w.step * TICK, behavior: smooth ? "smooth" : "auto" }); clearTimeout(free); free = setTimeout(() => (setting = false), smooth ? 350 : 60); };
    wheels[k] = to;
    r.addEventListener("scroll", () => {
      if (setting || !f) return; const i = Math.round(r.scrollLeft / TICK), v = Math.max(w.low, Math.min(w.max, w.min + i * w.step));
      if (v !== f[k]) { f[k] = v; paint(k); haptic(v === w.low || v === w.max ? "limit" : i % 10 ? "minor" : "major"); }
      clearTimeout(settle); settle = setTimeout(() => to(true), 140);
    }, { passive: true });
  }
  function openSheet() { f = { ml: 250, abv: 7 }; $s(".dk-in").value = ""; kept(); sheet.hidden = false; document.body.style.overflow = "hidden"; for (const k in WHEEL) { paint(k); wheels[k](false); } }
  const closeSheet = () => { if (sheet.hidden) return false; sheet.hidden = true; document.body.style.overflow = ""; document.activeElement?.blur?.(); return true; };
  sheet.addEventListener("click", e => {
    if (e.target.closest("[data-close]")) return closeSheet();
    const rm = e.target.closest("[data-rm]"); if (rm) { store.unkeep(+rm.dataset.rm); return kept(); }
    if (e.target.closest(".log")) { const name = $s(".dk-in").value.trim(), d = { ml: f.ml, abv: f.abv }; closeSheet(); if (name) store.keep({ name, ...d }); log(d, name || "Custom"); }
  });

  store.pull();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { draw(); store.pull(); } });
  setInterval(() => { if (!document.hidden && root?.isConnected && root.offsetParent && armed == null) draw(); }, MIN);   // the estimate moves with the clock
  return { mount(el) { if (el !== root) { root = el; wire(el); } draw(); }, back: closeSheet };
}
