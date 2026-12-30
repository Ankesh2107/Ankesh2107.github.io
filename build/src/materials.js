// Physically based materials: photographed colour, normal and packed AO/roughness/metalness maps.
// The canyon has no texture coordinates, so its maps are projected from three sides and blended.
import * as THREE from 'three';
import { WATER_Y } from './terrain.js';

export const uniforms = { uTime: { value: 0 }, uNoise: { value: null }, uSky: { value: new THREE.Color('#f1c9a8') }, uWire: { value: 0 }, uLite: { value: 0 } };
const DEPTH = -WATER_Y, loader = new THREE.TextureLoader(), waits = [];

// Loads one set. Every map is filtered smoothly, with mipmaps for the distance.
function set(name, { small, anisotropy }) {
  const get = (map, color) => {
    let ok; waits.push(new Promise(r => ok = r));
    const t = loader.load(`assets/textures/${name}-${map}${small ? '-s' : ''}.webp${new URL(import.meta.url).search}`, ok, undefined, ok);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = anisotropy;
    if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  return { color: get('color', true), normal: get('normal'), arm: get('arm') };
}

let sets;
export function loadSets({ lowEnd, anisotropy }) {
  const o = { small: lowEnd, anisotropy: Math.min(lowEnd ? 2 : 4, anisotropy) }, s = { small: true, anisotropy: 4 };
  sets = { rock: set('rock', o), sand: set('sand', o), linen: set('linen', s), metal: set('metal', s) };
  return Promise.all(waits);
}

// For objects that have their own texture coordinates.
export function mapped(name, options, repeat = [1, 1]) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, ...options }), s = sets[name];
  const use = t => { const c = t.clone(); c.repeat.set(...repeat); return c; };
  // Clones share the picture, but each has to be told when it arrives.
  Promise.all(waits).then(() => { m.map = use(s.color); m.normalMap = use(s.normal); m.aoMap = m.roughnessMap = m.metalnessMap = use(s.arm); for (const t of [m.map, m.normalMap, m.aoMap]) t.needsUpdate = true; m.needsUpdate = true; });
  return m;
}

// Carved stone, painted letters and, with `ground`, the canyon and the dunes.
export function stone({ color = '#ffffff', ground = false, scale = 0.2, roughness = 1, bump = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  m.defines = { ...m.defines, SCALE: scale.toFixed(3), BUMP: bump.toFixed(2) }; if (ground) m.defines.GROUND = 1;
  m.customProgramCacheKey = () => `stone${ground}${scale}${bump}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { rA: { value: sets.rock.color }, rN: { value: sets.rock.normal }, rM: { value: sets.rock.arm }, sA: { value: sets.sand.color }, sN: { value: sets.sand.normal }, sM: { value: sets.sand.arm } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;\n#ifdef GROUND\nattribute vec3 info; varying vec3 vInfo;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);
        #ifdef GROUND
          vInfo = info;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp; varying vec3 vWn; uniform sampler2D uNoise, rA, rN, rM, sA, sN, sM; uniform vec3 uSky; uniform float uTime, uWire, uLite;
        #ifdef GROUND
          varying vec3 vInfo;
        #endif
        vec3 pAlbedo, pArm, pBend; float pDamp;
        // Adds one projected side of a texture set, weighted. Gradients are taken outside the branch.
        void side(sampler2D A, sampler2D N, sampler2D M, vec2 uv, vec2 dx, vec2 dy, float w, int axis, float flip) {
          if (w < 0.01) return; uv.x *= flip; dx.x *= flip; dy.x *= flip;
          pAlbedo += w * textureGrad(A, uv, dx, dy).rgb; pArm += w * textureGrad(M, uv, dx, dy).rgb;
          vec2 n = (textureGrad(N, uv, dx, dy).xy * 2.0 - 1.0) * w; n.x *= flip;
          pBend += axis == 0 ? vec3(0.0, n.y, n.x) : axis == 1 ? vec3(n.x, 0.0, n.y) : vec3(n.x, n.y, 0.0);
        }
        float noise(vec2 p) { return texture2D(uNoise, p).r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gn = normalize(vWn), bw = pow(abs(gn), vec3(9.0)); bw /= bw.x + bw.y + bw.z; bw = max(bw - 0.12, 0.0); bw /= bw.x + bw.y + bw.z;  // mostly one side, two at the seams
        float dist = length(vWp - cameraPosition), detail = (1.0 - smoothstep(70.0, 170.0, dist)) * (1.0 - uLite), sand = 0.0; pDamp = 0.0;
        // Blended like the photo maps: jumping from one side to the next draws a jagged line along every ledge.
        float n1 = dot(bw, vec3(noise(vWp.zy * 0.021), noise(vWp.xz * 0.021), noise(vWp.xy * 0.021)));
        float n2 = dot(bw, vec3(noise(vWp.zy * 0.11 + 0.3), noise(vWp.xz * 0.11 + 0.3), noise(vWp.xy * 0.11 + 0.3)));
        vec3 q = vWp * SCALE, qx = dFdx(q), qy = dFdy(q), tint = vec3(1.0), rise = vec3(0.0);
        #ifdef GROUND
          sand = smoothstep(-5.5, 0.5, vWp.y) * smoothstep(0.35, 0.8, gn.y);
        #endif
        pAlbedo = pArm = pBend = vec3(0.0);
        if (detail > 0.0) {
          float rk = 1.0 - sand;
          side(rA, rN, rM, q.zy, qx.zy, qy.zy, bw.x * rk, 0, sign(gn.x)); side(rA, rN, rM, q.xy, qx.xy, qy.xy, bw.z * rk, 2, sign(gn.z)); side(rA, rN, rM, q.xz, qx.xz, qy.xz, bw.y * rk, 1, 1.0);
          #ifdef GROUND
            mat2 turn = mat2(0.85, 0.52, -0.52, 0.85) * 0.62; side(sA, sN, sM, turn * q.xz, turn * qx.xz, turn * qy.xz, sand, 1, 1.0);
          #endif
        }
        // The photo only adds variation: divide by its average, so the canyon keeps its own colours.
        vec3 mean = mix(vec3(0.6376,0.3564,0.1746), vec3(0.2831,0.2384,0.1946), sand);
        vec3 grain = mix(vec3(1.0), pAlbedo / max(mean, vec3(0.02)), detail);
        pArm = mix(mix(vec3(1.0, 0.86, 0.0), vec3(1.0, 0.92, 0.0), sand), pArm, detail);
        #ifdef GROUND
          float b = vInfo.x + (n2 - 0.5) * 0.9, e = 0.35;
          float w1 = noise(vec2(b * 0.021, 0.37)), w2 = noise(vec2(b * 0.093, 0.71)), w3 = noise(vec2(b * 0.41, 0.13)), w4 = noise(vec2((b + e) * 0.41, 0.13)), w5 = noise(vec2(b * 1.3 + n1 * 0.2, 0.55));
          vec3 rockC = mix(vec3(0.50, 0.150, 0.070), vec3(0.80, 0.375, 0.165), smoothstep(0.25, 0.7, w1));
          rockC = mix(rockC, vec3(0.93, 0.62, 0.36), smoothstep(0.56, 0.80, w2) * 0.75);
          rockC = mix(rockC, vec3(0.34, 0.095, 0.075), smoothstep(0.44, 0.22, w2) * 0.6);
          rockC *= (0.86 + 0.28 * w3) * (0.88 + 0.24 * w5);
          float varnish = smoothstep(0.55, 0.8, noise(vec2((vWp.x + vWp.z) * 0.035, vWp.y * 0.007))) * (1.0 - bw.y); rockC *= 1.0 - 0.35 * varnish;
          vec3 sandC = mix(vec3(0.74, 0.37, 0.175), vec3(0.88, 0.545, 0.31), n1);
          tint = mix(rockC, sandC, sand) * (0.88 + 0.22 * n2);
          rise.y = (w4 - w3) * 2.6 * (1.0 - sand);                                   // each layer of rock catches the light on its edge
          pDamp = smoothstep(${(WATER_Y + 5).toFixed(2)}, ${WATER_Y.toFixed(2)}, vWp.y + n2 * 2.0); tint *= mix(vec3(1.0), vec3(0.34, 0.46, 0.40), pDamp);
        #else
          tint *= 0.90 + 0.20 * n2;
        #endif
        diffuseColor.rgb *= tint * mix(vec3(1.0), grain, 0.85);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * mix(pArm.g, 0.22 + 0.25 * n2, pDamp * 0.85), 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * pArm.b;')
      .replace('#include <normal_fragment_maps>', `vec3 wn = normalize(gn + (pBend * BUMP * (1.0 - 0.6 * pDamp) + rise) * detail);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`)
      // The sky lights every side. Dry stone hardly reflects, so its mirror image is only read where the rock is wet or carved.
      .replace('#include <lights_fragment_maps>', `
        #if defined(USE_ENVMAP) && defined(STANDARD)
          irradiance += getIBLIrradiance(geometryNormal);
          #ifdef GROUND
            if (pDamp > 0.01) radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * pDamp;
          #else
            radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
          #endif
        #endif`)
      .replace('#include <aomap_fragment>', `float ao = mix(1.0, pArm.r, detail);
        #ifdef GROUND
          ao *= mix(0.35, 1.0, vInfo.y);
        #endif
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;`)
      .replace('#include <opaque_fragment>', `
        float dp = clamp(-vWp.y / ${DEPTH.toFixed(2)}, 0.0, 1.0), below = step(vWp.y, -0.01);
        #ifdef GROUND
          outgoingLight *= mix(0.6, 1.0, vInfo.y);
        #endif
        outgoingLight *= mix(vec3(1.0), vec3(0.36, 0.45, 0.62), pow(dp, 0.75));
        #ifdef GROUND
          // Lamplight: baked per point, then shaped by the same normals and AO as the sun.
          float flick = 0.92 + 0.08 * sin(uTime * 5.0 + floor(vWp.x * 0.12) * 2.1 + floor(vWp.y * 0.2) * 1.7);
          float shape = clamp(1.0 + 1.5 * (wn.y - gn.y) + 0.5 * (dot(wn, gn) - 1.0), 0.25, 2.2) * ao;
          outgoingLight += diffuseColor.rgb * vec3(1.0, 0.50, 0.17) * vInfo.z * smoothstep(0.24, 0.5, dp) * flick * 2.1 * shape;
        #endif
        float haze = (1.0 - exp(-max(dist - 95.0, 0.0) * 0.0060)) * (1.0 - below * 0.8);
        #ifndef GROUND
          haze *= 0.25;
        #endif
        outgoingLight = mix(outgoingLight, uSky, haze);
        if (uWire > 0.5) outgoingLight = mix(mix(vec3(0.95, 0.36, 0.14), vec3(1.0, 0.66, 0.30), vWn.y * 0.5 + 0.5), vec3(0.03, 0.015, 0.06), clamp(1.0 - exp(-dist * 0.010), 0.0, 0.78));
        #include <opaque_fragment>`);
  };
  return m;
}
