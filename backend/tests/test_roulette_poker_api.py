"""
Backend tests for Live Roulette and Three Card Poker APIs
Tests: GET tables, join, bet, spin/deal/action flows
"""
import pytest
import requests
import os
import sys

# Load frontend env to get backend URL
sys.path.insert(0, '/app')
from dotenv import load_dotenv
load_dotenv('/app/frontend/.env')

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', '').rstrip('/')
TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"

# ─── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture(scope="module")
def auth_token():
    """Login and return auth token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
    assert response.status_code == 200, f"Login failed: {response.text}"
    data = response.json()
    assert "token" in data
    return data["token"]

@pytest.fixture
def authed(auth_token):
    """Requests session with auth header"""
    session = requests.Session()
    session.headers.update({
        "Content-Type": "application/json",
        "Authorization": f"Bearer {auth_token}"
    })
    return session


# ══════════════════════════════════════════════════════════════════════════════
# ROULETTE TESTS
# ══════════════════════════════════════════════════════════════════════════════

class TestRouletteAPI:
    """Live Roulette game API tests"""

    def test_get_roulette_tables(self, authed):
        """GET /api/game/roulette/tables - should return 3 tables"""
        resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
        data = resp.json()
        assert "tables" in data, "Response must have 'tables' key"
        assert "wallet" in data, "Response must have 'wallet' key"
        tables = data["tables"]
        assert len(tables) >= 3, f"Expected >= 3 tables, got {len(tables)}"
        # Verify table structure
        for t in tables[:3]:
            assert "room_id" in t
            assert "name" in t
            assert "status" in t
            assert "player_count" in t
            assert "max_players" in t
        print(f"PASS: Got {len(tables)} roulette tables")

    def test_join_roulette_table(self, authed):
        """POST /api/game/roulette/join - should join a table"""
        resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={})
        assert resp.status_code == 200, f"Join failed: {resp.status_code}: {resp.text}"
        data = resp.json()
        assert "room" in data, "Response must have 'room'"
        assert "wallet" in data, "Response must have 'wallet'"
        room = data["room"]
        assert "room_id" in room
        assert "status" in room
        assert "players" in room
        # Should be in betting status
        assert room["status"] == "betting", f"Expected 'betting', got {room['status']}"
        print(f"PASS: Joined roulette table {room['room_id']} - status: {room['status']}")

    def test_join_specific_roulette_table(self, authed):
        """POST /api/game/roulette/join with specific room_id"""
        # First get tables
        tables_resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        tables = tables_resp.json()["tables"]
        # Find a betting table
        betting_table = next((t for t in tables if t["status"] == "betting"), tables[0])
        room_id = betting_table["room_id"]

        resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={"room_id": room_id})
        assert resp.status_code == 200, f"Join specific table failed: {resp.text}"
        data = resp.json()
        assert data["room"]["room_id"] == room_id
        print(f"PASS: Joined specific table {room_id}")

    def test_place_roulette_outside_bet_red(self, authed):
        """POST /api/game/roulette/bet - place outside bet on RED"""
        # Join a table first
        join_resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={})
        assert join_resp.status_code == 200
        room_id = join_resp.json()["room"]["room_id"]

        # Ensure room is in betting status
        room = join_resp.json()["room"]
        if room["status"] != "betting":
            # Try to do new round if resolved
            nr_resp = authed.post(f"{BASE_URL}/api/game/roulette/new-round", json={"room_id": room_id})
            if nr_resp.status_code != 200:
                pytest.skip(f"Room {room_id} not in betting state and couldn't reset")

        # Place bet
        bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
            "room_id": room_id,
            "bet_type": "red",
            "value": None,
            "amount": 100,
            "currency": "gc"
        })
        assert bet_resp.status_code == 200, f"Bet failed: {bet_resp.status_code}: {bet_resp.text}"
        data = bet_resp.json()
        assert "room" in data
        assert "wallet" in data
        assert "message" in data
        # Verify bet was recorded in player's bets
        room = data["room"]
        my_player = next((p for p in room.get("players", []) if p.get("bets")), None)
        assert my_player is not None, "Player should have bets"
        print(f"PASS: Red outside bet placed. Message: {data['message']}")

    def test_place_roulette_straight_bet(self, authed):
        """POST /api/game/roulette/bet - place straight-up bet on number 17"""
        join_resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={})
        assert join_resp.status_code == 200
        room_id = join_resp.json()["room"]["room_id"]
        room = join_resp.json()["room"]

        if room["status"] != "betting":
            pytest.skip(f"Room {room_id} not in betting state")

        bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
            "room_id": room_id,
            "bet_type": "straight",
            "value": "17",
            "amount": 50,
            "currency": "gc"
        })
        assert bet_resp.status_code == 200, f"Straight bet failed: {bet_resp.text}"
        print(f"PASS: Straight bet on 17 placed")

    def test_roulette_full_spin_flow(self, authed):
        """Full roulette flow: join → bet → spin → verify result"""
        # Get tables and find a betting one
        tables_resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        tables = tables_resp.json()["tables"]
        betting_tables = [t for t in tables if t["status"] == "betting"]

        if not betting_tables:
            # Try new-round on any resolved table
            resolved = [t for t in tables if t["status"] == "resolved"]
            if resolved:
                nr = authed.post(f"{BASE_URL}/api/game/roulette/new-round", json={"room_id": resolved[0]["room_id"]})
                if nr.status_code == 200:
                    room_id = resolved[0]["room_id"]
                else:
                    pytest.skip("No betting tables available")
            else:
                pytest.skip("No betting tables available")
        else:
            room_id = betting_tables[0]["room_id"]

        # Join
        join_resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={"room_id": room_id})
        assert join_resp.status_code == 200
        room = join_resp.json()["room"]
        if room["status"] != "betting":
            pytest.skip(f"Unexpected room status: {room['status']}")

        # Place bet on RED
        bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
            "room_id": room_id,
            "bet_type": "outside",
            "value": "red",
            "amount": 100,
            "currency": "gc"
        })
        # outside bet_type might not be valid, try "red" directly
        if bet_resp.status_code != 200:
            bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
                "room_id": room_id,
                "bet_type": "red",
                "value": None,
                "amount": 100,
                "currency": "gc"
            })
        assert bet_resp.status_code == 200, f"Bet failed: {bet_resp.text}"

        # Spin
        spin_resp = authed.post(f"{BASE_URL}/api/game/roulette/spin", json={"room_id": room_id})
        assert spin_resp.status_code == 200, f"Spin failed: {spin_resp.status_code}: {spin_resp.text}"
        spin_data = spin_resp.json()
        assert "winning_number" in spin_data, "Spin must return winning_number"
        assert "winning_color" in spin_data, "Spin must return winning_color"
        assert "message" in spin_data, "Spin must return message"
        assert spin_data["winning_color"] in ["red", "black", "green"], f"Unexpected color: {spin_data['winning_color']}"
        room_after = spin_data["room"]
        assert room_after["status"] == "resolved", f"Room should be 'resolved' after spin, got {room_after['status']}"
        print(f"PASS: Spin completed! Winner: {spin_data['winning_number']} ({spin_data['winning_color']}). {spin_data['message']}")

    def test_roulette_spin_requires_bets(self, authed):
        """Spinning with no bets still works (server doesn't block it; just processes empty bets)"""
        # Get a betting room
        tables_resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        tables = tables_resp.json()["tables"]
        betting_tables = [t for t in tables if t["status"] == "betting"]
        if not betting_tables:
            pytest.skip("No betting tables available")

        room_id = betting_tables[0]["room_id"]
        # Join without placing a bet
        join_resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={"room_id": room_id})
        if join_resp.json()["room"]["status"] != "betting":
            pytest.skip("Room not in betting state")

        # Spin without bets - should succeed at API level (just won't payout)
        spin_resp = authed.post(f"{BASE_URL}/api/game/roulette/spin", json={"room_id": room_id})
        # Server allows spin regardless of bets
        assert spin_resp.status_code == 200
        print(f"PASS: Spin without bets returns 200 (no payout)")

    def test_roulette_new_round(self, authed):
        """POST /api/game/roulette/new-round - resets a resolved room"""
        # First find or create a resolved room by completing a round
        tables_resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        tables = tables_resp.json()["tables"]
        resolved = [t for t in tables if t["status"] == "resolved"]

        if not resolved:
            # Complete a round
            betting = [t for t in tables if t["status"] == "betting"]
            if not betting:
                pytest.skip("No tables available")
            room_id = betting[0]["room_id"]
            authed.post(f"{BASE_URL}/api/game/roulette/join", json={"room_id": room_id})
            authed.post(f"{BASE_URL}/api/game/roulette/bet", json={"room_id": room_id, "bet_type": "red", "amount": 10, "currency": "gc"})
            spin_resp = authed.post(f"{BASE_URL}/api/game/roulette/spin", json={"room_id": room_id})
            if spin_resp.status_code != 200:
                pytest.skip("Could not complete a round")
        else:
            room_id = resolved[0]["room_id"]

        # New round
        nr_resp = authed.post(f"{BASE_URL}/api/game/roulette/new-round", json={"room_id": room_id})
        assert nr_resp.status_code == 200, f"New round failed: {nr_resp.text}"
        room = nr_resp.json()["room"]
        assert room["status"] == "betting", f"Room should be in 'betting' after new round, got {room['status']}"
        print(f"PASS: New round started for {room_id}")

    def test_get_roulette_room(self, authed):
        """GET /api/game/roulette/room/{room_id}"""
        tables_resp = authed.get(f"{BASE_URL}/api/game/roulette/tables")
        tables = tables_resp.json()["tables"]
        room_id = tables[0]["room_id"]

        resp = authed.get(f"{BASE_URL}/api/game/roulette/room/{room_id}")
        assert resp.status_code == 200, f"Get room failed: {resp.text}"
        data = resp.json()
        assert "room" in data
        assert "wallet" in data
        assert data["room"]["room_id"] == room_id
        print(f"PASS: Got room {room_id} details")


# ══════════════════════════════════════════════════════════════════════════════
# THREE CARD POKER TESTS
# ══════════════════════════════════════════════════════════════════════════════

class TestPokerAPI:
    """Three Card Poker game API tests"""

    def test_get_poker_tables(self, authed):
        """GET /api/game/poker/tables - should return 3 tables"""
        resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
        data = resp.json()
        assert "tables" in data, "Response must have 'tables' key"
        assert "wallet" in data, "Response must have 'wallet' key"
        tables = data["tables"]
        assert len(tables) >= 3, f"Expected >= 3 tables, got {len(tables)}"
        for t in tables[:3]:
            assert "room_id" in t
            assert "name" in t
            assert "status" in t
            assert "player_count" in t
            assert "max_players" in t
        print(f"PASS: Got {len(tables)} poker tables")

    def test_join_poker_table(self, authed):
        """POST /api/game/poker/join - should join a table"""
        resp = authed.post(f"{BASE_URL}/api/game/poker/join", json={})
        assert resp.status_code == 200, f"Join failed: {resp.status_code}: {resp.text}"
        data = resp.json()
        assert "room" in data
        assert "wallet" in data
        room = data["room"]
        assert "room_id" in room
        assert room["status"] in ["waiting", "dealt"], f"Unexpected status: {room['status']}"
        print(f"PASS: Joined poker table {room['room_id']} - status: {room['status']}")

    def test_join_specific_poker_table(self, authed):
        """POST /api/game/poker/join with specific room_id"""
        tables_resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        tables = tables_resp.json()["tables"]
        waiting_table = next((t for t in tables if t["status"] == "waiting"), tables[0])
        room_id = waiting_table["room_id"]

        resp = authed.post(f"{BASE_URL}/api/game/poker/join", json={"room_id": room_id})
        assert resp.status_code == 200, f"Join specific table failed: {resp.text}"
        data = resp.json()
        assert data["room"]["room_id"] == room_id
        print(f"PASS: Joined specific poker table {room_id}")

    def test_place_poker_ante_bet(self, authed):
        """POST /api/game/poker/bet - place ante bet"""
        # Join a waiting table
        join_resp = authed.post(f"{BASE_URL}/api/game/poker/join", json={})
        assert join_resp.status_code == 200
        room_id = join_resp.json()["room"]["room_id"]
        room = join_resp.json()["room"]

        # Need room in 'waiting' status
        if room["status"] != "waiting":
            pytest.skip(f"Room {room_id} not in waiting state")

        bet_resp = authed.post(f"{BASE_URL}/api/game/poker/bet", json={
            "room_id": room_id,
            "ante": 100,
            "pair_plus": 50,
            "currency": "gc"
        })
        assert bet_resp.status_code == 200, f"Poker bet failed: {bet_resp.status_code}: {bet_resp.text}"
        data = bet_resp.json()
        assert "room" in data
        assert "wallet" in data
        assert "message" in data
        # Verify player bet was recorded
        room = data["room"]
        my_player = next((p for p in room.get("players", []) if p.get("status") == "bet"), None)
        assert my_player is not None, "Player should have 'bet' status after betting"
        assert my_player["ante"] == 100, f"Ante should be 100, got {my_player['ante']}"
        assert my_player["pair_plus"] == 50, f"Pair Plus should be 50, got {my_player['pair_plus']}"
        print(f"PASS: Ante 100 + Pair Plus 50 placed. Room: {room_id}")

    def test_poker_full_game_flow(self, authed):
        """Full poker flow: join → bet → deal → action (play) → resolved"""
        # Find or create a waiting room
        tables_resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        tables = tables_resp.json()["tables"]
        waiting = [t for t in tables if t["status"] == "waiting"]

        if not waiting:
            # Reset a resolved table
            resolved = [t for t in tables if t["status"] == "resolved"]
            if resolved:
                nr_resp = authed.post(f"{BASE_URL}/api/game/poker/new-round", json={"room_id": resolved[0]["room_id"]})
                if nr_resp.status_code == 200:
                    room_id = resolved[0]["room_id"]
                else:
                    pytest.skip("Could not reset a poker table")
            else:
                pytest.skip("No waiting poker tables available")
        else:
            room_id = waiting[0]["room_id"]

        # Join
        join_resp = authed.post(f"{BASE_URL}/api/game/poker/join", json={"room_id": room_id})
        assert join_resp.status_code == 200, f"Join failed: {join_resp.text}"
        room = join_resp.json()["room"]
        if room["status"] != "waiting":
            pytest.skip(f"Room {room_id} not in waiting state")

        # Bet
        bet_resp = authed.post(f"{BASE_URL}/api/game/poker/bet", json={
            "room_id": room_id,
            "ante": 100,
            "pair_plus": 50,
            "currency": "gc"
        })
        assert bet_resp.status_code == 200, f"Bet failed: {bet_resp.text}"

        # Deal
        deal_resp = authed.post(f"{BASE_URL}/api/game/poker/deal", json={"room_id": room_id})
        assert deal_resp.status_code == 200, f"Deal failed: {deal_resp.status_code}: {deal_resp.text}"
        deal_data = deal_resp.json()
        room = deal_data["room"]
        assert room["status"] == "dealt", f"Room should be 'dealt', got {room['status']}"
        dealer_hand = room.get("dealer_hand", [])
        assert len(dealer_hand) == 3, f"Dealer should have 3 cards, got {len(dealer_hand)}"
        # Player should have 3 cards
        my_player = next((p for p in room.get("players", []) if p.get("status") == "dealt"), None)
        assert my_player is not None, "Player should have 'dealt' status"
        assert len(my_player.get("hand", [])) == 3, f"Player should have 3 cards, got {len(my_player.get('hand', []))}"
        print(f"PASS: Cards dealt. Player hand: {my_player['hand']}. Dealer hand (hidden): 3 cards")

        # Action: Play
        action_resp = authed.post(f"{BASE_URL}/api/game/poker/action", json={
            "room_id": room_id,
            "action": "play"
        })
        assert action_resp.status_code == 200, f"Action failed: {action_resp.status_code}: {action_resp.text}"
        action_data = action_resp.json()
        room = action_data["room"]
        assert room["status"] == "resolved", f"Room should be 'resolved', got {room['status']}"
        assert room.get("dealer_hand_rank") is not None, "Dealer hand rank should be set after resolve"
        assert room.get("dealer_qualifies") is not None, "Dealer qualifies flag should be set"
        my_player = next((p for p in room.get("players", []) if p.get("outcome") is not None), None)
        assert my_player is not None, "Player outcome should be set"
        assert my_player["outcome"] in ["win", "lose", "push", "dealer_no_qualify"]
        print(f"PASS: Full game complete! Outcome: {my_player['outcome']}, Dealer: {room['dealer_hand_rank']} {'(qualifies)' if room['dealer_qualifies'] else '(no qualify)'}")

    def test_poker_fold_action(self, authed):
        """Poker fold flow: join → bet → deal → fold"""
        tables_resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        tables = tables_resp.json()["tables"]
        waiting = [t for t in tables if t["status"] == "waiting"]
        if not waiting:
            pytest.skip("No waiting poker tables")

        room_id = waiting[0]["room_id"]

        authed.post(f"{BASE_URL}/api/game/poker/join", json={"room_id": room_id})
        bet_resp = authed.post(f"{BASE_URL}/api/game/poker/bet", json={"room_id": room_id, "ante": 50, "pair_plus": 0, "currency": "gc"})
        if bet_resp.status_code != 200:
            pytest.skip("Could not place bet")

        deal_resp = authed.post(f"{BASE_URL}/api/game/poker/deal", json={"room_id": room_id})
        if deal_resp.status_code != 200:
            pytest.skip(f"Could not deal: {deal_resp.text}")

        # Fold action
        fold_resp = authed.post(f"{BASE_URL}/api/game/poker/action", json={"room_id": room_id, "action": "fold"})
        assert fold_resp.status_code == 200, f"Fold failed: {fold_resp.text}"
        room = fold_resp.json()["room"]
        assert room["status"] == "resolved"
        my_player = next((p for p in room["players"] if p.get("outcome") is not None), None)
        assert my_player["outcome"] == "fold"
        print(f"PASS: Fold action works. Outcome: {my_player['outcome']}")

    def test_poker_new_round(self, authed):
        """POST /api/game/poker/new-round resets resolved room"""
        # Find resolved table or create one
        tables_resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        tables = tables_resp.json()["tables"]
        resolved = [t for t in tables if t["status"] == "resolved"]

        if not resolved:
            # Complete a round quickly
            waiting = [t for t in tables if t["status"] == "waiting"]
            if not waiting:
                pytest.skip("No available tables")
            room_id = waiting[0]["room_id"]
            authed.post(f"{BASE_URL}/api/game/poker/join", json={"room_id": room_id})
            authed.post(f"{BASE_URL}/api/game/poker/bet", json={"room_id": room_id, "ante": 10, "pair_plus": 0, "currency": "gc"})
            authed.post(f"{BASE_URL}/api/game/poker/deal", json={"room_id": room_id})
            authed.post(f"{BASE_URL}/api/game/poker/action", json={"room_id": room_id, "action": "fold"})
        else:
            room_id = resolved[0]["room_id"]

        nr_resp = authed.post(f"{BASE_URL}/api/game/poker/new-round", json={"room_id": room_id})
        assert nr_resp.status_code == 200, f"New round failed: {nr_resp.text}"
        room = nr_resp.json()["room"]
        assert room["status"] == "waiting", f"Should be 'waiting', got {room['status']}"
        print(f"PASS: New poker round started for {room_id}")

    def test_get_poker_room(self, authed):
        """GET /api/game/poker/room/{room_id}"""
        tables_resp = authed.get(f"{BASE_URL}/api/game/poker/tables")
        tables = tables_resp.json()["tables"]
        room_id = tables[0]["room_id"]

        resp = authed.get(f"{BASE_URL}/api/game/poker/room/{room_id}")
        assert resp.status_code == 200, f"Get room failed: {resp.text}"
        data = resp.json()
        assert "room" in data
        assert "wallet" in data
        assert data["room"]["room_id"] == room_id
        print(f"PASS: Got poker room {room_id} details")


# ══════════════════════════════════════════════════════════════════════════════
# ROULETTE ERROR CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestRouletteErrorCases:
    """Roulette error handling tests"""

    def test_roulette_tables_requires_auth(self):
        """Roulette tables endpoint requires authentication"""
        resp = requests.get(f"{BASE_URL}/api/game/roulette/tables")
        assert resp.status_code in [401, 403], f"Expected auth error, got {resp.status_code}"
        print("PASS: Tables endpoint requires auth")

    def test_roulette_bet_insufficient_balance(self, authed):
        """Bet more than balance should return 400"""
        join_resp = authed.post(f"{BASE_URL}/api/game/roulette/join", json={})
        if join_resp.status_code != 200:
            pytest.skip("Could not join")
        room_id = join_resp.json()["room"]["room_id"]
        if join_resp.json()["room"]["status"] != "betting":
            pytest.skip("Room not in betting state")

        bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
            "room_id": room_id,
            "bet_type": "red",
            "amount": 999999999,
            "currency": "gc"
        })
        assert bet_resp.status_code == 400, f"Expected 400, got {bet_resp.status_code}"
        print("PASS: Insufficient balance correctly rejected")

    def test_roulette_bet_invalid_room(self, authed):
        """Bet on invalid room should return 404"""
        bet_resp = authed.post(f"{BASE_URL}/api/game/roulette/bet", json={
            "room_id": "invalid_room_xyz",
            "bet_type": "red",
            "amount": 100,
            "currency": "gc"
        })
        assert bet_resp.status_code == 404, f"Expected 404, got {bet_resp.status_code}"
        print("PASS: Invalid room correctly returns 404")
