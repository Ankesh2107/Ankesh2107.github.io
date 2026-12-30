import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseLines, minutes } from './src/roster.js';

import { ShaderChunk } from 'three';
import { softShadows } from './src/light.js';
import { Spring } from './src/motion.js';
import { buildTerrain, WATER_Y } from './src/terrain.js';
import { maskTone } from './src/post.js';
const root = new URL('../site/', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const airports = JSON.parse(readFileSync(new URL('src/airports.json', import.meta.url), 'utf8'));
const pages = ['index.html', ...readdirSync(new URL('work/', root), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => `work/${d.name}/index.html`)];

test('the parser gives the same flights as the published one', () => {
  for (const c of JSON.parse(readFileSync(new URL('roster-cases.json', import.meta.url), 'utf8'))) assert.deepEqual(parseLines(c.lines), c.flights, c.name);
});

test('the sample roster on the page is consistent', () => {
  const flights = parseLines(read('index.html').match(/<textarea[^>]*>([^<]*)/)[1].split('\n'));
  assert.equal(flights.length, 5);
  for (const f of flights) {
    assert.equal((minutes(f.arrTime) - minutes(f.depTime) + 1440) % 1440, minutes(f.flightTime), f.flightNumber);
    assert.ok(airports[f.departure] && airports[f.arrival]);
  }
});

test('every local link and file on every page exists', () => {
  assert.equal(pages.length, 4);
  for (const page of pages) {
    const base = new URL(page, root);
    for (const [, ref] of read(page).matchAll(/\b(?:href|src|poster)="([^"]+)"/g)) {
      if (/^(https?:|mailto:)/.test(ref)) continue;
      const url = new URL(ref, base), id = url.hash.slice(1); url.hash = '';
      const file = url.pathname.endsWith('/') ? new URL('index.html', url) : url;
      assert.ok(existsSync(file), `${page} -> ${ref}`);
      if (id) assert.ok(readFileSync(file, 'utf8').includes(`id="${id}"`), `${page} -> ${ref}`);
    }
  }
});

test('the soft shadow filter still fits the installed three.js', () => {
  const chunk = ShaderChunk.shadowmap_pars_fragment, soft = softShadows(chunk);
  assert.notEqual(soft, chunk); assert.equal(soft.match(/wu\[\d\] \* wv/g).length, 9); assert.equal(soft.match(/directionalShadowMap/g).length, chunk.match(/directionalShadowMap/g).length);
});

test('film tone mapping still skips the project screens', async () => {
  const { OutputShader } = await import('three/examples/jsm/shaders/OutputShader.js'); assert.notEqual(maskTone(OutputShader.fragmentShader), OutputShader.fragmentShader);
});

test('springs land in the same place at any frame rate', () => {
  const run = (fps, damping) => { const s = new Spring(0, 1.7, damping); let peak = 0; for (let i = 0; i < fps; i++) peak = Math.max(peak, s.step(1, 1 / fps)); return [s.value, peak]; };
  for (const damping of [0.13, 0.72, 1]) assert.ok(Math.abs(run(20, damping)[0] - run(144, damping)[0]) < 1e-9);
  assert.ok(run(144, 1)[1] <= 1); assert.ok(run(144, 0.72)[1] > 1.02);
  const stall = new Spring(0, 3, 0.13); for (let i = 0; i < 50; i++) stall.step(1, 5); assert.ok(Math.abs(stall.value - 1) < 0.01);
});

test('the canyon grows its lamps and grass in the open', () => {
  const { lamps, grass } = buildTerrain({ around: 576, up: 300 });
  assert.ok(lamps.length / 3 > 150, 'lamps'); assert.ok(grass.length / 3 > 300, `grass ${grass.length / 3}`); assert.ok(grass.every(Number.isFinite));
  for (let i = 1; i < grass.length; i += 3) assert.ok(grass[i] > WATER_Y + 2);
});
