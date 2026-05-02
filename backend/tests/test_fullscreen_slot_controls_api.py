import os
import time
import uuid

import pytest
import requests


# Module: Full-screen slot backend regression checks for spin pacing dependencies
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


def _register_user(base_url: str):
    email = f"test.fullscreen.slot.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Fullscreen Slot",
        "email": email,
        "password": "Password123!",
        "age_confirmed": True,
    }
    res = requests.post(f"{base_url}/api/auth/register", json=payload, timeout=30)
    assert res.status_code == 200
    data = res.json()
    return data["token"], data["wallet"]


def _auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_slot_spin_returns_wallet_and_message_contract(valid_base_url):
    token, wallet_before = _register_user(valid_base_url)

    spin = requests.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(token),
        json={"bet_amount": 100, "currency": "gc"},
        timeout=30,
    )
    assert spin.status_code == 200
    payload = spin.json()

    assert isinstance(payload.get("message"), str) and payload["message"].strip() != ""
    assert isinstance(payload.get("wallet"), dict)
    assert isinstance(payload["wallet"].get("gold_coins"), (int, float))
    assert payload["wallet"]["gold_coins"] <= wallet_before["gold_coins"] - 100 + max(payload.get("win_amount", 0), 0)


def test_bonus_trigger_keeps_2x_multiplier_in_status(valid_base_url):
    token, _ = _register_user(valid_base_url)
    triggered = None

    for _ in range(180):
        spin = requests.post(
            f"{valid_base_url}/api/game/slots/spin",
            headers=_auth_headers(token),
            json={"bet_amount": 1, "currency": "gc"},
            timeout=30,
        )
        assert spin.status_code == 200
        payload = spin.json()
        if payload.get("bonus_triggered"):
            triggered = payload
            break

    assert triggered is not None, "Bonus did not trigger within 180 spins"
    assert triggered["bonus_multiplier"] == 2.0
    assert triggered["free_spins_remaining"] > 0

    status = requests.get(
        f"{valid_base_url}/api/game/slots/bonus",
        headers=_auth_headers(token),
        timeout=30,
    )
    assert status.status_code == 200
    bonus_status = status.json()
    assert bonus_status["bonus_multiplier"] == 2.0
    assert bonus_status["free_spins_remaining"] > 0