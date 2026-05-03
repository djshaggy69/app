#!/usr/bin/env python3
"""
Backend API Tests for Stripe Gaming Hub
Focus: Fishing game Crab Boss armor logic
"""

import requests
import time
import sys
import random

# Backend URL from review request
BASE_URL = "https://stripe-gaming-hub.preview.emergentagent.com/api"

# Test credentials
TEST_EMAIL = "test.player.1777681350@example.com"
TEST_PASSWORD = "Password123!"

class TestRunner:
    def __init__(self):
        self.token = None
        self.headers = {}
        self.passed = 0
        self.failed = 0
        self.room_id = None
        
    def log(self, message, level="INFO"):
        """Log test messages"""
        print(f"[{level}] {message}")
        
    def assert_true(self, condition, message):
        """Assert condition is true"""
        if condition:
            self.passed += 1
            self.log(f"✅ PASS: {message}", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {message}", "FAIL")
            return False
            
    def assert_equal(self, actual, expected, message):
        """Assert values are equal"""
        if actual == expected:
            self.passed += 1
            self.log(f"✅ PASS: {message} (expected={expected}, actual={actual})", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {message} (expected={expected}, actual={actual})", "FAIL")
            return False
            
    def assert_contains(self, text, substring, message):
        """Assert text contains substring"""
        if substring.lower() in text.lower():
            self.passed += 1
            self.log(f"✅ PASS: {message}", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {message} ('{substring}' not in '{text}')", "FAIL")
            return False
    
    def test_login(self):
        """Test 1: Login and get JWT token"""
        self.log("=" * 80)
        self.log("TEST 1: Auth Login")
        self.log("=" * 80)
        
        try:
            response = requests.post(
                f"{BASE_URL}/auth/login",
                json={"email": TEST_EMAIL, "password": TEST_PASSWORD},
                timeout=10
            )
            
            self.log(f"Login response status: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                self.token = data.get("token")
                self.headers = {"Authorization": f"Bearer {self.token}"}
                
                self.assert_true(self.token is not None, "Token received")
                self.assert_true(len(self.token) > 20, "Token is valid length")
                self.log(f"Token: {self.token[:20]}...")
                return True
            else:
                self.log(f"Login failed: {response.text}", "ERROR")
                self.failed += 1
                return False
                
        except Exception as e:
            self.log(f"Login exception: {str(e)}", "ERROR")
            self.failed += 1
            return False
    
    def test_join_fishing_room(self):
        """Test 2: Join a fishing room"""
        self.log("=" * 80)
        self.log("TEST 2: Join Fishing Room")
        self.log("=" * 80)
        
        try:
            # Quick join (no room_id specified)
            response = requests.post(
                f"{BASE_URL}/game/fishing/join",
                json={},
                headers=self.headers,
                timeout=10
            )
            
            self.log(f"Join room response status: {response.status_code}")
            
            if response.status_code == 200:
                data = response.json()
                self.room_id = data.get("room_id")
                fish_list = data.get("fish", [])
                
                self.assert_true(self.room_id is not None, "Room ID received")
                self.assert_true(len(fish_list) > 0, "Fish list is not empty")
                self.log(f"Joined room: {self.room_id}")
                self.log(f"Fish count: {len(fish_list)}")
                return True
            else:
                self.log(f"Join room failed: {response.text}", "ERROR")
                self.failed += 1
                return False
                
        except Exception as e:
            self.log(f"Join room exception: {str(e)}", "ERROR")
            self.failed += 1
            return False
    
    def poll_for_crab_boss(self, max_attempts=50, delay=1):
        """Poll room state until we find a Crab Boss (type=whale)
        
        Strategy: Check room state, if no whale found, shoot a random fish to trigger
        new spawn, then check again. Repeat until whale found or max attempts reached.
        """
        self.log("=" * 80)
        self.log("TEST 3: Poll for Crab Boss (type=whale)")
        self.log("=" * 80)
        
        shots_fired = 0
        
        for attempt in range(1, max_attempts + 1):
            try:
                self.log(f"Polling attempt {attempt}/{max_attempts}...")
                
                response = requests.get(
                    f"{BASE_URL}/game/fishing/room/{self.room_id}",
                    headers=self.headers,
                    timeout=10
                )
                
                if response.status_code == 200:
                    data = response.json()
                    fish_list = data.get("fish", [])
                    
                    # Look for whale type (Crab Boss)
                    crab_boss = None
                    for fish in fish_list:
                        if fish.get("type") == "whale":
                            crab_boss = fish
                            break
                    
                    if crab_boss:
                        self.log(f"✅ Found Crab Boss: {crab_boss.get('name')}")
                        self.log(f"   Fish ID: {crab_boss.get('fish_id')}")
                        self.log(f"   Type: {crab_boss.get('type')}")
                        self.log(f"   Armor: {crab_boss.get('armor', 'N/A')}")
                        self.log(f"   Multiplier: {crab_boss.get('multiplier')}")
                        self.log(f"   Total fish in room: {len(fish_list)}")
                        self.log(f"   Shots fired to find boss: {shots_fired}")
                        self.passed += 1
                        return crab_boss, fish_list
                    else:
                        self.log(f"   No Crab Boss found. Fish types: {[f.get('type') for f in fish_list]}")
                        
                        # Shoot a random fish to trigger new spawn (increases chance of whale)
                        if fish_list and attempt < max_attempts:
                            target_fish = random.choice(fish_list)
                            self.log(f"   Shooting {target_fish.get('name')} to trigger new spawn...")
                            
                            try:
                                shoot_response = requests.post(
                                    f"{BASE_URL}/game/fishing/shoot",
                                    json={
                                        "room_id": self.room_id,
                                        "fish_id": target_fish.get("fish_id"),
                                        "bet_amount": 10,  # Minimum bet
                                        "currency": "gc"
                                    },
                                    headers=self.headers,
                                    timeout=10
                                )
                                
                                if shoot_response.status_code == 200:
                                    shots_fired += 1
                                    shoot_data = shoot_response.json()
                                    self.log(f"   Shot result: {shoot_data.get('message', 'N/A')}")
                                else:
                                    self.log(f"   Shot failed: {shoot_response.status_code}", "WARN")
                            except Exception as shoot_error:
                                self.log(f"   Shot exception: {str(shoot_error)}", "WARN")
                        
                    if attempt < max_attempts:
                        time.sleep(delay)
                else:
                    self.log(f"Poll failed: {response.status_code} - {response.text}", "ERROR")
                    
            except Exception as e:
                self.log(f"Poll exception: {str(e)}", "ERROR")
        
        self.log("❌ Crab Boss not found after all polling attempts", "FAIL")
        self.failed += 1
        return None, []
    
    def test_shoot_crab_boss_first_hit(self, crab_boss, initial_fish_count):
        """Test 4: First hit on Crab Boss - should crack armor, no payout
        
        Note: Crab Boss has high difficulty (0.9), so hit chance is only ~18%.
        We need to keep shooting until we actually hit (not just miss).
        """
        self.log("=" * 80)
        self.log("TEST 4: First Hit on Crab Boss (Armor Crack)")
        self.log("=" * 80)
        
        fish_id = crab_boss.get("fish_id")
        bet_amount = 100  # 100 GC
        max_attempts = 20  # With 18% hit chance, we should hit within 20 attempts
        
        self.log(f"Shooting Crab Boss (fish_id={fish_id}) with bet={bet_amount} GC")
        self.log(f"Note: Crab Boss has ~18% hit chance due to high difficulty")
        
        for attempt in range(1, max_attempts + 1):
            try:
                self.log(f"\nAttempt {attempt}/{max_attempts}...")
                
                response = requests.post(
                    f"{BASE_URL}/game/fishing/shoot",
                    json={
                        "room_id": self.room_id,
                        "fish_id": fish_id,
                        "bet_amount": bet_amount,
                        "currency": "gc"
                    },
                    headers=self.headers,
                    timeout=10
                )
                
                if response.status_code != 200:
                    self.log(f"Shoot failed: {response.status_code} - {response.text}", "ERROR")
                    continue
                
                data = response.json()
                hit = data.get("hit")
                win_amount = data.get("win_amount")
                message = data.get("message", "")
                room_data = data.get("room", {})
                fish_list = room_data.get("fish", [])
                
                self.log(f"Response: hit={hit}, win_amount={win_amount}")
                self.log(f"Message: {message}")
                
                # Check if this was a miss (need to keep trying)
                if "Missed" in message:
                    self.log("Shot missed. Trying again...")
                    continue
                
                # If we get here, we either hit or got armor crack message
                self.log(f"\n✅ Got a result! Fish count after shot: {len(fish_list)}")
                
                # Verify first hit behavior (armor crack)
                self.assert_equal(hit, False, "First hit should return hit=False (armor logic)")
                self.assert_equal(win_amount, 0.0, "First hit should have win_amount=0")
                self.assert_contains(message, "armor cracked", "Message should mention armor cracked")
                self.assert_contains(message, "Hit again", "Message should say 'Hit again'")
                
                # Verify Crab Boss is still present
                crab_still_present = any(f.get("fish_id") == fish_id for f in fish_list)
                self.assert_true(crab_still_present, "Crab Boss should still be present after first hit")
                
                # Verify other fish are still present (boss doesn't clear screen)
                self.assert_true(len(fish_list) >= initial_fish_count - 1, 
                               f"Fish count should be maintained (initial={initial_fish_count}, current={len(fish_list)})")
                
                # Find the Crab Boss in updated list
                updated_crab = None
                for fish in fish_list:
                    if fish.get("fish_id") == fish_id:
                        updated_crab = fish
                        break
                
                if updated_crab:
                    armor = updated_crab.get("armor", 0)
                    self.log(f"Updated Crab Boss armor: {armor}")
                    self.assert_equal(armor, 1, "Armor should be reduced to 1 after first hit")
                
                self.log(f"Total shots to crack armor: {attempt}")
                return True, fish_id
                    
            except Exception as e:
                self.log(f"Shoot exception: {str(e)}", "ERROR")
        
        # If we get here, we failed to hit after max_attempts
        self.log(f"❌ Failed to hit Crab Boss after {max_attempts} attempts", "FAIL")
        self.failed += 1
        return False, None
    
    def test_shoot_crab_boss_second_hit(self, fish_id, initial_fish_count):
        """Test 5: Second hit on Crab Boss - should award payout and replace fish
        
        Note: After armor is cracked, the boss still has ~18% hit chance.
        We need to keep shooting until we actually hit and kill it.
        """
        self.log("=" * 80)
        self.log("TEST 5: Second Hit on Crab Boss (Kill)")
        self.log("=" * 80)
        
        bet_amount = 100  # 100 GC
        expected_payout = bet_amount * 10.0  # Crab Boss multiplier is 10.0
        max_attempts = 20  # With 18% hit chance, we should hit within 20 attempts
        
        self.log(f"Shooting Crab Boss again (fish_id={fish_id}) with bet={bet_amount} GC")
        self.log(f"Expected payout: {expected_payout} GC")
        self.log(f"Note: Crab Boss has ~18% hit chance due to high difficulty")
        
        for attempt in range(1, max_attempts + 1):
            try:
                self.log(f"\nAttempt {attempt}/{max_attempts}...")
                
                response = requests.post(
                    f"{BASE_URL}/game/fishing/shoot",
                    json={
                        "room_id": self.room_id,
                        "fish_id": fish_id,
                        "bet_amount": bet_amount,
                        "currency": "gc"
                    },
                    headers=self.headers,
                    timeout=10
                )
                
                if response.status_code != 200:
                    self.log(f"Shoot failed: {response.status_code} - {response.text}", "ERROR")
                    continue
                
                data = response.json()
                hit = data.get("hit")
                win_amount = data.get("win_amount")
                message = data.get("message", "")
                room_data = data.get("room", {})
                fish_list = room_data.get("fish", [])
                
                self.log(f"Response: hit={hit}, win_amount={win_amount}")
                self.log(f"Message: {message}")
                
                # Check if this was a miss (need to keep trying)
                if "Missed" in message:
                    self.log("Shot missed. Trying again...")
                    continue
                
                # If we get here, we hit and killed the boss
                self.log(f"\n✅ Got a kill! Fish count after shot: {len(fish_list)}")
                
                # Verify second hit behavior
                self.assert_equal(hit, True, "Second hit should return hit=True")
                self.assert_true(win_amount > 0, f"Second hit should award payout (got {win_amount})")
                
                # Check if payout is correct
                self.assert_equal(win_amount, expected_payout, 
                                f"Payout should be {expected_payout} GC (bet * 10.0 multiplier)")
                self.assert_contains(message, "Caught", "Message should say 'Caught'")
                
                # Verify Crab Boss is replaced (fish_id should be different)
                crab_replaced = not any(f.get("fish_id") == fish_id for f in fish_list)
                self.assert_true(crab_replaced, "Crab Boss should be replaced with new fish after kill")
                
                # Verify other fish are still present
                self.assert_true(len(fish_list) >= initial_fish_count - 1, 
                               f"Fish count should be maintained (initial={initial_fish_count}, current={len(fish_list)})")
                
                self.log(f"Total shots to kill boss: {attempt}")
                return True
                    
            except Exception as e:
                self.log(f"Shoot exception: {str(e)}", "ERROR")
        
        # If we get here, we failed to hit after max_attempts
        self.log(f"❌ Failed to kill Crab Boss after {max_attempts} attempts", "FAIL")
        self.failed += 1
        return False
    
    def run_all_tests(self):
        """Run all tests in sequence"""
        self.log("\n" + "=" * 80)
        self.log("BACKEND API TESTS - FISHING GAME CRAB BOSS ARMOR LOGIC")
        self.log("=" * 80 + "\n")
        
        # Test 1: Login
        if not self.test_login():
            self.log("Login failed. Cannot continue tests.", "ERROR")
            return False
        
        # Test 2: Join fishing room
        if not self.test_join_fishing_room():
            self.log("Join room failed. Cannot continue tests.", "ERROR")
            return False
        
        # Test 3: Poll for Crab Boss
        crab_boss, fish_list = self.poll_for_crab_boss()
        if not crab_boss:
            self.log("Crab Boss not found. Cannot test armor logic.", "ERROR")
            return False
        
        initial_fish_count = len(fish_list)
        
        # Test 4: First hit (armor crack)
        success, fish_id = self.test_shoot_crab_boss_first_hit(crab_boss, initial_fish_count)
        if not success or not fish_id:
            self.log("First hit test failed. Cannot continue.", "ERROR")
            return False
        
        # Test 5: Second hit (kill)
        if not self.test_shoot_crab_boss_second_hit(fish_id, initial_fish_count):
            self.log("Second hit test failed.", "ERROR")
            return False
        
        return True
    
    def print_summary(self):
        """Print test summary"""
        self.log("\n" + "=" * 80)
        self.log("TEST SUMMARY")
        self.log("=" * 80)
        self.log(f"Total Passed: {self.passed}")
        self.log(f"Total Failed: {self.failed}")
        self.log(f"Success Rate: {self.passed}/{self.passed + self.failed}")
        
        if self.failed == 0:
            self.log("✅ ALL TESTS PASSED!", "SUCCESS")
            return 0
        else:
            self.log("❌ SOME TESTS FAILED", "FAIL")
            return 1

if __name__ == "__main__":
    runner = TestRunner()
    runner.run_all_tests()
    exit_code = runner.print_summary()
    sys.exit(exit_code)
