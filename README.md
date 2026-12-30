# ankesh2107.github.io

My portfolio: a sandstone canyon you scroll down, with one project hung at each level. It's drawn live in the browser.

**[Open it](https://ankesh2107.github.io/)**

![The name Ankesh Rai in tall red letters on the rim of a deep sandstone canyon](site/og.jpg)

## How it works

- **The ground is code.** `build/src/terrain.js` takes one plane, wraps it up the canyon wall and out over the dunes, and shapes it with layered Simplex noise. It runs in a worker, so the page doesn't freeze while it works. Press *How it's built* on the page to see the wires and the live frame rate.
- **The objects are models.** `build/models/props.py` builds the pavilion, lamp, marigold and bird in Blender. They ship as one Draco-compressed `.glb` of about 150 KB, loaded with `GLTFLoader`.
- **The surfaces are physically based.** `build/src/materials.js` gives each one colour, normal, roughness, metalness and ambient occlusion maps. The canyon has no texture coordinates, so its maps are projected from three sides and blended.
- **The light is a photographed sky and one sun.** `build/src/light.js` turns an HDRI into light for every surface, so shaded rock picks up blue from above and warm sand from below. The sun casts soft shadows through a filter written for this scene, because three.js dropped its own. `build/textures/sky.py` makes the HDRI from two photographs.
- **The picture is finished like film.** `build/src/post.js` adds contact shadows in the crevices, glow around the flames, a lens that stays on the subject, and ACES tone mapping. The canyon is drawn once and every pass reuses its depth. A mask keeps the project screens out of all of it, so screenshots show their real colours. Phones and slow devices skip the shadows and the lens.
- **The scroll drives the camera.** Each section of the page is a stop on the camera's path (`build/src/main.js`). The text stays real HTML, so it can be selected, searched and read aloud.
- **Things have weight.** `build/src/motion.js` holds an exactly solved damped spring and one shared wind. The camera coasts and leans into turns, the screens drop, bounce and swing, and the same gusts bend the grass and the flames in their vertex shaders. With reduced motion switched on, all of it stays still.
- **The screens are cloth.** They unroll as you arrive and move in the wind. One of them plays a film, frame by frame, as you scroll.
- **It adapts.** If a device falls behind, the page draws fewer pixels. With no WebGL, or no JavaScript, it is a plain page with the same content. With reduced motion switched on, nothing moves by itself.
- **The roster is real.** The logbook demo runs the same parser as [overlapsai-parser-py](https://github.com/Ankesh2107/overlapsai-parser-py), checked against the same test cases.

## Run it

```bash
cd build
npm install
npm run build
npm test
python -m http.server 8030 --directory ../site
```

`site/` is what gets published. A push to `main` builds it, runs the tests and deploys it.

| Path | What it is |
|---|---|
| `site/index.html`, `site/style.css` | the main page |
| `build/src/` | the 3D scene, the scroll and the roster demo |
| `build/pages.mjs` | the text of the three case studies |
| `build/test.mjs` | tests for the parser, the sample roster and every local link |

The typeface is [Anek Latin](https://fonts.google.com/specimen/Anek+Latin), under the SIL Open Font License. The 3D library is [three.js](https://threejs.org). The rock, sand, linen and metal textures and the two sky photographs (Belfast Sunset and Goegap) are from [Poly Haven](https://polyhaven.com), released under CC0.
