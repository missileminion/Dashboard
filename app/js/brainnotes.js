// Brain's scheduled notifications on the phone. The page works out the next 60 days and hands them over; BrainNotes.kt shows each one at
// its time (phone's local time) without the app. Settings: brain.notif = { key: [on, minute of the day] }.
import { addDays, ymd } from "./util.js";
import { dailyLists, idiomOf, verseOf, short } from "./daily.js";
import { articleOf } from "./dailyread.js";
import { streak } from "./brainlog.js";
import { syncwarn } from "./syncwarn.js";
export const KINDS = [["idiom", "每日成語", 1, 480], ["read", "Daily read", 0, 750], ["verse", "每日詩詞名言", 1, 1020], ["left", "Math reminder", 1, 1200]], DAYS = 60;
const KEY = "brain.notif", C = () => window.Capacitor;
export const native = () => !!C()?.isNativePlatform?.();
const call = (m, o = {}) => { const P = C().Plugins?.HealthConnect; return P?.[m] ? P[m](o) : C().nativePromise("HealthConnect", m, o); };
export const prefs = () => { let s = {}; try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} return Object.fromEntries(KINDS.map(([k, , on, m]) => [k, Array.isArray(s[k]) ? s[k] : [on, m]])); };
export const setPref = (k, v) => { try { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), [k]: v })); } catch {} };
export async function schedule(entries, today = ymd(new Date())) {   // [{ d, m, k, title, text, open }]; the phone skips what is already past
  const L = await dailyLists(), S = prefs(), out = [], done = entries.some(e => e.k === "math" && e.d === today), run = streak(entries, today);
  for (let n = 0; n < DAYS; n++) { const d = addDays(today, n), add = (k, title, text, open) => { if (S[k][0]) out.push({ d, m: S[k][1], k, title, text, open }); }, i = idiomOf(L, d), v = verseOf(L, d);
    add("idiom", i.w, short(i), "brain:words"); add("verse", v.s, `${v.a}〈${v.t}〉`, "brain:words");
    if (S.read[0]) { const a = await articleOf(d); add("read", a.title, "Daily read · " + a.topic, "brain:read"); }
    if (n || !done) add("left", "Today's math", run && n === (done ? 1 : 0) ? `Ten questions keep your ${run}-day streak` : "Ten questions, about a minute", "brain:math"); }
  return out;
}
let t = 0;
export function sendNotes(entries) {   // after anything that changes them; never silent when it fails
  if (!native()) return; clearTimeout(t);
  t = setTimeout(async () => { try { await call("notePut", { json: JSON.stringify(await schedule(entries)) }); syncwarn.seen("brain-notes", "Notifications", "github", 200); } catch (e) { console.warn("notifications", e); syncwarn.broken("brain-notes", "Notifications", null, "The Brain notifications could not be scheduled: " + (e.message || e)); } }, 500);
}
export const allowed = () => call("noteStatus"), ask = () => call("noteAsk"), openSettings = () => call("noteSettings");
