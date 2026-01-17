# Proun Generator

A small single-page web app that generates El Lissitzky–inspired vector compositions (Proun-style) using pure HTML, CSS, and JavaScript. The output is SVG, so you can download crisp, scalable artwork.

## Features

- Adjustable shape count, overall scale, and 3D depth
- Choose palette (presets or custom hex list)
- Layered geometry: beams, circles, crosses, accent bars, drop shadows
- Occasional pseudo-3D extrusions for added depth (tunable)
- One-click SVG download
- Responsive, no build step required

## Usage

1. Open `index.html` in a modern browser (no build or server needed).
2. Tweak **Seed**, **Shapes**, **Scale**, **3D Depth**, and **Palette** (pick preset or enter custom comma-separated hex colors). Click **Regenerate** to explore new compositions.
3. Click **Download SVG** to save the current artwork.

## Development notes

- Everything is vanilla; edit `main.js`, `styles.css`, and `index.html` as desired.
- The generator uses a simple seeded PRNG (`mulberry32`) so the same seed produces identical output.

## Inspirations

- El Lissitzky's Proun series — spatial ambiguity, bold diagonals, crisp contrasts.

Enjoy exploring Constructivist space! ✦
