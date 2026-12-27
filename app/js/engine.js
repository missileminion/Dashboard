// A chess engine in a worker, spoken to in UCI. One question at a time; asking again or stopping drops the old one.
// Chess: Stockfish (vendor/stockfish, GPL-3.0). Levels 1 to 7 look at a few moves to a small depth and pick among them with some luck,
// less and less of it, so they make human-sized mistakes; 8 plays its best for a second. Each was played against the next to check the steps.
export const LEVELS = [{ depth: 2, pv: 12, t: 260 }, { depth: 3, pv: 10, t: 190 }, { depth: 4, pv: 8, t: 140 }, { depth: 5, pv: 8, t: 100 }, { depth: 6, pv: 6, t: 65 }, { depth: 7, pv: 5, t: 38 }, { depth: 9, pv: 4, t: 16 }, { ms: 1000 }];
export function engine(url, { start = "startpos", init = [] } = {}) {
  let w = null, ready = null, wait = [], chain = Promise.resolve(), dead = null, busy = false;
  const send = c => w.postMessage(c);
  const until = (test, ms) => new Promise((ok, no) => { const lines = [], x = { f: l => { lines.push(l); if (test(l)) { clearTimeout(x.t); wait = wait.filter(y => y !== x); ok(lines); } }, no }; x.t = setTimeout(() => { wait = wait.filter(y => y !== x); no(new Error("the engine did not answer")); }, ms); wait.push(x); });
  const fail = e => { dead = e; wait.splice(0).forEach(x => { clearTimeout(x.t); x.no(e); }); };
  function boot() {
    if (ready) return ready; dead = null; w = new Worker(url);
    w.onmessage = e => { const l = typeof e.data === "string" ? e.data : ""; for (const x of [...wait]) x.f(l); }; w.onerror = e => fail(new Error(e.message || "the engine could not start"));
    ready = (async () => { const u = until(l => l === "uciok", 20000); send("uci"); await u; for (const c of init) send(c); const r = until(l => l === "readyok", 20000); send("isready"); await r; })();
    ready.catch(() => { w?.terminate(); w = null; ready = null; }); return ready;
  }
  async function ask(from, moves, { depth = 0, ms = 0, pv = 1, skill = 20 }) {   // [{ m, cp }] best first; cp for the side to move, a mate counts as ±(10000 - moves to it)
    await boot(); send("setoption name MultiPV value " + pv); send("setoption name Skill Level value " + skill);
    send("position " + (from || start) + (moves.length ? " moves " + moves.join(" ") : "")); busy = true; const p = until(l => l.startsWith("bestmove"), 30000); send("go " + (depth ? "depth " + depth : "movetime " + ms));
    let L; try { L = await p; } finally { busy = false; }
    const out = []; for (const l of L) { const m = l.match(/ multipv (\d+) .*?score (cp|mate) (-?\d+)\b(?! (?:lower|upper)bound).*? pv (.+)/); if (m) out[+m[1] - 1] = { m: m[4].split(" ")[0], line: m[4].split(" "), cp: m[2] === "cp" ? +m[3] : (m[3] > 0 ? 1 : -1) * (10000 - Math.abs(m[3])) }; }
    return { best: L.at(-1).split(" ")[1], lines: out.filter(Boolean) };
  }
  const q = (...a) => { const p = chain.then(() => ask(...a)); chain = p.catch(() => {}); return p; };
  return {
    boot, think: q, stop() { if (w && busy) send("stop"); }, get failed() { return dead; },
    async move(from, moves, level, rnd = Math.random) {
      const L = LEVELS[level], r = await q(from, moves, L); if (!L.t || !r.lines.length) return r.best;
      const top = Math.min(1500, r.lines[0].cp), e = r.lines.map(x => Math.exp(-(top - Math.max(-1500, Math.min(1500, x.cp))) / L.t)); let k = rnd() * e.reduce((a, b) => a + b, 0); for (let i = 0; i < e.length; i++) if ((k -= e[i]) <= 0) return r.lines[i].m; return r.best;
    },
    close() { w?.terminate(); w = null; ready = null; },
  };
}
