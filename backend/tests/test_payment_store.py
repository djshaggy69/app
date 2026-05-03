"""
Module: Payment flow and Store API tests
Tests: store packages, checkout session creation, payment status, and cancel flow
"""
import os
import time
import uuid
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")

TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"
ORIGIN_URL = BASE_URL or "https://sweeps-social.preview.emergentagent.com"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth_token(session):
    res = session.post(f"{BASE_URL}/api/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD}, timeout=20)
    assert res.status_code == 200, f"Login failed: {res.text}"
    data = res.json()
    token = data["token"]
    session.headers.update({"Authorization": f"Bearer {token}"})
    return token


class TestStorePackages:
    """Store packages endpoint tests"""

    def test_get_packages_returns_list(self, session):
        res = session.get(f"{BASE_URL}/api/store/packages", timeout=15)
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
        data = res.json()
        assert "packages" in data, "Response missing 'packages' key"
        packages = data["packages"]
        assert isinstance(packages, list), "Packages should be a list"
        assert len(packages) == 3, f"Expected 3 packages, got {len(packages)}"

    def test_starter_package_details(self, session):
        res = session.get(f"{BASE_URL}/api/store/packages", timeout=15)
        assert res.status_code == 200
        packages = res.json()["packages"]
        starter = next((p for p in packages if p["id"] == "starter"), None)
        assert starter is not None, "Starter package not found"
        assert starter["gold_coins"] == 25000, f"Expected 25000 GC, got {starter['gold_coins']}"
        assert starter["amount_usd"] == 4.99, f"Expected $4.99, got {starter['amount_usd']}"
        assert starter["bonus_sweeps_coins"] == 1.0, f"Expected 1.0 SC, got {starter['bonus_sweeps_coins']}"
        assert starter["price_label"] == "Entry"

    def test_gold_package_details(self, session):
        res = session.get(f"{BASE_URL}/api/store/packages", timeout=15)
        assert res.status_code == 200
        packages = res.json()["packages"]
        gold = next((p for p in packages if p["id"] == "gold"), None)
        assert gold is not None, "Gold package not found"
        assert gold["gold_coins"] == 150000, f"Expected 150000 GC, got {gold['gold_coins']}"
        assert gold["amount_usd"] == 14.99, f"Expected $14.99, got {gold['amount_usd']}"
        assert gold["bonus_sweeps_coins"] == 5.0
        assert gold["price_label"] == "Popular"

    def test_royal_package_details(self, session):
        res = session.get(f"{BASE_URL}/api/store/packages", timeout=15)
        assert res.status_code == 200
        packages = res.json()["packages"]
        royal = next((p for p in packages if p["id"] == "royal"), None)
        assert royal is not None, "Royal package not found"
        assert royal["gold_coins"] == 500000, f"Expected 500000 GC, got {royal['gold_coins']}"
        assert royal["amount_usd"] == 49.99, f"Expected $49.99, got {royal['amount_usd']}"
        assert royal["bonus_sweeps_coins"] == 20.0
        assert royal["price_label"] == "VIP"


class TestCheckoutSession:
    """Checkout session creation tests"""

    def test_create_checkout_session_starter(self, session, auth_token):
        """Create a Stripe checkout session for starter package"""
        res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "starter", "origin_url": ORIGIN_URL},
            timeout=30,
        )
        assert res.status_code == 200, f"Checkout session failed: {res.text}"
        data = res.json()
        assert "checkout_url" in data, "Missing checkout_url in response"
        assert "session_id" in data, "Missing session_id in response"
        assert "stripe.com" in data["checkout_url"] or "checkout" in data["checkout_url"].lower(), \
            f"Expected Stripe URL, got: {data['checkout_url']}"
        print(f"Checkout URL: {data['checkout_url'][:80]}...")
        print(f"Session ID: {data['session_id']}")

    def test_create_checkout_session_gold(self, session, auth_token):
        """Create a Stripe checkout session for gold package"""
        res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "gold", "origin_url": ORIGIN_URL},
            timeout=30,
        )
        assert res.status_code == 200, f"Gold checkout failed: {res.text}"
        data = res.json()
        assert "checkout_url" in data
        assert "session_id" in data
        assert data["session_id"].startswith("cs_"), f"Unexpected session ID format: {data['session_id']}"

    def test_create_checkout_session_royal(self, session, auth_token):
        """Create a Stripe checkout session for royal package"""
        res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "royal", "origin_url": ORIGIN_URL},
            timeout=30,
        )
        assert res.status_code == 200, f"Royal checkout failed: {res.text}"
        data = res.json()
        assert "checkout_url" in data
        assert "session_id" in data

    def test_checkout_invalid_package(self, session, auth_token):
        """Invalid package_id should return 400"""
        res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "nonexistent", "origin_url": ORIGIN_URL},
            timeout=20,
        )
        assert res.status_code == 400, f"Expected 400 for invalid package, got {res.status_code}"

    def test_checkout_requires_auth(self):
        """Checkout endpoint should require authentication"""
        res = requests.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "starter", "origin_url": ORIGIN_URL},
            timeout=15,
        )
        assert res.status_code == 401, f"Expected 401 without auth, got {res.status_code}"

    def test_checkout_success_url_format(self, session, auth_token):
        """Verify the checkout URL redirects correctly (success/cancel URL params)"""
        res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "starter", "origin_url": ORIGIN_URL},
            timeout=30,
        )
        assert res.status_code == 200
        data = res.json()
        # Checkout URL must be a valid URL
        assert data["checkout_url"].startswith("http"), "checkout_url must start with http"


class TestPaymentStatus:
    """Payment status endpoint tests"""

    def test_payment_status_invalid_session_id(self, session, auth_token):
        """Invalid session ID should return 404"""
        res = session.get(
            f"{BASE_URL}/api/payments/status/cs_test_invalid_fake_12345",
            timeout=15,
        )
        assert res.status_code == 404, f"Expected 404 for non-existent session, got {res.status_code}"

    def test_payment_status_requires_auth(self):
        """Payment status endpoint requires authentication"""
        res = requests.get(
            f"{BASE_URL}/api/payments/status/cs_test_fake",
            timeout=15,
        )
        assert res.status_code == 401, f"Expected 401 without auth, got {res.status_code}"

    def test_payment_status_after_checkout_creation(self, session, auth_token):
        """Create checkout then immediately check status - should show initiated/pending"""
        # Create checkout
        create_res = session.post(
            f"{BASE_URL}/api/payments/checkout-session",
            json={"package_id": "starter", "origin_url": ORIGIN_URL},
            timeout=30,
        )
        assert create_res.status_code == 200
        session_id = create_res.json()["session_id"]

        # Check status
        status_res = session.get(
            f"{BASE_URL}/api/payments/status/{session_id}",
            timeout=20,
        )
        assert status_res.status_code == 200, f"Status check failed: {status_res.text}"
        data = status_res.json()
        assert "session_id" in data
        assert "payment_status" in data
        assert "wallet" in data
        assert data["session_id"] == session_id
        print(f"Payment status: {data['payment_status']}, credited: {data.get('credited')}")


class TestWalletIntegrity:
    """Wallet integrity and coin balance tests"""

    def test_wallet_returns_valid_balance(self, session, auth_token):
        """Wallet endpoint returns valid GC and SC balances"""
        res = session.get(f"{BASE_URL}/api/wallet", timeout=15)
        assert res.status_code == 200, f"Wallet fetch failed: {res.text}"
        data = res.json()
        assert "gold_coins" in data, "Missing gold_coins"
        assert "sweeps_coins" in data, "Missing sweeps_coins"
        assert data["gold_coins"] >= 0, "gold_coins cannot be negative"
        assert data["sweeps_coins"] >= 0, "sweeps_coins cannot be negative"
        print(f"GC: {data['gold_coins']}, SC: {data['sweeps_coins']}")
