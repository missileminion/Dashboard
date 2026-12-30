// The lander's alarms: everything that can go wrong in the game, the light it puts on, and whether the master alarm sounds with it.
// Low fuel: a light and no tone, as on Eagle (NASA TN D-6845: from LM-5 on, that light was taken off the master alarm). 1202 and 1201: the heights are Apollo 11's; no
// source found says a tone came with them, so they are a light and a call from Houston. Leg, engine and power are ours. Cabin and jet warnings did exist, but the rules for them here are ours.
const apart = (w, a, b) => !!w?.crashed && !w.B.some(o => o.names.includes(a) && o.names.includes(b));
export const ALARMS = [   // the worst first. when(g, wreck, computer's alarm code)
  { k: "cabin", lamp: "CABIN", tone: true, when: (g, w) => apart(w, "cabL", "cabR") },
  { k: "power", lamp: "POWER", tone: true, when: (g, w) => apart(w, "cabL", "baseM") && apart(w, "cabR", "baseM") },
  { k: "engine", lamp: "ENGINE", tone: true, when: (g, w) => apart(w, "bell", "baseM") },
  { k: "jets", lamp: "JETS", tone: true, when: (g, w) => apart(w, "quadL", "cabL") || apart(w, "quadR", "cabR") },
  { k: "leg", lamp: "LEG", tone: true, when: g => g.legs.some(l => l.out) },
  { k: "crash", lamp: "IMPACT", tone: true, when: g => g.crash > 0 },
  { k: "empty", lamp: "FUEL|OUT", tone: true, when: g => g.fuel <= 0 },
  { k: "prog", lamp: "PROG|", tone: false, when: (g, w, code) => !!code },
  { k: "low", lamp: "FUEL|LOW", tone: false, when: g => g.fuel < g.max * .056 },   // two minutes at a quarter of full thrust
];
export function alarms(tone) {
  let on = [], heard = new Set(), quiet = true, code = 0, left = 0, plan = [];
  return {
    // about one landing in three, the computer has too much to do, as it had on Apollo 11: 1202 near 10,200 m, and sometimes 1201 near 900 m. It does no harm
    start(g) { tone(false); on = []; heard = new Set(); quiet = true; code = left = 0; plan = g.short || Math.random() > .34 ? [] : Math.random() < .5 ? [[10200, 1202]] : [[10200, 1202], [900, 1201]]; },
    step(g, w, dt) {
      if (left > 0 && (left -= dt) <= 0) code = 0; if (g.leg && plan.length && g.y - g.y0 < plan[0][0]) { code = plan.shift()[1]; left = 7; } g.code = code;
      on = ALARMS.filter(a => a.when(g, w, code)); let ring = false; for (const a of on) if (a.tone && !heard.has(a.k)) { heard.add(a.k); ring = true; } if (ring) { quiet = false; tone(); }
    },
    hush() { quiet = true; tone(false); }, set code(c) { plan = [[1e9, c]]; },
    // what the panel shows: one light at a time when there are several, and the master alarm until it is pressed
    show(T) { const a = on.length ? on[Math.floor(T / 1.1) % on.length] : null; return { lamp: a ? a.lamp + (a.k === "prog" ? code : "") : null, bad: !!a?.tone, master: !quiet && on.some(x => x.tone), all: on.map(x => x.k) }; }
  };
}
