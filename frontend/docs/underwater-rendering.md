# Underwater rendering foundation

## What exists in this branch

ChartUI already uses React 19, Next.js 15, Three.js, and React Three Fiber.
It has GPU shader scenes, point clouds, instanced geometry, camera fog, and a
`WATER` visual phase. The existing `WATER` phase is a palette/data category;
it is not a water-volume renderer.

This branch now includes:

- `components/3d/UnderwaterEnvironment.tsx`: a Canvas child with depth fog,
  animated procedural caustics, deterministic suspended bubbles, and a
  normalized current input.
- `app/underwater-demo/page.tsx`: a self-contained preview with a simple
  submersible, clarity and caustic controls.

The caustics and particles are synthetic visual effects, not a fluid
simulation, measured ocean data, or physically based light transport. The
component intentionally adds no rendering dependency.

## Run the preview

Use Node.js 22 for this branch. The current lockfile includes
`camera-controls@3`, which declares Node.js 22 or later; the installed Node.js
16 runtime is unsupported even if some TypeScript checks happen to pass.

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000/underwater-demo`. The current scene uses local
fixed parameters and does not require the Flask API or a market-data key.

## Replay and data integration

The rendering component accepts normalized visual inputs rather than world
coordinates:

- `current`: two signed values, clamped to `[-1, 1]`.
- `clarity` and `causticIntensity`: values clamped to `[0, 1]`.
- `bubbleCount`: clamped to `0..1500`.

The Sig2 `sig2.replay/1` contract supplies normalized controls, a scalar
environment `wind`, and `point_density`; it does not yet define underwater
water-quality measurements or a 3D ocean frame. Before connecting a replay,
add a versioned adapter and explicitly decide how scalar wind maps to the
renderer’s two-dimensional current, whether point density represents suspended
visual particles, and how the vehicle's control axes map into its physics.
Keep that adapter deterministic and pin its version in replay metadata.

Use REST to download a complete bounded replay and a fixed-step playback clock
for repeatable playback. A WebSocket is only needed for live sessions or remote
spectators. Do not let generated commentary change visual inputs, score, or
receipt contents.

Large point clouds should be separate assets with declared coordinate system,
units, bounds, and a cryptographic digest. Validate their size and provenance
before loading them; avoid embedding millions of points in replay JSON.

## Performance and visual validation

- Keep the bubble count bounded and the canvas pixel ratio capped for mobile.
- Prefer GPU attributes and instancing over allocating objects inside the
  frame loop.
- Dispose custom geometries and shader materials when scenes unmount.
- Test browser WebGL/WebGL2 support and show a useful fallback if unavailable.
- Check the scene on an actual GPU/browser and a mobile-sized viewport. A
  successful TypeScript/build check does not verify shader appearance or
  rendering performance.

## Package-distribution status

The target install commands are future goals, not available in this branch:

- `package.json` is named `chart-ui`, sets `"private": true`, and its
  `chartui` executable is a geometry/mesh CLI, not an installer for the web
  renderer. Publishing `npm install chartui` requires a deliberate public
  package name, exported API, included assets, supported Node range, and
  release process.
- There is no root `pyproject.toml` or `setup.py` for an `oracle-cure` Python
  distribution. `requirements.txt` is an application environment list, not a
  library package definition. A Python SDK should be split from the application,
  declare only its runtime dependencies, and publish versioned API schemas.
- `cure-os` is a broader OS/application packaging direction in this repo; it
  should not be implied to be a PyPI package until its build and release
  metadata exist.

Keep the renderer usable directly from this repository until those package
boundaries and names are chosen. Do not publish a package or reserve a public
name as part of this visual prototype.
