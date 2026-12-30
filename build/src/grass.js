// Dry grass on the ledges and along the rim. One tuft, drawn many times, bent by the wind in its vertex shader.
import * as THREE from 'three';
import { WATER_Y } from './terrain.js';
import { GUST } from './motion.js';

function tuft(r) {
  const pos = [], side = [], nor = [], tall = [], col = [], ix = [], root = new THREE.Color('#94682f'), tip = new THREE.Color('#f3cd7e'), c = new THREE.Color();
  for (let b = 0; b < 9; b++) {
    const a = b * 2.4 + r(), out = 0.03 + r() * 0.12, h = 0.5 + r() * 0.5, lean = 0.12 + r() * 0.4, w = 0.014 + r() * 0.01, ca = Math.cos(a), sa = Math.sin(a), first = pos.length / 3, fade = 0.8 + r() * 0.4;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3, d = out + lean * t * t, y = h * (t - 0.12 * t * t) - 0.05, half = w * (1 - t * 0.85);
      for (const s of k < 3 ? [-1, 1] : [0]) { pos.push(ca * d, y, sa * d); side.push(-sa * half * s, 0, ca * half * s); nor.push(ca * 0.45, 0.9, sa * 0.45); tall.push(t, a); c.lerpColors(root, tip, Math.min(1, t * 1.25)).multiplyScalar(fade); col.push(c.r, c.g, c.b); }
      if (k < 2) { const i = first + k * 2; ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } else if (k === 2) ix.push(first + 4, first + 5, first + 6);
    }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(ix);
  for (const [n, a, s] of [['position', pos, 3], ['side', side, 3], ['normal', nor, 3], ['tall', tall, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  return g;
}

export function addGrass(group, { uniforms, spots, random: r }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: uniforms.uTime, uSky: uniforms.uSky });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 side; attribute vec2 tall; uniform float uTime; varying vec3 vAt; ${GUST}`)
      .replace('#include <begin_vertex>', `vec3 base = instanceMatrix[3].xyz; float own = fract(base.x * 1.71 + base.z * 2.37), deep = clamp(base.y / ${WATER_Y.toFixed(1)}, 0.0, 1.0), h = tall.x;
        float g = gust(base.xz, uTime - own * 0.35) * mix(1.0, 0.45, deep);                                   // the canyon shelters what grows low
        float bend = (0.08 + 0.75 * g) * h * h + 0.10 * g * h * sin(uTime * (4.5 + 2.5 * own) + own * 40.0 + tall.y);   // a slow lean, then each blade's own flutter
        vec3 transformed = position + side * clamp(distance(cameraPosition, base) / 16.0, 1.0, 4.5);             // far blades widen to stay a pixel across
        transformed += windIn(instanceMatrix) * sin(bend) * position.y * 0.8; transformed.y -= (1.0 - cos(bend)) * position.y; vAt = base;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 uSky;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <opaque_fragment>', `outgoingLight *= mix(vec3(1.0), vec3(0.36, 0.45, 0.62), pow(clamp(vAt.y / ${WATER_Y.toFixed(1)}, 0.0, 1.0), 0.75));
        outgoingLight = mix(outgoingLight, uSky, (1.0 - exp(-max(distance(vAt, cameraPosition) - 95.0, 0.0) * 0.006)) * (vAt.y < -1.0 ? 0.2 : 1.0));\n#include <opaque_fragment>`);
  };
  // Batched by neighbourhood, so what is behind the camera costs nothing.
  const sets = new Map(), geo = tuft(r), o = new THREE.Object3D();
  for (let i = 0; i < spots.length; i += 3) { const p = spots.subarray(i, i + 3), key = Math.floor((Math.atan2(p[2], p[0]) / Math.PI + 1) * 3.999) * 10 + (p[1] > -3 ? 0 : 1 + Math.floor(-p[1] / 24)); if (!sets.has(key)) sets.set(key, []); sets.get(key).push(p); }
  for (const set of sets.values()) {
    const mesh = new THREE.InstancedMesh(geo, m, set.length); mesh.receiveShadow = true;
    set.forEach((p, i) => { o.position.set(...p); o.rotation.y = r() * 6.28; o.scale.setScalar((p[1] > -3 ? 1.1 : 0.6) + r() * 0.7); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.layers.set(1); group.add(mesh);                                                                         // layer 1 is left out of the reflection
  }
  return m;
}
