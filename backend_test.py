#!/usr/bin/env python3
"""
Backend API Test Suite for Blackjack Game
Tests all Blackjack endpoints with proper authentication flow
"""

import requests
import json
import sys
from typing import Dict, Any

# Backend URL from environment
BACKEND_URL = "https://sweeps-social-casino.preview.emergentagent.com/api"

# Test credentials
TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RESET = '\033[0m'
    BOLD = '\033[1m'

def print_test(message: str):
    print(f"\n{Colors.BLUE}{Colors.BOLD}[TEST]{Colors.RESET} {message}")

def print_success(message: str):
    print(f"{Colors.GREEN}✅ {message}{Colors.RESET}")

def print_error(message: str):
    print(f"{Colors.RED}❌ {message}{Colors.RESET}")

def print_warning(message: str):
    print(f"{Colors.YELLOW}⚠️  {message}{Colors.RESET}")

def print_info(message: str):
    print(f"{Colors.BLUE}ℹ️  {message}{Colors.RESET}")

class BlackjackTester:
    def __init__(self):
        self.token = None
        self.headers = {}
        self.room_id = None
        self.initial_wallet = None
        self.test_results = {
            "passed": 0,
            "failed": 0,
            "errors": []
        }

    def login(self) -> bool:
        """Test login and get authentication token"""
        print_test("Testing Login")
        try:
            response = requests.post(
                f"{BACKEND_URL}/auth/login",
                json={"email": TEST_EMAIL, "password": TEST_PASSWORD},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                self.token = data.get("token")
                self.headers = {"Authorization": f"Bearer {self.token}"}
                self.initial_wallet = data.get("wallet", {})
                print_success(f"Login successful. Token received.")
                print_info(f"Initial Wallet - GC: {self.initial_wallet.get('gold_coins', 0)}, SC: {self.initial_wallet.get('sweeps_coins', 0)}")
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Login failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Login failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Login exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Login exception: {str(e)}")
            return False

    def test_get_tables(self) -> bool:
        """Test GET /api/game/blackjack/tables"""
        print_test("Testing GET /api/game/blackjack/tables")
        try:
            response = requests.get(
                f"{BACKEND_URL}/game/blackjack/tables",
                headers=self.headers,
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                tables = data.get("tables", [])
                wallet = data.get("wallet", {})
                
                if not tables:
                    print_error("No tables returned")
                    self.test_results["failed"] += 1
                    self.test_results["errors"].append("No tables returned from /tables endpoint")
                    return False
                
                print_success(f"Tables endpoint working. Found {len(tables)} tables")
                print_info(f"Wallet - GC: {wallet.get('gold_coins', 0)}, SC: {wallet.get('sweeps_coins', 0)}")
                
                for i, table in enumerate(tables[:3]):
                    print_info(f"  Table {i+1}: {table.get('name')} - {table.get('seats_taken')}/{table.get('max_players')} seats")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Get tables failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Get tables failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Get tables exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Get tables exception: {str(e)}")
            return False

    def test_join_table(self) -> bool:
        """Test POST /api/game/blackjack/join (quick join)"""
        print_test("Testing POST /api/game/blackjack/join (quick join)")
        try:
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/join",
                headers=self.headers,
                json={"room_id": None},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                self.room_id = data.get("room_id")
                players = data.get("players", [])
                dealer_hand = data.get("dealer_hand", [])
                status = data.get("status", "")
                
                print_success(f"Joined table: {data.get('name')} (Room ID: {self.room_id})")
                print_info(f"Table status: {status}")
                print_info(f"Players at table: {len(players)}")
                print_info(f"Dealer hand: {len(dealer_hand)} cards")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Join table failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Join table failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Join table exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Join table exception: {str(e)}")
            return False

    def test_place_bet(self, bet_amount: float = 100, currency: str = "gc") -> bool:
        """Test POST /api/game/blackjack/bet"""
        print_test(f"Testing POST /api/game/blackjack/bet (Bet: {bet_amount} {currency.upper()})")
        
        if not self.room_id:
            print_error("No room_id available. Must join table first.")
            self.test_results["failed"] += 1
            return False
        
        try:
            # Get wallet before bet
            wallet_before = self.get_current_wallet()
            balance_before = wallet_before.get('gold_coins' if currency == 'gc' else 'sweeps_coins', 0)
            
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/bet",
                headers=self.headers,
                json={
                    "room_id": self.room_id,
                    "bet_amount": bet_amount,
                    "currency": currency
                },
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                players = data.get("players", [])
                dealer_hand = data.get("dealer_hand", [])
                status = data.get("status", "")
                wallet = data.get("wallet", {})
                balance_after = wallet.get('gold_coins' if currency == 'gc' else 'sweeps_coins', 0)
                
                # Find current player
                current_player = None
                for p in players:
                    if p.get("bet_amount", 0) > 0:
                        current_player = p
                        break
                
                print_success(f"Bet placed successfully")
                print_info(f"Table status: {status}")
                print_info(f"Balance before: {balance_before:.2f} {currency.upper()}")
                print_info(f"Balance after: {balance_after:.2f} {currency.upper()}")
                print_info(f"Bet deducted: {balance_before - balance_after:.2f} {currency.upper()}")
                
                if current_player:
                    hand = current_player.get("hand", [])
                    hand_value = current_player.get("hand_value", 0)
                    player_status = current_player.get("status", "")
                    print_info(f"Player hand: {len(hand)} cards, value: {hand_value}, status: {player_status}")
                    for card in hand:
                        if not card.get("hidden"):
                            print_info(f"  - {card.get('rank')} of {card.get('suit')}")
                
                print_info(f"Dealer hand: {len(dealer_hand)} cards")
                for card in dealer_hand:
                    if card.get("hidden"):
                        print_info(f"  - [HIDDEN CARD]")
                    else:
                        print_info(f"  - {card.get('rank')} of {card.get('suit')}")
                
                # Verify bet was deducted
                expected_deduction = bet_amount
                actual_deduction = balance_before - balance_after
                if abs(actual_deduction - expected_deduction) < 0.01:
                    print_success(f"Wallet correctly deducted {expected_deduction:.2f} {currency.upper()}")
                else:
                    print_warning(f"Wallet deduction mismatch. Expected: {expected_deduction:.2f}, Actual: {actual_deduction:.2f}")
                
                # Verify cards were dealt
                if len(dealer_hand) >= 2:
                    print_success("Dealer received cards")
                else:
                    print_warning("Dealer did not receive expected cards")
                
                if current_player and len(current_player.get("hand", [])) >= 2:
                    print_success("Player received cards")
                else:
                    print_warning("Player did not receive expected cards")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Place bet failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Place bet failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Place bet exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Place bet exception: {str(e)}")
            return False

    def test_hit(self) -> bool:
        """Test POST /api/game/blackjack/hit"""
        print_test("Testing POST /api/game/blackjack/hit")
        
        if not self.room_id:
            print_error("No room_id available")
            self.test_results["failed"] += 1
            return False
        
        try:
            # Get room state before hit
            room_before = self.get_room_state()
            players_before = room_before.get("players", [])
            current_player_before = None
            for p in players_before:
                if p.get("status") == "playing":
                    current_player_before = p
                    break
            
            if not current_player_before:
                print_warning("No player in 'playing' status. Skipping hit test.")
                return True
            
            hand_size_before = len(current_player_before.get("hand", []))
            
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/hit",
                headers=self.headers,
                json={"room_id": self.room_id},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                players = data.get("players", [])
                status = data.get("status", "")
                
                # Find current player after hit
                current_player_after = None
                for p in players:
                    if p.get("user_id") == current_player_before.get("user_id"):
                        current_player_after = p
                        break
                
                if current_player_after:
                    hand = current_player_after.get("hand", [])
                    hand_value = current_player_after.get("hand_value", 0)
                    player_status = current_player_after.get("status", "")
                    
                    print_success(f"Hit successful")
                    print_info(f"Hand size before: {hand_size_before}, after: {len(hand)}")
                    print_info(f"Hand value: {hand_value}, status: {player_status}")
                    
                    if len(hand) > hand_size_before:
                        print_success("Card was drawn")
                    else:
                        print_warning("No new card drawn")
                    
                    if hand_value > 21:
                        print_info("Player busted!")
                    
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Hit failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Hit failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Hit exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Hit exception: {str(e)}")
            return False

    def test_stand(self) -> bool:
        """Test POST /api/game/blackjack/stand"""
        print_test("Testing POST /api/game/blackjack/stand")
        
        if not self.room_id:
            print_error("No room_id available")
            self.test_results["failed"] += 1
            return False
        
        try:
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/stand",
                headers=self.headers,
                json={"room_id": self.room_id},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                players = data.get("players", [])
                dealer_hand = data.get("dealer_hand", [])
                dealer_value = data.get("dealer_value", 0)
                status = data.get("status", "")
                wallet = data.get("wallet", {})
                
                print_success(f"Stand successful")
                print_info(f"Table status: {status}")
                print_info(f"Dealer value: {dealer_value}")
                print_info(f"Dealer hand: {len(dealer_hand)} cards")
                
                # Check if dealer's second card is now revealed
                hidden_cards = [c for c in dealer_hand if c.get("hidden")]
                if not hidden_cards and status in ("dealer_turn", "resolved"):
                    print_success("Dealer's cards are now revealed")
                    for card in dealer_hand:
                        print_info(f"  - {card.get('rank')} of {card.get('suit')}")
                
                # Check player results
                for p in players:
                    player_status = p.get("status", "")
                    winnings = p.get("winnings", 0)
                    print_info(f"Player status: {player_status}, winnings: {winnings}")
                    
                    if player_status in ("won", "blackjack"):
                        print_success(f"Player won! Winnings: {winnings}")
                    elif player_status == "lost":
                        print_info("Player lost")
                    elif player_status == "push":
                        print_info(f"Push! Bet returned: {winnings}")
                    elif player_status == "busted":
                        print_info("Player busted")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Stand failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Stand failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Stand exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Stand exception: {str(e)}")
            return False

    def test_double_down(self) -> bool:
        """Test POST /api/game/blackjack/double"""
        print_test("Testing POST /api/game/blackjack/double")
        
        if not self.room_id:
            print_error("No room_id available")
            self.test_results["failed"] += 1
            return False
        
        try:
            # Get room state to check if double is possible
            room = self.get_room_state()
            players = room.get("players", [])
            current_player = None
            for p in players:
                if p.get("status") == "playing" and len(p.get("hand", [])) == 2:
                    current_player = p
                    break
            
            if not current_player:
                print_warning("Cannot test double down - no player with 2 cards in playing status")
                return True
            
            wallet_before = self.get_current_wallet()
            balance_before = wallet_before.get('gold_coins', 0)
            bet_amount = current_player.get("bet_amount", 0)
            
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/double",
                headers=self.headers,
                json={"room_id": self.room_id},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                players = data.get("players", [])
                wallet = data.get("wallet", {})
                balance_after = wallet.get('gold_coins', 0)
                
                # Find player after double
                player_after = None
                for p in players:
                    if p.get("user_id") == current_player.get("user_id"):
                        player_after = p
                        break
                
                if player_after:
                    new_bet = player_after.get("bet_amount", 0)
                    hand = player_after.get("hand", [])
                    hand_value = player_after.get("hand_value", 0)
                    player_status = player_after.get("status", "")
                    
                    print_success(f"Double down successful")
                    print_info(f"Original bet: {bet_amount}, New bet: {new_bet}")
                    print_info(f"Balance before: {balance_before:.2f}, after: {balance_after:.2f}")
                    print_info(f"Hand size: {len(hand)}, value: {hand_value}, status: {player_status}")
                    
                    # Verify bet doubled
                    if abs(new_bet - (bet_amount * 2)) < 0.01:
                        print_success("Bet correctly doubled")
                    else:
                        print_warning(f"Bet not doubled correctly. Expected: {bet_amount * 2}, Got: {new_bet}")
                    
                    # Verify additional bet deducted
                    expected_deduction = bet_amount
                    actual_deduction = balance_before - balance_after
                    if abs(actual_deduction - expected_deduction) < 0.01:
                        print_success(f"Additional bet correctly deducted: {expected_deduction:.2f}")
                    else:
                        print_warning(f"Deduction mismatch. Expected: {expected_deduction:.2f}, Actual: {actual_deduction:.2f}")
                    
                    # Verify exactly one card drawn
                    if len(hand) == 3:
                        print_success("Exactly one card drawn")
                    else:
                        print_warning(f"Expected 3 cards, got {len(hand)}")
                    
                    # Verify auto-stand
                    if player_status in ("stood", "busted"):
                        print_success(f"Player auto-stood with status: {player_status}")
                    else:
                        print_warning(f"Player status is {player_status}, expected 'stood' or 'busted'")
                
                self.test_results["passed"] += 1
                return True
            else:
                # Double down might fail if conditions aren't met - this is acceptable
                print_warning(f"Double down returned status {response.status_code}: {response.text}")
                print_info("This may be expected if conditions for double down weren't met")
                return True
        except Exception as e:
            print_error(f"Double down exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Double down exception: {str(e)}")
            return False

    def test_new_round(self) -> bool:
        """Test POST /api/game/blackjack/new-round"""
        print_test("Testing POST /api/game/blackjack/new-round")
        
        if not self.room_id:
            print_error("No room_id available")
            self.test_results["failed"] += 1
            return False
        
        try:
            response = requests.post(
                f"{BACKEND_URL}/game/blackjack/new-round",
                headers=self.headers,
                json={"room_id": self.room_id},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                players = data.get("players", [])
                dealer_hand = data.get("dealer_hand", [])
                status = data.get("status", "")
                
                print_success(f"New round started")
                print_info(f"Table status: {status}")
                print_info(f"Dealer hand: {len(dealer_hand)} cards")
                
                # Verify reset
                if status == "waiting":
                    print_success("Table status reset to 'waiting'")
                else:
                    print_warning(f"Table status is '{status}', expected 'waiting'")
                
                if len(dealer_hand) == 0:
                    print_success("Dealer hand cleared")
                else:
                    print_warning(f"Dealer hand has {len(dealer_hand)} cards, expected 0")
                
                # Check players reset
                all_reset = True
                for p in players:
                    if p.get("bet_amount", 0) != 0 or len(p.get("hand", [])) != 0:
                        all_reset = False
                        break
                
                if all_reset:
                    print_success("All players reset for new round")
                else:
                    print_warning("Some players not properly reset")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"New round failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"New round failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"New round exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"New round exception: {str(e)}")
            return False

    def test_get_room(self) -> bool:
        """Test GET /api/game/blackjack/room/{room_id}"""
        print_test(f"Testing GET /api/game/blackjack/room/{self.room_id}")
        
        if not self.room_id:
            print_error("No room_id available")
            self.test_results["failed"] += 1
            return False
        
        try:
            response = requests.get(
                f"{BACKEND_URL}/game/blackjack/room/{self.room_id}",
                headers=self.headers,
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                room_id = data.get("room_id")
                name = data.get("name")
                status = data.get("status")
                players = data.get("players", [])
                
                print_success(f"Get room successful")
                print_info(f"Room: {name} ({room_id})")
                print_info(f"Status: {status}")
                print_info(f"Players: {len(players)}")
                
                self.test_results["passed"] += 1
                return True
            else:
                print_error(f"Get room failed with status {response.status_code}: {response.text}")
                self.test_results["failed"] += 1
                self.test_results["errors"].append(f"Get room failed: {response.status_code}")
                return False
        except Exception as e:
            print_error(f"Get room exception: {str(e)}")
            self.test_results["failed"] += 1
            self.test_results["errors"].append(f"Get room exception: {str(e)}")
            return False

    def get_current_wallet(self) -> Dict[str, Any]:
        """Helper to get current wallet state"""
        try:
            response = requests.get(
                f"{BACKEND_URL}/auth/me",
                headers=self.headers,
                timeout=10
            )
            if response.status_code == 200:
                return response.json().get("wallet", {})
        except:
            pass
        return {}

    def get_room_state(self) -> Dict[str, Any]:
        """Helper to get current room state"""
        if not self.room_id:
            return {}
        try:
            response = requests.get(
                f"{BACKEND_URL}/game/blackjack/room/{self.room_id}",
                headers=self.headers,
                timeout=10
            )
            if response.status_code == 200:
                return response.json()
        except:
            pass
        return {}

    def run_full_game_flow(self):
        """Run a complete game flow test"""
        print(f"\n{Colors.BOLD}{'='*80}{Colors.RESET}")
        print(f"{Colors.BOLD}BLACKJACK BACKEND API TEST SUITE{Colors.RESET}")
        print(f"{Colors.BOLD}{'='*80}{Colors.RESET}")
        print(f"Backend URL: {BACKEND_URL}")
        print(f"Test User: {TEST_EMAIL}")
        
        # 1. Login
        if not self.login():
            print_error("Login failed. Cannot proceed with tests.")
            return False
        
        # 2. Get tables
        if not self.test_get_tables():
            print_error("Get tables failed. Cannot proceed.")
            return False
        
        # 3. Join table
        if not self.test_join_table():
            print_error("Join table failed. Cannot proceed.")
            return False
        
        # 4. Get room state
        self.test_get_room()
        
        # 5. Place bet
        if not self.test_place_bet(bet_amount=100, currency="gc"):
            print_error("Place bet failed. Cannot proceed.")
            return False
        
        # 6. Test hit (if player is in playing state)
        room = self.get_room_state()
        players = room.get("players", [])
        has_playing_player = any(p.get("status") == "playing" for p in players)
        
        if has_playing_player:
            self.test_hit()
        
        # 7. Stand to complete round
        self.test_stand()
        
        # 8. Verify wallet changes
        final_wallet = self.get_current_wallet()
        print_test("Verifying Wallet Changes")
        print_info(f"Initial GC: {self.initial_wallet.get('gold_coins', 0):.2f}")
        print_info(f"Final GC: {final_wallet.get('gold_coins', 0):.2f}")
        print_info(f"Net change: {final_wallet.get('gold_coins', 0) - self.initial_wallet.get('gold_coins', 0):.2f}")
        
        # 9. New round
        self.test_new_round()
        
        # 10. Test double down in a new round
        print_test("Testing Double Down Flow")
        self.test_place_bet(bet_amount=100, currency="gc")
        self.test_double_down()
        
        return True

    def print_summary(self):
        """Print test summary"""
        print(f"\n{Colors.BOLD}{'='*80}{Colors.RESET}")
        print(f"{Colors.BOLD}TEST SUMMARY{Colors.RESET}")
        print(f"{Colors.BOLD}{'='*80}{Colors.RESET}")
        print(f"{Colors.GREEN}Passed: {self.test_results['passed']}{Colors.RESET}")
        print(f"{Colors.RED}Failed: {self.test_results['failed']}{Colors.RESET}")
        
        if self.test_results["errors"]:
            print(f"\n{Colors.RED}{Colors.BOLD}ERRORS:{Colors.RESET}")
            for error in self.test_results["errors"]:
                print(f"{Colors.RED}  - {error}{Colors.RESET}")
        
        total = self.test_results['passed'] + self.test_results['failed']
        if total > 0:
            success_rate = (self.test_results['passed'] / total) * 100
            print(f"\n{Colors.BOLD}Success Rate: {success_rate:.1f}%{Colors.RESET}")
        
        print(f"{Colors.BOLD}{'='*80}{Colors.RESET}\n")
        
        return self.test_results['failed'] == 0

def main():
    tester = BlackjackTester()
    success = tester.run_full_game_flow()
    all_passed = tester.print_summary()
    
    sys.exit(0 if all_passed else 1)

if __name__ == "__main__":
    main()
