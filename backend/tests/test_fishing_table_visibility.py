import os
import re
import time

import pytest
import requests


# Module: Fishing table visibility + quick-join public table filtering checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or "").rstrip("/")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL is not set")
    return BASE_URL


def _register(valid_base_url: str, name: str = "Fish Visibility Tester"):
    email = f"fish.visibility.{int(time.time() * 1000)}@example.com"
    response = requests.post(
        f"{valid_base_url}/api/auth/register",
        json={"name": name, "email": email, "password": "Password123!", "age_confirmed": True},
        timeout=25,
    )
    assert response.status_code == 200, response.text
    return response.json()


def _headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_fishing_tables_only_expose_public_numeric_tables(valid_base_url):
    creator = _register(valid_base_url, "Private Room Seeder")
    private_join = requests.post(
        f"{valid_base_url}/api/game/fishing/join",
        headers=_headers(creator["token"]),
        json={"room_id": f"reef_table_test_{int(time.time() * 1000)}"},
        timeout=25,
    )
    assert private_join.status_code == 200, private_join.text

    viewer = _register(valid_base_url, "Public Table Viewer")
    tables = requests.get(f"{valid_base_url}/api/game/fishing/tables", headers=_headers(viewer["token"]), timeout=25)
    assert tables.status_code == 200, tables.text

    for table in tables.json()["tables"]:
        room_id = table["room_id"]
        name = table["name"]
        assert re.fullmatch(r"reef_table_([1-9]|[1-9][0-9])", room_id), room_id
        assert re.fullmatch(r"Gold Reef Table ([1-9]|[1-9][0-9])", name), name
        lowered = f"{room_id} {name}".lower()
        assert "private" not in lowered
        assert "test" not in lowered
        assert "timestamp" not in lowered


def test_quick_join_assigns_clean_public_table_name(valid_base_url):
    auth = _register(valid_base_url, "Quick Join Verifier")
    join_res = requests.post(
        f"{valid_base_url}/api/game/fishing/join",
        headers=_headers(auth["token"]),
        json={"room_id": ""},
        timeout=25,
    )
    assert join_res.status_code == 200, join_res.text

    room = join_res.json()
    assert re.fullmatch(r"reef_table_([1-9]|[1-9][0-9])", room["room_id"]), room["room_id"]
    assert re.fullmatch(r"Gold Reef Table ([1-9]|[1-9][0-9])", room["name"]), room["name"]