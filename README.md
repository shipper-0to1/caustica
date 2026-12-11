# Caustica

**Interactive catastrophe optics & light caustics laboratory.**

Real-time 2D wave propagation with hard obstacles, refractive regions, and coherent sources. Explore interference, focusing, folds, and cusps — the geometry of light caustics — entirely in the browser.

![Caustica](https://img.shields.io/badge/status-experimental-7c5cff) ![License](https://img.shields.io/badge/license-MIT-blue)

## Why this exists

Caustics are the bright curves and surfaces where light focuses: the dancing patterns on the bottom of a swimming pool, the cusp of a coffee-cup reflection, gravitational lensing arcs. They are singularities of the optical mapping — folds and cusps in the language of catastrophe theory (Thom, Arnold, Berry & Upstill).

Most demos stop at the double-slit. Caustica lets you *build* the phase landscapes that produce higher-order caustics and watch the wave field respond in real time.

## Features

- **Second-order finite-difference wave solver** with mild absorbing layers near the domain edges
- **Hard Dirichlet obstacles** (walls / slits) and **soft refractive regions** (lenses, phase screens)
- **Live sources** — place additional coherent emitters by clicking the field
- Three visualization modes: **Intensity**, bipolar **Field**, and approximate **Phase**
- Presets:
  - Classic double-slit interference
  - Refractive “lens” focusing a wavefront
  - Stepped phase screen that generates fold / cusp caustics
  - Free field for experimentation
- Frequency and gain controls; pause / reset

## Quick start

```bash
npm install
npm run dev
```

Open the local URL. Click the canvas to drop extra sources. Switch presets in the sidebar.

```bash
npm run build   # production build
npm run preview
```

## Technical notes

The core engine (`src/lib/wave.ts`) advances the 2D wave equation

$$u_{tt} = c^2(\mathbf{x})\,\nabla^2 u$$

with a standard centered second-order scheme. Local wave speed is lowered inside soft obstacles to approximate a refractive index. A simple position-dependent damping near the borders reduces reflections. The solver is intentionally CPU-friendly (Float32Arrays, no allocations in the hot loop) so it runs smoothly at ~60 fps on a 320×240 grid with a few substeps per frame.

This is a pedagogical / exploratory instrument, not a production optics package. Numerical dispersion and the approximate PML mean quantitative accuracy is limited; the qualitative formation of interference fringes, focusing, and caustic envelopes is the point.

## Roadmap (ideas)

- Angular-spectrum / Fresnel propagator option for free-space segments
- Interactive freeform phase-screen editor (draw the cubic or higher catastrophe)
- Ray overlay for the geometric-optics skeleton of the caustic
- Export of field snapshots and space-time diagrams
- WebGPU path for larger grids and 3D

## License

MIT
