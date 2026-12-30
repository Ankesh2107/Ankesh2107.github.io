// The stepwell: geometry, stone shading, lamps, water, birds, cloth screens.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import letters from '../letters.json';

export const H = 3.2;          // height of one tier
export const T = 1.9;          // how far each tier steps in
export const S0 = 54;          // half width at ground level
export const TIERS = 21;
export const DEPTH = TIERS * H;
export const WATER_Y = -20 * H - 1.6;
export const half = i => S0 - i * T;
const MOD = 6.6, STEPS = 6, STEP_W = MOD / 2 / STEPS, PROTRUDE = 1.25;

const STONE = new THREE.Color('#d49a78');
const uniforms = { uTime: { value: 0 }, uNoise: { value: null }, uSky: { value: new THREE.Color('#f1c9a8') }, uWire: { value: 0 } };
export const shared = uniforms;

function rng(seed) { return () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; }

function noiseTexture() {
  const n = 256, r = rng(7), out = new Float32Array(n * n);
  for (let o = 0, amp = 0.5, cells = 4; o < 6; o++, amp *= 0.55, cells *= 2) {
    const g = Float32Array.from({ length: cells * cells }, r);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / n * cells, fy = y / n * cells, x0 = fx | 0, y0 = fy | 0;
      let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      out[y * n + x] += amp * ((g[y0 * cells + x0] * (1 - tx) + g[y0 * cells + x1] * tx) * (1 - ty) + (g[y1 * cells + x0] * (1 - tx) + g[y1 * cells + x1] * tx) * ty);
    }
  }
  let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const data = new Uint8Array(n * n * 4);
  out.forEach((v, i) => { const b = (v - lo) / (hi - lo) * 255; data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = b; data[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function stoneMaterial(color = STONE) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
        #endif
        vWp = (modelMatrix * wq).xyz; vWn = normalize(mat3(modelMatrix) * wn);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp; varying vec3 vWn; uniform sampler2D uNoise; uniform vec3 uSky; uniform float uTime, uWire;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vWn);
        vec2 suv = an.y > 0.6 ? vWp.xz : (an.x > an.z ? vWp.zy : vWp.xy);
        float n1 = texture2D(uNoise, suv * 0.021).r, n2 = texture2D(uNoise, suv * 0.17 + 0.3).r, n3 = texture2D(uNoise, suv * 0.9).r;
        float grain = 0.62 + 0.36 * n1 + 0.30 * n2 + 0.16 * n3;
        diffuseColor.rgb *= grain;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.86, 0.78), smoothstep(0.45, 0.8, n1));
        float tierH = fract(-vWp.y / ${H.toFixed(2)});
        float below = step(vWp.y, -0.01);
        float side = 1.0 - smoothstep(0.4, 0.7, an.y);
        float course = smoothstep(0.03, 0.0, abs(fract(vWp.y / 0.533) - 0.5) - 0.47);
        diffuseColor.rgb *= 1.0 - side * (1.0 - course) * 0.22;
        diffuseColor.rgb *= 1.0 - below * side * 0.42 * smoothstep(0.15, 1.0, tierH);
        float damp = smoothstep(${(WATER_Y + 5).toFixed(2)}, ${WATER_Y.toFixed(2)}, vWp.y + n2 * 2.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.46, 0.36), damp);`)
      .replace('#include <opaque_fragment>', `
        float dp = clamp(-vWp.y / ${DEPTH.toFixed(2)}, 0.0, 1.0);
        outgoingLight *= mix(vec3(1.0), vec3(0.34, 0.50, 0.60), pow(dp, 0.75));
        float along = an.x > an.z ? vWp.z : vWp.x;
        float lobe = pow(0.5 + 0.5 * cos(6.28318 * along / ${MOD.toFixed(2)}), 5.0);
        float lampOn = smoothstep(0.26, 0.62, dp) * below;
        float flick = 0.9 + 0.1 * sin(uTime * 5.0 + along * 2.1 + floor(vWp.y));
        float up = side * smoothstep(0.25, 1.0, tierH) + (1.0 - side) * 0.55;
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.46, 0.14) * lobe * lampOn * up * flick * 1.9;
        float dist = length(vWp - cameraPosition);
        float haze = (1.0 - exp(-max(dist - 105.0, 0.0) * 0.0062)) * (1.0 - below * 0.8);
        outgoingLight = mix(outgoingLight, uSky, haze);
        if (uWire > 0.5) outgoingLight = mix(diffuse * vec3(1.0, 0.95, 0.85), vec3(0.03, 0.015, 0.06), clamp(1.0 - exp(-dist * 0.009), 0.0, 0.62));
        #include <opaque_fragment>`);
  };
  return m;
}

function letterShapes(g) {
  const p = new THREE.ShapePath();
  for (const [op, a] of g.c) {
    if (op === 'moveTo') p.moveTo(...a[0]);
    else if (op === 'lineTo') p.lineTo(...a[0]);
    else if (op === 'qCurveTo') for (let i = 0; i < a.length - 1; i++) {
      const c = a[i], e = i === a.length - 2 ? a[a.length - 1] : [(c[0] + a[i + 1][0]) / 2, (c[1] + a[i + 1][1]) / 2];
      p.quadraticCurveTo(c[0], c[1], e[0], e[1]);
    }
  }
  // TrueType winds outer contours clockwise; work out holes by area sign.
  const shapes = [], holes = [];
  for (const sp of p.subPaths) {
    const pts = sp.getPoints(8);
    (THREE.ShapeUtils.area(pts) < 0 ? shapes : holes).push(pts);
  }
  return shapes.map((pts, i) => { const s = new THREE.Shape(pts); if (i === 0) holes.forEach(h => s.holes.push(new THREE.Path(h))); return s; });
}

function word(text, cap, material) {
  const g = new THREE.Group(), k = cap / letters.cap; let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 560; continue; }
    const geo = new THREE.ExtrudeGeometry(letterShapes(letters.g[ch]), { depth: 3 / k, bevelEnabled: true, bevelSize: 0.12 / k, bevelThickness: 0.12 / k, bevelSegments: 1, curveSegments: 8 });
    const m = new THREE.Mesh(geo, material); m.position.x = x; g.add(m); x += letters.g[ch].w;
  }
  g.children.forEach(m => m.position.x -= x / 2); g.scale.set(k, k, k);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return g;
}

export function buildName(material, portrait) {
  const g = new THREE.Group();
  if (portrait) {
    const a = word('ANKESH', 6, material), b = word('RAI', 6, material);
    a.position.y = 7.3; g.add(a, b);
  } else g.add(word('ANKESH RAI', 10.4, material));
  g.position.set(0, 0, -(S0 + 8));
  return g;
}

// Ruffled layers of petals, darker towards the rim.
function marigold() {
  const pos = [], col = [], a = new THREE.Color('#ffb52a'), b = new THREE.Color('#e8480c'), c = new THREE.Color(), pt = (ang, rad, y) => [Math.cos(ang) * rad, y, Math.sin(ang) * rad];
  for (let l = 0; l < 5; l++) {
    const n = 15 - l * 2, out = 0.32 - l * 0.055, y = 0.02 + l * 0.045, lift = 0.02 + l * 0.022, w = Math.PI / n * 1.15;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 + l * 0.4, o = out * (i % 2 ? 1 : 0.9), root = pt(t, out * 0.15, y), L = pt(t - w, o * 0.86, y + lift), R = pt(t + w, o * 0.86, y + lift), M = pt(t, o, y + lift * 0.4);
      pos.push(...root, ...R, ...M, ...root, ...M, ...L); c.copy(b).lerp(a, l / 4);
      for (const k of [0.55, 1.05, 0.85, 0.55, 0.85, 1.2]) col.push(c.r * k, c.g * k, c.b * k);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

export function buildWell(scene, { lowEnd }) {
  uniforms.uNoise.value = noiseTexture();
  const stone = stoneMaterial(), dummy = new THREE.Object3D(), r = rng(42), col = new THREE.Color();
  const unit = new THREE.BoxGeometry(1, 1, 1);

  // Ledges: ring i fills from half(i) outwards; its inner face is a wall.
  const ledges = new THREE.InstancedMesh(unit, stone, (TIERS) * 4); let n = 0;
  for (let i = 0; i < TIERS; i++) {
    const a = half(i), b = i ? half(i - 1) + 0.02 : 420, w = b - a, y = -i * H - H / 2, len = 2 * b;
    for (const [sx, sz, px, pz] of [[len, w, 0, -(a + w / 2)], [len, w, 0, a + w / 2], [w, 2 * a, -(a + w / 2), 0], [w, 2 * a, a + w / 2, 0]]) {
      dummy.position.set(px, y, pz); dummy.rotation.set(0, 0, 0); dummy.scale.set(sx, H, sz); dummy.updateMatrix(); ledges.setMatrixAt(n++, dummy.matrix);
    }
  }
  // Stairs: mirrored flights that meet under each ledge, as at Chand Baori.
  const list = [];
  for (let i = 0; i < TIERS; i++) {
    let m = Math.floor((2 * half(i) - 2.6) / MOD); m -= m % 2;
    for (let s = 0; s < 4; s++) for (let j = 0; j < m; j++) for (let k = 0; k < STEPS; k++) for (const sg of [-1, 1])
      list.push([i, s, (j - m / 2 + 0.5) * MOD + sg * (k + 0.5) * STEP_W, k]);
  }
  const stairs = new THREE.InstancedMesh(unit, stone, list.length);
  list.forEach(([i, s, off, k], q) => {
    const th = s * Math.PI / 2, h = H - k * H / STEPS, rad = half(i) - PROTRUDE / 2;
    dummy.position.set(Math.sin(th) * rad + Math.cos(th) * off, -(i + 1) * H + h / 2, -Math.cos(th) * rad + Math.sin(th) * off);
    dummy.rotation.set(0, -th, 0); dummy.scale.set(STEP_W * 0.985, h, PROTRUDE); dummy.updateMatrix();
    stairs.setMatrixAt(q, dummy.matrix); stairs.setColorAt(q, col.setScalar(0.86 + r() * 0.26));
  });
  const pre = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const m of [ledges, stairs]) {
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
    const d = new THREE.InstancedMesh(unit, pre, m.count); d.instanceMatrix = m.instanceMatrix; d.frustumCulled = false; d.renderOrder = -1; scene.add(d);
  }

  // Domed pavilions on the rim give the skyline a scale.
  const dome = new THREE.SphereGeometry(2.7, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), pillar = new THREE.CylinderGeometry(0.26, 0.32, 4.4, 8), spike = new THREE.ConeGeometry(0.22, 1.5, 8);
  for (const [x, z] of [[-62, -62], [62, -62], [-62, 20], [62, 20], [-62, -21], [62, -21]]) {
    const g = new THREE.Group(), add = (geo, px, py, pz, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, stone); o.position.set(px, py, pz); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = true; g.add(o); };
    add(unit, 0, 0.4, 0, 7.4, 0.8, 7.4); add(unit, 0, 5.5, 0, 7, 0.5, 7); add(dome, 0, 5.7, 0, 1, 1.05, 1); add(spike, 0, 9.1, 0);
    for (const a of [-2.6, 2.6]) for (const b of [-2.6, 2.6]) add(pillar, a, 3, b);
    g.position.set(x, 0, z); scene.add(g);
  }

  // Oil lamps where the flights meet the ledge, only once the daylight fades.
  const lp = [];
  for (let i = 6; i < TIERS - 1; i++) { const m = Math.floor((2 * half(i) - 2.6) / MOD / 2); for (let s = 0; s < 4; s++) for (let j = -m; j <= m; j++) { const th = s * Math.PI / 2, rad = half(i) - 1.0, off = j * MOD; lp.push(Math.sin(th) * rad + Math.cos(th) * off, -(i + 1) * H + 0.3, -Math.cos(th) * rad + Math.sin(th) * off); } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lamps = new THREE.Points(lg, new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime,uPx; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float d=clamp(-position.y/${DEPTH.toFixed(1)},0.,1.); vA=smoothstep(.26,.55,d)*(.8+.2*sin(uTime*7.+position.x*3.+position.z)); gl_PointSize=min(uPx*900./-mv.z,uPx*90.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float core=smoothstep(.16,.02,d), halo=pow(max(1.-d,0.),3.)*.35; gl_FragColor=vec4((vec3(1.,.86,.55)*core+vec3(1.,.42,.1)*halo)*vA,1.); }`,
  })); lamps.frustumCulled = false; scene.add(lamps);

  // Water: planar reflection bent by moving noise.
  const size = 2 * half(TIERS - 1);
  const water = new Reflector(new THREE.PlaneGeometry(size, size), {
    textureWidth: lowEnd ? 384 : 768, textureHeight: lowEnd ? 384 : 768, clipBias: 0.003,
    shader: {
      name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uNoise: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse,uNoise; uniform float uTime; varying vec4 vUv; varying vec3 vW;
        void main(){ vec2 a=texture2D(uNoise,vW.xz*.035+uTime*.006).rg-.5, b=texture2D(uNoise,vW.zx*.11-uTime*.011).rg-.5; vec2 w=a*.9+b*.45;
          vec4 uv=vUv; uv.xy+=w*.07*uv.w; vec3 refl=texture2DProj(tDiffuse,uv).rgb; vec3 v=normalize(cameraPosition-vW);
          float f=.22+.78*pow(1.-max(dot(v,normalize(vec3(w.x*.25,1.,w.y*.25))),0.),2.2);
          gl_FragColor=vec4(mix(vec3(.010,.062,.058),refl,clamp(f,0.,1.)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  water.material.uniforms.uNoise.value = uniforms.uNoise.value;
  water.rotation.x = -Math.PI / 2; water.position.y = WATER_Y; scene.add(water);
  const still = new THREE.Mesh(water.geometry, new THREE.MeshBasicMaterial({ color: '#12403e' })); still.rotation.x = -Math.PI / 2; still.position.y = WATER_Y; scene.add(still);

  // Marigolds on the water.
  const flowers = new THREE.InstancedMesh(marigold(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#7a2600', emissiveIntensity: 0.5 }), 90);
  const fl = Array.from({ length: 90 }, () => { const a = r() * 6.28, d = Math.pow(r(), 0.6) * 14; return [Math.cos(a) * d, Math.sin(a) * d, 0.6 + r() * 0.8, r() * 6.28]; });
  flowers.frustumCulled = false; scene.add(flowers);

  // Birds crossing the opening.
  const bp = [], bi = [], bw = [];
  for (let i = 0; i < 26; i++) { const s = r(); for (const [v, w] of [[[0, 0, .5], 0], [[0, 0, -.5], 0], [[1.5, 0, -.2], 1], [[0, 0, .5], 0], [[-1.5, 0, -.2], 1], [[0, 0, -.5], 0]]) { bp.push(...v); bi.push(i + s, s); bw.push(w); } }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('seed', new THREE.Float32BufferAttribute(bi, 2)); bg.setAttribute('wing', new THREE.Float32BufferAttribute(bw, 1));
  const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime }, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 seed; attribute float wing; uniform float uTime; void main(){ float a=uTime*(.09+.05*seed.y)+seed.x*.23+seed.y*1.7; float R=20.+22.*fract(seed.x*.37); vec3 c=vec3(cos(a)*R,3.+13.*fract(seed.x*.71)+sin(uTime*.4+seed.x)*1.5,sin(a)*R*.7-26.); vec3 p=position; p.y+=wing*sin(uTime*(8.+3.*seed.y)+seed.x*5.)*.9; float q=-a; p.xz=mat2(cos(q),sin(q),-sin(q),cos(q))*p.xz; gl_Position=projectionMatrix*viewMatrix*vec4(c+p*.42,1.); }`,
    fragmentShader: `void main(){ gl_FragColor=vec4(.16,.10,.20,1.); }`,
  })); birds.frustumCulled = false; scene.add(birds);

  // Sky dome.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: uniforms.uNoise },
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; void main(){ vec3 d=normalize(vP); float h=max(d.y,0.); vec3 c=mix(vec3(.945,.788,.659),vec3(.90,.66,.60),smoothstep(0.,.22,h)); c=mix(c,vec3(.52,.50,.70),smoothstep(.15,.95,h)); float cl=texture2D(uNoise,d.xz/(d.y+.35)*.16).r; c=mix(c,vec3(1.,.90,.80),smoothstep(.52,.86,cl)*.55*smoothstep(.04,.35,h)); if(cameraPosition.y<${WATER_Y.toFixed(2)}) c*=smoothstep(.0,.06,d.y)*.9+.1; gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })); scene.add(sky);

  let wired = false; const paint = stoneMaterial(new THREE.Color('#e4481c'));
  return {
    stone, paint, water, lamps,
    wire(on) { stone.wireframe = paint.wireframe = on; uniforms.uWire.value = on ? 1 : 0; pre.polygonOffset = on; pre.needsUpdate = true; sky.visible = birds.visible = !on; wired = on; },
    update(t, camY, reflect) {
      uniforms.uTime.value = t; water.material.uniforms.uTime.value = t;
      water.visible = reflect && !wired; still.visible = !water.visible;
      if (camY < -25) { fl.forEach(([x, z, s, p], i) => { dummy.position.set(x + Math.sin(t * 0.13 + p) * 0.5, WATER_Y + 0.05 + Math.sin(t * 0.9 + p) * 0.03, z + Math.cos(t * 0.11 + p) * 0.5); dummy.rotation.set(0, p + t * 0.05, 0); dummy.scale.set(s, s * 0.6, s); dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix); }); flowers.instanceMatrix.needsUpdate = true; }
    },
  };
}

// A cloth screen on a rod that unrolls as the visitor arrives.
export function buildCloth(w, h, texture) {
  const g = new THREE.Group(), u = { map: { value: texture }, uReveal: { value: 0 }, uTime: uniforms.uTime, uSize: { value: new THREE.Vector2(w, h) }, uGlow: { value: 1 }, uFlat: { value: 0 }, uVideo: { value: 0 } };
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 48, 28), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, transparent: true,
    vertexShader: `uniform float uReveal,uTime,uFlat; uniform vec2 uSize; varying vec2 vUv; varying float vS;
      void main(){ vUv=uv; float d=1.-uv.y; float e=min(d,uReveal); vec3 p=position; p.y=uSize.y*.5-e*uSize.y;
        float amp=.20*d*(1.-uFlat); float ph=uv.x*5.5+d*2.2-uTime*1.15; p.z+=sin(ph)*amp+sin(uv.x*13.-uTime*1.7)*amp*.22; vS=cos(ph)*amp;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float uReveal,uGlow,uVideo; uniform vec2 uSize; varying vec2 vUv; varying float vS;
      void main(){ if(1.-vUv.y>uReveal+.002) discard; vec2 b=min(vUv,1.-vUv)*uSize; vec2 px=fwidth(vUv*uSize); float edge=1.-min(smoothstep(.13-px.x,.13+px.x,b.x),smoothstep(.13-px.y,.13+px.y,b.y)); float rim=smoothstep(0.,px.x*1.5,b.x); vec2 iuv=(vUv-.13/uSize)/(1.-.26/uSize);
        vec3 c=texture2D(map,iuv).rgb; if(uVideo>.5) c=pow(c,vec3(2.2)); vec2 wv=vUv*uSize*34.; float weave=.97+.03*sin(wv.x*6.283)*sin(wv.y*6.283);
        c=mix(c,vec3(.95,.36,.03),edge)*weave*(1.+vS*.7); if(!gl_FrontFacing) c=vec3(.20,.07,.03);
        gl_FragColor=vec4(c*uGlow,rim);
        #include <colorspace_fragment>
      }`,
  })); cloth.frustumCulled = false; g.add(cloth);
  const brass = new THREE.MeshStandardMaterial({ color: '#8a5a24', roughness: 0.45, metalness: 0.5, emissive: '#3a1c05' }), cy = new THREE.CylinderGeometry(1, 1, 1, 14);
  const rod = new THREE.Mesh(cy, brass); rod.rotation.z = Math.PI / 2; rod.scale.set(0.11, w + 1.2, 0.11); rod.position.y = h / 2 + 0.05; g.add(rod);
  for (const s of [-1, 1]) { const rope = new THREE.Mesh(cy, brass); rope.scale.set(0.03, 4, 0.03); rope.position.set(s * w * 0.42, h / 2 + 2, 0); g.add(rope); }
  const roll = new THREE.Mesh(cy, new THREE.MeshStandardMaterial({ color: '#e0701c', roughness: 0.9, emissive: '#5a1c02' })); roll.rotation.z = Math.PI / 2; g.add(roll);
  return { group: g, u, set(rev) { u.uReveal.value = rev; const rad = 0.09 + 0.34 * Math.sqrt(1 - rev); roll.scale.set(rad, w + 0.04, rad); roll.position.set(0, h / 2 - rev * h, 0.05); } };
}
