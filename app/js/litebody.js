// Body on the phone (Health → Body): log body weight and body-fat percentage on a sideways wheel like the gym's, and read them as
// trends (bodylog.js explains the trend system). Weight shows in the gym log's unit (lb or kg) and is stored in kg.
import { haptic, detent } from "./haptic.js";
import { bodyStore, summary, KG } from "./bodylog.js";
import { dm } from "./dotfont.js";
import { esc } from "./util.js";

const short = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
const TICK = 8;   // px for each 0.1 on the wheel

export function initLiteBody({ demo = false, toast = () => {} } = {}) {
  let root = null, metric = "bodyFat", armed = null, status = "", statusBad = false, val = null;
  try { const m = localStorage.getItem("body.metric"); if (m === "weightKg" || m === "bodyFat") metric = m; } catch {}
  const unit = () => { try { return localStorage.getItem("gymlog.unit") === "kg" ? "kg" : "lb"; } catch { return "lb"; } };
  const store = bodyStore({ demo, onChange: () => draw(), onStatus: (t, b = false) => { status = t; statusBad = b; const el = root?.querySelector("#bSt"); if (el) { el.textContent = t; el.classList.toggle("bad", b); } } });
  // display units: body fat in %, weight in lb or kg
  const toDisp = (k, v) => (k === "weightKg" && unit() === "lb" ? v / KG : v), fromDisp = (k, v) => (k === "weightKg" && unit() === "lb" ? v * KG : v);
  const U = k => (k === "bodyFat" ? "%" : unit());
  const RANGE = () => (metric === "bodyFat" ? [3, 45] : unit() === "lb" ? [60, 400] : [30, 180]);
  const r1 = v => Math.round(v * 10) / 10, f1 = v => r1(v).toFixed(1);
  // where the wheel starts: the last reading, else 16 % body fat / the profile's weight
  function startVal() {
    const s = summary(store.entries)[metric];
    if (s?.last) return r1(toDisp(metric, s.last.v));
    if (metric === "bodyFat") return 16;
    let kg = 70; try { kg = JSON.parse(localStorage.getItem("macro.profile") || "{}").kg || 70; } catch {}
    return r1(toDisp("weightKg", kg));
  }

  function rateText(k, s) {
    const r = s.rate;
    if (r.state === "building") return `<span class="bl-r">building</span>`;
    if (r.state === "steady") return `<span class="bl-r">steady</span>`;
    return `<span class="bl-r">${r.state === "up" ? "▲" : "▼"} ${Math.abs(toDisp(k, r.perWeek)).toFixed(k === "bodyFat" ? 2 : 1)}<i>${U(k)}/wk</i></span>`;
  }
  // the chart: each day's reading as a faint dot, the trend as a bright dotted line; the last 90 days
  function chart(k, s) {
    const W = 320, H = 96, P = 6, from = Date.now() - 90 * 864e5, pts = s.series.filter(p => Date.parse(p.date + "T12:00:00") >= from);
    if (pts.length < 2) return "";
    const vs = pts.flatMap(p => [p.v, p.trend]).map(v => toDisp(k, v)), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max((hi - lo) * .12, k === "bodyFat" ? .4 : .3);
    const t0 = Date.parse(pts[0].date + "T12:00:00"), t1 = Math.max(t0 + 864e5, Date.parse(pts.at(-1).date + "T12:00:00"));
    const x = p => P + (Date.parse(p.date + "T12:00:00") - t0) / (t1 - t0) * (W - 2 * P - 30), yd = dv => P + (1 - (dv - lo + pad) / (hi - lo + 2 * pad)) * (H - 2 * P), y = v => yd(toDisp(k, v));
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)} ${y(p.trend).toFixed(1)}`).join("");
    return `<svg class="bl-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${k === "bodyFat" ? "Body fat" : "Body weight"} trend over 90 days">
      ${pts.map(p => `<circle cx="${x(p).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="1.5" class="bl-raw"/>`).join("")}
      <path d="${line}" class="bl-tr"/>
      <text x="${W}" y="${(yd(hi) + 4).toFixed(1)}" text-anchor="end">${hi.toFixed(1)}</text>
      <text x="${W}" y="${(yd(lo) + 4).toFixed(1)}" text-anchor="end">${lo.toFixed(1)}</text></svg>`;
  }

  function draw() {
    if (!root) return;
    const S = summary(store.entries), s = S[metric], k = metric, mine = store.entries.filter(e => Number.isFinite(e[k])).sort((a, b) => b.t - a.t).slice(0, 5);
    if (val == null) val = startVal();
    const c = S.comp, mass = v => `${toDisp("weightKg", v).toFixed(1)}<i>${unit()}</i>`, chg = v => (v == null ? "" : ` <span class="bl-d">${v >= 0 ? "▲" : "▼"} ${Math.abs(toDisp("weightKg", v)).toFixed(1)}</span>`);
    root.innerHTML = `
    <div class="card bl">
      <div class="seg sm" id="bM">${[["bodyFat", "Body fat"], ["weightKg", "Weight"]].map(([m, l]) => `<button type="button" data-m="${m}" class="${m === k ? "on" : ""}">${l}</button>`).join("")}</div>
      ${s ? `<div class="bl-head"><div class="bl-big">${dm(f1(toDisp(k, s.trend)))}<small>${U(k)} trend</small></div>${rateText(k, s)}</div>
        ${chart(k, s)}
        <div class="bl-last">last ${f1(toDisp(k, s.last.v))}${U(k)} · ${short(s.last.date)}</div>` : `<div class="bl-last" style="margin:14px 0 4px">No ${k === "bodyFat" ? "body fat" : "weight"} logged yet</div>`}
      ${c ? `<div class="bl-comp"><div><span>Lean</span><b>${mass(c.lean)}${chg(c.dLean)}</b></div><div><span>Fat</span><b>${mass(c.fat)}${chg(c.dFat)}</b></div><div><span>Change</span><b>4<i>wk</i></b></div></div>` : ""}
    </div>
    <div class="wt"><button class="rnd" type="button" data-w="-1" aria-label="Less">−</button><div class="big" id="bV">${dm(f1(val))}<small>${U(k)}</small></div><button class="rnd" type="button" data-w="1" aria-label="More">+</button></div>
    <div class="rwrap" aria-hidden="true"><div class="ruler" id="bR"><i class="sp"></i><div class="rtrack" id="bRT">${ticks()}</div><i class="sp"></i></div></div>
    <button class="log" type="button" id="bLog">Log ${k === "bodyFat" ? "body fat" : "weight"}</button>
    <div class="sub ${statusBad ? "bad" : ""}" id="bSt" style="text-align:center;margin-top:10px">${esc(status)}</div>
    ${mine.length ? `<div class="list sets" style="margin-top:12px">${mine.map(e => `<div class="row"><span class="ex">${short(e.date)}</span><span class="num">${f1(toDisp(k, e[k]))}<span class="u">${U(k)}</span></span><button type="button" class="x ${armed === e.id ? "arm" : ""}" data-x="${e.id}" aria-label="${armed === e.id ? "Tap again to delete" : "Delete"}">✕</button></div>`).join("")}</div>` : ""}`;
    rulerInit();
  }

  // ---- the wheel: drag sideways; it settles on the nearest 0.1 ----
  function ticks() { const [a, b] = RANGE(); let h = ""; for (let v = a; v <= b; v++) h += `<span style="left:${(v - a) * 10 * TICK}px">${v}</span>`; return h; }
  let setting = false, settleT = 0, lastBuzz = null;
  function rulerTo(smooth = false) { const r = root?.querySelector("#bR"); if (!r) return; setting = true; r.scrollTo({ left: (val - RANGE()[0]) * 10 * TICK, behavior: smooth ? "smooth" : "auto" }); setTimeout(() => (setting = false), smooth ? 350 : 60); }
  function rulerInit() {
    const r = root.querySelector("#bR"), t = root.querySelector("#bRT"), [a, b] = RANGE(); if (!r) return;
    t.style.width = (b - a) * 10 * TICK + "px"; t.style.setProperty("--px", TICK + "px"); rulerTo();
    let seen = 0; new ResizeObserver(() => { const w = r.clientWidth; if (w && w !== seen) { seen = w; requestAnimationFrame(() => rulerTo()); } }).observe(r);
    r.addEventListener("scroll", () => {
      if (setting) return;
      const v = r1(Math.max(a, Math.min(b, a + Math.round(r.scrollLeft / TICK) / 10)));
      if (v !== lastBuzz) { lastBuzz = v; val = v; paint(); haptic(v === a || v === b ? "limit" : detent(v)); }
      clearTimeout(settleT); settleT = setTimeout(() => rulerTo(true), 140);
    }, { passive: true });
  }
  const paint = () => { const el = root?.querySelector("#bV"); if (el) el.innerHTML = dm(f1(val)) + `<small>${U(metric)}</small>`; };
  const bump = d => { const [a, b] = RANGE(); val = r1(Math.max(a, Math.min(b, val + d / 10))); paint(); rulerTo(); haptic(detent(val)); };

  let hold = 0, holdT = 0;
  const stop = () => { clearTimeout(holdT); clearInterval(hold); hold = holdT = 0; };
  function wire(el) {
    el.addEventListener("pointerdown", e => { const b = e.target.closest("[data-w]"); if (!b) return; const d = +b.dataset.w; bump(d); holdT = setTimeout(() => (hold = setInterval(() => bump(d), 70)), 380); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(t => el.addEventListener(t, stop));
    el.addEventListener("contextmenu", e => e.target.closest("[data-w]") && e.preventDefault());
    el.addEventListener("click", e => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.m) { metric = t.dataset.m; try { localStorage.setItem("body.metric", metric); } catch {} val = null; armed = null; haptic("major"); draw(); }
      else if (t.id === "bLog") { store.add(metric, fromDisp(metric, val)); haptic("confirm"); toast(`Logged ${f1(val)} ${U(metric)}`); }
      else if (t.dataset.x) { const id = +t.dataset.x; if (armed === id) { armed = null; store.remove(id); } else { armed = id; draw(); setTimeout(() => { if (armed === id) { armed = null; draw(); } }, 3000); } }
    });
  }
  store.pull();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) store.pull(); });
  return {
    mount(el) { if (el !== root) { root = el; wire(el); } draw(); },   // the Body tab redraws its whole page, so it hands over a fresh box each time
    get entries() { return store.entries; },
  };
}
