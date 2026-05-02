import os
import time

import pytest
import requests


# Module: Fishing Royale live room + multiplayer + shooting integration checks
BASE_URL = (os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "").rstrip("/")


@pytest.fixture(scope="session")
def valid_base_url():
    if not BASE_URL:
        pytest.skip("EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL is not set")
    return BASE_URL


def _register(valid_base_url: str, name="Fish Tester"):
    email = f"fish.{int(time.time() * 1000)}@example.com"
    response = requests.post(
        f"{valid_base_url}/api/auth/register",
        json={"name": name, "email": email, "password": "Password123!", "age_confirmed": True},
        timeout=25,
    )
    assert response.status_code == 200, response.text
    return response.json()


def _headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_fishing_join_returns_shared_live_room_and_wallet(valid_base_url):
    auth = _register(valid_base_url)
    joined = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=_headers(auth["token"]), timeout=25)
    assert joined.status_code == 200, joined.text
    room = joined.json()
    assert room["room_id"] == "reef_lobby_1"
    assert len(room["fish"]) >= 8
    assert len(room["players"]) >= 1
    assert room["wallet"]["user_id"] == auth["user"]["user_id"]
    assert isinstance(room["jackpot_meter"], (int, float))


def test_fishing_room_get_keeps_player_visible(valid_base_url):
    auth = _register(valid_base_url, "Fish Room Viewer")
    headers = _headers(auth["token"])
    joined = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=headers, timeout=25)
    assert joined.status_code == 200, joined.text
    room_id = joined.json()["room_id"]

    room = requests.get(f"{valid_base_url}/api/game/fishing/room/{room_id}", headers=headers, timeout=25)
    assert room.status_code == 200, room.text
    players = room.json()["players"]
    me = [p for p in players if p["user_id"] == auth["user"]["user_id"]]
    assert len(me) == 1


def test_fishing_multiplayer_users_share_same_room_players_list(valid_base_url):
    auth_one = _register(valid_base_url, "Fish Player One")
    auth_two = _register(valid_base_url, "Fish Player Two")

    join_one = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=_headers(auth_one["token"]), timeout=25)
    assert join_one.status_code == 200, join_one.text
    room_id = join_one.json()["room_id"]

    join_two = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=_headers(auth_two["token"]), timeout=25)
    assert join_two.status_code == 200, join_two.text
    assert join_two.json()["room_id"] == room_id

    room_after = requests.get(f"{valid_base_url}/api/game/fishing/room/{room_id}", headers=_headers(auth_one["token"]), timeout=25)
    assert room_after.status_code == 200, room_after.text
    players = room_after.json()["players"]
    user_ids = {p["user_id"] for p in players}
    assert auth_one["user"]["user_id"] in user_ids
    assert auth_two["user"]["user_id"] in user_ids


def test_fishing_shoot_updates_wallet_room_and_leaderboard(valid_base_url):
    auth = _register(valid_base_url, "Fish Shooter")
    headers = _headers(auth["token"])
    joined = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=headers, timeout=25)
    joined.raise_for_status()
    fish = joined.json()["fish"][0]
    before_gc = joined.json()["wallet"]["gold_coins"]

    shot = requests.post(
        f"{valid_base_url}/api/game/fishing/shoot",
        headers=headers,
        json={"room_id": "reef_lobby_1", "fish_id": fish["fish_id"], "bet_amount": 25, "currency": "gc"},
        timeout=25,
    )
    assert shot.status_code == 200, shot.text
    data = shot.json()
    assert isinstance(data["hit"], bool)
    assert data["target"]["fish_id"] == fish["fish_id"]
    assert data["wallet"]["gold_coins"] <= before_gc + max(data["win_amount"], 0)
    assert len(data["room"]["players"]) >= 1
    shooter = next(player for player in data["room"]["players"] if player["user_id"] == auth["user"]["user_id"])
    assert shooter["shots"] >= 1


def test_fishing_shoot_rejects_insufficient_balance(valid_base_url):
    auth = _register(valid_base_url, "Fish Low Balance")
    headers = _headers(auth["token"])
    joined = requests.post(f"{valid_base_url}/api/game/fishing/join", headers=headers, timeout=25)
    assert joined.status_code == 200, joined.text
    fish = joined.json()["fish"][0]

    # 9,999,999 GC exceeds starter wallet and should fail server-side validation.
    shot = requests.post(
        f"{valid_base_url}/api/game/fishing/shoot",
        headers=headers,
        json={"room_id": "reef_lobby_1", "fish_id": fish["fish_id"], "bet_amount": 9999999, "currency": "gc"},
        timeout=25,
    )
    assert shot.status_code == 400
    assert "between" in shot.text or "Insufficient" in shot.text
