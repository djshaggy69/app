import os
import time
import uuid

import pytest
import requests


# Module: Authentication + Wallet/Game/Transactions core integration checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")


@pytest.fixture(scope="session")
def api_client():
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


@pytest.fixture(scope="session")
def test_credentials():
    return {
        "email": "test.player.1777681350@example.com",
        "password": "Password123!",
    }


@pytest.fixture(scope="session")
def auth_token_existing_user(api_client, valid_base_url, test_credentials):
    login = None
    for _ in range(2):
        login = api_client.post(
            f"{valid_base_url}/api/auth/login",
            json=test_credentials,
            timeout=20,
        )
        if login.status_code == 200:
            break
        time.sleep(1)
    if not login or login.status_code != 200:
        pytest.skip(f"Auth login failed: {login.status_code if login else 'NO_RESPONSE'} {login.text if login else ''}")
    payload = login.json()
    token = payload.get("token")
    assert token
    return token


def test_register_creates_user_and_wallet(api_client, valid_base_url):
    email = f"test.player.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    register_payload = {
        "name": "TEST Player",
        "email": email,
        "password": "Password123!",
        "age_confirmed": True,
    }
    response = api_client.post(
        f"{valid_base_url}/api/auth/register",
        json=register_payload,
        timeout=20,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == email
    assert data["wallet"]["gold_coins"] >= 25000
    assert data["wallet"]["sweeps_coins"] >= 2.5


def test_login_with_saved_credentials_and_auth_me(api_client, valid_base_url, test_credentials):
    login = api_client.post(
        f"{valid_base_url}/api/auth/login",
        json=test_credentials,
        timeout=20,
    )
    assert login.status_code == 200
    payload = login.json()
    token = payload["token"]
    me = api_client.get(
        f"{valid_base_url}/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
        timeout=20,
    )
    assert me.status_code == 200
    me_data = me.json()
    assert me_data["user"]["email"] == test_credentials["email"]
    assert isinstance(me_data["wallet"]["gold_coins"], (int, float))


def test_daily_bonus_once_and_wallet_update(api_client, valid_base_url, auth_token_existing_user):
    pre = api_client.get(
        f"{valid_base_url}/api/auth/me",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        timeout=20,
    )
    assert pre.status_code == 200
    pre_wallet = pre.json()["wallet"]

    claim = api_client.post(
        f"{valid_base_url}/api/wallet/daily-bonus",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        timeout=20,
    )
    assert claim.status_code == 200
    claim_data = claim.json()
    assert "next_claim_at" in claim_data
    assert claim_data["ready"] is False
    assert claim_data["claimed_today"] is True

    post = api_client.get(
        f"{valid_base_url}/api/auth/me",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        timeout=20,
    )
    assert post.status_code == 200
    post_wallet = post.json()["wallet"]

    if claim_data["claimed"]:
        assert post_wallet["gold_coins"] >= pre_wallet["gold_coins"] + 5000
        assert post_wallet["sweeps_coins"] >= pre_wallet["sweeps_coins"] + 0.5
    else:
        assert post_wallet["gold_coins"] >= 0
        assert post_wallet["sweeps_coins"] >= 0


def test_slots_spin_gc_and_sc(api_client, valid_base_url, auth_token_existing_user):
    gc_spin = api_client.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        json={"bet_amount": 100, "currency": "gc"},
        timeout=20,
    )
    assert gc_spin.status_code == 200
    gc_data = gc_spin.json()
    assert len(gc_data["reels"]) == 5
    assert len(gc_data["grid"]) == 3
    assert all(len(row) == 5 for row in gc_data["grid"])
    assert gc_data["line_count"] == 10
    assert isinstance(gc_data["winning_lines"], list)
    assert gc_data["wallet"]["gold_coins"] >= 0

    sc_spin = api_client.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        json={"bet_amount": 0.1, "currency": "sc"},
        timeout=20,
    )
    assert sc_spin.status_code == 200
    sc_data = sc_spin.json()
    assert len(sc_data["reels"]) == 5
    assert len(sc_data["grid"]) == 3
    assert sc_data["line_count"] == 10
    assert sc_data["wallet"]["sweeps_coins"] >= 0


def test_transactions_returns_wallet_events(api_client, valid_base_url, auth_token_existing_user):
    tx = api_client.get(
        f"{valid_base_url}/api/transactions",
        headers={"Authorization": f"Bearer {auth_token_existing_user}"},
        timeout=20,
    )
    assert tx.status_code == 200
    data = tx.json()
    assert isinstance(data, list)
    if data:
        first = data[0]
        assert "transaction_id" in first
        assert first["currency"] in ["gc", "sc"]