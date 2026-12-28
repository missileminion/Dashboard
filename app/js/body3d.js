// The body on the phone's Gym page: our own drawing in 3D (data/body.bin), plain WebGL, no library. Drag to turn it, tap a muscle to choose it.
// It draws only when something moves, and breathes at about 30 frames a second while it is on the screen; nothing runs when it is not.
// Colours come from lite.css (--b3-*). If WebGL or the file is missing, onFail runs and the Gym page lists the exercises without it.
const VS = `attribute vec4 p,n;attribute float te;uniform float a,b,mx,br;varying float E;uniform vec3 t;uniform vec2 s;varying vec3 N,V;varying float A,B,Y,X;void main(){X=abs(p.x)/64.;float c=cos(a),d=sin(a),e=cos(b),f=sin(b);vec3 q=vec3(p.x*mx,p.yz)/64.,k=vec3(n.x*mx,n.yz);E=te;float be=exp(-pow((q.y-102.)/36.,2.));q.z*=1.+.04*br*be;q.x*=1.+.011*br*be;q.y-=.55*br*smoothstep(140.,85.,q.y);float u=smoothstep(215.,95.,q.y),tw=.13*u-.05,ct=cos(tw),st=sin(tw);q=vec3(ct*q.x+st*q.z,q.y,ct*q.z-st*q.x);k=vec3(ct*k.x+st*k.z,k.y,ct*k.z-st*k.x);float hp=exp(-pow((q.y-200.)/70.,2.));q.x+=4.*hp;q.y+=q.x*(.045*u-.05*hp);q.z+=q.x*.05*smoothstep(230.,330.,q.y);q-=t;Y=p.y/64.;q=vec3(c*q.x+d*q.z,q.y,c*q.z-d*q.x);k=vec3(c*k.x+d*k.z,k.y,c*k.z-d*k.x);q=vec3(q.x,e*q.y+f*q.z,e*q.z-f*q.y);k=vec3(k.x,e*k.y+f*k.z,e*k.z-f*k.y);N=vec3(k.x,-k.y,k.z);V=q;A=n.w/127.;B=p.w/64.;float w=1.-q.z/760.;gl_Position=vec4(q.x*s.x,-q.y*s.y,-q.z/260.*w,w);}`;
const FS = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 N,V;varying float A,B,Y,X,E;uniform vec3 c,sk;uniform float id,sel,mus,foc,zm,lt;uniform vec3 pg;
float h1(float x){return fract(sin(x*127.1)*43758.5);}float ns(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
void main(){if(id>0.){gl_FragColor=vec4(id/255.,0.,0.,1.);return;}
vec3 n=normalize(N);
// fibres: fine ridges along the muscle, gone when they would be too small to see
float w=fwidth(B),r=0.;if(mus>.5){r=(ns(B*1.1)-.5)*.75*(1.-smoothstep(.25,.7,w))+(ns(B*2.7+9.)-.5)*.5*(1.-smoothstep(.1,.32,w));r*=smoothstep(.15,.6,A)*(1.-.75*E);}
vec2 g=vec2(dFdx(B),dFdy(B));float gl=length(g);if(mus>.5&&gl>0.)n=normalize(n+vec3(g/gl,0.)*r*.34);
vec3 K=normalize(vec3(-.55,.62,.56)),L=normalize(vec3(.75,.15,.45));
float key=pow(max(dot(n,K)*.66+.34,0.),1.35),fil=max(dot(n,L),0.),sky=.5+.5*n.y,fr=pow(1.-clamp(n.z,0.,1.),3.2);fr*=mix(1.,smoothstep(5.,15.,X),smoothstep(192.,200.,Y));
vec3 H=normalize(K+vec3(0.,0.,1.));float sp=pow(max(dot(n,H),0.),mix(11.,9.,sel));
float ao=mix(mix(.3,.5,lt),1.,A);vec3 cc=mix(c,mix(sk*mix(2.3,1.08,lt),c*mix(.7,1.15,lt),.2+.45*sel),E);
vec3 o=cc*(key*1.06+fil*.24+sky*.24+.06)*ao*(1.+r*.22);
o+=vec3(.80,.86,1.)*sp*mix(.055,.06,sel)*(1.+.8*E)*ao;
o+=mix(vec3(.42,.52,.78),vec3(-.10,-.07,.02),lt)*fr*(.34+.26*smoothstep(-.3,.3,n.x))*mix(1.,.35,sel)*ao;
o=o/(1.+max(o-vec3(.72),0.)*.55);o*=mix(1.,mix(smoothstep(1.5,8.,X),1.,lt*.6),smoothstep(194.,202.,Y)*(1.-smoothstep(262.,290.,Y)));float dm=smoothstep(.16,.55,length(V.xy)*zm)*foc*(1.-sel);o=mix(o*(1.-.4*dm-.05*foc*(1.-sel)*(1.-lt)),mix(o,pg,.62*dm),lt);float fa=smoothstep(40.,64.,Y)*(1.-smoothstep(355.,388.,Y))*(1.-smoothstep(196.,216.,Y)*step(60.,X));if(fa<.02)discard;gl_FragColor=vec4(o,fa);}`;
const SKIN = 2, ARM = new Set(["front delt", "side delt", "rear delt", "biceps", "triceps", "forearms", "hand"]);   // arms are drawn last, so the hands can fade out over the legs
// the camera: turn, tilt, the point it looks at (x, y, z), how much of the body fits
const VIEW = { Push: [.42, .04, 0, 112, 0, 152], Pull: [Math.PI - .38, .05, 0, 120, 0, 186], Legs: [.5, .02, 0, 266, 0, 278] };
// pairs in the middle keep both sides in view; the other muscles are met head-on
const BOTH = { chest: .36, abs: .26, quads: .34, traps: Math.PI - .3, "upper back": Math.PI - .42, lats: Math.PI - .46, glutes: Math.PI - .42, hamstrings: Math.PI - .34, calves: Math.PI - .4 };
const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function initBody3d(stage, { mine, onTap = () => {}, onFail = () => {} }) {
  stage.innerHTML = `<canvas tabindex="0" role="img" aria-label="Body. Drag to turn, tap a muscle."></canvas><div class="b3-dof"></div><button type="button" class="b3-flip" aria-label="Turn around"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15.5C5.5 15 3 13.6 3 12c0-2.2 4-4 9-4s9 1.8 9 4c0 1.9-3 3.5-7 3.9"/><path d="M10 12.5 13.5 16 10 19.5"/></svg></button>`;
  const cv = stage.querySelector("canvas"), dof = stage.querySelector(".b3-dof"), light = matchMedia("(prefers-color-scheme:light)"), still = matchMedia("(prefers-reduced-motion:reduce)");
  let gl = null, U = null, D = null, PARTS = [], ORDER = [], shade = [], COL = null, seen = false, dead = false;
  let day = "Push", today = new Set(), sel = "", close = false, cam = [...VIEW.Push], from = null, to = null, t0 = 0, dur = 900, vel = 0, foc = 0, raf = 0, last = 0, timer = 0;

  const fail = e => { if (dead) return; dead = true; console.warn("body", e); stage.hidden = true; onFail(); };
  const colours = () => { const s = getComputedStyle(stage), c = k => { const h = s.getPropertyValue(k).trim(); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); }; COL = ["--b3-skin", "--b3-rest", "--b3-day", "--b3-sel", "--b3-page"].map(c); };
  function setup() {   // also after the phone has thrown the drawing away (long in the background)
    gl = cv.getContext("webgl", { antialias: true, alpha: true }); if (!gl) throw new Error("no WebGL"); if (!gl.getExtension("OES_standard_derivatives")) throw new Error("no derivatives");
    const pr = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); });
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); gl.enable(gl.DEPTH_TEST); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    [[D.p, "p", 4, gl.SHORT, 8], [D.n, "n", 4, gl.BYTE, 4], [D.t, "te", 1, gl.UNSIGNED_BYTE, 1]].forEach(([d, k, c, t, st]) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, t, c === 1, st, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, D.i, gl.STATIC_DRAW);
    U = Object.fromEntries(["a", "b", "mx", "t", "s", "c", "id", "sel", "mus", "br", "foc", "zm", "sk", "lt", "pg"].map(n => [n, gl.getUniformLocation(pr, n)]));
  }
  const goal = i => { const n = PARTS[i][0]; return i < SKIN ? COL[0] : n && n === sel ? COL[3] : n && today.has(n) ? COL[2] : COL[1]; };
  function draw(ids) {
    const r = Math.min(devicePixelRatio || 1, 2.5), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const k = 2 / cam[5];
    gl.uniform1f(U.a, cam[0]); gl.uniform1f(U.b, cam[1]); gl.uniform3f(U.t, cam[2], cam[3], cam[4]); gl.uniform2f(U.s, k * h / w, k); gl.uniform1f(U.zm, 1 / cam[5]); gl.uniform1f(U.foc, foc);
    gl.uniform3fv(U.sk, COL[0]); gl.uniform3fv(U.pg, COL[4]); gl.uniform1f(U.lt, light.matches ? 1 : 0); gl.uniform1f(U.br, still.matches ? 0 : Math.sin(performance.now() / 1000 * 2 * Math.PI / 4.8));
    ids ? gl.disable(gl.BLEND) : gl.enable(gl.BLEND);
    for (const i of ORDER) { const [n, o, c] = PARTS[i]; gl.uniform3fv(U.c, shade[i] || goal(i)); gl.uniform1f(U.sel, n && n === sel ? 1 : 0); gl.uniform1f(U.mus, i < SKIN ? 0 : 1); for (const m of [1, -1]) { gl.uniform1f(U.id, ids ? i + 1 + (m < 0 ? 100 : 0) : 0); gl.uniform1f(U.mx, m); gl.drawElements(gl.TRIANGLES, c, gl.UNSIGNED_SHORT, o * 2); } }
  }
  function tick(now) {
    raf = 0; if (!U || dead || !seen || document.hidden || !cv.clientWidth || gl.isContextLost()) return;
    const dt = Math.min(now - last, 40) || 16; last = now; let busy = false;
    if (to) { const t = Math.max(0, Math.min(1, (now - t0) / dur)), e = ease(t); cam = from.map((v, i) => v + (to[i] - v) * e); cam[5] *= 1 + Math.min(.22, Math.abs(to[3] - from[3]) / 500 + Math.abs(to[0] - from[0]) / 22) * Math.sin(Math.PI * e); if (t < 1) busy = true; else { cam = to; to = null; } }
    else if (vel) { cam[0] += vel * dt / 16; vel *= Math.pow(.94, dt / 16); if (Math.abs(vel) < .0008) vel = 0; else busy = true; }
    const f = still.matches ? 1 : 1 - Math.exp(-dt / 110);
    PARTS.forEach((_, i) => { const g = goal(i), s = shade[i]; if (!s) shade[i] = [...g]; else for (let q = 0; q < 3; q++) { const d = g[q] - s[q]; if (Math.abs(d) < .003) s[q] = g[q]; else { s[q] += d * f; busy = true; } } });
    const fd = (close ? 1 : 0) - foc; if (Math.abs(fd) < .004) foc = close ? 1 : 0; else { foc += fd * f; busy = true; }
    dof.style.opacity = foc; dof.classList.toggle("wide", BOTH[sel] !== undefined); draw();
    if (busy) go(); else if (!still.matches && !timer) timer = setTimeout(() => { timer = 0; go(); }, 33);
  }
  const go = () => { if (!raf && !dead) raf = requestAnimationFrame(tick); };
  function fly(v, ms) { vel = 0; dur = ms; const tau = 2 * Math.PI, a = v[0] + tau * Math.round((cam[0] - v[0]) / tau); from = [...cam]; to = [a, ...v.slice(1)]; if (still.matches || !U || !seen) { cam = to; to = null; } t0 = last = performance.now(); go(); }
  const aim = (m, side) => { const v = D.view[m], b = BOTH[m]; return b !== undefined ? [b, m === "traps" ? .2 : .05, 0, v.c[1], v.c[2] * .4, Math.max(122, v.h * 1.55)] : [side * v.yaw * .86, m.includes("delt") ? .14 : .04, side * v.c[0] * .86, v.c[1] + 2, v.c[2], Math.max(74, v.h * 1.9)]; };

  // a tap: draw every muscle in its own number, read around the finger, take the nearest one you train
  function under(px, py) {
    if (!U || gl.isContextLost()) return null;
    const b = cv.getBoundingClientRect(), r = cv.width / b.width, R = Math.round(15 * r), X = Math.round((px - b.left) * r), Y = Math.round((b.bottom - py) * r), S = 2 * R + 1, q = new Uint8Array(S * S * 4);
    draw(true); gl.readPixels(X - R, Y - R, S, S, gl.RGBA, gl.UNSIGNED_BYTE, q); draw(); let best = null, bd = 1e9;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4; if (q[k + 3] !== 255) continue; const n = PARTS[(q[k] > 100 ? q[k] - 100 : q[k]) - 1]?.[0], d = (x - R) ** 2 + (y - R) ** 2; if (mine.has(n) && d < bd) { bd = d; best = [n, q[k] > 100 ? -1 : 1]; } }
    return best;
  }
  let dn = null;
  cv.onpointerdown = e => { dn = { x: e.clientX, y: e.clientY, l: e.clientX, m: 0 }; vel = 0; try { cv.setPointerCapture(e.pointerId); } catch {} };
  cv.onpointermove = e => { if (!dn) return; const dx = e.clientX - dn.l; dn.l = e.clientX; dn.m = Math.max(dn.m, Math.hypot(e.clientX - dn.x, e.clientY - dn.y)); if (dn.m > 5) { to = null; cam[0] += dx * .0105; vel = Math.max(-.07, Math.min(.07, dx * .0105)); go(); } };
  cv.onpointerup = e => { if (dn && dn.m <= 5) { const m = under(e.clientX, e.clientY); if (m && !(close && m[0] === sel)) { api.look(m[0], m[1]); onTap(m[0]); } else { api.home(); onTap(null); } } dn = null; };
  cv.onpointercancel = () => (dn = null);
  const turn = (d, ms) => { const g = [...(to || cam)]; from = [...cam]; g[0] += d; to = g; dur = ms; vel = 0; if (still.matches) { cam = to; to = null; } t0 = last = performance.now(); go(); };
  cv.onkeydown = e => { const k = { ArrowLeft: -.5, ArrowRight: .5 }[e.key]; if (k) { turn(k, 500); e.preventDefault(); } };
  stage.querySelector(".b3-flip").onclick = () => turn(Math.PI, 800);
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); U = null; });
  cv.addEventListener("webglcontextrestored", () => { try { setup(); go(); } catch (e) { fail(e); } });
  light.addEventListener("change", () => { colours(); shade = []; go(); });
  document.addEventListener("visibilitychange", go);
  new IntersectionObserver(x => { seen = x[x.length - 1].isIntersecting; if (seen) go(); }).observe(cv);
  new ResizeObserver(() => { if (U && seen && !raf) tick(performance.now()); else go(); }).observe(cv);   // drawn at once, so the picture never blinks while it changes size

  const api = {
    side: 1,
    get ok() { return !dead; },
    day(d, muscles, m) { day = d; today = new Set(muscles); sel = m; close = false; api.side = 1; fly(VIEW[d] || VIEW.Push, 900); },
    look(m, side = 1) { sel = m; close = true; api.side = side; if (D && !dead) fly(aim(m, side), 750); },
    home() { close = false; fly(VIEW[day] || VIEW.Push, 750); },
    dbg: { under, cam: () => [...cam], state: () => ({ sel, close, foc, seen, ready: !!U }), lose: () => gl.getExtension("WEBGL_lose_context") },
  };
  (async () => {
    try {
      const r = await fetch("data/body.bin"); if (!r.ok) throw new Error("body.bin " + r.status);
      const b = await r.arrayBuffer(), l = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))); let o = 4 + l;
      D = { view: j.view, p: new Int16Array(b, o, j.n * 4) }; o += j.n * 8; D.n = new Int8Array(b, o, j.n * 4); o += j.n * 4; D.t = new Uint8Array(b, o, j.n); o += Math.ceil(j.n / 4) * 4; D.i = new Uint16Array(b, o, j.i);
      PARTS = j.parts; ORDER = PARTS.map((_, i) => i).sort((x, y) => ARM.has(PARTS[x][0]) - ARM.has(PARTS[y][0])); colours(); setup(); if (close) fly(aim(sel, 1), 1); go();
    } catch (e) { fail(e); }
  })();
  return api;
}
