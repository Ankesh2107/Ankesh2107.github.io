// The ground: one PlaneGeometry, wrapped from the water's edge up the canyon wall
// and out over the dunes, then displaced with layered Simplex noise.
// Runs in a worker (rock.js), so the page never waits for it.
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js';

export const H = 3.2;            // height of one tier
export const T = 1.9;            // how far each tier steps in
export const S0 = 54;            // canyon half width at the rim
export const WATER_Y = -20 * H - 1.6;
export const half = i => S0 - i * T;
export const SECTORS = 16;

function rng(seed) { return () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; }
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const simplex = new SimplexNoise({ random: rng(11) }), n3 = (x, y, z) => simplex.noise3d(x, y, z), n2 = (x, y) => simplex.noise(x, y);

// Fractal sum: each layer is finer and weaker than the last.
function fbm(x, y, z, layers, gain = 0.5) { let v = 0, a = 1, f = 1, s = 0; for (let i = 0; i < layers; i++) { v += a * n3(x * f, y * f + i * 17.3, z * f); s += a; a *= gain; f *= 2.03; } return v / s; }
// Ridged sum: sharp crests, the way wind leaves sand.
function ridge(x, y, layers) { let v = 0, a = 1, f = 1, s = 0; for (let i = 0; i < layers; i++) { const r = 1 - Math.abs(n2(x * f + i * 9.1, y * f - i * 4.7)); v += a * r * r; s += a; a *= 0.45; f *= 2.1; } return v / s; }

// Rounded-square outline, so the wall behind every screen keeps its distance.
const outline = a => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.pow(c ** 5 + s ** 5, -1 / 5); };

export function dune(x, z) {
  const r = Math.hypot(x, z), far = step(66, 190, r), warp = 14 * n2(x * 0.011, z * 0.011);
  const crest = ridge((x * 0.55 + z + warp) * 0.0105, (x - z * 0.55) * 0.0036, 3);
  let h = far * (crest * 15 - 5) + 0.7 * n2(x * 0.035 + 3, z * 0.035) + 0.25 * n2(x * 0.11, z * 0.11 + 8);
  const flat = Math.max(Math.abs(x) / 58, Math.abs(z + 65) / 11);          // level ground under the name
  return mix(-0.15 + 0.22 * n2(x * 0.06, z * 0.06), h, step(0.95, 1.7, flat));
}

// Down the wall: d is depth in metres, returns the wall's distance from the middle.
function wall(a, d) {
  const o = outline(a), ca = Math.cos(a), sa = Math.sin(a), base = S0 - d * (T / H), R = base * o, x = ca * R, z = sa * R;
  const big = fbm(x * 0.021, d * 0.018, z * 0.021, 3), fold = n3(x * 0.055 + 5, d * 0.03, z * 0.055);
  // Layers of rock: hard bands stand out as rounded lips, soft ones are scooped away.
  const bend = d + 3.4 * n3(x * 0.017, d * 0.012 + 9, z * 0.017) + 0.7 * n3(x * 0.07, d * 0.05, z * 0.07);
  const t1 = bend / (H * 1.5), lip = Math.pow(0.5 + 0.5 * Math.sin(t1 * 6.28318), 1.6);
  const fine = Math.sin(bend * 3.1 + 2 * big) * 0.5 + 0.5;
  const flute = Math.pow(1 - Math.abs(n3(x * 0.085, d * 0.011, z * 0.085)), 3);   // water-cut grooves
  const rough = fbm(x * 0.16, d * 0.2, z * 0.16, 4);
  // Only ever carve outwards from the line the camera and the screens were set out on.
  const carve = 3.1 * (0.5 + 0.5 * big) + 2.5 * (1 - lip) + 0.9 * flute + 1.1 * (0.5 + 0.5 * fold) + 0.22 * fine + 0.4 * (0.5 + 0.5 * rough);
  return [R + carve * step(0, 5, d) + 0.4, bend];
}

// Smoothly turned rim, wall, then a beach that slides under the water.
export function buildTerrain({ around, up }) {
  const rows = up + 1, cols = around / SECTORS + 1, floorD = -WATER_Y + 3.5, rimR = 7;
  const kWall = Math.round(up * 0.7), full = around, P = new Float32Array((full + 2) * (rows + 2) * 3), B = new Float32Array((full + 2) * (rows + 2)), W = full + 2;
  // One extra column and row all round, so normals agree across the seams.
  for (let i = 0; i < W; i++) {
    const a = (i - 1) / full * Math.PI * 2, o = outline(a), ca = Math.cos(a), sa = Math.sin(a), [r0] = wall(a, 0);
    for (let j = -1; j <= rows; j++) {
      const k = (j + 1) * W + i; let x, y, z, band;
      if (j <= kWall) {
        const d = floorD * (1 - j / kWall), [r, b] = wall(a, d); band = b;
        x = ca * r; z = sa * r; y = -d;
        const top = 1 - step(0, rimR, d);                                      // ease the wall over into the sand
        if (top > 0) { const push = top * top * 5.5 * o; x += ca * push; z += sa * push; y = mix(y, dune(x, z), Math.pow(top, 1.5)); }
      } else {
        const t = (j - kWall) / (up - kWall), r = r0 + 5.5 * o + (t * 26 + Math.pow(t, 3.2) * 390) * mix(o, 1, t);
        x = ca * r; z = sa * r; y = dune(x, z); band = -y;
      }
      P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; B[k] = band;
    }
  }
  const sectors = [], transfer = [], per = around / SECTORS;
  const cx = k => P[k * 3], cy = k => P[k * 3 + 1], cz = k => P[k * 3 + 2];

  // Lamps stand on real ledges: look down each strip of wall for the flattest spot.
  const lamps = [], bins = Array.from({ length: 64 }, () => []), r = rng(5);
  for (let d0 = 19, L = 0; d0 < -WATER_Y - 3; d0 += 5.2, L++) {
    const n = Math.round(30 - L * 1.4);
    for (let q = 0; q < n; q++) {
      const i = 1 + Math.floor(((q + (L % 2) / 2 + (r() - 0.5) * 0.5) / n + 1) % 1 * full); let best = 0.5, at = 0;
      for (let d = d0 - 2.4; d < d0 + 2.4; d += 0.2) {
        const j = Math.round(kWall * (1 - d / floorD)), k = (j + 1) * W + i, dy = cy(k + W) - cy(k - W), out = Math.hypot(cx(k + W), cz(k + W)) - Math.hypot(cx(k - W), cz(k - W)), flat = out / Math.hypot(dy, out);
        if (flat > best) { best = flat; at = k; }
      }
      if (!at) continue;
      // Push a small rounded shelf out of the rock and stand the lamp on it.
      const y0 = cy(at), r1 = Math.hypot(cx(at), cz(at)), ci = (at % W), arc = r1 * Math.PI * 2 / full, reach = Math.ceil(2.2 / arc), out = 1.75;
      for (let e = -reach; e <= reach; e++) {
        const side = Math.exp(-Math.pow(e * arc / 1.15, 4)); let c = ci + e; if (c < 1) c += full; if (c > full) c -= full;
        for (let j = 0; j <= kWall; j++) {
          const k = (j + 1) * W + c, low = y0 - cy(k); if (low < -0.12 || low > 3.4) continue;
          const r2 = Math.hypot(cx(k), cz(k)), f = low < 0.25 ? 1 : Math.pow(1 - (low - 0.25) / 3.15, 1.6), push = Math.max(0, r2 - (r1 - out)) * side * f * step(-0.12, 0.06, low); if (!push) continue;
          P[k * 3] *= 1 - push / r2; P[k * 3 + 2] *= 1 - push / r2;
          for (const m of c === 1 ? [k + full] : c === full ? [k - full] : c === 2 ? [k + full] : []) if (m < (j + 2) * W && m >= (j + 1) * W) { P[m * 3] = P[k * 3]; P[m * 3 + 2] = P[k * 3 + 2]; }
        }
      }
      const seat = (r1 - out * 0.52) / r1, lamp = [cx(at) / Math.hypot(cx(at), cz(at)) * r1 * seat, y0 + 0.02, cz(at) / Math.hypot(cx(at), cz(at)) * r1 * seat], b = Math.floor((i - 1) / full * 64); lamps.push(...lamp);
      for (let e = -5; e <= 5; e++) bins[(b + e + 64) % 64].push(lamp);
    }
  }
  // Grass takes root in patches: on ledges flat enough to hold soil, and on the sand along the rim.
  const grass = [], many = around > 700 ? 1 : 0.45, clear = [[-74, -70], [76, -66], [-72, 16], [73, 22], [-88, -26], [90, -22]];
  for (let tries = 0, left = 620 * many; tries < 60000 && left > 0; tries++) {
    const i = 1 + Math.floor(r() * full), j = 6 + Math.floor(r() * (kWall - 20)), k = (j + 1) * W + i, x = cx(k), y = cy(k), z = cz(k); if (y < WATER_Y + 2.5 || y > -2) continue;
    const dy = cy(k + W) - cy(k - W), out = Math.hypot(cx(k + W), cz(k + W)) - Math.hypot(cx(k - W), cz(k - W)); if (out <= 0 || out / Math.hypot(dy, out) < 0.7 || n3(x * 0.09, y * 0.2, z * 0.09) < 0.05) continue;
    let free = true; for (let l = 0; l < lamps.length && free; l += 3) free = Math.hypot(lamps[l] - x, lamps[l + 1] - y, lamps[l + 2] - z) > 1.5;
    if (free) { grass.push(x, y, z); left--; }
  }
  for (let tries = 0, left = 460 * many; tries < 20000 && left > 0; tries++) {
    const a = r() * Math.PI * 2, o = outline(a), R = wall(a, 0)[0] + 5.5 * o + 1 + r() * r() * 42, x = Math.cos(a) * R, z = Math.sin(a) * R;
    if (n2(x * 0.06 + 7, z * 0.06) < 0.1 || (Math.abs(x) < 54 && z < -59 && z > -72) || clear.some(([u, v]) => Math.hypot(u - x, v - z) < 7)) continue;
    grass.push(x, dune(x, z), z); left--;
  }
  function glow(x, y, z, nx, ny, nz, bin) {
    let v = 0;
    for (const l of bins[bin]) { const dy = l[1] + 0.75 - y; if (dy > 7 || dy < -9) continue; const dx = l[0] * 0.985 - x, dz = l[2] * 0.985 - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 90) continue; v += (0.35 + 0.65 * Math.max(0, (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2))) / (0.5 + d2 * 0.42) * (1 - d2 / 90); }
    return Math.min(1.6, v);
  }
  for (let s = 0; s < SECTORS; s++) {
    const pos = new Float32Array(cols * rows * 3), nor = new Int16Array(cols * rows * 4), info = new Float32Array(cols * rows * 3);
    for (let j = 0; j < rows; j++) for (let c = 0; c < cols; c++) {
      let i = s * per + c + 1; const q = j * cols + c, k = (j + 1) * W + i;
      const l = k - 1, r = i === full + 1 ? (j + 1) * W + 2 : k + 1, dn = k - W, u = k + W;
      const ax = cx(r) - cx(l), ay = cy(r) - cy(l), az = cz(r) - cz(l), bx = cx(u) - cx(dn), by = cy(u) - cy(dn), bz = cz(u) - cz(dn);
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
      pos.set([cx(k), cy(k), cz(k)], q * 3); nor.set([nx * 32767, ny * 32767, nz * 32767, 0], q * 4);
      // Shelter: how far this point sits behind its neighbours a few rows off.
      const e = 7, up7 = Math.min(rows, j + e), dn7 = Math.max(-1, j - e), ku = (up7 + 1) * W + i, kd = (dn7 + 1) * W + i;
      const mx = (cx(ku) + cx(kd)) / 2 - cx(k), my = (cy(ku) + cy(kd)) / 2 - cy(k), mz = (cz(ku) + cz(kd)) / 2 - cz(k);
      info[q * 3] = B[k]; info[q * 3 + 1] = clamp(1 - Math.max(0, mx * nx + my * ny + mz * nz) * 0.55, 0.25, 1);
      info[q * 3 + 2] = cy(k) < -12 && cy(k) > WATER_Y - 1 ? glow(cx(k), cy(k), cz(k), nx, ny, nz, Math.floor((i - 1) / full * 64) % 64) : 0;
    }
    sectors.push({ pos, nor, info }); transfer.push(pos.buffer, nor.buffer, info.buffer);
  }
  return { sectors, cols, rows, lamps, grass: new Float32Array(grass), transfer };
}
