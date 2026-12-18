from copy import deepcopy

from app import create_app


def test_flow_issues_and_verifies_receipt_and_audio_slot():
    client = create_app().test_client()

    response = client.post("/api/v1/demo/flow")

    assert response.status_code == 200
    body = response.get_json()
    assert body["demo_only"] is True
    assert body["signature_algorithm"] == "Ed25519"
    assert body["receipt_verified"] is True
    assert body["audio_slot_verified"] is True
    assert body["audio_slot"]["aud"] == "voice-api"
    assert body["audio_slot"]["scope"] == "speech.synthesis"
    assert body["sha72"] == "not_used_unstandardized"
    assert len(body["public_key"]) > 0


def test_verify_rejects_tampered_receipt():
    client = create_app().test_client()
    flow = client.post("/api/v1/demo/flow").get_json()
    altered_receipt = deepcopy(flow["receipt"])
    altered_receipt["id"] += "-tampered"

    response = client.post(
        "/api/v1/demo/verify",
        json={
            "record_type": "receipt",
            "payload": altered_receipt,
            "signature": flow["receipt_signature"],
        },
    )

    assert response.status_code == 400
    assert response.get_json() == {"valid": False, "algorithm": "Ed25519"}


def test_verify_rejects_unknown_record_type_and_malformed_body():
    client = create_app().test_client()

    bad_type = client.post(
        "/api/v1/demo/verify",
        json={"record_type": "sha72", "payload": {}, "signature": "bad"},
    )
    malformed = client.post("/api/v1/demo/verify", json={"record_type": "receipt"})
    invalid_type = client.post(
        "/api/v1/demo/verify",
        json={"record_type": [], "payload": {}, "signature": "bad"},
    )

    assert bad_type.status_code == 400
    assert malformed.status_code == 400
    assert invalid_type.status_code == 400


def test_engine_session_optimizes_demo_route_and_signs_timestamped_events():
    client = create_app().test_client()

    before_login = client.post(
        "/api/v1/demo/engine/action", json={"action": "optimize"}
    )
    login = client.post("/api/v1/demo/engine/action", json={"action": "login"})
    optimized = client.post(
        "/api/v1/demo/engine/action", json={"action": "optimize"}
    )
    logout = client.post("/api/v1/demo/engine/action", json={"action": "logout"})
    after_logout = client.post(
        "/api/v1/demo/engine/action", json={"action": "optimize"}
    )

    assert before_login.status_code == 409
    assert login.status_code == 200
    assert optimized.status_code == 200
    assert logout.status_code == 200
    assert after_logout.status_code == 409

    route = optimized.get_json()["route"]
    assert route["path"] == ["Root Drive", "Synth Forge", "Observatory"]
    assert route["estimated_minutes"] == 9
    assert route["input_source"] == "synthetic_demo_graph"

    state = client.get("/api/v1/demo/engine/state").get_json()
    events = state["events"]
    assert state["status"] == "logged_out"
    assert [event["payload"]["sequence"] for event in events] == [1, 2, 3]
    assert [event["payload"]["event_type"] for event in events] == [
        "demo_login",
        "route_optimized",
        "demo_logout",
    ]
    assert all(event["verified"] for event in events)
    assert all(event["payload"]["server_time_utc"].endswith("Z") for event in events)

    verified = client.post(
        "/api/v1/demo/verify",
        json={
            "record_type": "engine_event",
            "payload": events[1]["payload"],
            "signature": events[1]["signature"],
        },
    )
    tampered_payload = deepcopy(events[1]["payload"])
    tampered_payload["details"]["route"]["estimated_minutes"] = 1
    rejected = client.post(
        "/api/v1/demo/verify",
        json={
            "record_type": "engine_event",
            "payload": tampered_payload,
            "signature": events[1]["signature"],
        },
    )

    assert verified.status_code == 200
    assert verified.get_json() == {"valid": True, "algorithm": "Ed25519"}
    assert rejected.status_code == 400
    assert rejected.get_json()["valid"] is False

    next_session = client.post(
        "/api/v1/demo/engine/action", json={"action": "login"}
    )
    next_state = client.get("/api/v1/demo/engine/state").get_json()
    assert next_session.status_code == 200
    assert next_state["route"] is None


def test_engine_action_rejects_malformed_and_duplicate_login_requests():
    client = create_app().test_client()

    malformed = client.post(
        "/api/v1/demo/engine/action", json={"action": "login", "user": "x"}
    )
    login = client.post("/api/v1/demo/engine/action", json={"action": "login"})
    duplicate_login = client.post(
        "/api/v1/demo/engine/action", json={"action": "login"}
    )

    assert malformed.status_code == 400
    assert login.status_code == 200
    assert duplicate_login.status_code == 409
