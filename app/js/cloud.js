// Cross-device sync for the Home links and the Health cache, through the same private GitHub repo as the gym log.
// Both are last-writer-wins on a timestamp: whichever device changed or synced most recently is the copy everyone adopts.
import { gh, ghRead, ghWrite, ghMessage } from "./ghstore.js";
import { allDays, putDays, getMeta, setMeta } from "./db.js";
import { SCHEMA } from "./sync.js";
import { syncwarn } from "./syncwarn.js";

const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const retry = async fn => { try { return await fn(); } catch (e) { if (e.status === 409 || e.status === 422) return fn(); throw e; } };

// A failed sync shows in the red bar, except while offline (it catches up by itself) and for 401/403 (ghstore.js already says so). The next success clears it.
const trouble = (key, what, e) => { console.warn(what, e); if (e?.status === 0 || e?.status === 401 || e?.status === 403) return; syncwarn.broken(key, what, "gym", `${what} not syncing: ${e?.status ? ghMessage(e) : e?.message || e}`); };
const fine = (key, what) => syncwarn.seen(key, what, "gym", 200);
export const healthTrouble = e => trouble("health", "Health data is", e);          // sending
export const healthPullTrouble = e => trouble("healthIn", "Health data is", e);    // receiving: its own key, so a good download never hides a failed upload
export const nightTrouble = e => trouble("night", "Night heart rate is", e);

// ---- Home links: one small JSON file ----
const HOME = "home-links.json", HSHA = "home.sha";
export const homeStamp = () => +ls.get("home.t") || 0;
export const homeTouch = () => ls.set("home.t", String(Date.now()));
export async function homePull(apply) {   // apply(doc) when the cloud copy is newer; resolves true if it was applied
  if (!gh.on) return false;
  const f = await ghRead(HOME); if (!f) return false; ls.set(HSHA, f.sha);
  let d; try { d = JSON.parse(f.text); } catch { return false; }
  if ((d.t || 0) <= homeStamp()) return false; ls.set("home.t", String(d.t)); apply(d); return true;
}
let timer = 0;
export function homePush(read) {   // debounced; read() returns {extra, hide, cats}
  if (!gh.on) return; clearTimeout(timer);
  timer = setTimeout(() => retry(async () => {
    const f = await ghRead(HOME), doc = JSON.stringify({ version: 1, t: homeStamp(), ...read() }, null, 1);
    await ghWrite(HOME, doc, f?.sha, "Update home links"); fine("home", "Home links are");
  }).catch(e => trouble("home", "Home links are", e)), 800);
}

// ---- Health: the cached days, gzipped, so the file stays small ----
const HEALTH = "health-cache.b64";
const toB64 = async text => { const s = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")); const u = new Uint8Array(await new Response(s).arrayBuffer()); let b = ""; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b); };
const fromB64 = async b64 => { const u = Uint8Array.from(atob(b64.trim()), c => c.charCodeAt(0)); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); };
export async function healthPush() {   // after this device synced with the Health API
  if (!gh.on) return;
  const at = await getMeta("lastSyncedAt"); if (!at) return;
  const doc = JSON.stringify({ version: 1, schema: SCHEMA, at, device: await getMeta("device"), lastSyncDate: await getMeta("lastSyncDate"), days: await allDays() });
  const text = await toB64(doc);
  await retry(async () => { const f = await ghRead(HEALTH); await ghWrite(HEALTH, text, f?.sha, "Update health cache"); }); fine("health", "Health data is");
}
export async function healthPull() {   // true when this device took a newer copy
  if (!gh.on) return false;
  const f = await ghRead(HEALTH); if (!f) return false;
  const d = JSON.parse(await fromB64(f.text)); fine("healthIn", "Health data is");
  if (d.schema !== SCHEMA || !Array.isArray(d.days)) return false;
  if (d.at <= ((await getMeta("lastSyncedAt")) || 0)) return false;
  await putDays(d.days); await setMeta("schema", SCHEMA); await setMeta("lastSyncedAt", d.at);
  if (d.device) await setMeta("device", d.device); if (d.lastSyncDate) await setMeta("lastSyncDate", d.lastSyncDate);
  return true;
}

// ---- Night heart rate: one small shared file, written by the phone, read by the web (the web no longer signs in to Google) ----
// {version:1, nights:{"2026-11-27":[[seconds since the first stage starts, bpm], ...]}}, one reading a minute, the newest 35 nights.
const NIGHTHR = "night-hr.b64";
export async function nightHrPush(nights) {
  if (!gh.on) return;
  await retry(async () => {
    const f = await ghRead(NIGHTHR); let old = {};
    if (f) { try { old = JSON.parse(await fromB64(f.text)).nights || {}; } catch {} }
    const all = { ...old, ...nights }, out = {}; Object.keys(all).sort().slice(-35).forEach(k => (out[k] = all[k]));
    await ghWrite(NIGHTHR, await toB64(JSON.stringify({ version: 1, nights: out })), f?.sha, "Update night heart rate");
  }); fine("night", "Night heart rate is");
}
let nhr = null, nhrAt = 0;
export async function nightHrFor(date) {   // the shared series for one night, or null; the file is fetched at most every 5 minutes
  if (!gh.on) return null;
  if (!nhr || Date.now() - nhrAt > 5 * 60e3) {
    nhrAt = Date.now();
    nhr = (async () => { const f = await ghRead(NIGHTHR); if (!f) return {}; try { return JSON.parse(await fromB64(f.text)).nights || {}; } catch { return {}; } })().catch(() => ({}));
  }
  return (await nhr)[date] || null;
}
