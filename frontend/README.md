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
  emerald/sapphire crystal skulls, a Nomad Matrix-style local clock, an
  in-page board link, a looping Fairy GIF, and an optional 15-second WebM capture.
- `/fairy-console/f1-field-test` — local driving simulator with a real F1
  archive and OpenF1 live-timing connector.
- `/fairy-console/nfc-demo` — local receipt-flow preview.
- `/underwater-demo` — synthetic underwater rendering preview.

## F1 session data

The F1 field-test page uses the OpenF1 REST API through the same-origin
`/api/f1` route:

- `mode=sessions&year=2026` lists race sessions from 2023 onward.
- `mode=archive&sessionKey=11436` returns a real session classification and
  driver/team metadata.
- `mode=replay&sessionKey=11436&drivers=3,4` returns actual lap timestamps for
  two selected drivers. In the field-test UI, choose P1/P2 or the two classified
  drivers of a constructor, then load the pair into Handling retest. Playback
  supports seeking, ten-second rewind/forward, and 1×–60× speed.
- `mode=live` checks the latest session and, while a session is active, polls
  recent intervals. OpenF1 historical data is free; live telemetry requires
  an OpenF1 subscription. Set `OPENF1_API_KEY` in the server environment to
  enable it. Do not expose it through a `NEXT_PUBLIC_` variable.

The page includes a downloadable JSON snapshot of the 2026 Abu Dhabi race at
[`data/f1/2026-abu-dhabi-results.json`](data/f1/2026-abu-dhabi-results.json).
It is a local dataset fallback and is labeled separately from API responses.
The historical replay uses official lap start times and lap durations to move
two cars on a schematic track. It does not contain GPS trajectories and is not
a geographically accurate reconstruction of the circuit. The independent
synthetic handling test remains available in the same panel.

These are prototypes: controller and sensor hardware, external AI credentials,
vehicle control, and production Sig2 receipt verification are not enabled by
these screens. See [the full frontend notes](CHARTUI-README.md) and
[the Sig2/Cure-OS design notes](docs/fairy-driver-navigation-console.md).
