// The canyon: rock shading, lamps, water, models, cloth screens. Its shape comes from terrain.js.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import letters from '../letters.json';
import { addProps } from './models.js';

import { H, S0, WATER_Y, half } from './terrain.js';
export { H, WATER_Y, half };

const DEPTH = -WATER_Y, STONE = new THREE.Color('#ffffff');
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

// One material for the ground and for the painted name. `rock` adds the coloured layers and baked light.
export function stoneMaterial(color = STONE, rock = false) {
  const m = new THREE.MeshLambertMaterial({ color });
  if (rock) m.defines = { ROCK: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;\n#ifdef ROCK\nattribute vec3 info; varying vec3 vInfo;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);
        #ifdef ROCK
          vInfo = info;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp; varying vec3 vWn; uniform sampler2D uNoise; uniform vec3 uSky; uniform float uTime, uWire;
        #ifdef ROCK
          varying vec3 vInfo;
        #endif
        float tri(vec3 p, vec3 w){ return texture2D(uNoise, p.zy).r * w.x + texture2D(uNoise, p.xz).r * w.y + texture2D(uNoise, p.xy).r * w.z; }
        float gRelief; vec3 gBlend;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vWn)), vec3(4.0)); bw /= bw.x + bw.y + bw.z; gBlend = bw;
        float near = 1.0 - smoothstep(18.0, 95.0, length(vWp - cameraPosition));
        vec3 sharp = bw.y > 0.55 ? vWp.xzy : bw.x > bw.z ? vWp.zyx : vWp.xyz;
        float n1 = texture2D(uNoise, sharp.xy * 0.021 + sharp.z * 0.013).r, n2 = tri(vWp * 0.16 + 0.3, bw), n3 = near > 0.0 ? mix(0.5, textureGrad(uNoise, sharp.xy * 0.75, dFdx(vWp.xy) * 0.75, dFdy(vWp.xy) * 0.75).r, near) : 0.5;
        #ifdef ROCK
          float b = vInfo.x + (n2 - 0.5) * 0.9, sand = smoothstep(-5.5, 0.5, vWp.y) * smoothstep(0.35, 0.8, vWn.y);
          float w1 = texture2D(uNoise, vec2(b * 0.021, 0.37)).r, w2 = texture2D(uNoise, vec2(b * 0.093, 0.71)).r, w3 = texture2D(uNoise, vec2(b * 0.41, 0.13)).r;
          vec3 rockC = mix(vec3(0.50, 0.150, 0.070), vec3(0.80, 0.375, 0.165), smoothstep(0.25, 0.7, w1));
          rockC = mix(rockC, vec3(0.93, 0.62, 0.36), smoothstep(0.56, 0.80, w2) * 0.75);
          rockC = mix(rockC, vec3(0.34, 0.095, 0.075), smoothstep(0.44, 0.22, w2) * 0.6);
          float w4 = texture2D(uNoise, vec2(b * 1.3 + n1 * 0.2, 0.55)).r; rockC *= 0.90 + 0.2 * w4; rockC *= 0.86 + 0.28 * w3;
          float varnish = smoothstep(0.55, 0.8, texture2D(uNoise, vec2((vWp.x + vWp.z) * 0.035, vWp.y * 0.007)).r) * (1.0 - bw.y);
          rockC *= 1.0 - 0.35 * varnish;
          float blow = texture2D(uNoise, vWp.xz * 0.018).r;
          vec2 dir = vec2(0.52, 0.85); float rp = sin(dot(vWp.xz, dir) * 5.2 + blow * 26.0 + n2 * 2.5);
          float ripple = rp * near * smoothstep(0.75, 0.97, vWn.y);
          vec3 sandC = mix(vec3(0.74, 0.37, 0.175), vec3(0.88, 0.545, 0.31), n1) * (1.0 + ripple * 0.05);
          diffuseColor.rgb *= mix(rockC, sandC, sand) * (0.86 + 0.20 * n2 + 0.08 * n3);
          gRelief = mix(w3 * 0.24 + w4 * 0.10 + n2 * 0.12 + n3 * 0.022, ripple * 0.018 + n3 * 0.012, sand);
          float damp = smoothstep(${(WATER_Y + 5).toFixed(2)}, ${WATER_Y.toFixed(2)}, vWp.y + n2 * 2.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.46, 0.38), damp);
        #else
          diffuseColor.rgb *= 0.74 + 0.22 * n1 + 0.24 * n2 + 0.12 * n3; gRelief = n2 * 0.12 + n3 * 0.05;
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); float hx = dFdx(gRelief), hy = dFdy(gRelief);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2);
          float keep = near; normal = normalize(mix(normal, normalize(abs(det) * normal + g), keep)); }`)
      .replace('#include <opaque_fragment>', `
        float dp = clamp(-vWp.y / ${DEPTH.toFixed(2)}, 0.0, 1.0), below = step(vWp.y, -0.01);
        #ifdef ROCK
          outgoingLight *= mix(0.45, 1.0, vInfo.y);
        #endif
        outgoingLight *= mix(vec3(1.0), vec3(0.36, 0.45, 0.62), pow(dp, 0.75));
        #ifdef ROCK
          float flick = 0.92 + 0.08 * sin(uTime * 5.0 + floor(vWp.x * 0.12) * 2.1 + floor(vWp.y * 0.2) * 1.7);
          outgoingLight += diffuseColor.rgb * vec3(1.0, 0.50, 0.17) * vInfo.z * smoothstep(0.24, 0.5, dp) * flick * 2.0 * (0.45 + 2.3 * gRelief);
        #endif
        float dist = length(vWp - cameraPosition);
        float haze = (1.0 - exp(-max(dist - 95.0, 0.0) * 0.0060)) * (1.0 - below * 0.8);
        #ifndef ROCK
          haze *= 0.25;
        #endif
        outgoingLight = mix(outgoingLight, uSky, haze);
        if (uWire > 0.5) outgoingLight = mix(mix(vec3(0.95, 0.36, 0.14), vec3(1.0, 0.66, 0.30), vWn.y * 0.5 + 0.5), vec3(0.03, 0.015, 0.06), clamp(1.0 - exp(-dist * 0.010), 0.0, 0.78));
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
    const pts = sp.getPoints(20);
    (THREE.ShapeUtils.area(pts) < 0 ? shapes : holes).push(pts);
  }
  return shapes.map((pts, i) => { const s = new THREE.Shape(pts); if (i === 0) holes.forEach(h => s.holes.push(new THREE.Path(h))); return s; });
}

function word(text, cap, material) {
  const g = new THREE.Group(), k = cap / letters.cap; let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 560; continue; }
    const geo = new THREE.ExtrudeGeometry(letterShapes(letters.g[ch]), { depth: 3 / k, bevelEnabled: true, bevelSize: 0.16 / k, bevelThickness: 0.2 / k, bevelSegments: 4, curveSegments: 20 });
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
  g.position.set(0, -0.35, -(S0 + 12.5));
  return g;
}

export function buildWell(scene, { lowEnd, onChange }) {
  uniforms.uNoise.value = noiseTexture();
  const rock = stoneMaterial(STONE, true), r = rng(42), size = 62;

  // The ground arrives from the worker in sixteen slices, so the ones behind the camera are skipped.
  const lampGeo = new THREE.BufferGeometry(), ground = new THREE.Group(), wires = new THREE.Group(); wires.visible = false; scene.add(ground, wires);
  const terrain = new Promise((done, fail) => {
    const w = new Worker(new URL('rock.js' + new URL(import.meta.url).search, document.baseURI), { type: 'module' });
    w.onerror = fail; w.onmessage = ({ data: { sectors, cols, rows, lamps } }) => {
      const ix = new Uint16Array((cols - 1) * (rows - 1) * 6); let q = 0;
      for (let j = 0; j < rows - 1; j++) for (let c = 0; c < cols - 1; c++) { const a = j * cols + c, b = a + 1, d = a + cols, e = d + 1; if ((j + c) & 1) ix.set([a, b, d, b, e, d], q); else ix.set([a, b, e, a, e, d], q); q += 6; }
      const index = new THREE.BufferAttribute(ix, 1), wx = [], S = 4;
      for (let j = 0; j < rows; j += S) for (let c = 0; c < cols; c += S) { const a = j * cols + c; if (c + S < cols) wx.push(a, a + S); if (j + S < rows) wx.push(a, a + S * cols); if (c + S < cols && j + S < rows) wx.push(a, a + S * cols + S); }
      const wireIndex = new THREE.BufferAttribute(new Uint16Array(wx), 1);
      for (const { pos, nor, info } of sectors) {
        const g = new THREE.BufferGeometry(); g.setIndex(index);
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('info', new THREE.BufferAttribute(info, 3));
        const m = new THREE.Mesh(g, rock); m.castShadow = m.receiveShadow = true; ground.add(m);
        const wg = new THREE.BufferGeometry(); wg.setIndex(wireIndex); for (const k of ['position', 'normal', 'info']) wg.setAttribute(k, g.attributes[k]);
        wires.add(new THREE.LineSegments(wg, rock));
      }
      lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)); w.terminate(); onChange(); done(lamps);
    };
    w.postMessage(lowEnd ? { around: 576, up: 300 } : { around: 896, up: 400 });
  });

  const lamps = new THREE.Points(lampGeo, new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime,uPx; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); mv.xyz*=.985; float d=clamp(-position.y/${DEPTH.toFixed(1)},0.,1.); vA=smoothstep(.24,.5,d)*(.8+.2*sin(uTime*7.+position.x*3.+position.z)); gl_PointSize=min(uPx*1000./-mv.z,uPx*110.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float d=length(p); float halo=pow(max(1.-d,0.),2.6)*.5; gl_FragColor=vec4(vec3(1.,.42,.1)*halo*vA,1.); }`,
  })); lamps.frustumCulled = false; scene.add(lamps);

  // Water: planar reflection bent by moving noise.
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

  // Sky dome.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uNoise: uniforms.uNoise },
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; void main(){ vec3 d=normalize(vP); float h=max(d.y,0.); vec3 c=mix(vec3(.945,.788,.659),vec3(.90,.66,.60),smoothstep(0.,.22,h)); c=mix(c,vec3(.52,.50,.70),smoothstep(.15,.95,h)); float cl=texture2D(uNoise,d.xz/(d.y+.35)*.16).r; c=mix(c,vec3(1.,.90,.80),smoothstep(.52,.86,cl)*.55*smoothstep(.04,.35,h)); if(cameraPosition.y<${WATER_Y.toFixed(2)}) c*=smoothstep(.0,.06,d.y)*.9+.1; gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })); scene.add(sky);

  let wired = false, props; const paint = stoneMaterial(new THREE.Color('#e4481c')), carved = stoneMaterial(new THREE.Color('#d08a5c'));
  // The page works without the models, so a failed download only leaves the canyon empty.
  const models = terrain.then(spots => addProps(scene, { uniforms, stone: carved, lamps: spots, glow: lampGeo, random: r })).then(p => { props = p; if (wired) p.wire(true); onChange(); }).catch(e => console.warn('Models did not load', e));
  return {
    rock, paint, water, lamps, terrain, models,
    wire(on) { paint.wireframe = carved.wireframe = on; ground.visible = !on; wires.visible = on; props?.wire(on); uniforms.uWire.value = on ? 1 : 0; sky.visible = !on; wired = on; },
    update(t, camY, reflect) {
      uniforms.uTime.value = t; water.material.uniforms.uTime.value = t;
      water.visible = reflect && !wired; still.visible = !water.visible; props?.update(t, camY);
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
