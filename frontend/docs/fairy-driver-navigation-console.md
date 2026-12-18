# Fairy co-driver navigation console

## Prototype scope

The public `/fairy-console` route explores a vehicle-navigation layout with a
fairy-themed pairing driver, a synthetic glass-tube route, a local chat panel,
and network/tool status cards. User-provided cockpit, fairy, knot, and deep
field images are visual references, not live navigation or measurement data.

The console interactions run locally in the browser. The shared app shell
still mounts its normal Auth.js `SessionProvider`, which may make a local
session check depending on the development configuration; chat text is not
included in that check. The prototype behavior itself is:

- Pairing toggles the local presentation state only.
- Chat replies are deterministic local demo text. No GPT provider or microphone
  is connected, and entered text is not sent to a server.
- Route animation is SVG/CSS. It does not read GPS, vehicle CAN, or replay data.
- The OS GPU card reports that host telemetry is not connected. It must not be
  presented as a measured GPU utilization value.
- No TCP socket, proxy, DNS query, or port scan is initiated by the page.

The `/fairy-console/nfc-demo` route animates a 15-second Android-to-NDEF-to-
receipt flow for presentation. No NFC radio or production Sig2 server is
accessed. The local demo API can sign and verify sample receipt and audio-slot
records with a process-ephemeral Ed25519 key; these are not real Sig2 receipts
or production permissions. The user interface labels the flow as a simulation.

The `/fairy-console/flightdeck` route provides a separate control-room UI. Its
login and logout buttons change a local demo session only. The route optimizer
runs Dijkstra's shortest-time search over a small, fixed synthetic graph; it
does not use GPS, live maps, traffic, or actual driving estimates. Each accepted
action records a UTC server timestamp and increasing sequence number in an
Ed25519-signed event. The UI can export the event payloads, signatures, and
public key as JSON. The signing key and session/event history are held only in
the Flask process and reset when it restarts. The UI explicitly reports Unity,
account authentication, vehicle control, and OS telemetry as unconnected.

Run the demo API on loopback at port 5001, then visit
`http://127.0.0.1:3000/fairy-console/flightdeck`. The Next.js routes
`/api/fairy/engine/state` and `/api/fairy/engine/action` proxy only to the
configured local demo API. The action API accepts `login`, `optimize`, and
`logout`; optimization requires an active demo session. Focused API tests live
in `services/sig2-demo-api/test_app.py`.

`SHA-72` is not a defined or reviewed signature scheme in this repository, so
the demo does not calculate or present it as a valid signature. It appears only
as a research label. For a real audio-API permission slot, use the repository's
existing Ed25519 signed-slot design after connecting a server-side verifier;
keep provider keys out of the browser and bind permissions to a key handle.
The optional Unity project replays the same versioned 15-second event fixture;
it does not read physical NFC tags or train an AI model. See
[`fairy-unity-docker.md`](./fairy-unity-docker.md) for the local container
setup and its license boundary.

## TCP, Newman, and DNS Robot findings

Browsers do not provide a general raw TCP socket API to web pages. A future
TCP experiment therefore needs an explicitly installed local desktop bridge;
the browser UI alone cannot be the TCP client. Keep its bind address on
loopback, require explicit user-selected destinations and ports, and do not
provide an open relay or arbitrary forwarding mode.

Newman is a Postman Collection runner for HTTP API checks. Its documentation
describes proxy settings through `HTTP_PROXY`, `HTTPS_PROXY`, and `NO_PROXY`;
that is not a generic TCP proxy service. Postman's current documentation also
says Newman will not receive updates or fixes and recommends planning a move to
the Postman CLI. The prototype links to these tools for reference but does not
launch Newman or run a collection.

DNS Robot is an external website. The prototype only provides a user-initiated
link; it does not transmit a domain name, credentials, or query data to it.
Users should review the external service's privacy terms before entering a
domain. Do not copy its results into Sig2 receipts or treat DNS responses as
proof of identity.

References:

- [Newman CLI documentation](https://learning.postman.com/docs/reference/newman-cli/command-line-integration-with-newman/)
- [DNS Robot](https://dnsrobot.net/)

## GPT and OS integration boundary

To enable actual GPT conversation, add an authenticated server-side endpoint
and keep provider keys out of browser code. Make transcript retention and any
voice capture opt-in, disclose where prompts are sent, and ensure generated
speech or route suggestions cannot issue vehicle commands or affect scores,
receipts, or cryptographic claims.

The repository already includes browser-side WebGL/GPGPU rendering code in
`components/3d/fluidGPGPU.ts`. It can inform a later visualizer, but it does not
provide OS-level GPU telemetry or a TCP bridge. Add those only behind explicit,
versioned local service APIs and test their resource use on supported hardware.

## Next validation gates

1. Review the four reference images and confirm their rights and intended
   distribution before packaging them in a public release.
2. The layout has been previewed at 390px and 1440px widths. Before release,
   verify keyboard use, screen-reader labels, color contrast, reduced-motion
   behavior, and appearance on the target GNOME desktop.
3. If a local bridge is approved, define a narrow request/response schema,
   loopback-only transport, destination allowlist, timeouts, audit policy, and
   explicit consent before implementing it.
4. Keep DNS/WHOIS/SSL checks as a separately disclosed external-tool flow.
5. Add a server-side GPT adapter only after provider, retention, cost limits,
   authentication, and safety behavior are chosen.
