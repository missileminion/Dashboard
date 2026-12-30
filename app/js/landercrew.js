import { FLOW, FMAX, at, groundAt, guide, planAt, toLight } from "./landerflight.js";
// ---------- Houston ----------
// One voice on the radio. It sees the same numbers you do. A call is chosen from what is happening and checked again at the moment it is spoken; if it is no longer true, nothing is said.
// {a} angle to fly, {t} throttle to set, {da} {dt} how far off, {h} height, {x} distance to the spot, {p} fuel in percent, {s} seconds to lighting, {m} metres from the spot
const POOLS = {
begin: `Eagle, Houston. You're go for powered descent.|Eagle, Houston. All consoles are go. Engine on in {s} seconds.|Eagle, Houston. Good orbit. You're go to land.|Eagle, Houston. We have good data. {s} seconds to ignition.|Eagle, Houston. Go for descent. Watch the clock.|Eagle, Houston. Your orbit looks perfect from here.|Eagle, Houston. Computer's loaded. You're go.|Eagle, Houston. Signal's strong. Go for descent.`,
again: `Eagle, Houston. Go for another one.|Eagle, Houston. Same spot. Same plan.|Eagle, Houston. We're ready when you are.|Eagle, Houston. You're go again.`,
coast: `You're coming down to fifteen kilometres. Right on the line.|Nothing to do but wait for the clock.|Keep that angle. You're set for ignition.|Eagle, your angle's good for the burn.|Everything here says go.|Tracking looks good.|Low point's coming up. Engine on at zero.`,
ten: `Ten seconds to ignition.|Eagle, ten seconds.|Stand by to light it. Ten seconds.`,
late: `Eagle, we show no engine. Throttle up.|Eagle, Houston. Light it now.|You're past the mark. Throttle up, Eagle.|Eagle, no ignition here. Go to {t} percent.|You're late. Engine on now.`,
early: `You lit it early. Follow the plan, it'll adjust.|Early ignition, Eagle. The computer has it.|Bit early. You're still go.`,
lit: `Good ignition. Take it to {t} percent.|We see the engine. Set {t} percent.|Ignition. Throttle to {t}, Eagle.|Engine's lit. {t} percent is your number.`,
back: `Eagle, lean back to {a} degrees.|Angle's off by {da}. Lean back to {a}.|Bring it back to {a} degrees.|Your angle should be {a}. Lean back.|{da} degrees too upright. Go to {a}.|Lean back a little more, Eagle. {a} degrees.`,
fwd: `Eagle, come upright to {a} degrees.|Angle's off by {da}. Bring it up to {a}.|You're leaning back too far. {a} degrees.|Your angle should be {a}. Bring it up.|{da} degrees too far back. Go to {a}.|Ease it forward, Eagle. {a} degrees.`,
more: `Throttle up to {t} percent.|You're {dt} percent low on throttle. Set {t}.|Eagle, we need {t} percent.|More engine. {t} percent.|Bring the throttle up to {t}.|Throttle's low. The plan says {t}.`,
less: `Throttle back to {t} percent.|You're {dt} percent high on throttle. Set {t}.|Eagle, ease it to {t} percent.|A little less engine. {t} percent.|Bring the throttle down to {t}.|Throttle's high. The plan says {t}.`,
fixed: `That's it. Right on the numbers.|Good correction.|Back on plan.|That's what we wanted to see.|Better. Hold that.|Thank you, Eagle. Looks good.|Numbers match again.`,
high: `You're a little high. Follow the angle and it'll come down.|Eagle, we have you above the line.|High on the plan. The computer's correcting.|Above the line, Eagle. Stay with your numbers.`,
low: `You're below the line, Eagle.|A little low on the plan. Stay with your angle.|Eagle, we have you low. Fly the numbers.|Below the plan. Don't lose any more height.`,
good: `Eagle, you're looking good.|Right on the line.|You're go. Keep it there.|Looking great from here.|Everything matches the plan.|Eagle, Houston. We like what we see.|Good burn.|Steady as you go.|You're right where you should be.|Descent looks good.|All consoles are green.|Eagle, you're flying it beautifully.|Radar agrees with the computer.|Still go.|Guidance is happy.|Engine looks good.|Your numbers and ours agree.|Nothing to add. Keep flying.|Good descent, Eagle.|That's a textbook burn.|You're go to continue.|Fuel's right on the curve.`,
halfway: `Halfway through the burn. You're go.|Eagle, half the speed's gone.|That's half of it. Looking good.`,
soon: `Pitch over's coming up. Be ready to come upright.|Eagle, stand by for the approach.|Next the angle drops quickly. Follow it.|Approach is close. Watch the angle.`,
gate: `Approach. Come up to {a} degrees.|Eagle, you're go for landing.|Go for landing. Angle is {a}.|Approach looks good. You're go.`,
kms: `{h} up. You're go.|We have you at {h}.|Eagle, {h}, {x} to go.|{x} to the spot.|Passing {h}.`,
hand: `You're in the landing now. {x} to the spot.|Last part, Eagle. {x} to run.|Nice and easy from here. {x} to go.|Take it in, Eagle. {x}.`,
close: `{x} to go.|Spot's just ahead. {x}.|Nearly over it. {x}.|{x}. Take the last speed off.|Almost there. {x} to the spot.`,
over: `You're over the spot. Straight down.|That's the spot under you.|Right over it. Bring it down.|You're there, Eagle. Down now.|On the mark. Let it down.`,
past: `You've gone past it. {x} back.|Past the spot, Eagle. Come back {x}.|You're long by {x}.|It's behind you now. {x}.`,
hover: `You're holding. You can come down.|Let it down, Eagle.|You're not losing height. Ease the throttle.|Hovering costs fuel. Bring it down.|Come on down, Eagle.`,
sink: `Too fast. More engine.|Eagle, watch your descent rate.|You're dropping too fast. Throttle up.|Slow it down, Eagle.|Descent rate's high. More throttle.`,
drift: `You're drifting. Take the sideways speed off.|Watch your drift, Eagle.|Still some sideways speed.|Stop the drift before you touch.`,
climb: `You're climbing, Eagle. Less throttle.|We see you going up.|You're gaining height. Ease it back.`,
steady: `Looking good. Nice and slow.|That's a good rate.|Steady.|Easy does it.|Just like that.|Very nice, Eagle.|Everyone's quiet down here. Keep going.|Good. Good.`,
F60: `Sixty seconds.`, F30: `Thirty seconds.`, F15: `Fifteen seconds.`,
fuel: `Fuel's at {p} percent.|Eagle, {p} percent fuel.|You have {p} percent left.`,
empty: `Eagle, we show you out of fuel.|That's the tank empty.|No fuel left, Eagle.`,
cannot: `You won't make the spot from there. Land where you can.|Eagle, that's more than the engine can do. Full throttle.|The plan needs more engine than you have. Get it down safely.`,
prog: `We're go on that alarm.|Program alarm. You're go, Eagle.|Eagle, that's just the computer catching up. You're go.|We've got the alarm. Keep going, Eagle.`,
spin: `Eagle, you're turning. Stop it.|We see you rolling over.|Stop that turn, Eagle.`,
sharp: `We copy you down, Eagle. Right on the spot.|{m} from the mark. Unbelievable.|Roger, Eagle. You could've hit a dinner table.|We copy. {m} off. The whole room's on its feet.|Eagle, that's as close as anyone can fly it.|Copy. {m}. Best landing we've ever seen.`,
near: `We copy you down, Eagle. {m} from the spot.|Roger. {m} off. Good landing.|Copy, Eagle. Down safe, {m} from the mark.|Nice work. {m} away.|We'll take it. {m} from the spot.|Good landing, Eagle. {m} out.`,
wide: `We copy you down. {m} from the spot.|Roger, Eagle. Safe, but it's {m} to walk.|Down safe. The spot's {m} away.|Copy. Good landing, wrong address. {m} off.`,
bent: `Eagle, we show a broken leg.|We copy you down, Eagle. Check your landing gear.|Eagle, your legs took a beating.`,
lean: `Eagle, we show you leaning badly.|That's too much of a slope, Eagle.`,
fell: `Eagle, we see you on your side. Are you all right?|Eagle, Houston. You've tipped over.|Copy, Eagle. Stay strapped in.`,
lost: `Eagle, Houston. Do you read?|Eagle, Houston. We've lost your signal.|Eagle, Houston. Come in, please.|No data here. Eagle, do you copy?|Eagle, Houston. Radio check.|Stand by, everyone. Keep listening.|Eagle? Houston.`,
missed: `Eagle, you're past the last chance to light it. We'll go around again.|No landing this time. Stay in orbit, Eagle.|Eagle, that's a wave-off. We'll try the next pass.`,
};
const dist = d => { d = Math.abs(d); return d >= 9950 ? `${Math.round(d / 1000)} kilometres` : d >= 950 ? `${(d / 1000).toFixed(1).replace(".0", "")} kilometres`.replace(/^1 kilometres/, "1 kilometre") : `${d > 95 ? Math.round(d / 10) * 10 : Math.round(d)} metres`.replace(/^1 metres/, "1 metre"); };
export function crew({ voice, get, set, onSay }) {
  const LINES = Object.fromEntries(Object.entries(POOLS).map(([k, v]) => [k, v.split("|")])), decks = {}; let g, T, next, last, q, now, seen, talkAt, plan, badAt, bad, prev = null, lastN = 0, F = {};
  const deal = k => { let d = decks[k]; if (!d || !d.length) { d = LINES[k].map((_, i) => i); for (let i = d.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [d[i], d[j]] = [d[j], d[i]]; } decks[k] = d; } return LINES[k][d.pop()]; };
  const deg = r => r * 180 / Math.PI;
  function facts() {
    const h = g.y - groundAt(g, g.x), c = g.cmd || { a: g.a, thr: g.thr, need: 0 }, P = g.leg && g.leg < 3 && g.plan ? planAt(g, g.x) : null;
    return F = { h, d: -g.x, dn: -g.vy, vx: g.vx, da: deg(c.a - g.a), dt: (c.thr - g.thr) * 100, c, w: Math.abs(deg(g.w)), f: g.fuel / g.max, hot: g.fuel / (FLOW * g.m * 1.62 / FMAX), dh: P ? (g.y - P.y) / Math.max(120, P.y - g.y0) : 0, s: g.leg ? 0 : toLight(g) };
  }
  const fill = s => s.replace(/\{(\w+)\}/g, (_, k) => ({ a: Math.round(Math.abs(deg(F.c.a))), t: Math.round((g.leg ? F.c.thr : .93) * 100), da: Math.round(Math.abs(F.da)), dt: Math.round(Math.abs(F.dt)), h: dist(F.h), x: dist(F.d), p: Math.round(F.f * 100), s: Math.round(F.s / 5) * 5, m: dist(g.off || 0) })[k] ?? "");
  const calm = F => Math.abs(F.da) < 5 && Math.abs(F.dt) < 8 && F.w < 8 && F.c.need < 1.04 && F.f > .03, air = F => !g.touch && !g.contact && F.h > 2;
  const SO = {   // is it so, right now?
    begin: F => !g.leg && F.s > 20, coast: F => !g.leg && F.s > 14 && Math.abs(F.da) < 5, ten: F => !g.leg && F.s > 5.5 && F.s < 11, late: F => !g.leg && F.s < -1.2, lit: F => g.leg === 1 && F.dt > 8, early: () => g.leg === 1,
    back: F => air(F) && F.da < -4, fwd: F => air(F) && F.da > 4, more: F => air(F) && F.dt > 6 && F.c.need < 1.04, less: F => air(F) && F.dt < -6, fixed: F => air(F) && calm(F), high: F => F.dh > .07, low: F => F.dh < -.07, good: F => air(F) && calm(F) && g.leg > 0 && g.leg < 3 && Math.abs(F.dh) < .08, halfway: F => g.leg === 1 && F.vx < 900 && F.vx > 720 && calm(F), soon: () => g.leg === 1 && guide(g).t < 70, gate: () => g.leg === 2,
    kms: F => g.leg > 0 && g.leg < 3 && calm(F), hand: F => g.leg === 3 && F.d > 60, close: F => g.leg === 3 && F.d > 12 && F.d < 130 && F.vx > .3, over: F => g.leg === 3 && Math.abs(F.d) < 4 && Math.abs(F.vx) < 1 && F.h > 6, past: F => g.leg === 3 && F.d < -7, hover: F => g.leg === 3 && Math.abs(F.d) < 8 && F.dn < .3 && F.dn > -.4 && air(F), sink: F => air(F) && g.leg === 3 && F.dn > 2.4 + .055 * F.h, drift: F => air(F) && F.h < 18 && Math.abs(F.vx) > 1.3, climb: F => g.leg === 3 && F.dn < -.8, steady: F => air(F) && g.leg === 3 && F.h < 70 && calm(F) && F.dn > .3 && F.dn < 1.6 + .045 * F.h && Math.abs(F.vx) < 2.5,
    F60: F => Math.abs(F.hot - 60) < 3, F30: F => Math.abs(F.hot - 30) < 3, F15: F => Math.abs(F.hot - 15) < 2.5, fuel: F => F.f > .01, empty: () => g.fuel <= 0, cannot: F => (g.leg === 1 || g.leg === 2) && F.c.need > 1.1 && F.c.t > 30, spin: F => F.w > 9
  };
  function say(k, lv = 0, cool = 0) { if (T - (last[k] ?? -99) < cool || (lv === 0 && (now || q.length || T < talkAt))) return false; last[k] = T; if (lv === 2) { q = []; if (now && now.lv < 2) { voice?.stop(); now = null; } } if (lv && q.length > 1) q.shift(); q.push({ k, lv, t: T }); return true; }
  const once = (k, lv) => { if (seen[k]) return false; seen[k] = 1; say(k, lv); return true; };
  function talk() {
    if (now && T > now.till) now = null; if (now || !q.length) return; const c = q.shift(); if (c.lv < 2 && T - c.t > 3) return; facts(); if (SO[c.k] && !SO[c.k](F)) return; const raw = deal(c.k), text = fill(raw), parts = raw.split(/(\{\w+\})/).map(p => p[0] === "{" ? [fill(p)] : p), est = voice?.on && voice.time(parts) || .8 + text.length * .06;
    now = { lv: c.lv, till: T + est }; onSay(text, est); if (voice?.on) { const me = now; me.till = T + est * 2.2 + 1; voice.speak(text, parts, () => { if (now === me) me.till = T + .15; }); } talkAt = T + est + (g.leg > 1 ? 3 + Math.random() * 5 : 12 + Math.random() * 14);
  }
  function start(game) { g = game; T = 0; next = 0; last = {}; q = []; now = null; seen = {}; talkAt = 0; plan = []; badAt = 0; bad = null; voice?.stop(); if (!g.short) say(prev && g.n === lastN ? "again" : "begin", 1); lastN = g.n; }
  function finish() { prev = g.over; q = []; const P = [], add = (t, k) => P.push([T + t, k]); if (g.over === "past") add(.3, "missed"); else if (g.crash > 5) { voice?.stop(); now = null; add(3.2, "lost"); add(9, "lost"); } else if (g.crash) add(4, "fell"); else add(1.4, g.over === "lean" ? "lean" : g.over !== "ok" ? "bent" : g.off < 5 ? "sharp" : g.off < 60 ? "near" : "wide"); plan = P; }
  function look(dt) {
    facts(); if (g.contact || g.touch) return; if (g.fuel <= 0) { once("empty", 2); return; }
    if (!g.leg) { if (F.s < -1.5) { say("late", 1, 6); return; } if (F.s < 10.5 && F.s > 7) once("ten", 1); else if (F.s > 60 && T > 8) say("coast", 0, 9); return; }
    if (g.code && seen.code !== g.code) { seen.code = g.code; say("prog", 2); }
    if (!seen.lit) { seen.lit = 1; if (g.x < g.lit - 9000) say("early", 1); else if (F.dt > 8) say("lit", 1); badAt = T + 3; return; }
    if (F.hot < 60 && F.hot > 57) once("F60", 1); if (F.hot < 30 && F.hot > 27) once("F30", 1); if (F.hot < 15 && F.hot > 12.5) once("F15", 1); if (F.w > 14 && Math.abs(F.da) > 12 && say("spin", 1, 6)) return;
    if (g.leg === 2 && !seen.gate) { seen.gate = 1; say("gate", 1); badAt = T + 4; return; } if (g.leg === 3 && !seen.hand) { seen.hand = 1; say("hand", 1); badAt = T + 2; return; } if (SO.cannot(F)) { seen.no = (seen.no || 0) + dt; if (seen.no > 3 && say("cannot", 1, 20)) return; } else seen.no = 0;
    if (g.leg === 3 && SO.sink(F) && say("sink", 1, 4)) return; if (g.leg === 3 && F.h < 14 && SO.drift(F) && say("drift", 1, 5)) return; if (SO.climb(F) && F.h > 25 && say("climb", 1, 7)) return;
    // off the numbers for a while: say which one, and what it should be
    const wrong = F.da < -5 ? "back" : F.da > 5 ? "fwd" : F.dt > 9 && F.c.need < 1.04 ? "more" : F.dt < -9 ? "less" : null; if (wrong) { bad = bad === null ? T : bad; if (T - bad > (g.leg === 3 ? 2.5 : 1.8) && T > badAt && say(wrong, now ? 0 : 1, 5)) { seen.told = T; return; } } else { bad = null; if (seen.told && calm(F)) { if (T - seen.told < 12) say("fixed", 0, 10); seen.told = 0; } }
    if (g.leg === 1 && F.vx < 860 && calm(F) && once("halfway", 0)) return; if (g.leg === 1 && guide(g).t < 60 && once("soon", 1)) return; if (g.leg === 3 && SO.over(F) && once("over", 1)) return; if (SO.past(F) && say("past", 1, 11)) return; if (SO.hover(F) && F.h < 40 && Math.abs(F.vx) < .8) { seen.hv = (seen.hv || 0) + dt; if (seen.hv > 3 && say("hover", 1, 9)) return; } else seen.hv = 0;
    if (now || q.length || T < talkAt) return; const R = [], can = (k, n, c) => { if (T - (last[k] ?? -99) > c && SO[k](F)) for (let i = 0; i < n; i++) R.push([k, c]); };
    can("good", 5, 9); can("kms", 3, 14); if (F.f < .5) can("fuel", 1, 45); if (g.leg < 3) { can("high", 2, 25); can("low", 3, 25); } can("close", 5, 7); can("steady", 4, 6); if (R.length) { const [k, c] = R[Math.random() * R.length | 0]; say(k, 0, c); }
  }
  return { start, finish, stop() { voice?.stop(); }, step(dt, over) { T += dt; next -= dt; if (next <= 0) { next += .1; if (!over) look(.1); else while (plan.length && T >= plan[0][0]) { if (now) break; q.push({ k: plan.shift()[1], lv: 1, t: T }); } } talk(); }, count: () => Object.values(LINES).reduce((n, l) => n + l.length, 0) };
}
// Houston's voice on the radio: a tone of 2,525 Hz, a man's voice through a narrow band with static under it, then 2,475 Hz. A quarter of a second each, as on Apollo.
// The voice is a set of clips (data/voice/, made by previews/voice/clips.py, not in the public repo). Where they are missing, the browser's own male voice speaks.
export function radioVoice(ac, get, set) {
  const Y = globalThis.speechSynthesis, MEN = /^(Evan|Nathan|Tom|Alex|Aaron|Daniel|Reed|Rocko|Eddy|Oliver|Lee|Arthur|Gordon|Rishi)\b|(David|Mark|Guy|Ryan|Christopher|Eric|Roger|Steffan|Brian|Andrew|George|Male)\b/i, RANK = ["Evan", "Nathan", "Tom", "Alex", "Aaron", "Reed", "Rocko"];
  const men = () => { if (!Y) return []; const rank = x => { const i = RANK.findIndex(n => x.name.startsWith(n)); return (i < 0 ? 20 : i) - (/enhanced|premium|natural/i.test(x.name) ? 10 : 0); }; return Y.getVoices().filter(v => /^en[-_]US/i.test(v.lang) && MEN.test(v.name) && !/female/i.test(v.name)).sort((a, b) => rank(a) - rank(b)); };   // Houston is American: never a British voice
  let idx = null, bin = null, turn = 0, live = [], wire = null, nz = null; const made = {};
  const load = async () => { try { const [a, b] = await Promise.all(["data/voice/houston.json", "data/voice/houston.bin"].map(u => fetch(u))); if (!a.ok || !b.ok) return; const i = await a.json(); bin = await b.arrayBuffer(); idx = i; } catch {} };
  const clip = k => made[k] = made[k] || ac().decodeAudioData(bin.slice(idx[k][0], idx[k][0] + idx[k][1]));
  // which clips say this line: the words between the numbers, and each number out of its own pieces
  const keys = parts => { const o = []; for (const p of parts) { if (typeof p === "string") { if (/\w/.test(p)) o.push(p.trim()); continue; } for (const w of p[0].split(" ")) { if (!/^\d/.test(w)) { if (w) o.push("=" + w); continue; } const [a, b] = w.split("."), n = +a; if (n > 999) return null; if (n > 99) o.push("#" + (n - n % 100)); if (n < 100 || n % 100) o.push("#" + n % 100); if (b) o.push("=point", "#" + +b); } } return o.every(k => idx?.[k]) ? o : null; };
  const radio = () => { if (wire) return wire; const a = ac(), F = (type, f, q = .7, gain = 0) => { const n = a.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gain; return n; }, sq = a.createDynamicsCompressor(), over = a.createWaveShaper(), out = a.createGain(); sq.threshold.value = -28; sq.ratio.value = 8; sq.attack.value = .004; sq.release.value = .16; over.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i - 256) / 256 * 3.2) * .9); out.gain.value = .5; const L = [F("highpass", 320, .54), F("highpass", 320, 1.3), F("peaking", 1700, .9, 5), sq, over, F("lowpass", 2900, .54), F("lowpass", 2900, 1.3), out, a.destination]; for (let i = 0; i < L.length - 1; i++) L[i].connect(L[i + 1]); return wire = L[0]; };
  const tone = (f, at = 0) => { try { const a = ac(), o = a.createOscillator(), v = a.createGain(), t = Math.max(a.currentTime, at || a.currentTime); o.frequency.value = f; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.085, t + .006); v.gain.setValueAtTime(.085, t + .244); v.gain.linearRampToValueAtTime(0, t + .25); o.connect(v).connect(a.destination); o.start(t); o.stop(t + .26); live.push(o); } catch {} };
  const hiss = on => { try { const a = ac(); if (on && !nz) { const b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < .002 ? 3 : 1); const s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; s.loop = true; f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = .8; v.gain.value = .022; s.connect(f).connect(v).connect(a.destination); s.start(); nz = s; } else if (!on && nz) { nz.stop(); nz = null; } } catch { nz = null; } };
  const V = { on: get("brain.lander4.voice") ?? true, get can() { return !!idx || men().length > 0; }, load,
    time(parts) { const k = idx && keys(parts); return k ? k.reduce((s, x) => s + idx[x][2] + .03, .62) : 0; },
    // no voice: only the two tones around the words on the screen
    tones(s) { const me = ++turn; tone(2525); setTimeout(() => me === turn && tone(2475), s * 1000); },
    speak(text, parts, done) {
      const me = ++turn, ks = idx && keys(parts); if (ks) { Promise.all(ks.map(clip)).then(B => { if (me !== turn) return; const a = ac(); let t = a.currentTime + .02; tone(2525, t); hiss(true); t += .3; for (const b of B) { const s = a.createBufferSource(); s.buffer = b; s.connect(radio()); s.start(t); live.push(s); t += b.duration + .03; } tone(2475, t + .02); setTimeout(() => { if (me !== turn) return; hiss(false); live = []; done(); }, (t + .3 - a.currentTime) * 1000); }).catch(() => { if (me === turn) { hiss(false); done(); } }); return; }
      const v = men()[0]; if (!v) { V.tones(1.5); return setTimeout(done, 1800); } tone(2525); setTimeout(() => { if (me !== turn) return; const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1.1; u.pitch = .95; const end = () => { if (me !== turn) return; hiss(false); tone(2475); done(); }; u.onend = u.onerror = end; hiss(true); V.u = u; Y.speak(u); }, 290);
    },
    stop() { turn++; hiss(false); for (const s of live) try { s.stop(); } catch {} live = []; try { if (V.u) V.u.onend = V.u.onerror = null; Y?.cancel(); } catch {} } }; load(); return V;
}
