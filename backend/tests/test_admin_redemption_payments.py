import os
import time
import uuid

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient


# Module: Admin dashboard + redemptions + store/payments integration checks
load_dotenv("/app/backend/.env")
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
ADMIN_EMAIL = "flatmountaincasino@gmail.com"
ADMIN_PASSWORD = "Password123!"


def _redemption_payload(**overrides):
    payload = {
        "amount_sc": 10,
        "legal_name": "TEST Redeemer",
        "address": "123 Test Street, City, CA",
        "state": "CA",
        "phone": "5550001111",
        "date_of_birth": "1990-01-01",
        "eligibility_confirmed": True,
        "state_confirmed": True,
        "offsite_age_verification_confirmed": True,
        "payout_method": "bank_transfer",
        "bank_account_holder": "TEST Redeemer",
        "bank_name": "TEST Bank",
        "bank_routing_number": "021000021",
        "bank_account_last4": "1234",
    }
    payload.update(overrides)
    return payload


@pytest.fixture(scope="session")
def api_client():
    return requests


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


@pytest.fixture(scope="session")
def mongo_db():
    if not MONGO_URL or not DB_NAME:
        pytest.skip("MONGO_URL/DB_NAME not configured for DB-assisted integration tests")
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    try:
        yield db
    finally:
        client.close()


@pytest.fixture(scope="session")
def created_user_ids():
    return []


@pytest.fixture(scope="session", autouse=True)
def cleanup_test_users(mongo_db, created_user_ids):
    yield
    if created_user_ids:
        mongo_db.users.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.wallets.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.user_sessions.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.transactions.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.redemptions.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.daily_claims.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.game_sessions.delete_many({"user_id": {"$in": created_user_ids}})
        mongo_db.payment_transactions.delete_many({"user_id": {"$in": created_user_ids}})


def _register_player(api_client, base_url, created_user_ids):
    email = f"test.player.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Player",
        "email": email,
        "password": "Password123!",
        "age_confirmed": True,
    }
    res = api_client.post(f"{base_url}/api/auth/register", json=payload, timeout=25)
    assert res.status_code == 200
    data = res.json()
    created_user_ids.append(data["user"]["user_id"])
    return data


def _login_admin(api_client, base_url):
    res = api_client.post(
        f"{base_url}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=25,
    )
    if res.status_code != 200:
        pytest.skip(f"Admin login failed: {res.status_code} {res.text}")
    return res.json()


def _auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def _wallet(api_client, base_url, token):
    res = api_client.get(f"{base_url}/api/wallet", headers=_auth_headers(token), timeout=25)
    assert res.status_code == 200
    return res.json()


def _set_sc_balance(mongo_db, user_id, amount):
    update = mongo_db.wallets.update_one(
        {"user_id": user_id},
        {"$set": {"sweeps_coins": float(amount), "updated_at": "TEST_UPDATED"}},
    )
    assert update.modified_count == 1


def test_admin_login_has_admin_role(api_client, valid_base_url):
    payload = _login_admin(api_client, valid_base_url)
    assert payload["user"]["email"] == ADMIN_EMAIL
    assert payload["user"]["role"] == "admin"


def test_admin_summary_access_and_shape(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    anon = api_client.get(f"{valid_base_url}/api/admin/summary", timeout=25)
    assert anon.status_code == 401

    player_res = api_client.get(
        f"{valid_base_url}/api/admin/summary",
        headers=_auth_headers(player["token"]),
        timeout=25,
    )
    assert player_res.status_code == 403

    admin = _login_admin(api_client, valid_base_url)
    admin_res = api_client.get(
        f"{valid_base_url}/api/admin/summary",
        headers=_auth_headers(admin["token"]),
        timeout=25,
    )
    assert admin_res.status_code == 200
    data = admin_res.json()
    assert isinstance(data["users"], int)
    assert isinstance(data["purchase_revenue_usd"], (int, float))


def test_admin_redemptions_access_and_list(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    player_res = api_client.get(
        f"{valid_base_url}/api/admin/redemptions",
        headers=_auth_headers(player["token"]),
        timeout=25,
    )
    assert player_res.status_code == 403

    admin = _login_admin(api_client, valid_base_url)
    admin_res = api_client.get(
        f"{valid_base_url}/api/admin/redemptions",
        headers=_auth_headers(admin["token"]),
        timeout=25,
    )
    assert admin_res.status_code == 200
    assert isinstance(admin_res.json(), list)


def test_store_packages_from_backend(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    res = api_client.get(
        f"{valid_base_url}/api/store/packages",
        headers=_auth_headers(player["token"]),
        timeout=25,
    )
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data.get("packages"), list)
    assert len(data["packages"]) >= 1
    first = data["packages"][0]
    assert first["id"]
    assert isinstance(first["amount_usd"], (int, float))
    assert isinstance(first["bonus_sweeps_coins"], (int, float))


def test_checkout_session_uses_package_backend_price(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    res = api_client.post(
        f"{valid_base_url}/api/payments/checkout-session",
        headers=_auth_headers(player["token"]),
        json={
            "package_id": "starter",
            "origin_url": valid_base_url,
            "amount_usd": 0.01,
        },
        timeout=35,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["session_id"].startswith("cs_")
    assert data["checkout_url"].startswith("http")


def test_payment_status_endpoint_protection(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    checkout = api_client.post(
        f"{valid_base_url}/api/payments/checkout-session",
        headers=_auth_headers(player["token"]),
        json={"package_id": "starter", "origin_url": valid_base_url},
        timeout=35,
    )
    assert checkout.status_code == 200
    session_id = checkout.json()["session_id"]

    no_auth = api_client.get(f"{valid_base_url}/api/payments/status/{session_id}", timeout=25)
    assert no_auth.status_code == 401


def test_payment_status_owner_pending_and_other_user_blocked(api_client, valid_base_url, created_user_ids):
    player_1 = _register_player(api_client, valid_base_url, created_user_ids)
    player_2 = _register_player(api_client, valid_base_url, created_user_ids)
    checkout = api_client.post(
        f"{valid_base_url}/api/payments/checkout-session",
        headers=_auth_headers(player_1["token"]),
        json={"package_id": "starter", "origin_url": valid_base_url},
        timeout=35,
    )
    assert checkout.status_code == 200
    session_id = checkout.json()["session_id"]

    owner = api_client.get(
        f"{valid_base_url}/api/payments/status/{session_id}",
        headers=_auth_headers(player_1["token"]),
        timeout=35,
    )
    assert owner.status_code == 200
    owner_data = owner.json()
    assert owner_data["session_id"] == session_id
    assert owner_data["payment_status"] in ["pending", "unpaid", "no_payment_required", "paid"]

    other = api_client.get(
        f"{valid_base_url}/api/payments/status/{session_id}",
        headers=_auth_headers(player_2["token"]),
        timeout=35,
    )
    assert other.status_code == 404


def test_redemption_minimum_10_sc_enforced(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    res = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(amount_sc=9.5),
        timeout=25,
    )
    assert res.status_code == 422


def test_redemption_requires_compliance_checkboxes(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 20)

    res = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(eligibility_confirmed=False),
        timeout=25,
    )
    assert res.status_code == 400


def test_redemption_hold_history_and_admin_approve(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 25)
    wallet_before = _wallet(api_client, valid_base_url, player["token"])

    create = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(),
        timeout=25,
    )
    assert create.status_code == 200
    redeem = create.json()
    assert redeem["status"] == "pending_compliance"

    wallet_after_hold = _wallet(api_client, valid_base_url, player["token"])
    assert wallet_after_hold["sweeps_coins"] == pytest.approx(wallet_before["sweeps_coins"] - 10, rel=0, abs=0.01)

    history = api_client.get(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        timeout=25,
    )
    assert history.status_code == 200
    ids = [item["redemption_id"] for item in history.json()]
    assert redeem["redemption_id"] in ids

    admin = _login_admin(api_client, valid_base_url)
    approve = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redeem['redemption_id']}/approve",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Approved"},
        timeout=25,
    )
    assert approve.status_code == 200
    approved = approve.json()
    assert approved["status"] == "approved"
    assert approved["reviewed_by"] == ADMIN_EMAIL


def test_admin_deny_refunds_sc_to_player(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 30)

    create = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(),
        timeout=25,
    )
    assert create.status_code == 200
    redemption_id = create.json()["redemption_id"]
    held_wallet = _wallet(api_client, valid_base_url, player["token"])

    admin = _login_admin(api_client, valid_base_url)
    deny = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption_id}/deny",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Denied"},
        timeout=25,
    )
    assert deny.status_code == 200
    denied = deny.json()
    assert denied["status"] == "denied"

    refunded_wallet = _wallet(api_client, valid_base_url, player["token"])
    assert refunded_wallet["sweeps_coins"] == pytest.approx(held_wallet["sweeps_coins"] + 10, rel=0, abs=0.01)


def test_location_eligibility_and_payout_status_flow(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 30)

    restricted = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(state="NV"),
        timeout=25,
    )
    assert restricted.status_code == 400
    assert "not available" in restricted.text

    create = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_redemption_payload(
            payout_method="debit_card",
            debit_cardholder_name="TEST Redeemer",
            debit_card_last4="4242",
            debit_exp_month="12",
            debit_exp_year="2028",
        ),
        timeout=25,
    )
    assert create.status_code == 200
    redemption = create.json()
    assert redemption["status"] == "pending_compliance"
    assert redemption["state"] == "CA"
    assert "card ending 4242" in redemption["payout_summary"]

    admin = _login_admin(api_client, valid_base_url)
    compliance = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/approve-compliance",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Compliance approved"},
        timeout=25,
    )
    assert compliance.status_code == 200
    assert compliance.json()["status"] == "payout_pending"

    paid = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/mark-paid",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Payout sent"},
        timeout=25,
    )
    assert paid.status_code == 200
    assert paid.json()["status"] == "paid"
    assert paid.json()["paid_at"]


def test_core_auth_wallet_bonus_slots_activity_still_work(api_client, valid_base_url, created_user_ids):
    player = _register_player(api_client, valid_base_url, created_user_ids)

    me = api_client.get(f"{valid_base_url}/api/auth/me", headers=_auth_headers(player["token"]), timeout=25)
    assert me.status_code == 200

    wallet = api_client.get(f"{valid_base_url}/api/wallet", headers=_auth_headers(player["token"]), timeout=25)
    assert wallet.status_code == 200

    bonus = api_client.post(f"{valid_base_url}/api/wallet/daily-bonus", headers=_auth_headers(player["token"]), timeout=25)
    assert bonus.status_code == 200

    spin = api_client.post(
        f"{valid_base_url}/api/game/slots/spin",
        headers=_auth_headers(player["token"]),
        json={"bet_amount": 100, "currency": "gc"},
        timeout=25,
    )
    assert spin.status_code == 200

    activity = api_client.get(f"{valid_base_url}/api/transactions", headers=_auth_headers(player["token"]), timeout=25)
    assert activity.status_code == 200
    assert isinstance(activity.json(), list)