// All the light in the scene: a photographed sky (HDRI) and one sun. There is no flat ambient light.
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'; // RGBELoader's name since r180

// Three.js r182 removed PCFSoftShadowMap: it now falls back to five randomly turned samples, which show as dots
// on close rock. This puts a soft filter back: nine hardware-filtered reads weighted as a 5 x 5 tent, no noise.
const FILTER = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;[\s\S]*?\) \* 0\.2;/;
export function softShadows(chunk) { // test.mjs checks that this still finds its place after an update
  const taps = [0, 1, 2].flatMap(y => [0, 1, 2].map(x => `wu[${x}] * wv[${y}] * texture( shadowMap, vec3( at + vec2( ou[${x}], ov[${y}] ) / shadowMapSize, shadowCoord.z ) )`));
  return chunk.replace(FILTER, () => `
    vec2 uv = shadowCoord.xy * shadowMapSize, cell = floor( uv + 0.5 ), st = uv + 0.5 - cell, at = ( cell - 0.5 ) / shadowMapSize;
    vec3 wu = vec3( 4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x ), wv = vec3( 4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y );
    vec3 ou = vec3( ( 3.0 - 2.0 * st.x ) / wu.x - 2.0, ( 3.0 + st.x ) / 7.0, st.x / wu.z + 2.0 ), ov = vec3( ( 3.0 - 2.0 * st.y ) / wv.x - 2.0, ( 3.0 + st.y ) / 7.0, st.y / wv.z + 2.0 );
    shadow = ( ${taps.join(' + ')} ) / 144.0;`);
}

export function buildLight(scene, renderer, { lowEnd, onChange }) {
  THREE.ShaderChunk.shadowmap_pars_fragment = softShadows(THREE.ShaderChunk.shadowmap_pars_fragment);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow moves

  const sun = new THREE.DirectionalLight('#ffd3a0', 4.3), s = sun.shadow; sun.position.set(-78, 86, 74); sun.target.position.set(0, -14, -14);
  sun.castShadow = true; s.mapSize.setScalar(lowEnd ? 2048 : 4096);
  s.bias = lowEnd ? -0.0002 : -0.0001; s.normalBias = lowEnd ? 0.14 : 0.08; // more lets light in under the letters, less speckles the rock
  Object.assign(s.camera, { left: -92, right: 92, top: 80, bottom: -80, near: 10, far: 300 }); scene.add(sun, sun.target);

  // Made by textures/sky.py. PMREM blurs it once per roughness, so rough rock takes soft light and wet rock a reflection.
  const pm = new THREE.PMREMGenerator(renderer);
  return new HDRLoader().loadAsync('assets/sky.hdr' + new URL(import.meta.url).search).then(sky => {
    sky.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pm.fromEquirectangular(sky).texture; sky.dispose(); pm.dispose(); onChange();
  });
}
