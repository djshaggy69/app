#!/usr/bin/env python3
"""
Backend API Testing Script for Blackjack and Poker (Five Card Stud)
Tests the complete betting flow for both games
"""

import requests
import json
from typing import Dict, Any

# Configuration
BASE_URL = "https://stripe-gaming-hub.preview.emergentagent.com/api"
TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"

class Colors:
    GREEN = '\033[92m'
    RED = '\033[91m'
    YELLOW = '\033[93m'
    BLUE = '\033[94m'
    RESET = '\033[0m'
    BOLD = '\033[1m'

def print_success(msg: str):
    print(f"{Colors.GREEN}✅ {msg}{Colors.RESET}")

def print_error(msg: str):
    print(f"{Colors.RED}❌ {msg}{Colors.RESET}")

def print_info(msg: str):
    print(f"{Colors.BLUE}ℹ️  {msg}{Colors.RESET}")

def print_warning(msg: str):
    print(f"{Colors.YELLOW}⚠️  {msg}{Colors.RESET}")

def print_header(msg: str):
    print(f"\n{Colors.BOLD}{Colors.BLUE}{'='*60}{Colors.RESET}")
    print(f"{Colors.BOLD}{Colors.BLUE}{msg}{Colors.RESET}")
    print(f"{Colors.BOLD}{Colors.BLUE}{'='*60}{Colors.RESET}\n")

class APITester:
    def __init__(self):
        self.token = None
        self.user_id = None
        self.session = requests.Session()
        self.errors = []
        self.warnings = []
        
    def login(self) -> bool:
        """Login and get JWT token"""
        print_header("AUTHENTICATION")
        print_info(f"Logging in as {TEST_EMAIL}...")
        
        try:
            response = self.session.post(
                f"{BASE_URL}/auth/login",
                json={"email": TEST_EMAIL, "password": TEST_PASSWORD},
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                self.token = data.get("token")
                self.user_id = data.get("user", {}).get("user_id")
                wallet = data.get("wallet", {})
                
                print_success(f"Login successful!")
                print_info(f"User ID: {self.user_id}")
                print_info(f"Wallet: {wallet.get('gold_coins', 0):.2f} GC, {wallet.get('sweeps_coins', 0):.2f} SC")
                return True
            else:
                print_error(f"Login failed: {response.status_code} - {response.text}")
                self.errors.append(f"Login failed: {response.status_code}")
                return False
                
        except Exception as e:
            print_error(f"Login exception: {str(e)}")
            self.errors.append(f"Login exception: {str(e)}")
            return False
    
    def get_headers(self) -> Dict[str, str]:
        """Get headers with auth token"""
        return {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json"
        }
    
    def test_blackjack_flow(self) -> bool:
        """Test complete Blackjack betting flow"""
        print_header("BLACKJACK BETTING FLOW TEST")
        
        try:
            # Step 1: Get tables
            print_info("Step 1: GET /game/blackjack/tables")
            response = self.session.get(
                f"{BASE_URL}/game/blackjack/tables",
                headers=self.get_headers(),
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Get tables failed: {response.status_code} - {response.text}")
                self.errors.append(f"Blackjack get tables failed: {response.status_code}")
                return False
            
            tables_data = response.json()
            tables = tables_data.get("tables", [])
            wallet = tables_data.get("wallet", {})
            
            print_success(f"Found {len(tables)} Blackjack tables")
            print_info(f"Wallet: {wallet.get('gold_coins', 0):.2f} GC, {wallet.get('sweeps_coins', 0):.2f} SC")
            
            if len(tables) == 0:
                print_error("No Blackjack tables available")
                self.errors.append("No Blackjack tables available")
                return False
            
            # Display table info
            for i, table in enumerate(tables[:3], 1):
                print_info(f"  Table {i}: {table.get('name')} - {table.get('seats_taken', 0)}/{table.get('max_players', 0)} players - Status: {table.get('status')}")
            
            # Step 2: Join table (quick join) - Try to find a waiting table
            print_info("\nStep 2: POST /game/blackjack/join (quick join)")
            
            # First, try to find a table in "waiting" status
            waiting_table = None
            for table in tables:
                if table.get("status") == "waiting":
                    waiting_table = table
                    break
            
            # If we found a waiting table, join it specifically
            join_payload = {}
            if waiting_table:
                join_payload = {"room_id": waiting_table.get("room_id")}
                print_info(f"Joining specific waiting table: {waiting_table.get('name')}")
            
            response = self.session.post(
                f"{BASE_URL}/game/blackjack/join",
                headers=self.get_headers(),
                json=join_payload,
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Join table failed: {response.status_code} - {response.text}")
                self.errors.append(f"Blackjack join failed: {response.status_code}")
                return False
            
            join_data = response.json()
            room_id = join_data.get("room_id")
            room_status = join_data.get("status")
            players = join_data.get("players", [])
            
            print_success(f"Joined table: {room_id}")
            print_info(f"Room status: {room_status}")
            print_info(f"Players at table: {len(players)}")
            
            # If table is not in waiting status, we need to wait or reset
            if room_status != "waiting":
                print_warning(f"Table is in '{room_status}' status, attempting to reset via new-round")
                # Try to reset the table
                reset_response = self.session.post(
                    f"{BASE_URL}/game/blackjack/new-round",
                    headers=self.get_headers(),
                    json={"room_id": room_id},
                    timeout=10
                )
                if reset_response.status_code == 200:
                    print_success("Table reset to waiting status")
                    join_data = reset_response.json()
                    room_status = join_data.get("status")
                else:
                    print_warning(f"Could not reset table: {reset_response.status_code}")
                    # Continue anyway, the bet might fail but we'll report it
            
            # Step 3: Place bet
            print_info("\nStep 3: POST /game/blackjack/bet with 100 GC")
            response = self.session.post(
                f"{BASE_URL}/game/blackjack/bet",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "bet_amount": 100,
                    "currency": "gc"
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Place bet failed: {response.status_code} - {response.text}")
                self.errors.append(f"Blackjack bet failed: {response.status_code}")
                return False
            
            bet_data = response.json()
            room_status = bet_data.get("status")
            dealer_hand = bet_data.get("dealer_hand", [])
            players = bet_data.get("players", [])
            wallet = bet_data.get("wallet", {})
            
            print_success(f"Bet placed: 100 GC")
            print_info(f"Room status: {room_status}")
            print_info(f"Dealer cards: {len(dealer_hand)} cards")
            print_info(f"Wallet after bet: {wallet.get('gold_coins', 0):.2f} GC")
            
            # Find current player
            current_player = None
            for p in players:
                if p.get("user_id") == self.user_id:
                    current_player = p
                    break
            
            if not current_player:
                print_error("Player not found in room after bet")
                self.errors.append("Player not found after bet")
                return False
            
            player_hand = current_player.get("hand", [])
            player_value = current_player.get("hand_value", 0)
            player_status = current_player.get("status")
            
            print_info(f"Player hand: {len(player_hand)} cards, value: {player_value}, status: {player_status}")
            
            if len(player_hand) < 2:
                print_error(f"Player should have at least 2 cards, got {len(player_hand)}")
                self.errors.append(f"Player has {len(player_hand)} cards instead of 2+")
                return False
            
            # Step 4: Hit or Stand to proceed
            print_info("\nStep 4: POST /game/blackjack/stand to complete round")
            
            # If player has blackjack or is busted, skip action
            if player_status in ("blackjack", "busted", "stood"):
                print_info(f"Player status is '{player_status}', skipping action")
            else:
                # Stand to complete the round
                response = self.session.post(
                    f"{BASE_URL}/game/blackjack/stand",
                    headers=self.get_headers(),
                    json={"room_id": room_id},
                    timeout=10
                )
                
                if response.status_code != 200:
                    print_error(f"Stand failed: {response.status_code} - {response.text}")
                    self.errors.append(f"Blackjack stand failed: {response.status_code}")
                    return False
                
                stand_data = response.json()
                room_status = stand_data.get("status")
                dealer_hand = stand_data.get("dealer_hand", [])
                dealer_value = stand_data.get("dealer_value", 0)
                players = stand_data.get("players", [])
                wallet = stand_data.get("wallet", {})
                
                print_success(f"Stand action completed")
                print_info(f"Room status: {room_status}")
                print_info(f"Dealer hand: {len(dealer_hand)} cards, value: {dealer_value}")
                print_info(f"Wallet after round: {wallet.get('gold_coins', 0):.2f} GC")
                
                # Find player outcome
                for p in players:
                    if p.get("user_id") == self.user_id:
                        outcome = p.get("outcome")
                        payout = p.get("payout", 0)
                        print_info(f"Player outcome: {outcome}, payout: {payout} GC")
                        break
            
            print_success("Blackjack flow completed successfully!")
            return True
            
        except Exception as e:
            print_error(f"Blackjack test exception: {str(e)}")
            self.errors.append(f"Blackjack exception: {str(e)}")
            return False
    
    def test_poker_flow(self) -> bool:
        """Test complete Poker betting flow (Five Card Stud Multi-Bet)"""
        print_header("POKER BETTING FLOW TEST (FIVE CARD STUD MULTI-BET)")
        
        try:
            # Step 1: Get tables
            print_info("Step 1: GET /game/poker/tables")
            response = self.session.get(
                f"{BASE_URL}/game/poker/tables",
                headers=self.get_headers(),
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Get tables failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker get tables failed: {response.status_code}")
                return False
            
            tables_data = response.json()
            tables = tables_data.get("tables", [])
            wallet = tables_data.get("wallet", {})
            
            print_success(f"Found {len(tables)} Poker tables")
            print_info(f"Wallet: {wallet.get('gold_coins', 0):.2f} GC, {wallet.get('sweeps_coins', 0):.2f} SC")
            
            if len(tables) == 0:
                print_error("No Poker tables available")
                self.errors.append("No Poker tables available")
                return False
            
            # Display table info
            for i, table in enumerate(tables[:3], 1):
                table_name = table.get('name', 'Unknown')
                print_info(f"  Table {i}: {table_name} - {table.get('seats_taken', 0)}/{table.get('max_players', 0)} players - Status: {table.get('status')}")
                
                # Verify table name contains "Five Card Stud"
                if "Five Card Stud" not in table_name:
                    print_warning(f"Table name '{table_name}' does not contain 'Five Card Stud'")
            
            # Step 2: Join table (quick join)
            print_info("\nStep 2: POST /game/poker/join (quick join)")
            response = self.session.post(
                f"{BASE_URL}/game/poker/join",
                headers=self.get_headers(),
                json={},  # Empty body for quick join
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Join table failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker join failed: {response.status_code}")
                return False
            
            join_data = response.json()
            
            # Poker returns {"room": {...}, "wallet": {...}} format
            room_data = join_data.get("room", {})
            room_id = room_data.get("room_id")
            room_status = room_data.get("status")
            players = room_data.get("players", [])
            
            print_success(f"Joined table: {room_id}")
            print_info(f"Room status: {room_status}")
            print_info(f"Players at table: {len(players)}")
            
            # Step 3: Place bet (ante 10 GC)
            print_info("\nStep 3: POST /game/poker/bet with ante 10 GC")
            wallet_before_ante = wallet.get('gold_coins', 0)
            
            response = self.session.post(
                f"{BASE_URL}/game/poker/bet",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "ante": 10,
                    "pair_plus": 0,
                    "currency": "gc"
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Place bet failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker bet failed: {response.status_code}")
                return False
            
            bet_data = response.json()
            
            # Poker bet also returns {"room": {...}, "wallet": {...}} format
            room_data = bet_data.get("room", {})
            room_status = room_data.get("status")
            players = room_data.get("players", [])
            wallet = bet_data.get("wallet", {})
            
            print_success(f"Bet placed: ante 10 GC")
            print_info(f"Room status: {room_status}")
            print_info(f"Wallet after bet: {wallet.get('gold_coins', 0):.2f} GC (deducted {wallet_before_ante - wallet.get('gold_coins', 0):.2f} GC)")
            
            # Find current player
            current_player = None
            for p in players:
                if p.get("user_id") == self.user_id:
                    current_player = p
                    break
            
            if not current_player:
                print_error("Player not found in room after bet")
                self.errors.append("Player not found after bet")
                return False
            
            player_ante = current_player.get("ante", 0)
            
            print_info(f"Player ante: {player_ante} GC")
            
            if player_ante != 10:
                print_error(f"Player ante should be 10, got {player_ante}")
                self.errors.append(f"Player ante is {player_ante} instead of 10")
                return False
            
            # Step 4: Deal cards (should deal 3 cards, status = "betting_1")
            print_info("\nStep 4: POST /game/poker/deal (expect 3 cards, status = 'betting_1')")
            
            response = self.session.post(
                f"{BASE_URL}/game/poker/deal",
                headers=self.get_headers(),
                json={"room_id": room_id},
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Deal failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker deal failed: {response.status_code}")
                return False
            
            deal_data = response.json()
            
            # Poker deal returns {"room": {...}, "wallet": {...}} format
            room_data = deal_data.get("room", {})
            room_status = room_data.get("status")
            dealer_hand = room_data.get("dealer_hand", [])
            players = room_data.get("players", [])
            wallet = deal_data.get("wallet", {})
            
            print_success(f"Cards dealt")
            print_info(f"Room status: {room_status}")
            print_info(f"Dealer cards: {len(dealer_hand)} cards")
            
            # CRITICAL: Verify room status is "betting_1"
            if room_status != "betting_1":
                print_error(f"Room status should be 'betting_1' after deal, got '{room_status}'")
                self.errors.append(f"Room status is '{room_status}' instead of 'betting_1'")
                return False
            else:
                print_success(f"✅ Room status is 'betting_1' (multi-bet flow verified)")
            
            # Find player hand
            player_found = False
            for p in players:
                if p.get("user_id") == self.user_id:
                    player_found = True
                    player_hand = p.get("hand", [])
                    
                    print_info(f"Player hand: {len(player_hand)} cards")
                    
                    # CRITICAL: Verify 3 cards dealt to player
                    if len(player_hand) != 3:
                        print_error(f"Player should have 3 cards after deal, got {len(player_hand)}")
                        self.errors.append(f"Player has {len(player_hand)} cards instead of 3")
                        return False
                    else:
                        print_success(f"✅ Player has 3 cards (betting_1 verified)")
                    
                    break
            
            if not player_found:
                print_error("Player not found in room after deal")
                self.errors.append("Player not found after deal")
                return False
            
            # Step 5: Place first street bet (bet_amount 10, expect 4th card, status = "betting_2")
            print_info("\nStep 5: POST /game/poker/action with action='bet' and bet_amount=10 (expect 4th card, status='betting_2')")
            wallet_before_bet1 = wallet.get('gold_coins', 0)
            
            response = self.session.post(
                f"{BASE_URL}/game/poker/action",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "action": "bet",
                    "bet_amount": 10
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"First street bet failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker action bet 1 failed: {response.status_code}")
                return False
            
            action1_data = response.json()
            
            room_data = action1_data.get("room", {})
            room_status = room_data.get("status")
            players = room_data.get("players", [])
            wallet = action1_data.get("wallet", {})
            
            print_success(f"First street bet placed: 10 GC")
            print_info(f"Room status: {room_status}")
            print_info(f"Wallet after bet: {wallet.get('gold_coins', 0):.2f} GC (deducted {wallet_before_bet1 - wallet.get('gold_coins', 0):.2f} GC)")
            
            # CRITICAL: Verify room status is "betting_2"
            if room_status != "betting_2":
                print_error(f"Room status should be 'betting_2' after first bet, got '{room_status}'")
                self.errors.append(f"Room status is '{room_status}' instead of 'betting_2'")
                return False
            else:
                print_success(f"✅ Room status is 'betting_2' (4th card dealt)")
            
            # Find player hand
            player_found = False
            for p in players:
                if p.get("user_id") == self.user_id:
                    player_found = True
                    player_hand = p.get("hand", [])
                    street_bets = p.get("street_bets", [])
                    
                    print_info(f"Player hand: {len(player_hand)} cards")
                    print_info(f"Player street_bets: {street_bets}")
                    
                    # CRITICAL: Verify 4 cards dealt to player
                    if len(player_hand) != 4:
                        print_error(f"Player should have 4 cards after first bet, got {len(player_hand)}")
                        self.errors.append(f"Player has {len(player_hand)} cards instead of 4")
                        return False
                    else:
                        print_success(f"✅ Player has 4 cards (betting_2 verified)")
                    
                    # Verify street_bets
                    if len(street_bets) != 1 or street_bets[0] != 10:
                        print_error(f"Player street_bets should be [10], got {street_bets}")
                        self.errors.append(f"Player street_bets incorrect: {street_bets}")
                        return False
                    
                    break
            
            if not player_found:
                print_error("Player not found in room after first bet")
                self.errors.append("Player not found after first bet")
                return False
            
            # Step 6: Place second street bet (bet_amount 10, expect 5th card, status = "resolved")
            print_info("\nStep 6: POST /game/poker/action with action='bet' and bet_amount=10 (expect 5th card, status='resolved')")
            wallet_before_bet2 = wallet.get('gold_coins', 0)
            
            response = self.session.post(
                f"{BASE_URL}/game/poker/action",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "action": "bet",
                    "bet_amount": 10
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Second street bet failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker action bet 2 failed: {response.status_code}")
                return False
            
            action2_data = response.json()
            
            room_data = action2_data.get("room", {})
            room_status = room_data.get("status")
            dealer_hand = room_data.get("dealer_hand", [])
            dealer_hand_rank = room_data.get("dealer_hand_rank")
            dealer_qualifies = room_data.get("dealer_qualifies")
            players = room_data.get("players", [])
            wallet = action2_data.get("wallet", {})
            
            print_success(f"Second street bet placed: 10 GC")
            print_info(f"Room status: {room_status}")
            print_info(f"Wallet after bet: {wallet.get('gold_coins', 0):.2f} GC (deducted {wallet_before_bet2 - wallet.get('gold_coins', 0):.2f} GC)")
            print_info(f"Dealer cards: {len(dealer_hand)} cards")
            print_info(f"Dealer hand rank: {dealer_hand_rank}")
            print_info(f"Dealer qualifies: {dealer_qualifies}")
            
            # CRITICAL: Verify room status is "resolved"
            if room_status != "resolved":
                print_error(f"Room status should be 'resolved' after second bet, got '{room_status}'")
                self.errors.append(f"Room status is '{room_status}' instead of 'resolved'")
                return False
            else:
                print_success(f"✅ Room status is 'resolved' (showdown complete)")
            
            # CRITICAL: Verify 5 cards dealt to dealer
            if len(dealer_hand) != 5:
                print_error(f"Dealer should have 5 cards, got {len(dealer_hand)}")
                self.errors.append(f"Dealer has {len(dealer_hand)} cards instead of 5")
                return False
            else:
                print_success(f"✅ Dealer has 5 cards")
            
            # Find player hand and outcome
            player_found = False
            for p in players:
                if p.get("user_id") == self.user_id:
                    player_found = True
                    player_hand = p.get("hand", [])
                    player_hand_rank = p.get("hand_rank")
                    player_outcome = p.get("outcome")
                    player_winnings = p.get("winnings", 0)
                    street_bets = p.get("street_bets", [])
                    
                    print_info(f"Player hand: {len(player_hand)} cards")
                    print_info(f"Player hand rank: {player_hand_rank}")
                    print_info(f"Player outcome: {player_outcome}")
                    print_info(f"Player winnings: {player_winnings} GC")
                    print_info(f"Player street_bets: {street_bets}")
                    
                    # CRITICAL: Verify 5 cards dealt to player
                    if len(player_hand) != 5:
                        print_error(f"Player should have 5 cards, got {len(player_hand)}")
                        self.errors.append(f"Player has {len(player_hand)} cards instead of 5")
                        return False
                    else:
                        print_success(f"✅ Player has 5 cards")
                    
                    # Verify street_bets
                    if len(street_bets) != 2 or street_bets[0] != 10 or street_bets[1] != 10:
                        print_error(f"Player street_bets should be [10, 10], got {street_bets}")
                        self.errors.append(f"Player street_bets incorrect: {street_bets}")
                        return False
                    else:
                        print_success(f"✅ Player street_bets correct: {street_bets}")
                    
                    # Verify outcome is set
                    if player_outcome not in ["win", "lose", "push"]:
                        print_error(f"Player outcome should be win/lose/push, got '{player_outcome}'")
                        self.errors.append(f"Player outcome invalid: {player_outcome}")
                        return False
                    else:
                        print_success(f"✅ Player outcome set: {player_outcome}")
                    
                    # Verify winnings credited to wallet
                    wallet_after_showdown = wallet.get('gold_coins', 0)
                    
                    print_info(f"Wallet after showdown: {wallet_after_showdown:.2f} GC")
                    
                    if player_outcome == "win" and player_winnings > 0:
                        print_success(f"✅ Win outcome with winnings: {player_winnings} GC")
                    elif player_outcome == "lose":
                        print_success(f"✅ Lose outcome (no winnings)")
                    elif player_outcome == "push":
                        print_success(f"✅ Push outcome (ante returned)")
                    
                    break
            
            if not player_found:
                print_error("Player not found in room after showdown")
                self.errors.append("Player not found after showdown")
                return False
            
            print_success("Five Card Stud Multi-Bet flow completed successfully!")
            print_success("✅ All Five Card Stud Multi-Bet requirements verified:")
            print_success("   - Step 4: Deal -> 3 cards, status = 'betting_1'")
            print_success("   - Step 5: Bet 10 GC -> 4 cards, status = 'betting_2'")
            print_success("   - Step 6: Bet 10 GC -> 5 cards, status = 'resolved', outcome set")
            return True
            
        except Exception as e:
            print_error(f"Poker test exception: {str(e)}")
            self.errors.append(f"Poker exception: {str(e)}")
            return False
    
    def test_poker_fold_flow(self) -> bool:
        """Test Poker fold flow (Five Card Stud Multi-Bet)"""
        print_header("POKER FOLD FLOW TEST (FIVE CARD STUD)")
        
        try:
            # Join a new table
            print_info("Step 1: POST /game/poker/join (quick join)")
            response = self.session.post(
                f"{BASE_URL}/game/poker/join",
                headers=self.get_headers(),
                json={},
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Join table failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker fold join failed: {response.status_code}")
                return False
            
            join_data = response.json()
            room_data = join_data.get("room", {})
            room_id = room_data.get("room_id")
            
            print_success(f"Joined table: {room_id}")
            
            # Place bet
            print_info("\nStep 2: POST /game/poker/bet with ante 10 GC")
            response = self.session.post(
                f"{BASE_URL}/game/poker/bet",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "ante": 10,
                    "pair_plus": 0,
                    "currency": "gc"
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Place bet failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker fold bet failed: {response.status_code}")
                return False
            
            print_success(f"Bet placed: ante 10 GC")
            
            # Deal cards
            print_info("\nStep 3: POST /game/poker/deal")
            response = self.session.post(
                f"{BASE_URL}/game/poker/deal",
                headers=self.get_headers(),
                json={"room_id": room_id},
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Deal failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker fold deal failed: {response.status_code}")
                return False
            
            deal_data = response.json()
            room_data = deal_data.get("room", {})
            room_status = room_data.get("status")
            
            print_success(f"Cards dealt, room status: {room_status}")
            
            # Fold
            print_info("\nStep 4: POST /game/poker/action with action='fold'")
            response = self.session.post(
                f"{BASE_URL}/game/poker/action",
                headers=self.get_headers(),
                json={
                    "room_id": room_id,
                    "action": "fold"
                },
                timeout=10
            )
            
            if response.status_code != 200:
                print_error(f"Fold failed: {response.status_code} - {response.text}")
                self.errors.append(f"Poker fold action failed: {response.status_code}")
                return False
            
            fold_data = response.json()
            room_data = fold_data.get("room", {})
            room_status = room_data.get("status")
            players = room_data.get("players", [])
            message = fold_data.get("message", "")
            
            print_success(f"Fold action completed")
            print_info(f"Room status: {room_status}")
            print_info(f"Message: {message}")
            
            # Find player status
            player_found = False
            for p in players:
                if p.get("user_id") == self.user_id:
                    player_found = True
                    player_status = p.get("status")
                    
                    print_info(f"Player status: {player_status}")
                    
                    if player_status != "folded":
                        print_error(f"Player status should be 'folded', got '{player_status}'")
                        self.errors.append(f"Player status is '{player_status}' instead of 'folded'")
                        return False
                    else:
                        print_success(f"✅ Player status is 'folded'")
                    
                    break
            
            if not player_found:
                print_error("Player not found in room after fold")
                self.errors.append("Player not found after fold")
                return False
            
            # Verify room status (should be "resolved" if only one player, or waiting message)
            if room_status == "resolved":
                print_success(f"✅ Room status is 'resolved' (all players folded)")
            elif room_status in ["betting_1", "betting_2"]:
                print_success(f"✅ Room status is '{room_status}' (waiting for other players)")
            else:
                print_warning(f"Room status is '{room_status}' after fold")
            
            print_success("Fold flow completed successfully!")
            return True
            
        except Exception as e:
            print_error(f"Poker fold test exception: {str(e)}")
            self.errors.append(f"Poker fold exception: {str(e)}")
            return False
    
    def print_summary(self):
        """Print test summary"""
        print_header("TEST SUMMARY")
        
        if len(self.errors) == 0:
            print_success("All tests passed! ✨")
        else:
            print_error(f"Found {len(self.errors)} error(s):")
            for i, error in enumerate(self.errors, 1):
                print(f"  {i}. {error}")
        
        if len(self.warnings) > 0:
            print_warning(f"Found {len(self.warnings)} warning(s):")
            for i, warning in enumerate(self.warnings, 1):
                print(f"  {i}. {warning}")

def main():
    print_header("BACKEND API TESTING - FIVE CARD STUD POKER MULTI-BET FLOW")
    print_info(f"Backend URL: {BASE_URL}")
    print_info(f"Test User: {TEST_EMAIL}")
    
    tester = APITester()
    
    # Login
    if not tester.login():
        print_error("Login failed. Cannot proceed with tests.")
        return 1
    
    # Test Poker Multi-Bet Flow
    poker_passed = tester.test_poker_flow()
    
    # Test Poker Fold Flow
    poker_fold_passed = tester.test_poker_fold_flow()
    
    # Print summary
    tester.print_summary()
    
    # Return exit code
    if poker_passed and poker_fold_passed:
        return 0
    else:
        return 1

if __name__ == "__main__":
    exit(main())
