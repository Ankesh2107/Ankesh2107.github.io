// How things move: springs for whatever has weight, and one wind that everything shares.

// A damped spring, solved exactly, so it behaves the same at 30 and at 144 frames a second and can never blow up.
// damping 1 arrives without overshoot; less than 1 swings past and settles.
export class Spring {
  constructor(value = 0, hz = 1, damping = 1) { this.value = value; this.velocity = 0; this.hz = hz; this.damping = damping; }
  snap(value) { this.value = value; this.velocity = 0; return value; }
  step(goal, dt) {
    const w = this.hz * 2 * Math.PI, z = this.damping, d = this.value - goal, v = this.velocity, e = Math.exp(-z * w * dt);
    if (z >= 1) { const c = v + w * d; this.value = goal + (d + c * dt) * Math.exp(-w * dt); this.velocity = (v - w * c * dt) * Math.exp(-w * dt); return this.value; }
    const f = w * Math.sqrt(1 - z * z), b = (v + z * w * d) / f, c = Math.cos(f * dt), s = Math.sin(f * dt), x = d * c + b * s;
    this.value = goal + e * x; this.velocity = e * (f * (b * c - d * s) - z * w * x); return this.value;
  }
}

// Gusts roll across the canyon along WIND. The same sum runs here for the screens and in shaders for grass and flames.
export const WIND = [0.82, 0.57];
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function gust(x, z, t) {
  const a = x * 0.82 + z * 0.57, b = z * 0.82 - x * 0.57;
  return 0.3 + 0.7 * ease(-0.6, 0.9, 0.6 * Math.sin(a * 0.055 - t * 0.75 + 1.3 * Math.sin(b * 0.04 + t * 0.21)) + 0.4 * Math.sin(a * 0.13 - t * 1.55 + b * 0.05));
}
export const GUST = `float gust(vec2 p, float t){ float a = dot(p, vec2(0.82, 0.57)), b = dot(p, vec2(-0.57, 0.82));
  return 0.3 + 0.7 * smoothstep(-0.6, 0.9, 0.6 * sin(a * 0.055 - t * 0.75 + 1.3 * sin(b * 0.04 + t * 0.21)) + 0.4 * sin(a * 0.13 - t * 1.55 + b * 0.05)); }
  vec3 windIn(mat4 m){ return normalize(vec3(0.82, 0.0, 0.57) * mat3(m)); }`; // the wind's direction, seen from inside an instance
