// Places: one country a day with a few of its cities, a continent a week, as cards. Up or down = another place, sideways or a tap = more about this one.
// Text: data/places/<continent>.json, in the order it is shown. Borders and rivers: <continent>.map.json. Both are made by handoff/places-tools/.
// Pictures come from our own copy first (the places-pictures repository), so nothing breaks if a photo is renamed or deleted at Wikimedia or NASA
// changes its service. Until that copy exists, or if it can't be reached, the original link is used. Today's and tomorrow's are kept for offline.
import { dayNo } from "./daily.js";
import { addDays, esc } from "./util.js";

export const START = "2026-12-28";   // a Monday
const WEEKS = ["af", "af", "af", "af", "af"];   // one continent per week; a continent that comes back carries on where it stopped. Only Africa is written so far. Change weeks that have not started yet, never earlier ones
const NAME = { af: "Africa" }, OWN = "https://raw.githubusercontent.com/missileminion/places-pictures/main/", AR = 1.3, CACHE = "places-v1", rad = Math.PI / 180;
const FAR = { af: [17.5, 1, 76] };

// ---------- which places ----------
const load = {}, json = p => load[p] || (load[p] = fetch(p).then(r => { if (!r.ok) throw Error(`${p}: ${r.status}`); return r.json(); }).catch(e => { delete load[p]; throw e; }));
const textOf = c => json(`data/places/${c}.json`), shapesOf = c => json(`data/places/${c}.map.json`);
// Day 0 is the start; earlier days show day 0. After the last written week it starts again from the first.
export function slotOf(day) { const n = Math.max(0, dayNo(day) - dayNo(START)) % (WEEKS.length * 7), w = Math.floor(n / 7), c = WEEKS[w]; return { c, i: WEEKS.slice(0, w).filter(x => x === c).length * 7 + n % 7 }; }
export async function placesOf(day) { const { c, i } = slotOf(day), t = await textOf(c), at = i % t.days.length; return { c, name: NAME[c], at, list: t.days[at].map(id => t.places[id]) }; }

// names of the countries shown so far, today's included
export async function readSoFar(day) { const { c, at } = await placesOf(day), t = await textOf(c); return t.days.slice(0, at + 1).map(d => t.places[d[0]].n); }

// ---------- pictures ----------
let own = null;   // null = not tried yet, true = our copy answers, false = use the originals
const sat = v => { const h = v[2] / 2 * AR, w = v[2] / 2 / Math.cos(v[1] * rad); return "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&SRS=EPSG:4326&FORMAT=image/jpeg&STYLES=&WIDTH=900&HEIGHT=1170&LAYERS=BlueMarble_NextGeneration&BBOX=" + [v[0] - w, v[1] - h, v[0] + w, v[1] + h].map(n => n.toFixed(3)).join(); };
const farPic = c => [`${c}/far.jpg`, sat(FAR[c])], mapPic = (c, p) => [`${c}/${p.id}-map.jpg`, sat(p.m.v)];
const phPic = (c, p, i) => [`${c}/${p.id}-${i}.jpg`, p.c[i].u], picsOf = (c, p) => p.c.map((x, i) => x.map ? mapPic(c, p) : phPic(c, p, i));
const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(`${r.status}`); return r; };
async function fetchPic([file, orig]) {
  if (own !== false) try { const r = await get(OWN + file); own = true; return r; } catch (e) { if (own === null && navigator.onLine !== false) own = false; }
  return get(orig);
}
const key = file => "https://places.invalid/" + file, store = () => (globalThis.caches ? caches.open(CACHE) : Promise.resolve(null)).catch(() => null);
const blobs = new Map();
async function show(img) {
  const file = img.dataset.f, pic = [file, img.dataset.o]; if (!file) return; delete img.dataset.f;
  try {
    if (!blobs.has(file)) { const c = await store(), hit = c && await c.match(key(file)), r = hit || await fetchPic(pic); blobs.set(file, URL.createObjectURL(await r.blob())); }
    img.src = blobs.get(file);
  } catch (e) { img.dataset.f = file; img.closest(".cd")?.classList.add("nopic"); console.warn("place picture", file, e.message); }
}
// Keeps today's and tomorrow's pictures, drops older ones. One at a time, so it never competes with the page.
export async function placesAhead(today) {
  const c = await store(); if (!c) return; const want = new Map();
  for (const d of [today, addDays(today, 1)]) { const p = await placesOf(d); await shapesOf(p.c); for (const x of [farPic(p.c), ...p.list.flatMap(q => picsOf(p.c, q))]) want.set(x[0], x); }
  for (const r of await c.keys()) if (!want.has(r.url.replace("https://places.invalid/", ""))) await c.delete(r);
  for (const [f, x] of want) if (!await c.match(key(f))) try { await c.put(key(f), await fetchPic(x)); } catch (e) { console.warn("place picture ahead", f, e.message); if (navigator.onLine === false) return; }
}

// ---------- the map: a satellite picture with borders on top ----------
// a view is [centre longitude, centre latitude, width in degrees at that latitude]; the drawing is 100 wide and 130 high
const XY = (v, lo, la) => [50 + (lo - v[0]) * Math.cos(v[1] * rad) / v[2] * 100, 50 * AR - (la - v[1]) / v[2] * 100];
const path = (v, rs, z = 1) => rs.map(r => "M" + r.map(([a, b]) => XY(v, a, b).map(n => n.toFixed(1)).join(" ")).join("L") + (z ? "Z" : "")).join("");
const near = (v, rs) => rs.filter(r => r.some(([a, b]) => { const [x, y] = XY(v, a, b); return x > -60 && x < 160 && y > -60 && y < 190; }));
function frame(S, v, id, riv, cls, [f, o]) {
  const me = path(v, S.b[id]), line = (d, o, w, x = "") => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${o}" stroke-width="${w}" vector-effect="non-scaling-stroke"${x}/>`;
  return `<div class="fr ${cls}"><img data-f="${f}" data-o="${esc(o)}" alt=""><svg viewBox="0 0 100 130"><path d="M-99-99H199V229H-99Z${me}" fill="#05060a" fill-opacity=".58" fill-rule="evenodd"/>${line(path(v, Object.keys(S.b).filter(k => k !== id).flatMap(k => near(v, S.b[k]))), .2, .8)}${line(path(v, near(v, S.ws || [])), .45, 1, ' stroke-dasharray="3 4"')}${riv ? `<path d="${path(v, near(v, riv.flatMap(n => S.r[n] || [])), 0)}" fill="none" stroke="#7cc4ff" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ""}${line(me, .9, 1.4)}</svg></div>`;
}
function map(S, c, p) {
  const id = p.m.of || p.id, far = p.m.far || FAR[c], v = p.m.v, [x, y] = XY(far, v[0], v[1]), at = ([X, Y]) => `left:${X}%;top:${Y}%`;
  const l = p.m.c.map(([n, X, Y, left, to, me, Y2]) => { const g = to ? ` data-to="${to}"` : ""; return `<i class="${me ? "me" : ""}" style="${at([X, Y])}"${g}></i><span class="${left ? "l" : ""}" style="left:calc(${X}% ${left ? "-" : "+"} 11px);top:${Y2}%"${g}>${esc(n)}</span>`; }).join("") + (p.m.s ? `<span class="s" style="${at(p.m.s.slice(1))}">${p.m.s[0]}</span>` : "");
  return `<div class="mp" data-k="${far[2] / v[2]}" data-x="${x}" data-y="${y}" role="img" aria-label="Satellite map of ${esc(p.n)}"><div class="mi">${frame(S, far, id, 0, "far", p.m.far ? [`${c}/${id}-map.jpg`, sat(far)] : farPic(c))}${frame(S, v, id, p.m.r, "near", mapPic(c, p))}<div class="lb">${l}</div></div></div>`;
}
function zoom(m, on) {   // two pictures cross-fade while they grow, which costs far less than redrawing
  const { k, x, y } = m.dataset, [a, b] = m.querySelectorAll(".fr"), dx = 50 - x, dy = 50 - y / AR; m.classList.toggle("go", on);
  a.style.transformOrigin = `${x}% ${y / AR}%`; a.style.transform = on ? `translate(${dx}%,${dy}%) scale(${k})` : "none"; a.style.opacity = on ? 0 : 1;
  b.style.transform = on ? "none" : `translate(${-dx}%,${-dy}%) scale(${1 / k})`; b.style.opacity = on ? 1 : 0;
}

// ---------- the cards ----------
// A place is one piece of writing: as many cards as it needs, photo or map, in the order it is told. The first is its cover.
function cards(S, c, p) {
  const h = x => (x.t ? `<div class="eb">${x.t}</div>` : "") + (x.h ? `<h2>${x.h}</h2>` : "") + x.p.map(t => `<p>${t}</p>`).join("");
  const cs = p.c.map((x, i) => {
    if (x.map) return `<div class="cd mc">${map(S, c, p)}<div class="tx">${h(x)}</div></div>`;
    const [f, o] = phPic(c, p, i), img = `<img data-f="${f}" data-o="${esc(o)}" alt="${esc(x.cap || p.n)}"${x.at ? ` style="object-position:${x.at}"` : ""}>`;
    return i ? `<div class="cd"><div class="ph">${img}</div>${x.cap ? `<div class="cap">${esc(x.cap)}</div>` : ""}<div class="tx">${h(x)}</div></div>` : `<div class="cd cover">${img}<div class="tx"><div class="eb">${p.n}${p.of ? `, ${p.of}` : ""}</div><h1>${x.h}</h1><p>${x.p[0]}</p></div></div>`;
  });
  return `<div class="row">${cs.join("")}</div><div class="who">${p.n}</div><button type="button" class="cr" aria-label="Sources and credits">i</button><div class="crd" hidden><p>Photos, Wikimedia Commons: ${esc([...new Set(p.c.filter(x => x.by).map(x => x.by))].join("; "))}.</p><p>Satellite: NASA Blue Marble. Borders and rivers: Natural Earth.</p><p>Read more: ${p.src.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace(/^www\./, ""))}</a>`).join(", ")}</p></div><div class="dt">${cs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>`;
}

// ---------- the full-screen feed ----------
let R = null;
const idx = r => Math.round(r.scrollLeft / r.clientWidth), side = (r, i) => r.scrollTo({ left: Math.max(0, Math.min(r.children.length - 1, i)) * r.clientWidth, behavior: "smooth" });
export const placesOpen = () => !!R;
export function closePlaces() {
  if (!R) return false; const r = R; R = null; r.io.disconnect(); r.see.disconnect(); r.el.remove(); removeEventListener("keydown", r.keys, true); document.body.style.overflow = "";
  for (const u of blobs.values()) URL.revokeObjectURL(u); blobs.clear(); r.onClose?.(); return true;
}
// Opens on today's first place. The days before it are above, so nothing already seen is lost.
export async function openPlaces(day, { onClose } = {}) {
  closePlaces(); const { c, at } = await placesOf(day), [T, S] = await Promise.all([textOf(c), shapesOf(c)]);
  const el = document.createElement("div"); el.className = "plw"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Places");
  el.innerHTML = `<div class="feed" tabindex="-1"></div><button type="button" class="px" data-x="1" aria-label="Close">‹</button>`; document.body.append(el); document.body.style.overflow = "hidden";
  const feed = el.firstChild, add = (id, after) => { const s = document.createElement("section"); s.className = "pl"; s.dataset.id = id; after ? after.after(s) : feed.append(s); io.observe(s); return s; };
  const see = new IntersectionObserver(es => es.forEach(e => { const m = e.target; if (e.intersectionRatio >= .8 && !m.t) m.t = setTimeout(() => zoom(m, true), 350); if (!e.isIntersecting) { clearTimeout(m.t); m.t = 0; zoom(m, false); } }), { root: el, threshold: [0, .8] });
  const fill = s => { if (s.firstChild) return; s.innerHTML = cards(S, c, T.places[s.dataset.id]); const r = s.firstChild, m = s.querySelector(".mp"); if (m) { zoom(m, false); see.observe(m); }
    r.addEventListener("scroll", () => { const i = idx(r); s.querySelectorAll(".dt i").forEach((d, k) => d.classList.toggle("on", k === i)); s.querySelector(".who").classList.toggle("on", i > 0); s.querySelector(".crd").hidden = true; }, { passive: true }); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fill(e.target); e.target.querySelectorAll("img[data-f]").forEach(show); } }), { root: feed, rootMargin: "100% 0px" });
  const here = () => feed.children[Math.round(feed.scrollTop / feed.clientHeight)];
  const jump = id => { if (!T.places[id]) return; const s = [...feed.children].find(x => x.dataset.id === id) || add(id, here()); fill(s); s.firstChild.scrollLeft = 0; feed.scrollTo({ top: s.offsetTop, behavior: "smooth" }); };
  const keys = e => { const s = here(), r = s?.querySelector(".row"), v = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (e.key === "Escape") closePlaces(); else if (r && e.key === "ArrowRight") side(r, idx(r) + 1); else if (r && e.key === "ArrowLeft") side(r, idx(r) - 1); else if (v) feed.scrollBy({ top: v * feed.clientHeight, behavior: "smooth" }); else return; e.preventDefault(); e.stopImmediatePropagation(); };
  el.addEventListener("click", e => {
    const q = x => e.target.closest(x), to = q("[data-to]"), cr = q(".cr"), cd = q(".cd"); if (q("a") || q(".crd")) return; if (q("[data-x]")) return closePlaces();
    if (to) jump(to.dataset.to); else if (cr) cr.nextElementSibling.hidden = !cr.nextElementSibling.hidden;
    else if (cd) { const r = cd.parentNode, b = r.getBoundingClientRect(); side(r, idx(r) + (e.clientX - b.left < b.width * .3 ? -1 : 1)); }
  });
  const from = T.days.slice(0, at).flat().length; for (const id of T.days.slice(0, at + 1).flat()) add(id);
  R = { el, io, see, keys, onClose }; addEventListener("keydown", keys, true); feed.scrollTop = feed.children[from].offsetTop; feed.focus({ preventScroll: true });
}
