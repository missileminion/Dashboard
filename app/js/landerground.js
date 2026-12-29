// The Moon's surface: one tile of craters used at four sizes (256 m to 230 km), so there is real ground from orbit down to the footpads.
// The flight and the picture (a slice through it) read the same heights. Metres; the planned spot is at 0, 0.
export const TN = 1024, SC = [256, 2483, 24083, 233600];
export function tile() {
  let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, N = TN, A = new Float32Array(N * N), px = 256 / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = x / N * 6.2832, b = y / N * 6.2832; A[y * N + x] = .5 * Math.sin(a + 1.3 * Math.sin(b)) + .4 * Math.sin(2 * b + Math.sin(a * 2 + 1)) + .22 * Math.sin(3 * a + 2 * b + 2) + .12 * Math.sin(5 * b - 4 * a); }
  for (let i = 0; i < 5200; i++) { const r = Math.min(26, .55 * Math.pow(1 - rnd() * .9998, -.5)), age = .2 + .7 * rnd(), cx = rnd() * 256, cy = rnd() * 256, w = r * 1.9, d = r * .20 * age, n = Math.ceil(w / px), X = Math.round(cx / px), Y = Math.round(cy / px); for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) { const q = Math.hypot(k * px, j * px) / r; if (q > 1.9) continue; A[((Y + j) & N - 1) * N + ((X + k) & N - 1)] += q < 1 ? d * (q * q * 1.25 - 1) : d * .25 * Math.pow((1.9 - q) / .9, 2.2); } }
  return A;
}
let A0 = null; export const tileData = () => A0 = A0 || tile();
const st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const smp = (u, v) => { const A = tileData(), N = TN; u = (u - Math.floor(u)) * N - .5; v = (v - Math.floor(v)) * N - .5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, L = (x, y) => A[(y & N - 1) * N + (x & N - 1)]; return (L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b; };
// w: this landing's place on the tiles (4 pairs) and how rough the spot is
export const land = (w, x, z = 0) => { const r = Math.hypot(x, z), T = k => { const u = x / SC[k] + w.o[k][0], v = z / SC[k] + w.o[k][1]; return k & 1 ? smp(v, u) : smp(u, v); }; let y = T(0) * w.a[0] * (w.f + (1 - w.f) * st(9, 70, r)); if (r > 40) y += T(1) * w.a[1] * st(40, 700, r); if (r > 1500) y += T(2) * w.a[2] * st(1500, 14000, r); if (r > 15000) y += T(3) * w.a[3] * st(15000, 150000, r); return y; };
