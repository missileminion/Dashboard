// Drinks log and the blood-alcohol estimate. Logged on the phone (litedrinks.js); any other page may read it.
// Stored in the data repo as alcohol-log.json:
//   {version: 1, entries: [{id, t, k, ml, abv, food}], presets: [{id, name, ml, abv}], deleted: [ids]}
// Two copies merge as a union minus deletions, like body-log.json. A change (a drink's time, a preset's size) is a deletion plus a new
// item with a new id, so a merge can never bring the old version back. The phone keeps a mirror in localStorage (alcohol.mirror).
//
// The estimate (% = g per 100 mL of blood). It is meant to lean high and late, and cannot tell whether anyone is fit to drive:
//   * alcohol spreads through body water: 73 % of lean mass (weight trend × (1 - body-fat trend)); without a body-fat trend, 58 % of
//     body weight for men and 49 % for women. Blood is about 80 % water;
//   * each drink is absorbed first-order, with a half-life and a share of the dose that depend on food (FOOD). "Meal" is fitted to
//     Jones & Jönsson 1994 (peak about a third lower, about 2 h less to clear); "snack" is a guess between the two;
//   * clearing is Michaelis-Menten (Km 80 mg/L): almost a straight line while the enzyme is saturated, a tail near zero. The rate is
//     0.010 %/h at 0.05 %, slower than most people's (about 0.015).
import { gh, ghRead, ghWrite, ghMessage } from "./ghstore.js";

export const GHPATH = "alcohol-log.json", MIN = 6e4;
export const TYPES = [{ name: "Beer", ml: 355, abv: 5 }, { name: "Wine", ml: 150, abv: 12 }, { name: "Spirit", ml: 45, abv: 40 }];
export const FOOD = { empty: { label: "Empty", half: 15, share: 1 }, snack: { label: "Snack", half: 20, share: .9 }, meal: { label: "Meal", half: 30, share: .8 } };
const KM = .008, VMAX = .010 * (.05 + KM) / .05, ZERO = .001, SETTLE = 120;   // SETTLE: minutes after the last drink before "zero" can count

export const grams = d => d.ml * d.abv / 100 * .789;   // alcohol in a drink
export const std = d => grams(d) / 14;                 // US standard drinks
export const bodyWater = ({ kg, fat = null, sex = "m" }) => (fat != null ? kg * (1 - fat / 100) * .73 : kg * (sex === "f" ? .49 : .58));   // litres

// The current drinking session: the drinks since the estimate was last at zero, and the curve minute by minute until it is back there.
// null when nothing was drunk in the last four days. {drinks, curve: [{t, b}], end}
export function session(entries, water, now = Date.now()) {
  const all = entries.filter(d => d.t > now - 4 * 864e5 && d.t <= now + MIN).sort((a, b) => a.t - b.t); if (!all.length) return null;
  let i = 0, out = null;
  while (i < all.length) {
    const mine = [], curve = [{ t: all[i].t, b: 0 }]; let b = 0, t = all[i].t, last = t;
    for (let n = 0; n < 6 * 1440; n++) {
      while (i < all.length && all[i].t <= t) { mine.push(all[i]); last = all[i].t; i++; }
      t += MIN; let add = 0;
      for (const d of mine) { const f = FOOD[d.food] || FOOD.empty, k = Math.LN2 / f.half, m = (t - d.t) / MIN; add += f.share * grams(d) * .8 / water / 10 * (Math.exp(-k * (m - 1)) - Math.exp(-k * m)); }
      b = Math.max(0, b + add - VMAX * b / (KM + b) / 60); curve.push({ t, b });
      if (b < ZERO && t >= last + SETTLE * MIN) break;
    }
    out = { drinks: mine, curve, end: t };
  }
  return out;
}
// What to show now: while alcohol is still being absorbed, the peak ahead and when; after that, the level now. Rounded up.
export function reading(s, now = Date.now()) {
  if (!s || s.end <= now) return null;
  const ahead = s.curve.filter(p => p.t >= now), top = ahead.reduce((m, p) => (p.b > m.b ? p : m), ahead[0]), step = 10 * MIN;
  return { bac: Math.ceil(top.b * 1000 - 1e-9) / 1000, rising: top.t > now + 2 * MIN, at: top.t, zero: Math.ceil(s.end / step) * step };
}

// ---- the synced store ----
const list = x => (Array.isArray(x) ? x : []);
export const parseLog = t => { const j = JSON.parse(t || "{}"); return { entries: list(j.entries), presets: list(j.presets), deleted: list(j.deleted) }; };
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export function drinkStore({ demo = false, onChange = () => {}, onStatus = () => {} } = {}) {
  const KEY = "alcohol.mirror", S = { entries: [], presets: [] };
  let deleted = new Set(), sha = null, saving = false, again = false, timer = 0;
  const text = sp => JSON.stringify({ version: 1, ...S, deleted: [...deleted] }, null, sp);
  const persist = () => { if (demo) return; try { localStorage.setItem(KEY, text()); } catch { onStatus("This phone's storage is full", true); } };
  function merge(rem) {
    let changed = false; rem.deleted.forEach(id => deleted.add(id));
    for (const k of ["entries", "presets"]) {
      const have = new Set(S[k].map(e => e.id)), add = rem[k].filter(e => !have.has(e.id) && !deleted.has(e.id)), kept = S[k].filter(e => !deleted.has(e.id));
      if (add.length || kept.length !== S[k].length) { S[k] = [...kept, ...add]; changed = true; }
    }
    return changed;
  }
  const behind = rem => ["entries", "presets"].some(k => S[k].some(e => !rem[k].some(r => r.id === e.id))) || [...deleted].some(id => !rem.deleted.includes(id));
  async function push() {
    if (demo || !gh.on) return onStatus(demo ? "Demo: nothing is saved" : "Saved on this phone");
    if (saving) { again = true; return; } saving = true;
    try {
      for (let i = 0; i < 2; i++) {
        try { sha = await ghWrite(GHPATH, text(1), sha, "Update drinks log"); onStatus("Synced"); break; }
        catch (e) { if ((e.status !== 409 && e.status !== 422) || i) throw e; const r = await ghRead(GHPATH); sha = r?.sha ?? null; if (r && merge(parseLog(r.text))) { persist(); onChange(); } }
      }
    } catch (e) { onStatus(ghMessage(e), true); }
    saving = false; if (again) { again = false; push(); }
  }
  async function pull() {
    if (demo || !gh.on) return onStatus(demo ? "Demo: nothing is saved" : S.entries.length ? "Saved on this phone" : "");
    try { const r = await ghRead(GHPATH); if (r) sha = r.sha; const rem = r ? parseLog(r.text) : { entries: [], presets: [], deleted: [] }; if (merge(rem)) { persist(); onChange(); } if (behind(rem)) push(); else onStatus("Synced"); }
    catch (e) { onStatus(ghMessage(e), true); }
  }
  const save = () => { persist(); onChange(); clearTimeout(timer); timer = setTimeout(push, 700); };
  const drop = (k, id) => { S[k] = S[k].filter(e => e.id !== id); deleted.add(id); };
  if (demo) { const n = Date.now(); S.entries = [[160, 0], [95, 1], [40, 0]].map(([m, i], id) => ({ id: id + 1, t: n - m * MIN, k: TYPES[i].name, ml: TYPES[i].ml, abv: TYPES[i].abv, food: "empty" })); }
  else { try { const m = localStorage.getItem(KEY); if (m) { const p = parseLog(m); deleted = new Set(p.deleted); S.entries = p.entries; S.presets = p.presets; } } catch {} }
  return {
    get entries() { return S.entries; }, get presets() { return S.presets; }, pull,
    add(d) { S.entries.push({ id: newId(), ...d }); save(); },
    move(id, ms) { const e = S.entries.find(x => x.id === id); if (!e) return; drop("entries", id); S.entries.push({ ...e, id: newId(), t: e.t + ms }); save(); },
    remove(id) { drop("entries", id); save(); },
    keep(p) { S.presets.filter(x => x.name.toLowerCase() === p.name.toLowerCase()).forEach(x => drop("presets", x.id)); S.presets.push({ id: newId(), ...p }); save(); },
    unkeep(id) { drop("presets", id); save(); },
  };
}
