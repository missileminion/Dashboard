// The background refresh (bg.html, opened without a screen by Refresh.kt): new weather and calendar, new widget cards, done.
// "bg" keeps how it went: fails goes up at the start and back to 0 at the end, so a run that was cut off counts too (lite.js warns).
import { getWx, buildFeed } from "./feed.js";
import { agenda } from "./liteplan.js";
const B = window.Refresh, get = () => { try { return JSON.parse(localStorage.getItem("bg")) || {}; } catch { return {}; } }, put = o => localStorage.setItem("bg", JSON.stringify(o));
const old = get(), bg = { ...old, fails: (old.fails || 0) + 1 }; put(bg);
const bad = []; 
await Promise.all([getWx(20 * 6e4).catch(e => bad.push("weather: " + (e.message || e))), agenda.load(true).then(() => agenda.error && bad.push("calendar: " + agenda.error), e => bad.push("calendar: " + (e.message || e)))]);
try { B.put(JSON.stringify(await buildFeed())); } catch (e) { bad.push("widgets: " + (e.message || e)); }
put(bad.length ? { ...bg, err: bad.join("; ") } : { at: Date.now(), fails: 0 });
B.done(bad.join("; "));
