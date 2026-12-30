import * as THREE from 'three';
import { buildLight } from './light.js';
import { buildPost } from './post.js';
import { Spring, gust } from './motion.js';
import { buildWell, buildName, buildCloth, shared, H, half, WATER_Y } from './well.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t), smooth = t => t * t * t * (t * (t * 6 - 15) + 10), band = (a, b, v) => clamp((v - a) / (b - a));

const stops = $$('.stop'), film = $('.stop.film'), FRAMES = 110;
let renderer, stopped = false;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }); } catch { fallback(); }
function fallback() { stopped = true; root.classList.remove('gl', 'in-well', 'below'); root.classList.add('flat', 'ready'); root.dataset.tone = 'dark'; $('.xray').hidden = true; $('#built').hidden = true; $('[data-xray]').hidden = true; $$('.copy, .hero-copy, .end').forEach(e => e.removeAttribute('style')); }
if (renderer) start();

function start() {
  const lowEnd = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  let W = root.clientWidth, VH = innerHeight, portrait = W / VH < 0.9, dpr = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt((lowEnd ? 0.8e6 : 1.4e6) / (W * VH)));
  renderer.setPixelRatio(dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a1622'); const cam = new THREE.PerspectiveCamera(42, 1, 0.3, 1200); cam.layers.enable(1);
  const light = buildLight(scene, renderer, { lowEnd, onChange() { dirty = 3; } });
  const well = buildWell(scene, { lowEnd, anisotropy: renderer.capabilities.getMaxAnisotropy(), onChange() { dirty = 3; renderer.shadowMap.needsUpdate = true; } });
  let name = buildName(well.paint, portrait); scene.add(name);
  const post = buildPost(renderer, scene, cam, { lowEnd }), resize = () => { renderer.setPixelRatio(dpr); renderer.setSize(W, VH, false); post.setSize(W, VH, dpr); };
  if (location.search === '?perf') window.__scene = scene, window.__post = post, window.__ride = () => ({ sy, scrollY, tilt: bank.value, look: lookX.value, roll: cloths.map(c => +c.roll.value.toFixed(3)), swing: cloths.map(c => +c.swing.value.toFixed(3)) }), window.__perf = n => { const gl = renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { post.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); };

  // ---- cloth screens ----
  const loader = new THREE.TextureLoader(), prep = t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  const filmCanvas = document.createElement('canvas'); filmCanvas.width = 880; filmCanvas.height = 440;
  const fctx = filmCanvas.getContext('2d', { alpha: false }), filmTex = prep(new THREE.CanvasTexture(filmCanvas)); filmTex.generateMipmaps = false; filmTex.minFilter = THREE.LinearFilter;
  const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none' });
  const wait = []; well.terrain.catch(fallback); light.catch(e => console.warn('The sky did not load', e)); well.maps.then(() => { dirty = 3; });
  const cloths = stops.map((el, i) => {
    const L = i + 1, tier = 3 * L - 1, theta = i * Math.PI / 2, tall = el.dataset.kind === 'video', isFilm = el === film;
    const w = tall ? 4.3 : isFilm ? 12 : 10.8, h = tall ? 7.64 : isFilm ? 6 : 5.74;
    let tex;
    if (isFilm) tex = filmTex; else { tex = prep(loader.load($('img', el).getAttribute('src'))); if (i < 2) wait.push(tex); }
    const c = buildCloth(w, h, tex), rad = half(tier + (tall ? 2 : 1)) - 2.0, y = -tier * H - (tall ? -0.3 : isFilm ? 0.15 : 0.5) - h / 2;
    c.group.position.set(Math.sin(theta) * rad, y, -Math.cos(theta) * rad); c.group.rotation.y = -theta; c.set(0); scene.add(c.group);
    return { ...c, w, h, rad, y, theta, tall, el, isFilm, roll: new Spring(0), swing: new Spring(0, 0.3, 0.13) };
  });

  // ---- camera poses: angle around the well, radius, height, pitch ----
  let poses = [], keys = [], indexTop = 1e9;
  function dist(c, share) { const f = portrait ? 60 : 42, vis = c.w / share, byW = vis / (2 * Math.tan(f * Math.PI / 360) * (W / VH)); return Math.max(byW, c.h / (portrait ? 0.46 : 0.74) / (2 * Math.tan(f * Math.PI / 360))); }
  function layout() {
    W = root.clientWidth; VH = innerHeight; const p = W / VH < 0.9; if (p !== portrait) { portrait = p; scene.remove(name); name = buildName(well.paint, portrait); scene.add(name); renderer.shadowMap.needsUpdate = true; }
    resize(); cam.aspect = W / VH;
    const fov = portrait ? 60 : 42;
    poses = [portrait ? { theta: 0, r: -52, y: 52, pitch: -0.50, fov: 50, ox: 0, oy: 0 } : { theta: 0, r: -46, y: 40, pitch: -0.52, fov: 42, ox: 0, oy: 0 }];
    cloths.forEach((c, i) => {
      const side = i % 2 ? 1 : -1, share = portrait ? 0.9 : c.tall ? 0.24 : 0.46;
      poses.push({ theta: c.theta, r: c.rad - dist(c, share), y: c.y + (portrait ? 0 : 0.5), pitch: portrait ? 0 : -0.03, fov, ox: portrait ? 0 : side * (c.tall ? 0.16 : 0.19), oy: portrait ? 0.19 : 0 });
    });
    const last = cloths.at(-1);
    poses.push({ theta: last.theta, r: -12, y: WATER_Y + 2.2, pitch: portrait ? 0.02 : 0.06, fov: portrait ? 72 : 52, ox: 0, oy: 0 }, { theta: last.theta, r: -9, y: WATER_Y + 2.6, pitch: 1.12, fov: portrait ? 84 : 74, ox: 0, oy: 0 });
    const top = e => e.getBoundingClientRect().top + scrollY, k = [{ a: 0, b: VH * 0.12 }];
    for (const s of stops) k.push({ a: top(s), b: top(s) + s.offsetHeight - VH });
    const c = $('#contact'), ct = top(c); k.push({ a: ct - VH * 0.1, b: ct + VH * 0.15 }, { a: ct + VH * 1.15, b: ct + c.offsetHeight - VH });
    keys = k; indexTop = $('#try').offsetTop; dirty = 3;
  }

  const P = {}, fields = ['theta', 'r', 'y', 'pitch', 'fov', 'ox', 'oy'];
  function sample(y) {
    let i = 0; while (i < keys.length - 1 && y >= keys[i + 1].a) i++;
    const cur = keys[i], nxt = keys[i + 1]; let t = 0;
    if (nxt && y > cur.b) t = smooth(clamp((y - cur.b) / (nxt.a - cur.b)));
    const A = poses[i], B = poses[i + 1] || A;
    for (const f of fields) P[f] = lerp(A[f], B[f], t);
    if (i > 0 && i <= stops.length) { const s = Math.sin(Math.PI * t); P.r -= s * Math.min(9, Math.max(0, (A.r + B.r) / 2 + 9)); P.pitch -= s * 0.16; }
    P.i = i; P.t = t; P.hold = clamp((y - cur.a) / Math.max(1, cur.b - cur.a));
    if (cloths[i - 1]?.isFilm && t === 0) { // push into the film, then back out
      const c = cloths[i - 1], push = smooth(band(0.04, 0.2, P.hold)) * (1 - smooth(band(0.93, 1, P.hold)));
      P.r = lerp(P.r, c.rad - dist(c, portrait ? 0.98 : 0.86), push); P.ox *= 1 - push; P.oy *= 1 - push; P.pitch *= 1 - push; P.push = push;
    } else P.push = 0;
  }

  // ---- film frames, loaded only when the visitor gets near ----
  const frames = []; let loading = false, shown = -1;
  function loadFrames() {
    if (loading) return; loading = true; let next = 0; const order = [];
    for (const step of [8, 4, 2, 1]) for (let i = 0; i < FRAMES; i += step) if (!order.includes(i)) order.push(i);
    const pull = () => { if (next >= order.length) return; const i = order[next++], im = new Image(); im.decoding = 'async'; im.onload = () => { frames[i] = im; shown = -1; dirty = 2; pull(); }; im.onerror = pull; im.src = `assets/film/d/${String(i).padStart(3, '0')}.webp`; };
    for (let k = 0; k < 6; k++) pull();
  }
  function drawFrame(want) {
    let i = want; for (let d = 0; d < FRAMES; d++) { if (frames[want - d]) { i = want - d; break; } if (frames[want + d]) { i = want + d; break; } }
    if (i === shown || !frames[i]) return; shown = i; fctx.drawImage(frames[i], 0, 0, 880, 440); filmTex.needsUpdate = true;
  }
  let videoOn = false;
  function tiptoe(near) {
    const c = cloths.find(c => c.tall); if (!c || reduced) return;
    if (near && !videoOn) { videoOn = true; if (!video.src) { video.src = 'assets/film/tiptoe.mp4'; video.addEventListener('playing', () => { if (c.u.map.value.isVideoTexture) return; const vt = new THREE.VideoTexture(video); c.u.uVideo.value = 1; vt.generateMipmaps = false; vt.minFilter = THREE.LinearFilter; c.u.map.value = vt; }, { once: true }); } video.play().catch(() => { }); }
    else if (!near && videoOn) { videoOn = false; video.pause(); }
  }

  // ---- interface that follows the camera ----
  const gauge = $$('.gauge a'), inners = stops.map(s => $('.copy', s)), depthEl = $('#depth'), hero = $('.hero-copy'), contact = $('#contact .end');
  let lastI = -1;
  function ui(y) {
    const s = sampleActive(); if (s !== lastI) { lastI = s; gauge.forEach((g, i) => i === s - 1 ? g.setAttribute('aria-current', 'true') : g.removeAttribute('aria-current')); }
    root.dataset.tone = !xray && P.i === 0 && P.t < 0.32 ? 'light' : 'dark'; 
    root.classList.toggle('in-well', P.i > 0 && P.i <= stops.length && scrollY < indexTop - VH);
    depthEl.textContent = Math.max(0, Math.round(-cam.position.y));
    hero.style.opacity = 1 - ease(band(0, 0.16, P.i === 0 ? P.t : 1)); hero.style.visibility = hero.style.opacity === '0' ? 'hidden' : '';
    inners.forEach((el, i) => {
      const n = i + 1; let v = 0;
      if (P.i === n) v = P.t > 0 ? 1 - band(0, 0.12, P.t) : 1; else if (P.i === n - 1) v = band(0.86, 1, P.t);
      if (cloths[i].isFilm) v *= 1 - band(0.05, 0.3, P.push);
      v = ease(v); stops[i].style.setProperty('--v', v.toFixed(3)); el.style.opacity = v; el.style.transform = `translate3d(0,${(1 - v) * 24}px,0)`; el.style.visibility = v < 0.01 ? 'hidden' : '';
    });
    const e = P.i > stops.length + 1 ? 1 : P.i === stops.length + 1 ? ease(band(0.8, 1, P.t)) : 0; contact.style.opacity = e; contact.style.visibility = e < 0.01 ? 'hidden' : '';
  }

  // ---- how it's built: the same scene as wires, with live numbers ----
  const panel = $('#built'), xbtn = $('.xray'), out = ['fps', 'tri', 'calls', 'res'].map(k => $('#b-' + k)); let xray = false, fps = 0, solid = 0, ticker;
  function setXray(on) {
    xray = on; well.wire(on); post.plain = on; root.classList.toggle('wired', on); panel.hidden = !on; xbtn.setAttribute('aria-expanded', on); xbtn.textContent = on ? 'Put the stone back' : 'How it’s built'; dirty = 3;
    clearInterval(ticker); if (on) { stats(); ticker = setInterval(stats, 500); }
  }
  function stats() { const { triangles, calls } = renderer.info.render, c = renderer.domElement; out[0].textContent = fps || 'counting'; out[1].textContent = (solid || triangles).toLocaleString('en'); out[2].textContent = calls; out[3].textContent = `${c.width} × ${c.height}`; }
  xbtn.addEventListener('click', () => setXray(!xray));
  $('[data-xray]').addEventListener('click', () => { jump(0); setXray(true); xbtn.focus({ preventScroll: true }); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && xray) setXray(false); });

  const sampleActive = () => P.t > 0.5 ? P.i + 1 : P.i;

  // ---- loop ----
  const floor = Math.min(dpr, innerWidth < 700 ? 1.2 : 0.75); let sy = scrollY, dirty = 3, mx = 0, my = 0, last = performance.now(), before = null, began = 0, slow = 0, count = 0;
  // The camera has weight: it takes a moment to get going, coasts to a stop, and leans into a turn.
  const ride = new Spring(scrollY, 1.7), lookX = new Spring(0, 0.55, 0.85), lookY = new Spring(0, 0.55, 0.85), bank = new Spring(0, 0.8, 0.7), nod = new Spring(0, 0.8, 0.7), arrive = new Spring(reduced ? 1 : 0, 0.3);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / W - 0.5; my = e.clientY / VH - 0.5; } }, { passive: true });
  addEventListener('resize', layout);
  document.fonts?.ready.then(layout);

  // The lens follows the subject: the name, then each screen, then the sky.
  const subject = new THREE.Vector3(), aim = i => { if (i > stops.length + 1) return 60; const c = cloths[Math.min(i, stops.length) - 1]; if (c) subject.copy(c.group.position); else subject.set(0, 5, -66); return Math.max(2, -subject.applyMatrix4(cam.matrixWorldInverse).z); };
  function focusOn() { cam.updateMatrixWorld(); const lens = i => i === 0 ? 0.0035 : i > stops.length ? 0.0025 : 0.007; post.focus(lerp(aim(P.i), aim(Math.min(P.i + 1, poses.length - 1)), P.t), lerp(lens(P.i), lens(P.i + 1), P.t) * (1 - P.push)); }

  function frame(now) {
    if (stopped) return; requestAnimationFrame(frame);
    const gap = now - last, dt = Math.min(0.1, gap / 1000); last = now;
    sy = reduced || Math.abs(scrollY - sy) > VH * 6 || (Math.abs(scrollY - sy) < 0.3 && Math.abs(ride.velocity) < 4) ? ride.snap(scrollY) : ride.step(scrollY, dt);
    const below = scrollY > indexTop - 40; root.classList.toggle('below', below); if (below) root.classList.remove('in-well');
    if (sy >= indexTop && !dirty) return; // the well is out of sight
    dirty = Math.max(0, dirty - 1);
    sample(sy); const time = now / 1000;
    let { theta, r, y, pitch, fov, ox, oy } = P;
    if (began && arrive.value < 0.9999) { const far = 1 - arrive.step(1, dt), h = P.i === 0 ? 1 - P.t : 0; y += far * 46 * h; r -= far * 26 * h; pitch -= far * 0.24 * h; }
    let tilt = 0;
    if (!reduced) {
      const free = 1 - P.push, moved = before && dt > 0 ? [(theta - before[0]) / dt, (y - before[1]) / dt] : [0, 0]; before = [theta, y];
      tilt = bank.step(clamp(moved[0] * 0.035, -0.028, 0.028), dt) * free; pitch += (nod.step(clamp(moved[1] * 0.0016, -0.03, 0.03), dt) + Math.sin(time * 0.31 + 2) * 0.0012) * free;
      theta += (lookX.step(mx, dt) * 0.05 + Math.sin(time * 0.23) * 0.0016) * free; pitch -= lookY.step(my, dt) * 0.03 * free; y += Math.sin(time * 0.37) * 0.07 + Math.sin(time * 0.61 + 1.3) * 0.045;
    }
    cam.position.set(Math.sin(theta) * r, y, -Math.cos(theta) * r); cam.rotation.set(pitch, -theta, tilt, 'YXZ');
    cam.fov = fov; cam.setViewOffset(W, VH, ox * W, oy * VH, W, VH); cam.updateProjectionMatrix();
    cloths.forEach((c, i) => {
      const n = i + 1, near = Math.abs(P.i + P.t - n); let goal = near < 0.42 ? 1 : near < 1.5 && P.i + P.t > n ? 1 : 0;
      c.group.visible = near < 2.6; if (c.isFilm) c.u.uFlat.value = P.push;
      if (reduced) { c.set(goal); return; } if (!c.group.visible) { c.set(c.roll.snap(goal), c.swing.snap(0)); return; }
      // The roll drops, reaches the end of its cloth, bounces a little and sets the whole sheet swinging. The wind does the rest.
      const { roll, swing } = c; roll.hz = goal ? 0.6 : 1; roll.damping = goal ? 0.72 : 1; roll.step(goal, dt);
      if (roll.value > 1) { if (roll.velocity > 0.05) swing.velocity += roll.velocity * 0.9; roll.value = 1; roll.velocity *= -0.25; } if (roll.value < 0) roll.snap(0);
      const g = gust(c.group.position.x, c.group.position.z, time); swing.step((g - 0.65) * 0.5, dt); c.set(roll.value, swing.value * (1 - P.push), 0.55 + 0.7 * g);
    });
    if (P.i + P.t > stops.length - 3) loadFrames();
    if (P.i === stops.length) drawFrame(Math.round(band(0.1, 0.95, P.hold) * (FRAMES - 1))); else drawFrame(P.i < stops.length ? 0 : FRAMES - 1);
    tiptoe(Math.abs(P.i + P.t - (stops.length - 1)) < 0.6);
    well.update(reduced ? 0 : now / 1000, y, P.i > stops.length || (P.i === stops.length && (portrait || P.t > 0.25))); well.lamps.material.uniforms.uPx.value = renderer.getPixelRatio() * VH / 900;
    focusOn(); renderer.info.reset(); post.render(); if (!xray && !dirty) solid = renderer.info.render.triangles; ui(sy);
    // If this device cannot keep up, draw fewer pixels, then leave out contact shadows and focus, then fewer pixels again.
    if (began && now - began > 3400 && gap < 400) { // a longer gap is a paused tab, not a slow device
      slow += dt; if (++count === 40) { if (slow / 40 > 0.0215 && (dpr > floor || post.full)) { if (post.full && dpr <= Math.max(floor, 0.95)) post.full = false; else { dpr = Math.max(floor, dpr * 0.85); resize(); } } fps = Math.round(40 / slow); root.dataset.fps = fps; slow = count = 0; } }
  }

  layout(); renderer.shadowMap.needsUpdate = true;
  const ready = Promise.all([...wait.map(t => new Promise(r => { const c = () => t.image ? r() : setTimeout(c, 60); c(); })), Promise.all([well.terrain, well.models, well.maps, light.catch(() => { })]).then(() => { renderer.setRenderTarget(post.target); const c = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); return c; }).catch(() => { })]);
  const opened = Promise.race([ready, new Promise(r => setTimeout(r, 7000))]).then(() => new Promise(done => requestAnimationFrame(t => { last = t; frame(t); requestAnimationFrame(t2 => { began = t2; root.classList.add('ready'); done(); }); })));
  $('#gl').addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });

  // Links into the well need a place on the camera's path, not the top of a section.
  function jump(top) { scrollTo({ top, behavior: 'instant' }); sy = ride.snap(scrollY); before = null; dirty = 3; }
  function go(hash) {
    const el = hash.length > 1 && document.getElementById(hash.slice(1)); if (!el || stopped) return false;
    const top = el.getBoundingClientRect().top + scrollY;
    if (hash === '#top') jump(0); else if (hash === '#contact') jump(top + el.offsetHeight - VH * 1.02); else if (el.matches('.stop')) jump(top + VH * (el === film ? 0.05 : 0.15)); else return false;
    return true;
  }
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && go(a.hash)) { e.preventDefault(); history.replaceState(null, '', a.hash === '#top' ? location.pathname : a.hash); } });
  if (location.hash) { const land = () => go(location.hash); if (document.readyState === 'complete') land(); else addEventListener('load', () => setTimeout(land), { once: true }); document.fonts?.ready.then(() => setTimeout(land));
    // The browser's own jump to the anchor can come last, so land once more when the scene opens, unless the visitor has moved.
    let moved = false; for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { moved = true; }, { once: true, passive: true });
    opened.then(() => setTimeout(() => { if (!moved) land(); }, 50)); }
}
