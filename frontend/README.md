# Sig2 Frontend Prototype

This self-contained Next.js app contains the Fairy/Cure-OS interface and its
local demos. It was brought over from the ChartUI frontend so the Sig2 `sg2`
branch contains the current UI work without replacing the Sig2 repository root.

## Run locally

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000/fairy-console` for the navigation console.

The local demo API and frontend can be started together from this directory
with `docker compose up --build`; the Unity Android build container is an
optional profile documented in [Unity Docker notes](docs/fairy-unity-docker.md).
Unity builds require an activated license file and are not needed to run the
web UI.

## Main interface routes

- `/fairy-console` — Fairy co-driver, search/controller toolbelt, and local UI.
- `/fairy-console/land` — appearance, reader-display, and motion settings.
- `/fairy-console/eternal-chess` — slow collision-guarded 3D screensaver with
  emerald/sapphire crystal skulls, a looping Fairy GIF, and an optional 15-second
  WebM capture.
- `/fairy-console/nfc-demo` — local receipt-flow preview.
- `/underwater-demo` — synthetic underwater rendering preview.

These are prototypes: controller and sensor hardware, external AI credentials,
vehicle control, and production Sig2 receipt verification are not enabled by
these screens. See [the full frontend notes](CHARTUI-README.md) and
[the Sig2/Cure-OS design notes](docs/fairy-driver-navigation-console.md).
