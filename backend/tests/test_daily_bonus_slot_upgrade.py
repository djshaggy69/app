import os
import time
import uuid

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient


# Module: Daily bonus ready/claim state + 5x3 slot payload + critical flow smoke checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")
ADMIN_EMAIL = "flatmountaincasino@gmail.com"
ADMIN_PASSWORD = "Password123!"
load_dotenv("/app/backend/.env")
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


def _register_user(base_url: str):
    email = f"test.daily.slot.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Daily Slot",
        "email": email,
        "password": "Password123!",
        "age_confirmed": True,
    }
    res = requests.post(f"{base_url}/api/auth/register", json=payload, timeout=25)
    assert res.status_code == 200
    data = res.json()
    return data["token"], data["wallet"], data["user"]


def _auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_daily_bonus_status_ready_for_new_user(valid_base_url):
    token, _, _ = _register_user(valid_base_url)

    status = requests.get(
        f"{valid_base_url}/api/wallet/daily-bonus/status",
        headers=_auth_headers(token),
        timeout=25,
    )
    assert status.status_code == 200
    data = status.json()
    assert data["ready"] is True
    assert data["claimed_today"] is False
    assert data["gold_coins"] == 5000.0
    assert data["sweeps_coins"] == 0.5
    assert isinstance(data.get("next_claim_at"), str)


def test_daily_bonus_claim_then_second_claim_does_not_credit(valid_base_url):
    token, wallet_before, _ = _register_user(valid_base_url)

    claim_1 = requests.post(
        f"{valid_base_url}/api/wallet/daily-bonus",
        headers=_auth_headers(token),
        timeout=25,
    )
    assert claim_1.status_code == 200
    claim_1_data = claim_1.json()
    assert claim_1_data["claimed"] is True
    assert claim_1_data["ready"] is False
    assert claim_1_data["claimed_today"] is True
    assert claim_1_data["wallet"]["gold_coins"] == pytest.approx(wallet_before["gold_coins"] + 5000.0, rel=0, abs=0.01)
    assert claim_1_data["wallet"]["sweeps_coins"] == pytest.approx(wallet_before["sweeps_coins"] + 0.5, rel=0, abs=0.01)

    claim_2 = requests.post(
        f"{valid_base_url}/api/wallet/daily-bonus",
        headers=_auth_headers(token),
        timeout=25,
    )
    assert claim_2.status_code == 200
    claim_2_data = claim_2.json()
    assert claim_2_data["claimed"] is False
    assert claim_2_data["ready"] is False
    assert claim_2_data["claimed_today"] is True
    assert "already claimed" in claim_2_data["message"].lower()
    assert claim_2_data["gold_coins"] == 0
    assert claim_2_data["sweeps_coins"] == 0
    assert claim_2_data["wallet"]["gold_coins"] == pytest.approx(claim_1_data["wallet"]["gold_coins"], rel=0, abs=0.01)
    assert claim_2_data["wallet"]["sweeps_coins"] == pytest.approx(claim_1_data["wallet"]["sweeps_coins"], rel=0, abs=0.01)

    status_after_claim = requests.get(
        f"{valid_base_url}/api/wallet/daily-bonus/status",
        headers=_auth_headers(token),
        timeout=25,
    )
    assert status_after_claim.status_code == 200
    status_data = status_after_claim.json()
    assert status_data["ready"] is False
    assert status_data["claimed_today"] is True
    assert "already claimed" in status_data["message"].lower()


def test_slot_spin_returns_5x3_grid_paylines_and_wallet(valid_base_url):
    token, wallet_before, _ = _register_user(valid_base_url)

    spin = requests.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(token),
        json={"bet_amount": 100, "currency": "gc"},
        timeout=25,
    )
    assert spin.status_code == 200
    data = spin.json()

    assert len(data["reels"]) == 5
    assert len(data["grid"]) == 3
    assert all(len(row) == 5 for row in data["grid"])
    assert data["line_count"] == 10
    assert data["total_bet"] == 100
    assert isinstance(data["jackpot_meter"], (int, float))
    assert isinstance(data["winning_lines"], list)
    assert data["spin_type"] in ["paid", "free"]
    assert isinstance(data["bonus_triggered"], bool)
    assert "free_spins_remaining" in data
    assert "bonus_multiplier" in data
    assert data["wallet"]["gold_coins"] <= wallet_before["gold_coins"] - 100 + max(data["win_amount"], 0)
    if data["winning_lines"]:
        sample = data["winning_lines"][0]
        assert {"line", "pattern", "symbol", "matches", "multiplier", "win_amount"}.issubset(sample.keys())


def test_free_spin_round_consumes_bonus_without_deducting_bet(valid_base_url):
    assert MONGO_URL and DB_NAME, "MONGO_URL and DB_NAME must be configured"
    token, wallet_before, user = _register_user(valid_base_url)
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    db.slot_bonus_rounds.update_one(
        {"user_id": user["user_id"], "currency": "gc"},
        {"$set": {"user_id": user["user_id"], "currency": "gc", "total_bet": 100, "bonus_multiplier": 2.0, "free_spins_remaining": 2, "created_at": "TEST", "updated_at": "TEST"}},
        upsert=True,
    )

    status = requests.get(f"{valid_base_url}/api/game/slots/bonus", headers=_auth_headers(token), timeout=25)
    assert status.status_code == 200
    assert status.json()["free_spins_remaining"] == 2

    spin = requests.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(token),
        json={"bet_amount": 100, "currency": "gc"},
        timeout=25,
    )
    assert spin.status_code == 200
    data = spin.json()
    assert data["spin_type"] == "free"
    assert data["bonus_multiplier"] == 2.0
    assert data["free_spins_remaining"] == 1
    assert data["wallet"]["gold_coins"] >= wallet_before["gold_coins"]

    db.slot_bonus_rounds.delete_many({"user_id": user["user_id"]})


def test_existing_auth_wallet_admin_store_redeem_flows_smoke(valid_base_url):
    token, _, user = _register_user(valid_base_url)

    me = requests.get(f"{valid_base_url}/api/auth/me", headers=_auth_headers(token), timeout=25)
    assert me.status_code == 200
    assert me.json()["user"]["user_id"] == user["user_id"]

    wallet = requests.get(f"{valid_base_url}/api/wallet", headers=_auth_headers(token), timeout=25)
    assert wallet.status_code == 200
    assert "gold_coins" in wallet.json()

    store = requests.get(f"{valid_base_url}/api/store/packages", headers=_auth_headers(token), timeout=25)
    assert store.status_code == 200
    assert isinstance(store.json().get("packages"), list)

    redemption_payload = {
        "amount_sc": 10,
        "legal_name": "TEST Smoke",
        "address": "123 Main St, City, CA",
        "state": "CA",
        "phone": "5557778888",
        "date_of_birth": "1990-01-01",
        "eligibility_confirmed": True,
        "state_confirmed": True,
        "offsite_age_verification_confirmed": True,
        "payout_method": "bank_transfer",
        "bank_account_holder": "TEST Smoke",
        "bank_name": "TEST Bank",
        "bank_routing_number": "021000021",
        "bank_account_last4": "1234",
    }
    redeem = requests.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(token),
        json=redemption_payload,
        timeout=25,
    )
    # Wallet starts with 2.5 SC for new user, so minimum redemption should fail gracefully.
    assert redeem.status_code in [400, 422]

    admin_login = requests.post(
        f"{valid_base_url}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=25,
    )
    if admin_login.status_code != 200:
        pytest.skip(f"Admin login failed: {admin_login.status_code} {admin_login.text}")
    admin_token = admin_login.json()["token"]

    admin_summary = requests.get(
        f"{valid_base_url}/api/admin/summary",
        headers=_auth_headers(admin_token),
        timeout=25,
    )
    assert admin_summary.status_code == 200
    assert isinstance(admin_summary.json().get("users"), int)