// A satellite globe: NASA Blue Marble on a sphere, drawn on the graphics chip, with a sharper picture from NASA laid over the country being shown.
// Nothing is drawn unless something moves.
const rad = Math.PI / 180, GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&SRS=EPSG:4326&FORMAT=image/jpeg&STYLES=&LAYERS=BlueMarble_ShadedRelief_Bathymetry";
const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`, FS = `#version 300 es
precision highp float;uniform vec2 res;uniform vec2 ctr;uniform float R;uniform vec2 eye;uniform sampler2D W;uniform sampler2D P;uniform vec4 box;uniform float pa;out vec4 o;
const float PI=3.14159265359;
void main(){vec2 p=(gl_FragCoord.xy-ctr)/R;float r=length(p);vec3 sky=vec3(.0196,.0235,.0392);
 float glow=exp(-max(r-1.,0.)*16.)*.34;vec3 air=vec3(.36,.52,.85);
 if(r>1.004){o=vec4(sky+air*glow*smoothstep(1.35,1.,r),1);return;}
 float q=min(r,1.);float z=sqrt(max(0.,1.-q*q));float sl=sin(eye.y),cl=cos(eye.y);
 float la=asin(clamp(z*sl+p.y*cl,-1.,1.));float lo=eye.x+atan(p.x,z*cl-p.y*sl);
 vec2 uv=vec2(lo/(2.*PI)+.5,.5-la/PI);vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);
 vec3 c=textureGrad(W,vec2(fract(uv.x),uv.y),dx,dy).rgb;
 if(pa>0.){float L=mod(lo-box.x+PI*4.,2.*PI);vec2 q2=vec2(L/(box.z-box.x),(box.w-la)/(box.w-box.y));vec2 s=vec2(2.*PI/(box.z-box.x),PI/(box.w-box.y));
  vec2 e=smoothstep(vec2(0),vec2(.06),q2)*smoothstep(vec2(0),vec2(.06),1.-q2);c=mix(c,textureGrad(P,clamp(q2,0.,1.),dx*s,dy*s).rgb,e.x*e.y*pa);}
 float sea=smoothstep(.02,.16,c.b-max(c.r,c.g)*1.02);float g=dot(c,vec3(.3,.5,.2));c=mix(c*1.12,vec3(.03,.055,.10)+vec3(.30,.42,.62)*g*.85,sea);
 float lim=mix(.34,1.,pow(z,.55));c=c*lim+air*pow(1.-z,3.)*.42;
 float edge=smoothstep(1.004,1.-1.5/R,r);o=vec4(mix(sky+air*glow,c,edge),1);}`;
export function topo(T) {   // borders as arcs, so a shared border is one line
  const [kx, ky] = T.transform.scale, [tx, ty] = T.transform.translate, arcs = T.arcs.map(a => { let x = 0, y = 0; return a.map(d => [(x += d[0]) * kx + tx, (y += d[1]) * ky + ty]); });
  const by = {}; for (const g of T.objects.countries.geometries) by[g.properties.name] = g.type === "Polygon" ? [g.arcs] : g.arcs || [];
  const ring = r => r.flatMap((i, k) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return k ? a.slice(1) : a; });
  const shared = (a, b) => { const s = new Set(by[a].flat(2).map(i => i < 0 ? ~i : i)); return by[b].flat(2).map(i => i < 0 ? ~i : i).filter(i => s.has(i)); };
  return { arcs, dash: [], drop: (a, b) => shared(a, b).forEach(i => { arcs[i] = []; }), names: Object.keys(by), rings: (...n) => n.flatMap(x => by[x].map(p => ring(p[0]))), edge: (...n) => { const c = new Map(); n.flatMap(x => by[x].flat(2)).forEach(i => { const k = i < 0 ? ~i : i; c.set(k, (c.get(k) || 0) + 1); }); return [...c].filter(x => x[1] === 1).map(x => arcs[x[0]]); } };
}
export function globe(box, world, geo, { drag = true, still = false } = {}) {
  const cv = document.createElement("canvas"), ov = document.createElement("canvas"); box.append(cv, ov); const gl = cv.getContext("webgl2", { antialias: false, preserveDrawingBuffer: still }), g2 = ov.getContext("2d"); if (!gl) throw Error("This browser can't draw the globe (no WebGL 2).");
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr); const U = n => gl.getUniformLocation(pr, n), u = Object.fromEntries(["res", "ctr", "R", "eye", "W", "P", "box", "pa"].map(n => [n, U(n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "a"), 2, gl.FLOAT, false, 0, 0);
  const an = gl.getExtension("EXT_texture_filter_anisotropic"), tex = (unit, src, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
  let base = tex(0, world, true);
  const G = { lon: 15, lat: 8, z: .42, dim: 0, up: 0, focus: null, marks: [], pa: 0 }; let W = 0, H = 0, dpr = 1, ptex = null, pbox = [0, 0, 1, 1], raf = 0, tok = 0, gone = false;
  const R = () => G.z * Math.min(W, H), proj = (lo, la) => { const l = (lo - G.lon) * rad, p = la * rad, q = G.lat * rad, r = R(); return [W / 2 + r * Math.cos(p) * Math.sin(l), H * (.5 - G.up) - r * (Math.cos(q) * Math.sin(p) - Math.sin(q) * Math.cos(p) * Math.cos(l)), Math.sin(q) * Math.sin(p) + Math.cos(q) * Math.cos(p) * Math.cos(l)]; };
  const line = (pts, close) => { let on = false; for (const [a, b] of pts) { const [x, y, z] = proj(a, b); if (z < .02) { on = false; continue; } on ? g2.lineTo(x, y) : g2.moveTo(x, y); on = true; } if (close) g2.closePath(); };
  function draw() {
    raf = 0; if (gone) return; const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; const d = Math.min(2, devicePixelRatio || 1); if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; for (const c of [cv, ov]) { c.width = w * d; c.height = h * d; } }
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(u.ctr, cv.width / 2, cv.height / 2 + G.up * cv.height); gl.uniform1f(u.R, R() * dpr); gl.uniform2f(u.eye, G.lon * rad, G.lat * rad); gl.uniform1i(u.W, 0); gl.uniform1i(u.P, 1); gl.uniform4f(u.box, ...pbox.map(x => x * rad)); gl.uniform1f(u.pa, ptex ? G.pa : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.clearRect(0, 0, W, H); g2.lineJoin = "round";
    if (geo) {
      if (G.focus && G.dim > 0) { g2.beginPath(); g2.rect(0, 0, W, H); for (const n of G.lit || [G.focus]) for (const r of n.rings) line(r, true); g2.fillStyle = `rgba(5,6,10,${.6 * G.dim})`; g2.fill("evenodd"); }
      if (G.lines) { g2.beginPath(); for (const a of geo.arcs) line(a); g2.strokeStyle = `rgba(255,255,255,${.28 * G.lines})`; g2.lineWidth = .8; g2.stroke(); g2.beginPath(); for (const a of geo.dash) line(a); g2.setLineDash([4, 4]); g2.stroke(); g2.setLineDash([]); }
      if (G.focus) { g2.beginPath(); for (const a of G.focus.edge) line(a); g2.strokeStyle = "#fff"; g2.lineWidth = 1.8; g2.stroke(); }
      g2.textAlign = "center"; g2.textBaseline = "middle"; const put = [];
      for (const m of G.marks) { const [x, y, z] = proj(m.lon, m.lat); if (z < .2 || y > H - (G.foot || 0)) continue; g2.font = m.big ? "600 21px Iowan Old Style, Georgia, serif" : "500 13px -apple-system, system-ui, sans-serif"; const hw = g2.measureText(m.n).width / 2 + 5, hh = m.big ? 14 : 9; if (put.some(p => Math.abs(p[0] - x) < p[2] + hw && Math.abs(p[1] - y) < p[3] + hh)) continue; put.push([x, y, hw, hh]); g2.shadowColor = "rgba(0,0,0,.9)"; g2.shadowBlur = 6; g2.fillStyle = m.big ? "#fff" : m.c || "rgba(238,240,245,.82)"; g2.fillText(m.n, x, y); g2.shadowBlur = 0; }
    }
  }
  const paint = () => { if (!raf) raf = requestAnimationFrame(draw); }, ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, ro = new ResizeObserver(paint); ro.observe(box);
  function fly(to, ms = 2200) {
    const k = ++tok, a = { ...G }, t0 = performance.now(), dl = ((to.lon ?? a.lon) - a.lon + 540) % 360 - 180, far = Math.hypot(dl, (to.lat ?? a.lat) - a.lat), low = Math.min(a.z, to.z ?? a.z), dip = Math.max(0, Math.log(low / .46)) * Math.min(1, far / 30); if (matchMedia("(prefers-reduced-motion:reduce)").matches) ms = 0;
    return new Promise(done => { const step = () => { if (k !== tok || gone) return done(false); const t = ms ? Math.min(1, (performance.now() - t0) / ms) : 1, e = ease(t), mix = n => to[n] == null ? a[n] : (a[n] || 0) + (to[n] - (a[n] || 0)) * e; G.lon = a.lon + dl * e; G.lat = mix("lat"); G.z = Math.exp(Math.log(a.z) + (Math.log(to.z ?? a.z) - Math.log(a.z)) * e - dip * Math.sin(Math.PI * t)); G.dim = mix("dim"); G.lines = mix("lines"); draw(); t < 1 ? requestAnimationFrame(step) : done(true); }; step(); });
  }
  function fit(rs, room = .74) {   // centre and zoom that show these outlines whole
    const big = Math.max(...rs.map(r => size(r))), ps = rs.filter(r => size(r) > big * .05).flat(), lo = ps.map(p => p[0]), la = ps.map(p => p[1]), lon = (Math.min(...lo) + Math.max(...lo)) / 2, lat = (Math.min(...la) + Math.max(...la)) / 2; let mx = .035, my = .035;
    for (const [a, b] of ps) { const l = (a - lon) * rad, p = b * rad, q = lat * rad; mx = Math.max(mx, Math.abs(Math.cos(p) * Math.sin(l))); my = Math.max(my, Math.abs(Math.cos(q) * Math.sin(p) - Math.sin(q) * Math.cos(p) * Math.cos(l))); }
    const w = box.clientWidth, h = box.clientHeight; return { lon, lat, z: Math.min(w * room / 2 / mx, h * room / 2 / my) / Math.min(w, h) };
  }
  const size = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(s); };
  async function sharp(v) {   // the finer picture for this view; the globe is already there underneath, so a failure only costs sharpness
    G.pa = 0; const asp = box.clientWidth / box.clientHeight, r = v.z * Math.min(box.clientWidth, box.clientHeight), hy = Math.min(28, box.clientHeight / 2 / r / rad * 1.35), hx = Math.min(40, hy * Math.max(1, asp) / Math.cos(v.lat * rad)), b = [v.lon - hx, Math.max(-89, v.lat - hy), v.lon + hx, Math.min(89, v.lat + hy)], my = ++sharp.n, w = 2400, h = Math.round(w * (b[3] - b[1]) / (b[2] - b[0]));
    const im = new Image(); im.crossOrigin = "anonymous"; im.src = `${GIBS}&WIDTH=${w}&HEIGHT=${h}&BBOX=${b.map(x => x.toFixed(3)).join()}`; try { await im.decode(); } catch { return false; } if (my !== sharp.n || gone) return false; if (ptex) gl.deleteTexture(ptex); ptex = tex(1, im); pbox = b;
    const t0 = performance.now(), up = () => { if (my !== sharp.n || gone) return; G.pa = Math.min(1, (performance.now() - t0) / 500); draw(); if (G.pa < 1) requestAnimationFrame(up); }; up(); return true;
  } sharp.n = 0;
  if (drag) { let p = null; ov.onpointerdown = e => { p = [e.clientX, e.clientY]; tok++; ov.setPointerCapture(e.pointerId); }; ov.onpointermove = e => { if (!p) return; const k = 1 / (R() * rad); G.lon -= (e.clientX - p[0]) * k / Math.max(.3, Math.cos(G.lat * rad)); G.lat = Math.max(-80, Math.min(80, G.lat + (e.clientY - p[1]) * k)); p = [e.clientX, e.clientY]; paint(); }; ov.onpointerup = ov.onpointercancel = () => { p = null; }; ov.addEventListener("wheel", e => { e.preventDefault(); tok++; G.z = Math.max(.36, Math.min(14, G.z * Math.exp(-e.deltaY * .0016))); paint(); }, { passive: false }); }
  paint(); return { G, world(im) { if (gone) return; gl.deleteTexture(base); base = tex(0, im, true); paint(); }, paint, draw, fly, fit, sharp, size, proj, end() { gone = true; ro.disconnect(); gl.getExtension("WEBGL_lose_context")?.loseContext(); cv.remove(); ov.remove(); } };
}
