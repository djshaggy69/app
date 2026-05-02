"""
Backend tests for admin eligibility config and GET eligibility config endpoints.
Tests: GET /api/eligibility/config, PUT /api/admin/eligibility/config
"""
import os
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL") or "").rstrip("/")
ADMIN_EMAIL = "flatmountaincasino@gmail.com"
ADMIN_PASSWORD = "Password123!"
PLAYER_EMAIL = "test.player.1777681350@example.com"
PLAYER_PASSWORD = "Password123!"


@pytest.fixture(scope="module")
def api():
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session


@pytest.fixture(scope="module")
def base_url():
    if not BASE_URL:
        pytest.skip("EXPO_PUBLIC_BACKEND_URL not set")
    return BASE_URL


@pytest.fixture(scope="module")
def admin_token(api, base_url):
    """Get admin JWT token via login"""
    res = api.post(f"{base_url}/api/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=25)
    if res.status_code != 200:
        pytest.skip(f"Admin login failed: {res.status_code} {res.text}")
    return res.json()["token"]


@pytest.fixture(scope="module")
def player_token(api, base_url):
    """Get player JWT token via login"""
    res = api.post(f"{base_url}/api/auth/login", json={"email": PLAYER_EMAIL, "password": PLAYER_PASSWORD}, timeout=25)
    if res.status_code != 200:
        pytest.skip(f"Player login failed: {res.status_code} {res.text}")
    return res.json()["token"]


# ── GET /api/eligibility/config ──

class TestGetEligibilityConfig:
    """GET /api/eligibility/config - public endpoint"""

    def test_get_returns_200(self, api, base_url):
        """Public endpoint should return 200 without auth"""
        res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"

    def test_get_returns_restricted_states_list(self, api, base_url):
        """Response should contain restricted_states as a list"""
        res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        assert res.status_code == 200
        data = res.json()
        assert "restricted_states" in data, "Missing restricted_states field"
        assert isinstance(data["restricted_states"], list), "restricted_states should be a list"

    def test_get_returns_allowed_states_list(self, api, base_url):
        """Response should contain allowed_states as a list"""
        res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        data = res.json()
        assert "allowed_states" in data, "Missing allowed_states field"
        assert isinstance(data["allowed_states"], list), "allowed_states should be a list"

    def test_get_returns_minimum_redemption_sc(self, api, base_url):
        """Response should contain minimum_redemption_sc"""
        res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        data = res.json()
        assert "minimum_redemption_sc" in data, "Missing minimum_redemption_sc field"
        assert data["minimum_redemption_sc"] >= 1, "minimum_redemption_sc should be >= 1"

    def test_restricted_states_not_in_allowed_states(self, api, base_url):
        """Restricted states should not appear in allowed_states"""
        res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        data = res.json()
        restricted = set(data["restricted_states"])
        allowed = set(data["allowed_states"])
        overlap = restricted & allowed
        assert len(overlap) == 0, f"States appear in both restricted and allowed: {overlap}"


# ── PUT /api/admin/eligibility/config ──

class TestPutEligibilityConfig:
    """PUT /api/admin/eligibility/config - admin only"""

    def test_put_without_auth_returns_401_or_403(self, api, base_url):
        """Unauthenticated PUT should return 401 or 403"""
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": ["CA"]},
            timeout=25,
        )
        assert res.status_code in (401, 403), f"Expected 401/403, got {res.status_code}"

    def test_put_with_player_token_returns_403(self, api, base_url, player_token):
        """Player (non-admin) should not be allowed to update eligibility config"""
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": ["CA"]},
            headers={"Authorization": f"Bearer {player_token}"},
            timeout=25,
        )
        assert res.status_code == 403, f"Expected 403 for non-admin, got {res.status_code}: {res.text}"

    def test_put_with_admin_token_returns_200(self, api, base_url, admin_token):
        """Admin can update eligibility config"""
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": ["NV", "WA"]},
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=25,
        )
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"

    def test_put_response_contains_restricted_states(self, api, base_url, admin_token):
        """PUT response contains the updated restricted_states"""
        payload = ["CT", "ID", "MI", "MT", "NV", "WA"]
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": payload},
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=25,
        )
        assert res.status_code == 200
        data = res.json()
        assert "restricted_states" in data
        # Backend sorts and de-dupes; check all requested states are present
        for state in payload:
            assert state in data["restricted_states"], f"{state} missing from restricted_states"

    def test_put_get_roundtrip_persists_changes(self, api, base_url, admin_token):
        """After PUT, GET should reflect the updated restricted_states"""
        new_restricted = ["NV", "WA", "CT"]
        api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": new_restricted},
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=25,
        )
        get_res = api.get(f"{base_url}/api/eligibility/config", timeout=25)
        assert get_res.status_code == 200
        data = get_res.json()
        for state in new_restricted:
            assert state in data["restricted_states"], f"{state} not persisted in GET response"

    def test_put_invalid_state_codes_filtered(self, api, base_url, admin_token):
        """Backend should silently filter out invalid state codes"""
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": ["NV", "XX", "ZZ", "WA"]},
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=25,
        )
        assert res.status_code == 200
        data = res.json()
        # Invalid codes XX and ZZ should be absent
        assert "XX" not in data["restricted_states"]
        assert "ZZ" not in data["restricted_states"]
        # Valid codes should be present
        assert "NV" in data["restricted_states"]
        assert "WA" in data["restricted_states"]

    def test_put_restores_default_restricted_states(self, api, base_url, admin_token):
        """Restore default restricted states after tests to avoid breaking other tests"""
        default_restricted = ["CT", "ID", "MI", "MT", "NV", "WA"]
        res = api.put(
            f"{base_url}/api/admin/eligibility/config",
            json={"restricted_states": default_restricted},
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=25,
        )
        assert res.status_code == 200
        data = res.json()
        assert sorted(data["restricted_states"]) == sorted(default_restricted)
