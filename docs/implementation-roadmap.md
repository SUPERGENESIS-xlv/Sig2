# Sig2 implementation roadmap

## Purpose and current baseline

Sig2 is intended to explore immutable, timestamped game receipts and a
separately updateable ticket for a user's contact and authentication
destinations. The first experiment should be a small, understandable board-game
loop, not a production blockchain or quantum-computing service.

The checked-out `SUPERGENESIS-xlv/Sig2` repository currently contains a
README, a license, and concept images. It does **not** contain the Flask API,
Docker configuration, Unity client, QPU simulator, audit chain, or tests
described in the MENTE/QPU paper. Those claims may describe another codebase or
an earlier experiment; they have not been verified or copied into Sig2. Keep
the paper's built/planned labels scoped to the source repository and revision
where they were tested.

The RTF paper was reviewed. The accompanying `New Text Document (2).txt` at the
provided Desktop path is empty, so it adds no separate specification.

## Proposed first release

Build a local, reproducible vertical slice for replaying a normalized,
15-second game session:

1. A Flask API in Docker Compose serves a versioned replay contract and
   deterministic demo session.
2. Unity maps the same normalized axes to either live input or replay input,
   then applies them through a vehicle-specific adapter.
3. The server derives replay events from validated samples; Unity replays those
   events on the same timeline for repeatable visuals and commentary triggers.
4. The server validates a server-issued, single-use game challenge and score
   rules; a client-reported score alone is not trusted.
5. The server issues one immutable receipt per ticket per UTC day. A database
   uniqueness constraint and transaction enforce the limit even for
   simultaneous requests.
6. A ticket has a stable opaque ID and can update its verified contact or
   authentication destinations without rewriting past receipts.
7. Tests and a local demo run without an external chain, QPU account, or
   credentials. Start with fixed, reviewed commentary lines; add optional
   generated speech only after the event contract is stable.

### Architecture and data flow

```text
simulator / validated action log
             |
             v
Flask API + SQLite (Docker Compose)
  challenge and score validation
  normalized replay storage and event rules
  immutable receipt + digest
       | REST: replay, receipt, ticket
       | WebSocket: live state and event notifications (later phase)
       v
Unity
  input source -> normalized axes -> vehicle adapter -> game/replay scene
                                     -> event timeline -> avatar/audio layer
```

Treat each boundary as a versioned contract. Unity adapts raw controller input
and replay frames into the same normalized axis type; vehicle-specific code
maps those values into physics and animation. Do not send Unity world
coordinates as the cross-engine control contract. The initial coordinate
convention is `unity-y-up`; conversion to another engine's convention belongs
in its adapter.

The proposed first replay contract is
[`schemas/replay-session.schema.json`](../schemas/replay-session.schema.json),
with a small fixture at [`examples/replay-session.json`](../examples/replay-session.json).
It uses a 20 Hz sample rate, signed axes in `[-1, 1]`, throttle/brake and
environment density in `[0, 1]`, and a maximum 15-second session. Time is
integer milliseconds relative to replay start, not a client wall clock.
Validate the JSON Schema and also enforce semantic rules in code: frame times
must start at zero, advance exactly 50 ms without duplicates or gaps, match
`duration_ms`, and events must be ordered and fall within the session. Reject
NaN, infinity, unknown schema versions, and non-finite numeric values.

Keep high-volume point clouds out of the replay JSON. Refer to a versioned
asset by opaque ID and cryptographic digest in a later manifest, and stream or
download it separately. If a market series is used as a visual input, preserve
its provider, symbol, currency, and source timestamps as provenance; do not
silently treat prices as game-control truth or mix live market values into a
deterministic replay.

### Initial API contract (proposal)

- `POST /api/v1/challenges` — issue a short-lived, single-use challenge for a
  game session.
- `POST /api/v1/sessions` — create a session from a challenge and pinned
  game/ruleset version; return an opaque session ID.
- `POST /api/v1/sessions/{session_id}/result` — submit the normalized action
  log and final score for validation. A claimed score without a replayable
  action log or server-authoritative game simulation is experimental only.
- `GET /api/v1/replays/{replay_id}` — retrieve a validated, versioned replay
  JSON document; add bounded chunking only if measured payload size requires it.
- `POST /api/v1/commentary` — optional, rate-limited narration request that
  accepts a server-validated event ID and a bounded, privacy-filtered summary;
  it does not accept a score or change a receipt.
- `POST /api/v1/receipts` and `GET /api/v1/receipts/{receipt_id}` — issue and
  retrieve a signed receipt. A daily receipt may commit to multiple session
  digests rather than placing raw control data or contact information on a
  public ledger.
- `POST /api/v1/tickets` and a verified contact-update flow — create a ticket
  and change its destinations without exposing addresses in receipt IDs.
- `GET /healthz` — local/container readiness check.

For live updates, define one transport-neutral event envelope first, then
deliver it over WebSocket. A message contains `schema_version`, `session_id`,
monotonic `seq`, replay-relative `t_ms`, `type`, and a small typed payload.
Clients discard duplicate or out-of-order sequence numbers and can resume from
the last acknowledged sequence. Never broadcast one user's private ticket or
receipt data to a game room. Begin with JSON; move to Protobuf only after
profiling shows that JSON encoding or bandwidth is a real bottleneck.

Publish request, response, event, and receipt schemas before implementing the
Unity client. Keep all formats versioned so later changes do not silently
reinterpret existing records.

### Deterministic VTuber-style commentary layer

Keep event detection and performance separate from language generation:

1. The server (or the same deterministic replay rule set) emits typed events
   with replay-relative times, for example `sharp_reversal`,
   `high_volatility`, `luna_event`, or `correlation_anomaly`. A client-proposed
   event is only a presentation hint until validated.
2. Unity consumes the event timeline, selects an allow-listed avatar action
   and emotion, and plays a reviewed local line. This proves the basic timing,
   animation, and audio pipeline without an LLM or network dependency.
3. Optionally send a bounded, privacy-filtered event summary to a narration
   service. The service returns a length-limited line and an allow-listed
   emotion/action; Unity still owns the avatar, BlendShapes, Animator, and
   audio playback. TTS can return a short-lived audio reference in a later
   iteration.
4. For replay, persist event type and `t_ms`; persist the approved narration
   result or a stable line ID if exact repeatability is needed. Generated
   narration is decorative, never score input or receipt evidence.

Do not invoke an LLM every frame or let generated text invent prices, scores,
causes, identity, or outcomes. Add timeouts, rate limits, output validation,
and a fixed fallback line. Do not send email addresses, authentication
destinations, secrets, or raw credentials to an LLM/TTS provider. Provider
selection and disclosure require a separate privacy decision.

WebSockets are not required for replay: a static replay document plus a Unity
fixed-step playback clock is simpler and deterministic. Add WebSocket only for
live gameplay or remote spectators after REST replay works. Use a supported
Flask WebSocket extension and production-capable server when that phase begins;
do not rely on Flask's development server for deployment.

The presentation response can be a small allow-listed envelope:

```json
{
  "schema_version": "sig2.commentary/1",
  "event_id": "evt-001",
  "speech_text": "ここで急反転。ドラゴンが体勢を立て直します。",
  "emotion": "excited",
  "audio_url": null,
  "action_trigger": "point_towards_chart"
}
```

`emotion` and `action_trigger` must be enumerations owned by the client, not
arbitrary animation names or executable instructions. The `audio_url`, when
enabled, should be short-lived and scoped to the requesting session.
Replayability comes from the stored event time and a stable narration ID or
stored approved response, not from asking an LLM to regenerate identical text.

### Normalized replay processing sequence

1. The input adapter converts physical controls into typed normalized axes and
   tags the run `simulated` or `recorded`. It records the ruleset and vehicle
   profile versions used.
2. The Flask service validates the challenge, schema version, finite values,
   20 Hz monotonic time sequence, ranges, and game-specific deterministic rules.
3. The service stores the accepted replay and derives typed events from the
   same inputs. Event rules are versioned so older replays remain interpretable.
4. REST returns the immutable replay document. Unity advances playback using a
   fixed-step clock, interpolating only for rendering; it applies each frame
   through the active vehicle adapter and dispatches events at recorded `t_ms`.
5. A daily receipt stores the server UTC issuance time, ruleset/schema versions,
   and a digest over the canonical replay/event representation. If a replay
   changes, its digest changes. This proves consistency with a trusted digest,
   not that the gameplay was fair or that the claimed source was genuine.
6. A presentation handler selects a reviewed local line/action or requests
   optional narration for the validated event. Narration and TTS never alter
   the replay, score, or signed receipt.

## Decisions and safe defaults

| Topic | Initial recommendation |
|---|---|
| Timestamp | Use server-recorded UTC issuance time as the authoritative receipt timestamp. An email address does not reveal when its mailbox was created. If that date is collected, label it as user-supplied or separately verified metadata, not trusted time. |
| Daily limit | One receipt per ticket per UTC date, enforced by the database as well as application checks. Make the timezone and reset rule visible to users. |
| Receipt and ticket | Receipts are append-only; tickets are mutable through a verified change flow. Record destination changes as events without putting addresses in public records. |
| Score integrity | Treat Unity as an untrusted client. Use a short-lived server challenge, replay protection, and server-side validation. Encryption protects confidentiality; it does not prove that a score is fair. |
| Fairness guarantee | A challenge alone cannot make a score trustworthy if all game logic runs on the client. For meaningful competitive scores, use server-authoritative gameplay or validate a deterministic action log against the game rules. Otherwise label the score as client-reported and experimental. |
| Cryptographic coordinate | Do not derive a stable public value directly from an email or claimed mailbox date. First agree and version the mathematical definition. A keyed derivation from an opaque ticket ID and UTC day is a possible private-service design, not an already selected algorithm. |
| Signing and keys | Sign receipts server-side with a versioned signing key. Keep private keys outside source control and the Unity client; use a development-only local key until deployment requirements are known. |
| Persistence | SQLite is sufficient for a single-user/local prototype. Use transactions and unique constraints; choose a managed database only when deployment and concurrency require it. |
| Testnet | Defer until local receipt semantics and privacy are tested. If anchoring is later justified, publish only a digest, never an email, ticket credential, or raw score. |
| MENTE cells | Keep the cell simulator optional and separate from authentication and score validation. Eight-qubit cells for v1/v2 and 15 for the sonnet layout are reasonable prototype sizes, subject to tests and hardware mapping. |
| MENTE fingerprint | The paper's `mv1:` plus 16 hex characters is only a 64-bit truncated fingerprint. For adversarially meaningful claim binding, use a clearly versioned canonical encoding and at least 128 bits; full SHA-256 (64 hex characters) is the simpler default. |
| Layout terms | Describe 136/256/420 as logical wires in a product of independently simulated cells unless actual hardware jobs have run. Qubit-count packing does not establish device connectivity, queue availability, or noise behavior. |
| Audit anchoring | If a digest log is added, keep it separate from the existing Keccak chain. Proposed role: `sig2-digest-anchor`; anchor every 100 records or once per hour, whichever comes first. This is a future integration choice, not present in this checkout. |

## Delivery sequence

### Phase 0 — Establish the source of truth

- Identify the repository and commit that contain the paper's claimed
  `qpu_lego`, `slots.py`, `gameloop.py`, PinkPop API, and tests.
- Do not mark those components as present in Sig2 until their source and test
  results are available here.
- Freeze the receipt fields, timestamp rule, daily boundary, and score rules.
- Review the proposed replay schema and fixture; freeze the JSON/OpenAPI
  request, response, event, and receipt contracts and threat model before
  writing the API.

**Exit check:** another developer can distinguish verified Sig2 code from
external design notes and can implement the contract without guessing.

### Phase 1 — Local game and receipt vertical slice

- Add a small Flask application, Dockerfile, Compose configuration, and
  environment-variable example with no secrets.
- Add the versioned request/response schema, SQLite models, migrations, and
  transactional daily issuance rule.
- Serve the deterministic replay fixture over REST and add semantic timeline
  validation in addition to JSON Schema validation.
- Implement challenge expiry and single-use/replay protection.
- Decide whether score verification is server-authoritative or based on a
  reproducible action log; do not describe client-only scores as proven fair.
- Implement immutable signed receipts and a verified ticket-destination
  update flow.
- Add unit and API tests for valid submissions, invalid signatures, reused or
  expired challenges, duplicate daily issuance, concurrent issuance, and
  contact changes that leave old receipts unchanged.

**Exit check:** `docker compose up` starts a local service; automated tests can
create a ticket, submit a valid result, verify its receipt, and prove that
replay and a second receipt for the same UTC day are rejected.

### Phase 2 — Unity integration and visual demo

- Add a minimal Unity client using the agreed JSON replay contract; map local
  controls and downloaded replay data into a shared normalized-axis interface.
- Use a vehicle adapter to convert normalized axes into Unity physics and
  animation. Make a deterministic 15-second replay the first visual target.
- Drive a placeholder avatar with fixed event-to-animation/audio mappings.
- Show the board state, replay/source label, score submission, receipt, and
  ticket separately. Keep signing keys and server secrets out of the client.
- Test API-version errors, network retries, and duplicate submissions.
- Run the requested 12-frame GPU render check only on a machine that can render
  the target scene. A screenshot or recording from that machine is required;
  headless output is not evidence of a successful 3D render.

**Exit check:** the local Docker service and Unity client complete the same
end-to-end flow and the demo clearly labels simulated data.

### Phase 3 — Live transport and commentary enhancement

- Add authenticated, session-scoped WebSocket events only after REST replay is
  stable. Implement sequence numbers, reconnect/resume, bounded messages, and
  rate limits.
- Add optional narration/TTS behind a provider interface. Validate generated
  output against the event and allow-lists; retain a local fallback.
- Test repeated replay timing, out-of-order messages, reconnects, provider
  timeouts, empty/invalid narration, and privacy filtering.

**Exit check:** the same replay produces the same event timestamps and avatar
actions with or without the narration service.

### Phase 4 — Optional MENTE product-cell experiment

- Bring the simulator in as an isolated, optional module only after locating
  its actual source and tests.
- Re-run the Bell/GHZ/rotation/CX tests and add tests for deterministic
  per-cell sampling, layout parsing, MENTE-vector validation, fingerprint
  binding, and cross-cell independence.
- Keep P2 bridges, real-device jobs, and error mitigation out of the first
  release. A simulator made from independent blocks is not a globally
  entangled 136-, 256-, or 420-qubit state.
- Treat the proposed guess-rate estimate as unverified until replay, expiry,
  lockout, and boundary behavior are tested against the actual game-loop code.

**Exit check:** tests and public descriptions state exactly which cells are
simulated, what is independent, and what was not run on hardware.

### Phase 5 — External anchoring, only if justified

- Decide what integrity property a testnet anchor provides that the signed
  local receipt log does not.
- Threat-model data exposure, key rotation, operational costs, and recovery.
- Anchor only a digest of a complete local-log head; verify it independently.
- Keep device credentials outside Git and show a hardware job ID/date only
  after a real job has completed.

**Exit check:** privacy review and cost/risk review pass, and local receipt
verification still works when the external chain is unavailable.

## Paper tasks mapped to Sig2

| Paper item | Proposed disposition |
|---|---|
| T1 GPU render check | User/machine with a real GPU browser; independent of the API MVP. |
| T2 replay and guessing simulation | Phase 1 security tests, after the actual game-loop and code-expiry rules are present. The paper's probability estimate is not a security guarantee. |
| T3 digest-log anchor | Phase 5; proposed role and cadence are above. Do not merge the digest log and Keccak audit chains. |
| T4 cell-level MENTE binding | Revisit after locating the source. Preserve existing claim schemas unless a versioned migration and compatibility tests are designed. Increase the proposed fingerprint length before using it as a security binding. |
| T5 bridges / stabilizer or MPS | Optional research after product-cell tests; assess dependency and state-size limits first. |
| T6 hardware job runner | Requires an actual device account, device connectivity/coupling validation, budget, and user approval. Not needed for the local MVP. |
| T7 hologram visualization | Later UI work; use instancing/level-of-detail and keep brick counts cosmetic, not gameplay or security claims. |

## Public-claims guardrails

- The first Sig2 release is a classical web/game prototype, not a quantum
  computer or quantum-secure system.
- A hash can detect changes relative to a trusted digest; on its own it does
  not prove identity, time, fairness, or third-party attestation.
- Do not describe a mailbox's creation date as discoverable from its address.
- Do not publish personal information, secrets, or raw scores to a public
  ledger.
- Do not imply IBM, Google, or another provider endorsement or hardware result
  without an independently verifiable, completed device job.
- Label generated commentary as presentation, not an authoritative market,
  score, or safety statement.
