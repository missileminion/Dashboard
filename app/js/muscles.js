// The main muscle each exercise in PROGRAM (gymlog.js) trains. The names are those of the parts in data/body.bin.
// A new exercise needs a line here, or it cannot be found on the body (handoff/check.mjs checks this).
const BY = {
  "quads": ["Hack squat / pendulum squat", "Leg extension", "Leg press (feet high & wide)"],
  "hamstrings": ["Seated leg curl", "Seated leg curl / 45° back extension"],
  "calves": ["Standing calf raise", "Seated calf raise"],
  "abs": ["Cable crunch", "Hanging leg raise / weighted decline sit-up"],
  "glutes": ["Hip thrust machine"],
  "side delt": ["Machine lateral raise", "Cable lateral raise"],
  "lats": ["Lat pulldown", "Single-arm cable pulldown", "Neutral-grip pulldown / weighted pull-up"],
  "upper back": ["Chest-supported row machine", "Seated cable row"],
  "rear delt": ["Reverse pec deck", "Cable rear-delt fly"],
  "biceps": ["Bayesian cable curl", "Machine preacher curl"],
  "traps": ["Smith machine shrug", "Cable shrug"],
  "forearms": ["Cable reverse curl", "Cable wrist curl"],
  "chest": ["Incline Smith press (30°)", "Machine chest press", "Pec deck", "Incline machine press", "Low-to-high cable fly"],
  "triceps": ["Overhead cable triceps extension", "Cable triceps pushdown"],
  "front delt": ["Machine shoulder press"]
};
export const MUSCLE = Object.fromEntries(Object.entries(BY).flatMap(([m, l]) => l.map(n => [n, m])));
export const MUSCLES = new Set(Object.keys(BY));
