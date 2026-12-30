# ankesh2107.github.io

My portfolio: a stepwell you scroll down, with one project on each landing. It's drawn live in the browser, after Chand Baori in Rajasthan.

**[Open it](https://ankesh2107.github.io/)**

![The name Ankesh Rai in tall red letters on the rim of a deep stone stepwell](site/og.jpg)

## How it works

- **No 3D model files.** `build/src/well.js` places every step as a box. The stone, its damp edge and the lamplight are one small shader. Press *How it's built* on the page to see the wires and the live frame rate.
- **The scroll drives the camera.** Each section of the page is a stop on the camera's path (`build/src/main.js`). The text stays real HTML, so it can be selected, searched and read aloud.
- **The screens are cloth.** They unroll as you arrive and move in a slight wind. One of them plays a film, frame by frame, as you scroll.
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

The typeface is [Anek Latin](https://fonts.google.com/specimen/Anek+Latin), under the SIL Open Font License. The 3D library is [three.js](https://threejs.org).
