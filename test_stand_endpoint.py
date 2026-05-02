#!/usr/bin/env python3
"""
Targeted test for stand endpoint - tests multiple rounds until we get a hand we can stand on
"""

import requests
import sys

BACKEND_URL = "https://sweeps-social-casino.preview.emergentagent.com/api"
TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"

def test_stand_endpoint():
    print("Testing Stand Endpoint (will try multiple rounds to get a standable hand)")
    
    # Login
    response = requests.post(
        f"{BACKEND_URL}/auth/login",
        json={"email": TEST_EMAIL, "password": TEST_PASSWORD},
        timeout=10
    )
    
    if response.status_code != 200:
        print(f"❌ Login failed: {response.status_code}")
        return False
    
    token = response.json().get("token")
    headers = {"Authorization": f"Bearer {token}"}
    print("✅ Logged in")
    
    # Join table
    response = requests.post(
        f"{BACKEND_URL}/game/blackjack/join",
        headers=headers,
        json={"room_id": None},
        timeout=10
    )
    
    if response.status_code != 200:
        print(f"❌ Join failed: {response.status_code}")
        return False
    
    room_id = response.json().get("room_id")
    print(f"✅ Joined table: {room_id}")
    
    # Try up to 10 rounds to get a hand we can stand on
    for attempt in range(10):
        print(f"\n--- Attempt {attempt + 1} ---")
        
        # Place bet
        response = requests.post(
            f"{BACKEND_URL}/game/blackjack/bet",
            headers=headers,
            json={"room_id": room_id, "bet_amount": 100, "currency": "gc"},
            timeout=10
        )
        
        if response.status_code != 200:
            print(f"❌ Bet failed: {response.status_code}")
            continue
        
        data = response.json()
        players = data.get("players", [])
        status = data.get("status", "")
        
        # Find our player
        player = None
        for p in players:
            if p.get("bet_amount", 0) > 0:
                player = p
                break
        
        if not player:
            print("❌ Player not found")
            continue
        
        hand_value = player.get("hand_value", 0)
        player_status = player.get("status", "")
        
        print(f"Hand value: {hand_value}, Status: {player_status}")
        
        # If player has blackjack or is not in playing status, start new round
        if player_status != "playing":
            print(f"Player status is {player_status}, starting new round")
            requests.post(
                f"{BACKEND_URL}/game/blackjack/new-round",
                headers=headers,
                json={"room_id": room_id},
                timeout=10
            )
            continue
        
        # If hand value is low enough to stand safely, test stand
        if hand_value >= 12 and hand_value <= 20:
            print(f"✅ Good hand to test stand: {hand_value}")
            
            # Test stand
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/stand",
                headers=headers,
                json={"room_id": room_id},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                status = data.get("status", "")
                dealer_value = data.get("dealer_value", 0)
                dealer_hand = data.get("dealer_hand", [])
                
                print(f"✅ Stand successful!")
                print(f"Table status: {status}")
                print(f"Dealer value: {dealer_value}")
                print(f"Dealer hand: {len(dealer_hand)} cards")
                
                # Check if dealer cards are revealed
                hidden_cards = [c for c in dealer_hand if c.get("hidden")]
                if not hidden_cards:
                    print("✅ Dealer cards revealed after stand")
                else:
                    print(f"⚠️  {len(hidden_cards)} dealer cards still hidden")
                
                # Check player outcome
                for p in data.get("players", []):
                    p_status = p.get("status", "")
                    winnings = p.get("winnings", 0)
                    print(f"Player final status: {p_status}, winnings: {winnings}")
                
                return True
            else:
                print(f"❌ Stand failed: {response.status_code} - {response.text}")
                return False
        else:
            print(f"Hand value {hand_value} not ideal for stand test, trying new round")
            requests.post(
                f"{BACKEND_URL}/game/blackjack/new-round",
                headers=headers,
                json={"room_id": room_id},
                timeout=10
            )
    
    print("⚠️  Could not get a suitable hand after 10 attempts")
    return False

if __name__ == "__main__":
    success = test_stand_endpoint()
    sys.exit(0 if success else 1)
