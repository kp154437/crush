# SkyGlow — Romantic Drone Light Show Studio

SkyGlow is a single-page browser application that simulates a cinematic nighttime aerial drone light show using a custom high-performance HTML5 Canvas 3D particle engine, off-thread Web Worker image processing, and a synthesized Web Audio ambient soundscape.

## Features

- **Custom 3D Drone Swarm Engine (`1,500 – 6,000` Drones)**
  - Pre-rendered quantized radial glow sprite cache with additive blending (`lighter`) for smooth 60 FPS performance.
  - Spatially coherent target pairing so formations morph in sweeping ribbons instead of tangled paths.
  - Spring-damper flight physics with launch waves, swirl arcs, and realistic hover micro-drift.
- **5-Act Choreographed Show**
  1. **Celestial Sphere** — Staggered launchpad liftoff into a rotating 3D Fibonacci sphere with dual tilted orbital rings.
  2. **Memory Portrait** — Supports three visual styles (`Sky Portrait` softly feathered HD portrait framed by animated halo drones, `LED Dots` matrix, and `Glow Sketch`) for **any uploaded image** (`PNG`, `JPG`, `WebP`, `SVG`), plus 4 curated sky art presets (`Blooming Rose`, `Moonlight Couple`, `Diamond Rings`, `Crescent Crown`).
  3. **Eternal Heart** — Volumetric 3D heart with a subtle, casual starlight inner note (`"hey, just because — THOUGHT OF YOU :)"`) and rhythmic pulse.
  4. **Sky Dedication** — Personalized recipient name and romantic message rendered onto a gentle 3D sky arc with framing stars.
  5. **Grand Finale** — Royal trio flower bouquet (center 3D Stargazer lily, twin layered roses, and golden ribbon bow) accompanied by rising mortar sky fireworks (chrysanthemum, willow, ring & heart bursts) with water reflections.
- **Music Studio & Romantic Soundtracks**
  - Dedicated **Music** tab with 3 built-in synthesized romantic soundtracks (`Romantic Piano`, `Dreamy Strings`, `Starlight Box`), master volume control, custom audio file upload (`MP3`, `WAV`, `M4A`), and optional shareable direct audio URL (`mp3`/`ogg`) embedded in `#zshow=` links.
- **Save Show & Shareable Cross-Device Link (Zero Backend)**
  - Always-visible **Save Show** and **Share Link** footer inside the Studio drawer (plus top HUD **Share**). Saves your draft in `localStorage` and encodes your dedication name, romantic message, color palette, timing, music preset/URL, preset art, or compressed uploaded photo (`deflate-raw` + WebP/JPEG) into a compact `#zshow=...` URL that works across laptops and mobile phones with no server or database.
  - The bundled portrait in `assets/20261030_103945.jpg` is used by default and referenced by path in saved drafts and share links rather than recompressed into browser storage.
  - Recipients who open a shared link experience a locked, full-screen **Viewer Mode** with studio controls hidden, showing only the choreographed show transitions, audio toggle, fullscreen, and replay.
- **Studio Controls & Atmosphere**
  - Interactive 3D camera orbit (drag) and zoom (scroll), plus optional subtle automatic camera drift.
  - Waterfront skyline silhouette, procedural twinkling starfield, and real-time shimmering water reflections.
  - Color palette switcher (`Rose & Gold`, `Midnight Gold`, `Aurora`, `Celestial`).
  - **Cinema Mode** (`H`) for distraction-free viewing, **PNG Frame Capture**, **Fullscreen**, and synthesized **Web Audio** ambient pad & transition chimes.

## Project Structure

```text
├── index.html                        # Application layout and studio HUD
├── style.css                         # Dark glassmorphism theme and responsive styling
├── script.js                         # 3D drone swarm engine, renderer, audio & director
├── workers/
│   └── image-processing-worker.js    # Off-thread Sobel edge + serpentine point-cloud sampler
├── assets/                           # Optional user assets
└── README.md                         # Project documentation
```

## Running Locally

You can open `index.html` directly in any modern browser (the image sampler automatically falls back to main-thread execution if `file://` restricts Web Workers), or serve it via any static HTTP server to enable the dedicated Web Worker:

```bash
npx serve .
```

## Keyboard Shortcuts

- `Space` — Play / Pause show
- `1` – `5` — Jump directly to Act 1 – 5
- `H` — Toggle Cinema Mode (hide/show studio UI)
- `R` — Reset camera perspective
- `Drag` / `Scroll` — Orbit and zoom 3D sky view

## Deployment (Vercel / Netlify)

SkyGlow has zero build steps, no backend, and no external dependencies:

- **Netlify**: Drag and drop the project folder onto Netlify Drop, or connect the repository with publish directory `.`.
- **Vercel**: Run `vercel` in the project root or import the repository as a static site (no build command required).
