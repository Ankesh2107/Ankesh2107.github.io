// The finishing passes: contact shadows, focus, glow and ACES film tone mapping.
// The canyon is drawn once. Its depth is kept, and every pass reads that instead of drawing the scene again,
// which is what the stock BokehPass does. (three.js r188 no longer has an SSAO or SSR pass.)
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = 'uniform sampler2D tDepth; uniform vec2 uClip; float viewZ(vec2 p){ float d = texture2D(tDepth, p).x; return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }'; // metres ahead of the camera
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
const target = options => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...options });

// Alpha carries a mask: 1 is lit by the scene, 0 is a project screen, which keeps its own colours to the end.
class ScenePass extends Pass {
  constructor(scene, camera, samples) { super(); this.scene = scene; this.camera = camera; this.needsSwap = false; this.target = target({ samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); }
  setSize(w, h) { this.target.setSize(w, h); }
  render(renderer) { renderer.setRenderTarget(this.target); renderer.render(this.scene, this.camera); }
}

// Ambient obscurance: how much rock crowds each point, from twelve depth samples at half size, then smoothed along surfaces.
class ContactPass extends Pass {
  constructor(from, clip) {
    super(); this.from = from; this.on = true; this.a = target({ format: THREE.RGFormat }); this.b = target({ format: THREE.RGFormat });
    const tDepth = { value: from.target.depthTexture }, uClip = { value: clip };
    this.find = quad({ tDepth, uClip, uInverse: { value: from.camera.projectionMatrixInverse }, uScale: { value: 1 }, uTexel: { value: new THREE.Vector2() }, uAspect: { value: 1 } }, `varying vec2 vUv; ${DEPTH} uniform mat4 uInverse; uniform float uScale, uAspect; uniform vec2 uTexel;
      vec3 at(vec2 p){ vec4 q = uInverse * vec4(p * 2.0 - 1.0, 1.0, 1.0); return q.xyz / -q.z * viewZ(p); }
      void main(){
        vec3 p = at(vUv); float z = -p.z; if (z > 170.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
        vec3 r = at(vUv + vec2(uTexel.x, 0.0)) - p, l = p - at(vUv - vec2(uTexel.x, 0.0)), u = at(vUv + vec2(0.0, uTexel.y)) - p, d = p - at(vUv - vec2(0.0, uTexel.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        const float R = 1.5; float reach = min(R * uScale / z, 0.09), turn = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837)))), sum = 0.0;
        for (int i = 0; i < 12; i++) {
          float k = (float(i) + 0.5) / 12.0, a = turn + float(i) * 2.39996; vec3 v = at(vUv + vec2(cos(a) / uAspect, sin(a)) * k * reach) - p; float dd = dot(v, v);
          float f = max(1.0 - dd / (R * R), 0.0); sum += f * f * max(dot(v, n) - 0.02 - 0.0012 * z, 0.0) / (sqrt(dd) + 0.02);
        }
        float ao = clamp(1.0 - 8.0 * sum / 12.0, 0.0, 1.0); gl_FragColor = vec4(mix(ao, 1.0, smoothstep(90.0, 170.0, z)), z, 0.0, 1.0);
      }`);
    this.blur = quad({ tAo: { value: null }, uStep: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D tAo; uniform vec2 uStep; void main(){ vec2 c = texture2D(tAo, vUv).rg; float s = c.r, w = 1.0;
      for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(tAo, vUv + uStep * float(i)).rg; float k = max(1.0 - abs(q.g - c.g) / (0.3 + 0.02 * c.g), 0.0) * (1.0 - abs(float(i)) * 0.2); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`);
    this.mix = quad({ tColor: { value: from.target.texture }, tAo: { value: this.a.texture }, tDepth, uClip, uHalf: { value: new THREE.Vector2() }, uOn: { value: 1 } }, `varying vec2 vUv; ${DEPTH} uniform sampler2D tColor, tAo; uniform vec2 uHalf; uniform float uOn; void main(){ vec4 c = texture2D(tColor, vUv);
      if (uOn > 0.5 && c.a > 0.01) { float z = viewZ(vUv), s = 0.0, w = 0.0001;
        for (int i = 0; i < 4; i++) { vec2 q = texture2D(tAo, vUv + (vec2(i & 1, i >> 1) - 0.5) * uHalf).rg; float k = 1.0 / (0.02 + abs(q.g - z)); s += q.r * k; w += k; }
        float ao = mix(1.0, s / w, c.a); c.rgb *= mix(ao, 1.0, 0.45 * smoothstep(0.5, 1.6, max(c.r, max(c.g, c.b)))); } // direct sun fills most of it
      gl_FragColor = c; }`);
  }
  setSize(w, h) {
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2); this.a.setSize(hw, hh); this.b.setSize(hw, hh); this.texel = [1 / hw, 1 / hh];
    this.find.material.uniforms.uTexel.value.set(1 / w, 1 / h); this.find.material.uniforms.uAspect.value = w / h; this.mix.material.uniforms.uHalf.value.set(1 / hw, 1 / hh);
  }
  render(renderer, write) {
    const [x, y] = this.texel; this.mix.material.uniforms.uOn.value = +this.on;
    if (this.on) {
      this.find.material.uniforms.uScale.value = this.from.camera.projectionMatrix.elements[5] / 2;
      renderer.setRenderTarget(this.a); this.find.render(renderer);
      for (const [from, to, sx, sy] of [[this.a, this.b, x, 0], [this.b, this.a, 0, y]]) { this.blur.material.uniforms.tAo.value = from.texture; this.blur.material.uniforms.uStep.value.set(sx, sy); renderer.setRenderTarget(to); this.blur.render(renderer); }
    }
    renderer.setRenderTarget(write); this.mix.render(renderer);
  }
}

// Depth of field: blur grows with distance from the subject. Sharp, nearer things never smear into what is behind them.
class FocusPass extends Pass {
  constructor(from, clip) {
    super(); this.uniforms = { tColor: { value: null }, tDepth: { value: from.target.depthTexture }, uClip: { value: clip }, uFocus: { value: 20 }, uAperture: { value: 0 }, uSize: { value: new THREE.Vector2() } };
    this.quad = quad(this.uniforms, `varying vec2 vUv; ${DEPTH} uniform sampler2D tColor; uniform float uFocus, uAperture; uniform vec2 uSize;
      float blur(float z){ return min(max(abs(z - uFocus) / z - 0.06, 0.0) * uAperture, 0.0065) * uSize.y; } // radius in pixels
      void main(){ vec4 c = texture2D(tColor, vUv); float z = viewZ(vUv), r = blur(z); gl_FragColor = c; if (r < 0.5 || c.a < 0.5) return;
        vec3 s = c.rgb; float w = 1.0;
        for (int i = 0; i < 12; i++) { float k = sqrt((float(i) + 0.5) / 12.0) * r, a = float(i) * 2.39996; vec2 p = vUv + vec2(cos(a), sin(a)) * k / uSize; float q = viewZ(p), g = q > z * 0.97 ? 1.0 : smoothstep(k - 1.0, k, blur(q)); s += min(texture2D(tColor, p).rgb, vec3(6.0)) * g; w += g; }
        gl_FragColor = vec4(mix(c.rgb, s / w, smoothstep(0.5, 1.2, r)), c.a); }`);
  }
  setSize(w, h) { this.uniforms.uSize.value.set(w, h); }
  render(renderer, write, read) { this.uniforms.tColor.value = read.texture; renderer.setRenderTarget(write); this.quad.render(renderer); }
}

export function buildPost(renderer, scene, camera, { lowEnd }) {
  const clip = new THREE.Vector2(camera.near, camera.far), composer = new EffectComposer(renderer, target()), view = new ScenePass(scene, camera, lowEnd ? 4 : 2), contact = new ContactPass(view, clip), focus = new FocusPass(view, clip);
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.32, 0.55, 1.5), output = new OutputPass();
  // Glow adds light where the mask is 1 and leaves the mask alone, and film tone mapping only goes where the mask is 1.
  Object.assign(bloom.blendMaterial, { blending: THREE.CustomBlending, blendSrc: THREE.DstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  output.material.fragmentShader = maskTone(output.material.fragmentShader);
  for (const p of [view, contact, focus, bloom, output]) composer.addPass(p);
  let full = !lowEnd, plain = false; const apply = () => { contact.on = full && !plain; focus.enabled = full && !plain; bloom.enabled = !plain; }; apply();
  return {
    passes: { view, contact, focus, bloom, output }, target: view.target,
    get full() { return full; }, set full(v) { full = v; apply(); },
    set plain(v) { plain = v; apply(); },                                   // the wire view is shown as it is
    focus(distance, aperture) { focus.uniforms.uFocus.value = distance; focus.uniforms.uAperture.value = aperture; },
    setSize(w, h, ratio) { composer._pixelRatio = ratio; composer.setSize(w, h); },
    render() { composer.render(0); },
  };
}

export function maskTone(shader) {
  return shader.replace('gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );', 'gl_FragColor.rgb = mix( clamp( gl_FragColor.rgb, 0.0, 1.0 ), ACESFilmicToneMapping( gl_FragColor.rgb ), clamp( gl_FragColor.a, 0.0, 1.0 ) ); gl_FragColor.a = 1.0;');
}
