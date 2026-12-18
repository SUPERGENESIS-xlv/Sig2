# Fairy NFC and Unity container prototype

## What this environment runs

- `docker-compose.yml` runs the Next.js frontend and a local-only Flask
  signature demo API. Both host ports bind to loopback.
- `services/sig2-demo-api` issues and verifies a sample receipt and a voice
  permission slot using Ed25519. The private key is generated in memory when
  the API starts; restart invalidates old demo signatures. The endpoint makes
  no call to an external voice provider.
- `unity/` is a minimal Unity 6000.0.23f1 Android project. Its deterministic
  15-second timeline is a replay fixture. The starter scene logs event labels;
  it does not read NFC hardware, train an AI model, or contact the API.
- `docker-compose.unity.yml` is a separate, opt-in headless Android build
  profile. It uses a GameCI `unityci/editor` image, not an interactive Unity
  Editor desktop. The Android image is several gigabytes and needs a valid
  Unity license already activated by the user.

The Ed25519 endpoint proves only that the local demo service can sign and
verify its own sample records. It is not a production Sig2 receipt issuer,
does not provide durable keys or trust anchors, and does not authorize an
actual voice API. `SHA-72` is not used as a signature.

## Run frontend and demo API with Docker

From the repository root:

```powershell
docker compose up --build
```

Open `http://127.0.0.1:3000/fairy-console/nfc-demo`, then select **15秒デモを再生**.
The screen calls the same-origin Next.js route, which proxies to the Compose
network's API service. The API is also available on `127.0.0.1:5001` for local
diagnostics.

The control-room prototype is available at
`http://127.0.0.1:3000/fairy-console/flightdeck`. Its session actions and route
search are local demonstrations; the route uses synthetic weights and no real
GPS, traffic, Unity runtime, account authentication, or vehicle control.

Without Docker, run the API in a Python environment after installing
`services/sig2-demo-api/requirements.txt`:

```powershell
$env:HOST = "127.0.0.1"
$env:PORT = "5001"
$env:SIG2_DEMO_MODE = "1"
python services/sig2-demo-api/app.py
```

In another terminal, run the frontend using Node.js 22:

```powershell
npm run dev
```

The local API key is ephemeral and stays in the server process. Do not expose
this demo service to a public network or put a Unity license, API key, or
signing key in a Docker build argument, image, or repository.

## Optional headless Unity Android build

Activate Unity in Unity Hub first and locate the resulting `Unity_lic.ulf`
file. In PowerShell, set its path without adding the license file to the
repository:

```powershell
$env:UNITY_LICENSE_PATH = "C:\ProgramData\Unity\Unity_lic.ulf"
docker compose -f docker-compose.unity.yml --profile unity run --rm unity-build
```

The default image is
`unityci/editor:ubuntu-6000.0.23f1-android-3`. To select a matching published
image, override `UNITY_EDITOR_IMAGE`. The image tag must match the editor
version in `unity/ProjectSettings/ProjectVersion.txt`. The activated license
is mounted read-only at Unity's Linux license location; it is not copied into
the image. The APK output is written to `artifacts/unity/Sig2FairyDemo.apk`.

The build is intentionally opt-in because Unity editor images are large and
license activation is account-specific. The current development machine has no
Docker or Unity executable, so the container build and APK have not been run
here.

## AI-modeling data boundary

The 15-second fixture is suitable for deterministic UI/replay checks, not as
evidence that a model is more accurate. Model evaluation needs an agreed task,
consented and labeled examples, a separate held-out evaluation set, and
measurable acceptance criteria. Do not add voice recordings or account/API
secrets to the fixture or video.

References:

- [GameCI Unity Docker images](https://game.ci/docs/docker/docker-images/)
- [GameCI license activation](https://game.ci/docs/github/activation/)
- [Unity command-line builds](https://docs.unity.com/en-us/engine/6000.7/manual/unity-editor/command-line-arguments/run-unity)
