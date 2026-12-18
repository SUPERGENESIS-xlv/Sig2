# components/3d — the scene room

React Three Fiber pieces for the candy spiral and its fields.

- `UnderwaterEnvironment.tsx` provides a reusable underwater volume for an
  existing React Three Fiber `<Canvas>`: depth fog, procedural animated
  caustics, deterministic suspended bubbles, and a normalized current input.
  `/underwater-demo` is its interactive visual preview. Rendering is synthetic;
  it does not represent measured ocean data. See
  [`docs/underwater-rendering.md`](../../docs/underwater-rendering.md) for run
  instructions, replay-adapter decisions, and package status.
- `CandySpiralScene.tsx` is the stage. Its bottom-right buttons switch spirals, auto-spin, orbit, and (on the animal field) **MR Demo**.
- `AnimalIndicators.tsx` holds the animal field's instruments: the Kuramoto ring, the seven-point vortex, the synapse radar, the log-spiral arrow.
- **Demo mode** (`demo` prop): `MRMeasureScreen.tsx` hangs a large measurement screen behind the field and the vortex follows a toy spring-and-engine model
  (`lib/animalDemoRack.json`, made by `kaggle/lego_circuit/make_demo_json.py`). Real series are not replaced unless the button is on.
  The screen's drawing is in `mrScreenDraw.ts`, plain canvas 2D, so it can be checked on its own.
- The demo data is seeded toy data. It is not market data.
