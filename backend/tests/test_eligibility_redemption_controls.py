import os
import time
import uuid

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient


# Module: eligibility config + redemption compliance/payout workflow checks
load_dotenv("/app/backend/.env")
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
ADMIN_EMAIL = "flatmountaincasino@gmail.com"
ADMIN_PASSWORD = "Password123!"
DEFAULT_RESTRICTED = ["CT", "ID", "MI", "MT", "NV", "WA"]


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


def _auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def _register_player(api_client, base_url, created_user_ids):
    email = f"test.eligibility.{int(time.time())}.{uuid.uuid4().hex[:6]}@example.com"
    payload = {
        "name": "TEST Eligibility",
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


def _set_sc_balance(mongo_db, user_id, amount):
    update = mongo_db.wallets.update_one(
        {"user_id": user_id},
        {"$set": {"sweeps_coins": float(amount), "updated_at": "TEST_UPDATED"}},
    )
    assert update.modified_count == 1


def _wallet(api_client, base_url, token):
    res = api_client.get(f"{base_url}/api/wallet", headers=_auth_headers(token), timeout=25)
    assert res.status_code == 200
    return res.json()


def _payload(**overrides):
    payload = {
        "amount_sc": 10,
        "legal_name": "TEST Eligibility",
        "address": "123 Test Street, City, CA",
        "state": "CA",
        "phone": "5550001111",
        "date_of_birth": "1990-01-01",
        "eligibility_confirmed": True,
        "state_confirmed": True,
        "offsite_age_verification_confirmed": True,
        "payout_method": "bank_transfer",
        "bank_account_holder": "TEST Eligibility",
        "bank_name": "TEST Bank",
        "bank_routing_number": "021000021",
        "bank_account_last4": "6789",
    }
    payload.update(overrides)
    return payload


def test_eligibility_config_defaults(api_client, valid_base_url):
    res = api_client.get(f"{valid_base_url}/api/eligibility/config", timeout=25)
    assert res.status_code == 200
    data = res.json()
    assert sorted(data["restricted_states"]) == DEFAULT_RESTRICTED
    assert data["minimum_redemption_sc"] == 10
    assert "CA" in data["allowed_states"]
    for restricted in DEFAULT_RESTRICTED:
        assert restricted not in data["allowed_states"]


def test_redemption_rejected_for_missing_confirmations_or_missing_payout_fields(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 25)

    missing_checks = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_payload(eligibility_confirmed=False),
        timeout=25,
    )
    assert missing_checks.status_code == 400

    missing_bank_last4 = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_payload(bank_account_last4=None),
        timeout=25,
    )
    assert missing_bank_last4.status_code == 400


def test_restricted_state_does_not_hold_sc_balance(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 22)
    before = _wallet(api_client, valid_base_url, player["token"])

    restricted = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_payload(state="NV"),
        timeout=25,
    )
    assert restricted.status_code == 400
    assert "not available in NV" in restricted.text

    after = _wallet(api_client, valid_base_url, player["token"])
    assert after["sweeps_coins"] == pytest.approx(before["sweeps_coins"], rel=0, abs=0.01)


def test_bank_redemption_admin_compliance_then_deny_refunds_and_exposes_masked_summary(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 30)
    before = _wallet(api_client, valid_base_url, player["token"])

    create = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_payload(bank_account_last4="9876"),
        timeout=25,
    )
    assert create.status_code == 200
    redemption = create.json()
    assert redemption["status"] == "pending_compliance"
    assert redemption["state"] == "CA"
    assert "account ending 9876" in redemption["payout_summary"]
    assert "021000021" not in redemption["payout_summary"]

    admin = _login_admin(api_client, valid_base_url)
    admin_list = api_client.get(
        f"{valid_base_url}/api/admin/redemptions",
        headers=_auth_headers(admin["token"]),
        timeout=25,
    )
    assert admin_list.status_code == 200
    matched = [item for item in admin_list.json() if item["redemption_id"] == redemption["redemption_id"]]
    assert len(matched) == 1
    assert matched[0]["state"] == "CA"
    assert "account ending 9876" in (matched[0].get("payout_summary") or "")

    approve = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/approve-compliance",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Compliance approved"},
        timeout=25,
    )
    assert approve.status_code == 200
    assert approve.json()["status"] == "payout_pending"

    deny = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/deny",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Denied at payout"},
        timeout=25,
    )
    assert deny.status_code == 200
    assert deny.json()["status"] == "denied"

    after = _wallet(api_client, valid_base_url, player["token"])
    assert after["sweeps_coins"] == pytest.approx(before["sweeps_coins"], rel=0, abs=0.01)


def test_debit_redemption_mark_paid_workflow_and_masked_summary(api_client, valid_base_url, created_user_ids, mongo_db):
    player = _register_player(api_client, valid_base_url, created_user_ids)
    _set_sc_balance(mongo_db, player["user"]["user_id"], 25)

    create = api_client.post(
        f"{valid_base_url}/api/redemptions",
        headers=_auth_headers(player["token"]),
        json=_payload(
            payout_method="debit_card",
            bank_account_holder=None,
            bank_name=None,
            bank_routing_number=None,
            bank_account_last4=None,
            debit_cardholder_name="TEST Eligibility",
            debit_card_last4="4242",
            debit_exp_month="12",
            debit_exp_year="2028",
        ),
        timeout=25,
    )
    assert create.status_code == 200
    redemption = create.json()
    assert redemption["status"] == "pending_compliance"
    assert "card ending 4242" in redemption["payout_summary"]

    admin = _login_admin(api_client, valid_base_url)
    approve = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/approve-compliance",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Compliance approved"},
        timeout=25,
    )
    assert approve.status_code == 200
    assert approve.json()["status"] == "payout_pending"

    paid = api_client.post(
        f"{valid_base_url}/api/admin/redemptions/{redemption['redemption_id']}/mark-paid",
        headers=_auth_headers(admin["token"]),
        json={"note": "TEST Paid"},
        timeout=25,
    )
    assert paid.status_code == 200
    assert paid.json()["status"] == "paid"
    assert paid.json()["paid_at"]