import os
import time
import uuid

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient


# Module: Flat-Mountain Royale bonus trigger + free-spin round behavior checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")
load_dotenv("/app/backend/.env")
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


@pytest.fixture(scope="session")
def mongo_db():
    if not MONGO_URL or not DB_NAME:
        pytest.skip("MONGO_URL/DB_NAME not configured")
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    try:
        yield db
    finally:
        client.close()


def _auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def _register_user(base_url: str):
    email = f"test.bonus.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Bonus User",
        "email": email,
        "password": "Password123!",
        "age_confirmed": True,
    }
    res = requests.post(f"{base_url}/api/auth/register", json=payload, timeout=30)
    assert res.status_code == 200
    data = res.json()
    return data["token"], data["user"], data["wallet"]


def test_spin_response_contains_bonus_contract_fields(valid_base_url):
    token, _, _ = _register_user(valid_base_url)
    res = requests.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(token),
        json={"bet_amount": 1, "currency": "gc"},
        timeout=30,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["spin_type"] in ["paid", "free"]
    assert isinstance(data["bonus_triggered"], bool)
    assert isinstance(data["free_spins_awarded"], int)
    assert isinstance(data["free_spins_remaining"], int)
    assert isinstance(data["bonus_multiplier"], (int, float))


def test_bonus_trigger_awards_free_spins_on_3plus_crowns_and_status_endpoint(valid_base_url):
    token, _, _ = _register_user(valid_base_url)
    bonus_spin = None

    for _ in range(120):
        res = requests.post(
            f"{valid_base_url}/api/game/slots/spin",
            headers=_auth_headers(token),
            json={"bet_amount": 1, "currency": "gc"},
            timeout=30,
        )
        assert res.status_code == 200
        payload = res.json()
        if payload["bonus_triggered"]:
            bonus_spin = payload
            break

    assert bonus_spin is not None, "Bonus did not trigger in 120 paid spins"
    scatter_count = sum(1 for row in bonus_spin["grid"] for symbol in row if symbol == "CROWN")
    assert scatter_count >= 3
    assert bonus_spin["free_spins_awarded"] in [5, 8]
    assert bonus_spin["free_spins_remaining"] >= bonus_spin["free_spins_awarded"]

    status = requests.get(
        f"{valid_base_url}/api/game/slots/bonus",
        headers=_auth_headers(token),
        timeout=30,
    )
    assert status.status_code == 200
    bonus_status = status.json()
    assert bonus_status["free_spins_remaining"] > 0
    assert bonus_status["bonus_multiplier"] == 2.0
    assert bonus_status["currency"] == "gc"


def test_free_spin_consumes_remaining_without_wager_deduction_and_uses_2x(valid_base_url, mongo_db):
    token, user, wallet_before = _register_user(valid_base_url)
    mongo_db.slot_bonus_rounds.update_one(
        {"user_id": user["user_id"], "currency": "gc"},
        {
            "$set": {
                "user_id": user["user_id"],
                "currency": "gc",
                "total_bet": 50,
                "bonus_multiplier": 2.0,
                "free_spins_remaining": 2,
                "created_at": "TEST",
                "updated_at": "TEST",
            }
        },
        upsert=True,
    )

    spin = requests.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(token),
        json={"bet_amount": 1, "currency": "gc"},
        timeout=30,
    )
    assert spin.status_code == 200
    data = spin.json()

    assert data["spin_type"] == "free"
    assert data["bonus_multiplier"] == 2.0
    assert data["free_spins_remaining"] == 1
    assert data["total_bet"] == 50
    assert data["wallet"]["gold_coins"] == pytest.approx(wallet_before["gold_coins"] + data["win_amount"], rel=0, abs=0.01)

    if data["winning_lines"]:
        assert all(line.get("bonus_multiplier") == 2.0 for line in data["winning_lines"])

    mongo_db.slot_bonus_rounds.delete_many({"user_id": user["user_id"], "currency": "gc"})
