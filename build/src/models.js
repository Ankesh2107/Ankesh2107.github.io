// Imported models: Draco-compressed .glb files, decoded in a worker by files served from this site.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { dune, WATER_Y } from './terrain.js';
import { mapped } from './materials.js';
import { addGrass } from './grass.js';
import { GUST } from './motion.js';

const draco = new DRACOLoader().setDecoderPath('assets/draco/').setWorkerLimit(2);
const loader = new GLTFLoader().setDRACOLoader(draco);

// Returns the geometry of every named model in the file.
async function load(url) {
  const { scene } = await loader.loadAsync(url), out = {};
  scene.updateMatrixWorld(true); scene.traverse(o => { if (o.isMesh) out[o.name] = o.geometry.applyMatrix4(o.matrixWorld); });
  return out;
}

export async function addProps(scene, { uniforms, stone, lamps, grass, glow, random: r }) {
  const geo = await load('assets/models/props.glb' + new URL(import.meta.url).search); draco.dispose();
  const dummy = new THREE.Object3D(), mats = [], group = new THREE.Group(); scene.add(group);

  // Pavilions on the rim give the canyon a scale.
  for (const [x, z, s] of [[-74, -70, 1.15], [76, -66, 1], [-72, 16, 1], [73, 22, 1.1], [-88, -26, 0.9], [90, -22, 1.2]]) {
    const low = Math.min(...[[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].map(([a, b]) => dune(x + a * s, z + b * s)));
    const m = new THREE.Mesh(geo.pavilion, stone); m.position.set(x, low - 0.1, z); m.rotation.y = r() * 6; m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; group.add(m);
  }

  // Lamps, batched by neighbourhood so the ones out of view cost nothing.
  const clay = mapped('rock', { vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.7, 2.1, 2.6), metalness: 0, roughness: 0.8, emissive: '#ff7a24', emissiveIntensity: 0.08 }, [1.2, 1.2]), fire = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 1, emissive: '#ff9a3c', emissiveIntensity: 5 }), sets = new Map(), tips = [], tip = new THREE.Vector3(); mats.push(clay, fire, addGrass(group, { uniforms, spots: grass, random: r }));
  // Flames lean with the same wind as the grass, and stretch and shiver on their own.
  fire.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; ${GUST}`).replace('#include <begin_vertex>', `vec3 transformed = position, base = instanceMatrix[3].xyz; float own = fract(base.x * 1.3 + base.z * 2.9) * 40.0, h = clamp((position.y - 0.64) / 0.9, 0.0, 1.0), t = uTime;
      float g = gust(base.xz, t) * mix(1.0, 0.45, clamp(base.y / ${WATER_Y.toFixed(1)}, 0.0, 1.0)), up = 1.0 + 0.10 * sin(t * 6.1 + own) + 0.05 * sin(t * 13.7 + own * 1.9) - 0.16 * g;
      transformed.y = 0.64 + (position.y - 0.64) * up; transformed.xz = mix(vec2(1.1, 0.0), position.xz, 1.0 + 0.10 * (1.0 - up)); transformed += windIn(instanceMatrix) * h * h * (0.06 + 0.42 * g); transformed.xz += h * h * 0.035 * vec2(sin(t * 9.3 + own), cos(t * 7.9 + own * 1.3));`);
  };
  for (let i = 0; i < lamps.length; i += 3) { const [x, y, z] = lamps.slice(i, i + 3), key = Math.floor((Math.atan2(z, x) / Math.PI + 1) * 3.999) * 10 + Math.floor(-y / 17); if (!sets.has(key)) sets.set(key, []); sets.get(key).push([x, y, z]); }
  for (const set of sets.values()) {
    const a = new THREE.InstancedMesh(geo.lamp, clay, set.length), b = new THREE.InstancedMesh(geo.flame, fire, set.length);
    set.forEach(([x, y, z], i) => { dummy.position.set(x, y - 0.03, z); dummy.rotation.set(0, Math.PI - Math.atan2(z, x) + (r() - 0.5) * 1.6, 0); dummy.scale.setScalar(0.62 + r() * 0.16); dummy.updateMatrix(); a.setMatrixAt(i, dummy.matrix); b.setMatrixAt(i, dummy.matrix); tips.push(...tip.set(1.1, 0.9, 0).applyMatrix4(dummy.matrix)); });
    a.layers.set(1); group.add(a, b);  // layer 1 is left out of the reflection
  }

  glow.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3));  // each halo sits on its flame

  // Marigolds drifting on the water.
  const N = 64, fl = Array.from({ length: N }, () => { const a = r() * 6.28, d = Math.pow(r(), 0.6) * 15; return [Math.cos(a) * d, Math.sin(a) * d, 0.5 + r() * 0.6, r() * 6.28]; });
  const flowers = new THREE.InstancedMesh(geo.marigold, new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#ff9552', roughness: 0.78, sheen: 0.35, sheenRoughness: 0.5, sheenColor: '#ff7a2a', emissive: '#7a2600', emissiveIntensity: 0.3 }), N); mats.push(flowers.material); flowers.frustumCulled = false; group.add(flowers);

  // Birds crossing the opening; the wings bend more towards the tips.
  const B = 22, seeds = new Float32Array(B * 2); for (let i = 0; i < B; i++) seeds.set([i + r(), r()], i * 2);
  const bg = new THREE.InstancedBufferGeometry(); bg.setIndex(geo.bird.index); for (const k of ['position', 'normal']) bg.setAttribute(k, geo.bird.attributes[k]); bg.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 2)); bg.instanceCount = B;
  const plumage = new THREE.MeshStandardMaterial({ color: '#4a3a48', roughness: 0.62, side: THREE.DoubleSide });
  plumage.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 seed; uniform float uTime;')
      .replace('#include <beginnormal_vertex>', `float turnA = uTime * (.09 + .05 * seed.y) + seed.x * .29 + seed.y * 1.7; mat2 turnM = mat2(cos(-turnA), sin(-turnA), -sin(-turnA), cos(-turnA));
        vec3 objectNormal = normal; objectNormal.xz = turnM * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `float R = 20. + 22. * fract(seed.x * .37); vec3 c = vec3(cos(turnA) * R, 3. + 13. * fract(seed.x * .71) + sin(uTime * .4 + seed.x) * 1.5, sin(turnA) * R * .7 - 26.);
        vec3 p = position; float w = max(abs(p.x) - .12, 0.), beat = uTime * (6. + 2. * seed.y) + seed.x * 5., glide = smoothstep(-.3, .5, sin(uTime * .5 + seed.x * 2.3)); p.y += glide * (sin(beat) * w * .55 + sin(beat - 1.1) * w * w * .16);
        p.xz = turnM * p.xz; vec3 transformed = c + p * .42;`);
  };
  const birds = new THREE.Mesh(bg, plumage); birds.frustumCulled = false; mats.push(birds.material); group.add(birds);

  return {
    wire(on) { for (const m of mats) m.wireframe = on; },
    update(t, camY) {
      flowers.visible = camY < -25; if (!flowers.visible) return;
      fl.forEach(([x, z, s, p], i) => { dummy.position.set(x + Math.sin(t * 0.13 + p) * 0.5, WATER_Y + 0.03 + Math.sin(t * 0.9 + p) * 0.03, z + Math.cos(t * 0.11 + p) * 0.5); dummy.rotation.set(Math.sin(t * 0.7 + p) * 0.05, p + Math.sin(t * 0.11 + p * 3) * 0.7 + Math.sin(t * 0.047 + p) * 1.3, Math.sin(t * 0.53 + p * 2) * 0.04); dummy.scale.setScalar(s); dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix); });
      flowers.instanceMatrix.needsUpdate = true;
    },
  };
}
