import base64
import heapq
import json
import os
import secrets
import threading
import time
from datetime import datetime, timezone
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)
from flask import Flask, jsonify, request


DOMAINS = {
    "receipt": (
        b"sig2-demo-receipt/v1\x00",
        "sig2.receipt.demo.v1",
        {"schema_version", "id", "aud", "iat", "exp", "nonce"},
    ),
    "audio_slot": (
        b"sig2-demo-audio-slot/v1\x00",
        "sig2.audio-slot.demo.v1",
        {"schema_version", "id", "aud", "scope", "handle", "iat", "exp", "nonce"},
    ),
    "engine_event": (
        b"sig2-demo-engine-event/v1\x00",
        "sig2.engine-event.demo.v1",
        {
            "schema_version",
            "event_id",
            "session_id",
            "sequence",
            "event_type",
            "server_time_utc",
            "details",
            "nonce",
        },
    ),
}

ROUTE_GRAPH = {
    "Root Drive": (
        ("Net Nodes", 5, 2.4),
        ("Synth Forge", 4, 1.8),
        ("Archives", 7, 2.7),
    ),
    "Net Nodes": (
        ("Root Drive", 5, 2.4),
        ("Observatory", 7, 4.0),
        ("Synth Forge", 4, 1.6),
    ),
    "Synth Forge": (
        ("Root Drive", 4, 1.8),
        ("Net Nodes", 4, 1.6),
        ("Observatory", 5, 2.7),
    ),
    "Archives": (("Root Drive", 7, 2.7), ("Observatory", 4, 2.2)),
    "Observatory": (("Net Nodes", 7, 4.0), ("Synth Forge", 5, 2.7), ("Archives", 4, 2.2)),
}


def canonical_json(payload: dict[str, Any]) -> bytes:
    return json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    ).encode("utf-8")


def encode_urlsafe(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def decode_urlsafe(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def fastest_demo_route(
    origin: str = "Root Drive", destination: str = "Observatory"
) -> dict[str, Any]:
    if origin not in ROUTE_GRAPH or destination not in ROUTE_GRAPH:
        raise ValueError("unknown route point")

    queue: list[tuple[int, float, str, tuple[str, ...]]] = [(0, 0.0, origin, (origin,))]
    best: dict[str, tuple[int, float]] = {origin: (0, 0.0)}

    while queue:
        minutes, distance_km, current, path = heapq.heappop(queue)
        if current == destination:
            return {
                "origin": origin,
                "destination": destination,
                "path": list(path),
                "estimated_minutes": minutes,
                "distance_km": round(distance_km, 1),
                "optimization": "fastest_time",
                "input_source": "synthetic_demo_graph",
            }
        if best.get(current) != (minutes, distance_km):
            continue
        for neighbor, edge_minutes, edge_distance in ROUTE_GRAPH[current]:
            candidate = (minutes + edge_minutes, distance_km + edge_distance)
            if neighbor not in best or candidate < best[neighbor]:
                best[neighbor] = candidate
                heapq.heappush(
                    queue, (candidate[0], candidate[1], neighbor, path + (neighbor,))
                )

    raise ValueError("destination is unreachable")


def verify_record(
    public_key: Ed25519PublicKey,
    record_type: str,
    payload: dict[str, Any],
    signature: str,
    now: int | None = None,
) -> bool:
    domain = DOMAINS.get(record_type)
    if domain is None or not isinstance(payload, dict) or set(payload) != domain[2]:
        return False
    if payload.get("schema_version") != domain[1]:
        return False
    if "exp" in payload:
        current_time = int(time.time()) if now is None else now
        if type(payload["exp"]) is not int or payload["exp"] <= current_time:
            return False
    try:
        public_key.verify(decode_urlsafe(signature), domain[0] + canonical_json(payload))
    except (InvalidSignature, ValueError, TypeError, json.JSONDecodeError):
        return False
    return True


def create_app(signing_key: Ed25519PrivateKey | None = None) -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 16 * 1024
    app.config["DEMO_MODE"] = os.environ.get("SIG2_DEMO_MODE", "1") == "1"
    app.config["SIGNING_KEY"] = signing_key or Ed25519PrivateKey.generate()
    app.config["ENGINE_STATE"] = {
        "status": "logged_out",
        "session_id": None,
        "sequence": 0,
        "events": [],
        "route": None,
    }
    app.config["ENGINE_LOCK"] = threading.Lock()

    def sign(record_type: str, payload: dict[str, Any]) -> str:
        domain = DOMAINS[record_type][0]
        signature = app.config["SIGNING_KEY"].sign(domain + canonical_json(payload))
        return encode_urlsafe(signature)

    def raw_public_key() -> bytes:
        return app.config["SIGNING_KEY"].public_key().public_bytes(
            encoding=serialization.Encoding.Raw,
            format=serialization.PublicFormat.Raw,
        )

    def server_time_utc() -> str:
        return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace(
            "+00:00", "Z"
        )

    @app.get("/healthz")
    def health():
        return jsonify({"status": "ok", "demo_only": True})

    @app.post("/api/v1/demo/flow")
    def issue_demo_flow():
        if not app.config["DEMO_MODE"]:
            return jsonify({"error": "demo API is disabled"}), 404

        issued_at = int(time.time())
        common = {
            "iat": issued_at,
            "exp": issued_at + 300,
            "nonce": secrets.token_hex(16),
        }
        receipt = {
            **common,
            "schema_version": DOMAINS["receipt"][1],
            "id": "SG2-DEMO-" + secrets.token_hex(6).upper(),
            "aud": "sig2-fairy-demo",
        }
        audio_slot = {
            **common,
            "schema_version": DOMAINS["audio_slot"][1],
            "id": "AUDIO-DEMO-" + secrets.token_hex(6).upper(),
            "aud": "voice-api",
            "scope": "speech.synthesis",
            "handle": "kh1-fairy-demo",
        }
        receipt_signature = sign("receipt", receipt)
        audio_slot_signature = sign("audio_slot", audio_slot)
        public_key = app.config["SIGNING_KEY"].public_key()
        receipt_verified = verify_record(
            public_key, "receipt", receipt, receipt_signature, issued_at
        )
        audio_slot_verified = verify_record(
            public_key, "audio_slot", audio_slot, audio_slot_signature, issued_at
        )
        if not receipt_verified or not audio_slot_verified:
            app.logger.error("Generated demo signature failed its verification.")
            return jsonify({"error": "demo signature self-check failed"}), 500

        return jsonify(
            {
                "demo_only": True,
                "signature_algorithm": "Ed25519",
                "public_key": encode_urlsafe(raw_public_key()),
                "receipt": receipt,
                "receipt_signature": receipt_signature,
                "receipt_verified": receipt_verified,
                "audio_slot": audio_slot,
                "audio_slot_signature": audio_slot_signature,
                "audio_slot_verified": audio_slot_verified,
                "sha72": "not_used_unstandardized",
            }
        )

    @app.post("/api/v1/demo/verify")
    def verify_demo_record():
        if not app.config["DEMO_MODE"]:
            return jsonify({"error": "demo API is disabled"}), 404
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or set(body) != {"record_type", "payload", "signature"}:
            return jsonify({"error": "expected record_type, payload and signature"}), 400
        if (
            not isinstance(body["record_type"], str)
            or not isinstance(body["payload"], dict)
            or not isinstance(body["signature"], str)
        ):
            return jsonify({"error": "record_type, payload and signature have invalid types"}), 400
        is_valid = verify_record(
            app.config["SIGNING_KEY"].public_key(),
            body["record_type"],
            body["payload"],
            body["signature"],
        )
        if not is_valid:
            return jsonify({"valid": False, "algorithm": "Ed25519"}), 400
        return jsonify({"valid": True, "algorithm": "Ed25519"})

    @app.get("/api/v1/demo/engine/state")
    def engine_state():
        if not app.config["DEMO_MODE"]:
            return jsonify({"error": "demo API is disabled"}), 404
        with app.config["ENGINE_LOCK"]:
            state = app.config["ENGINE_STATE"]
            return jsonify(
                {
                    "demo_only": True,
                    "status": state["status"],
                    "session_id": state["session_id"],
                    "sequence": state["sequence"],
                    "route": state["route"],
                    "events": state["events"],
                    "server_time_utc": server_time_utc(),
                    "public_key": encode_urlsafe(raw_public_key()),
                    "signature_algorithm": "Ed25519",
                }
            )

    @app.post("/api/v1/demo/engine/action")
    def engine_action():
        if not app.config["DEMO_MODE"]:
            return jsonify({"error": "demo API is disabled"}), 404
        body = request.get_json(silent=True)
        if (
            not isinstance(body, dict)
            or set(body) != {"action"}
            or not isinstance(body["action"], str)
        ):
            return jsonify({"error": "expected one string field: action"}), 400

        action = body["action"]
        with app.config["ENGINE_LOCK"]:
            state = app.config["ENGINE_STATE"]
            session_id = state["session_id"]
            route = None

            if action == "login":
                if state["status"] == "active":
                    return jsonify({"error": "demo session is already active"}), 409
                session_id = secrets.token_urlsafe(12)
                event_type = "demo_login"
                details = {"authentication": "local_demo_only"}
                next_status = "active"
            elif action == "optimize":
                if state["status"] != "active" or not session_id:
                    return jsonify({"error": "start a local demo session first"}), 409
                route = fastest_demo_route()
                event_type = "route_optimized"
                details = {"route": route}
                next_status = state["status"]
            elif action == "logout":
                if state["status"] != "active" or not session_id:
                    return jsonify({"error": "there is no active demo session"}), 409
                event_type = "demo_logout"
                details = {"authentication": "local_demo_only"}
                next_status = "logged_out"
            else:
                return jsonify({"error": "action must be login, optimize or logout"}), 400

            sequence = state["sequence"] + 1
            payload = {
                "schema_version": DOMAINS["engine_event"][1],
                "event_id": "EVT-" + secrets.token_hex(8).upper(),
                "session_id": session_id,
                "sequence": sequence,
                "event_type": event_type,
                "server_time_utc": server_time_utc(),
                "details": details,
                "nonce": secrets.token_hex(16),
            }
            signature = sign("engine_event", payload)
            if not verify_record(
                app.config["SIGNING_KEY"].public_key(),
                "engine_event",
                payload,
                signature,
            ):
                app.logger.error("Generated engine event failed signature verification.")
                return jsonify({"error": "engine event signature self-check failed"}), 500

            signed_event = {
                "payload": payload,
                "signature": signature,
                "verified": True,
            }
            state["status"] = next_status
            state["session_id"] = None if next_status == "logged_out" else session_id
            state["sequence"] = sequence
            if action == "login":
                state["route"] = None
            elif route is not None:
                state["route"] = route
            state["events"] = (state["events"] + [signed_event])[-100:]

            return jsonify(
                {
                    "demo_only": True,
                    "status": state["status"],
                    "route": route,
                    "event": signed_event,
                }
            )

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
        debug=False,
    )
