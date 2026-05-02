import os

import pytest
import requests


# Module: Google session callback API verification checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


def test_google_session_rejects_short_session_id(valid_base_url):
    res = requests.post(
        f"{valid_base_url}/api/auth/google/session",
        json={"session_id": "short"},
        timeout=20,
    )
    assert res.status_code == 422


def test_google_session_invalid_id_returns_401(valid_base_url):
    invalid_id = "invalid_session_id_for_test_123456789"
    res = requests.post(
        f"{valid_base_url}/api/auth/google/session",
        json={"session_id": invalid_id},
        timeout=20,
    )
    assert res.status_code == 401
    assert "verified" in res.text.lower()


def test_google_session_repeat_invalid_id_is_stable(valid_base_url):
    invalid_id = "invalid_session_id_for_repeat_test_987654321"
    first = requests.post(
        f"{valid_base_url}/api/auth/google/session",
        json={"session_id": invalid_id},
        timeout=20,
    )
    second = requests.post(
        f"{valid_base_url}/api/auth/google/session",
        json={"session_id": invalid_id},
        timeout=20,
    )
    assert first.status_code == 401
    assert second.status_code == 401
