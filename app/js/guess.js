// Guess the country: the globe flies to a country, you name it. Wrong ones come back in the next round.
import { globe, topo } from "./globe.js";
import { haptic } from "./haptic.js";
import { esc } from "./util.js";
const KEY = "brain.geo", jget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const json = async u => { const r = await fetch(u); if (!r.ok) throw Error(`${u}: ${r.status}`); return r.json(); }, pic = async u => { const im = new Image(); im.src = u; await im.decode(); return im; };
const FIX = { "Dem. Rep. Congo": "DR Congo", "Central African Rep.": "Central African Republic", "Eq. Guinea": "Equatorial Guinea", "S. Sudan": "South Sudan", Congo: "Republic of the Congo", eSwatini: "Eswatini", "São Tomé and Principe": "São Tomé and Príncipe" };
const AF = "Algeria,Angola,Benin,Botswana,Burkina Faso,Burundi,Cabo Verde,Cameroon,Central African Rep.,Chad,Comoros,Congo,Côte d'Ivoire,Dem. Rep. Congo,Djibouti,Egypt,Eq. Guinea,Eritrea,Ethiopia,Gabon,Gambia,Ghana,Guinea,Guinea-Bissau,Kenya,Lesotho,Liberia,Libya,Madagascar,Malawi,Mali,Mauritania,Morocco,Mozambique,Namibia,Niger,Nigeria,Rwanda,Senegal,Sierra Leone,Somalia,South Africa,S. Sudan,Sudan,São Tomé and Principe,Tanzania,Togo,Tunisia,Uganda,Zambia,Zimbabwe,eSwatini".split(",");
const listOf = (g, geo, MA) => AF.map(k => { const ids = k === "Somalia" ? ["Somalia", "Somaliland"] : [k], rings = k === "Morocco" ? MA.ma : geo.rings(...ids), v = g.fit(rings), big = rings.reduce((a, b) => g.size(b) > g.size(a) ? b : a); let A = 0, X = 0, Y = 0; for (let i = 0, j = big.length - 1; i < big.length; j = i++) { const f = big[j][0] * big[i][1] - big[i][0] * big[j][1]; A += f; X += (big[j][0] + big[i][0]) * f; Y += (big[j][1] + big[i][1]) * f; } return { k, n: FIX[k] || k, rings, edge: k === "Morocco" ? MA.ma.map(r => [...r, r[0]]) : geo.edge(...ids), at: [X / 3 / A, Y / 3 / A], v }; });
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// read = names of the countries already read about in Places. They come first; until there are ten of them, others fill the round.
export function openGuess(root, { read = async () => [] } = {}) {
  root.innerHTML = `<div class="gw"><div class="gl"></div><div class="cnt"></div><div class="ask"></div></div>`; const askBox = root.querySelector(".ask"), cnt = root.querySelector(".cnt"), wait = ms => new Promise(r => setTimeout(r, ms)), $q = s => root.querySelector(s);
  let gone = false, g = null, all = [], known = [], list, i, good, miss, T, O, done = false; const ok = () => !gone;
  const far = (a, b) => Math.hypot((a.at[0] - b.at[0]) * Math.cos(a.at[1] * Math.PI / 180), a.at[1] - b.at[1]);
  const start = () => { const old = (jget(KEY) || []).map(n => all.find(x => x.n === n)).filter(Boolean), first = shuf([...known]); list = shuf([...new Set([...old.slice(0, 4), ...first, ...shuf([...all])])].slice(0, 10)); i = -1; good = 0; miss = []; next(); };
  async function next() {
    if (++i >= list.length) { cnt.textContent = ""; g.G.marks = miss.map(m => ({ n: m.n, lon: m.at[0], lat: m.at[1] })); g.G.focus = null; g.fly({ lon: 17, lat: 2, z: .72, dim: 0, lines: 1 }); askBox.innerHTML = `<div class="say"><b>${good} of 10</b>${miss.length ? `<p>To learn: ${miss.map(m => m.n).join(", ")}</p>` : ""}</div><div class="act"><button type="button" class="btn go" data-n="1">Again</button></div>`; T = null; done = true; return; }
    T = list[i]; done = false; cnt.textContent = `${i + 1} of 10`; askBox.innerHTML = ""; O = shuf([T, ...shuf(all.filter(x => x !== T).sort((a, b) => far(T, a) - far(T, b)).slice(0, 5)).slice(0, 3)]);
    Object.assign(g.G, { marks: [], focus: null, dim: 0, lit: null }); const v = g.fit(T.rings, .6); v.z = Math.min(v.z, 15); g.sharp(v); g.fly({ ...v, dim: 0, lines: 0 }, i ? 2400 : 3000); await wait(i ? 1500 : 2100); if (!ok()) return; g.G.focus = T; g.fly({ ...v, dim: 1, lines: 0 }, 900);
    askBox.innerHTML = `<div class="opt">${O.map((o, n) => `<button type="button" data-o="${n}">${o.n}</button>`).join("")}</div>`;
  }
  function pick(n) {
    if (done || !T || !askBox.querySelector(".opt")) return; done = true; const p = O[n], yes = p === T; yes ? good++ : miss.push(T); jset(KEY, [...(jget(KEY) || []).filter(n => n !== T.n), ...(yes ? [] : [T.n])].slice(-12)); haptic(yes ? "confirm" : "reject"); [...askBox.querySelectorAll(".opt button")].forEach((b, j) => { b.disabled = true; b.className = O[j] === T ? "yes" : j === n ? "no" : ""; });
    askBox.insertAdjacentHTML("afterbegin", `<div class="say"><b>${yes ? `Right, ${T.n}.` : `This is ${T.n}.`}</b></div>`); askBox.insertAdjacentHTML("beforeend", `<div class="act"><button type="button" class="btn go" data-n="1">${i === 9 ? "Finish" : "Next"}</button></div>`);
    g.G.marks = [{ n: T.n, lon: T.at[0], lat: T.at[1], big: 1 }, ...(yes ? [] : [{ n: p.n, lon: p.at[0], lat: p.at[1], c: "#fff" }]), ...all.filter(x => x !== T && x !== p).sort((a, b) => far(T, a) - far(T, b)).map(x => ({ n: x.n, lon: x.at[0], lat: x.at[1] }))];
    const v = g.fit(yes ? T.rings : [...T.rings, ...p.rings], yes ? .22 : .5), w = g.fit(T.rings, .3); g.fly({ ...v, z: Math.max(.8, Math.min(v.z, w.z)), dim: .55, lines: 1 }, 1500);
  }
  askBox.onclick = e => { e.stopPropagation(); const b = e.target.closest("button"); if (!b || b.disabled) return; if (b.dataset.n) T ? next() : start(); else pick(+b.dataset.o); };
  (async () => {
    const [t, m, w, k] = await Promise.all([json("data/globe/borders.json"), json("data/places/af.map.json"), pic("data/globe/world4.jpg"), read().catch(() => [])]); if (!ok()) return; const geo = topo(t); geo.drop("Morocco", "W. Sahara"); geo.dash = m.ws;
    g = globe($q(".gl"), w, geo); g.G.z = .4; const small = root.clientWidth < 700; g.G.up = small ? .1 : .06; g.G.foot = small ? 270 : 215; all = listOf(g, geo, { ma: m.b.ma }); known = all.filter(x => k.includes(x.n)); if (!small) pic("data/globe/world8.jpg").then(x => ok() && g.world(x), () => {}); start();
  })().catch(e => { console.error("globe", e); if (ok()) askBox.innerHTML = `<p class="bad">Could not load: ${esc(e.message || String(e))}</p>`; });
  return { key(e, down) { if (!down) return false; if ((e.key === "Enter" || e.key === " ") && done) { T ? next() : start(); return true; } if (/^[1-4]$/.test(e.key)) { pick(e.key - 1); return true; } return false; }, close() { gone = true; g?.end(); }, get: () => ({ T: T?.n, O: O?.map(o => o.n), i, good, done, list: list?.map(x => x.n), known: known.map(x => x.n) }), all: () => all, globe: () => g };
}
