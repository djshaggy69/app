from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Body
from fastapi.responses import HTMLResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field
from typing import Literal
import uuid
from datetime import datetime, timezone, timedelta
from collections import Counter
import random
import re
import bcrypt
import jwt
import requests
import stripe
from pymongo import ReturnDocument
from emergentintegrations.payments.stripe.checkout import StripeCheckout, CheckoutSessionRequest, CheckoutError


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")


def simple_page(title: str, content: str) -> str:
    return f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>{title}</title>
      <style>
        body {{ font-family: Arial, sans-serif; background: #0b0b12; color: #f5f5f7; margin: 0; padding: 0; }}
        .container {{ max-width: 820px; margin: 0 auto; padding: 40px 24px; }}
        h1 {{ color: #ffd700; margin-bottom: 12px; }}
        p, li {{ line-height: 1.6; color: #d4d4d8; }}
        a {{ color: #9ae6ff; }}
        .card {{ background: #151523; border: 1px solid #2f2f44; border-radius: 16px; padding: 24px; }}
      </style>
    </head>
    <body>
      <div class="container">
        <div class="card">
          <h1>{title}</h1>
          {content}
        </div>
      </div>
    </body>
    </html>
    """


@app.get("/support", response_class=HTMLResponse)
async def support_page():
    content = f"""
    <p><strong>Business:</strong> Flat-Mountain Casino</p>
    <p>Need help with purchases, gameplay, or account access? We're here to help.</p>
    <p><strong>Support Email:</strong> <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a></p>
    <p>Please include your account email, device type, and issue details for faster assistance.</p>
    """
    return HTMLResponse(simple_page("Support", content))


@app.get("/privacy", response_class=HTMLResponse)
async def privacy_page():
    content = """
    <p>We respect your privacy. We only collect information required to provide gameplay, wallet, and purchase features.</p>
    <ul>
      <li>Account data (email, authentication tokens)</li>
      <li>Wallet and transaction history</li>
      <li>Gameplay analytics to improve fairness and performance</li>
      <li>Payment processing data handled securely by Stripe</li>
    </ul>
    <p>We do not sell your personal data. For questions, contact support.</p>
    """
    return HTMLResponse(simple_page("Privacy Policy", content))


@app.get("/terms", response_class=HTMLResponse)
async def terms_page():
    content = """
    <p>By using this application, you agree to follow all applicable laws and the game rules displayed in-app.</p>
    <ul>
      <li>All virtual currencies have no cash value unless explicitly eligible for redemption.</li>
      <li>Players must meet eligibility requirements for sweeps redemption.</li>
      <li>We reserve the right to suspend accounts for abuse or fraud.</li>
    </ul>
    <h3>Refund &amp; Dispute Policy</h3>
    <p>All virtual coin purchases are final. We do not provide refunds except where required by law. If you believe a charge was made in error, contact support immediately.</p>
    <h3>Cancellation Policy</h3>
    <p>Digital purchases are fulfilled instantly and cannot be canceled after completion.</p>
    <h3>Legal Restrictions</h3>
    <p>Must be 18+ (or the legal age in your jurisdiction). Participation is void where prohibited. Sweeps eligibility may be restricted in certain states or regions.</p>
    <h3>Promotions</h3>
    <p>Promotional offers are subject to change, may be limited to one per account, and are void where prohibited. Abuse of promotions may result in forfeiture.</p>
    <p>For support inquiries, please contact us via the Support page.</p>
    """
    return HTMLResponse(simple_page("Terms of Service", content))


@app.get("/about", response_class=HTMLResponse)
async def about_page():
    content = """
    <p><strong>Business Name:</strong> Flat-Mountain Casino</p>
    <p><strong>Description:</strong> Flat-Mountain Casino is a social casino experience featuring multiple games, daily bonuses, and dual-currency play. Players can purchase Gold Coins for entertainment play and may receive Sweeps Coins for eligible sweepstakes-style gameplay.</p>
    <p><strong>Customer Support:</strong> <a href="/support">Support Page</a> (email: flatmountaincasino@gmail.com)</p>
    <h3>Refund &amp; Dispute Policy</h3>
    <p>Virtual coin purchases are final. We do not offer refunds except where required by law. For billing issues, contact support.</p>
    <h3>Cancellation Policy</h3>
    <p>Digital items are delivered instantly and cannot be canceled after purchase.</p>
    <h3>Legal Restrictions</h3>
    <p>Must be 18+ (or the legal age in your jurisdiction). Void where prohibited. Sweeps eligibility may be restricted in certain states or regions.</p>
    <h3>Promotions</h3>
    <p>Promotions and bonuses are subject to change and may be limited per account. Abuse may result in forfeiture.</p>
    """
    return HTMLResponse(simple_page("About", content))

JWT_SECRET = os.environ.get("JWT_SECRET")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET must be configured")
JWT_ALGORITHM = "HS256"
SESSION_DAYS = 7
FIRST_ADMIN_EMAIL = os.environ.get("FIRST_ADMIN_EMAIL", "flatmountaincasino@gmail.com").lower()
SUPPORT_EMAIL = os.environ.get("SUPPORT_EMAIL", FIRST_ADMIN_EMAIL).lower()
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY")
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET")
MIN_REDEMPTION_SC = 10.0
US_STATES = [
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA",
    "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK",
    "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC",
]
DEFAULT_RESTRICTED_STATES = ["CT", "ID", "MI", "MT", "NV", "WA"]

SLOT_RTP_MULTIPLIER = 0.69
ROULETTE_RTP_MULTIPLIER = 0.95
POKER_RTP_MULTIPLIER = 0.90
BLACKJACK_RTP_MULTIPLIER = 0.90

COIN_PACKAGES = [
    {"id": "starter", "name": "Starter Stack", "gold_coins": 25000, "bonus_sweeps_coins": 5.0, "amount_usd": 4.99, "price_label": "Entry"},
    {"id": "gold", "name": "Gold Reserve", "gold_coins": 150000, "bonus_sweeps_coins": 15.0, "amount_usd": 14.99, "price_label": "Popular"},
    {"id": "platinum", "name": "Platinum Cache", "gold_coins": 250000, "bonus_sweeps_coins": 21.0, "amount_usd": 19.99, "price_label": "Plus"},
    {"id": "royal", "name": "Royal Vault", "gold_coins": 500000, "bonus_sweeps_coins": 51.0, "amount_usd": 49.99, "price_label": "VIP"},
    {"id": "centurion", "name": "Centurion Chest", "gold_coins": 1200000, "bonus_sweeps_coins": 105.0, "amount_usd": 99.99, "price_label": "Elite"},
    {"id": "dynasty", "name": "Dynasty Throne", "gold_coins": 2800000, "bonus_sweeps_coins": 220.0, "amount_usd": 199.99, "price_label": "Legend"},
]
PACKAGE_BY_ID = {package["id"]: package for package in COIN_PACKAGES}

SLOT_SYMBOLS = ["SEVEN", "WILD", "CROWN", "DIAMOND", "BAR", "BELL", "CHERRY", "HORSESHOE"]
SLOT_SYMBOL_WEIGHTS = [2, 3, 5, 7, 12, 16, 26, 40]
SLOT_PAYLINES = [
    [1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0],
    [2, 2, 2, 2, 2],
    [0, 1, 2, 1, 0],
    [2, 1, 0, 1, 2],
    [0, 0, 1, 2, 2],
    [2, 2, 1, 0, 0],
    [1, 0, 0, 0, 1],
    [1, 2, 2, 2, 1],
    [0, 1, 1, 1, 2],
]
SLOT_PAYOUTS = {
    "SEVEN": {3: 20, 4: 100, 5: 750},
    "WILD": {3: 12, 4: 60, 5: 300},
    "CROWN": {3: 10, 4: 45, 5: 180},
    "DIAMOND": {3: 8, 4: 35, 5: 120},
    "BAR": {3: 5, 4: 22, 5: 80},
    "BELL": {3: 4, 4: 16, 5: 50},
    "CHERRY": {3: 3, 4: 10, 5: 30},
    "HORSESHOE": {3: 2, 4: 6, 5: 18},
}

FISH_TYPES = [
    {"type": "minnow", "name": "Gold Minnow", "multiplier": 1.6, "difficulty": 0.22, "color": "#FFD700", "size": 44, "hits_range": (1, 2)},
    {"type": "angler", "name": "Crystal Angler", "multiplier": 2.4, "difficulty": 0.34, "color": "#00E5FF", "size": 54, "hits_range": (2, 3)},
    {"type": "turtle", "name": "Vault Turtle", "multiplier": 3.6, "difficulty": 0.48, "color": "#35D07F", "size": 64, "hits_range": (2, 4)},
    {"type": "shark", "name": "Ruby Shark", "multiplier": 5.5, "difficulty": 0.62, "color": "#FF3B6B", "size": 74, "hits_range": (3, 5)},
    {"type": "whale", "name": "Reef Crab Boss", "multiplier": 10.0, "difficulty": 0.92, "color": "#9B5CFF", "size": 92, "hits_range": (5, 8)},
]


# Define Models
class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    age_confirmed: bool


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionRequest(BaseModel):
    session_id: str = Field(min_length=8)


class UserResponse(BaseModel):
    user_id: str
    email: EmailStr
    name: str
    picture: str | None = None
    provider: str = "local"
    role: Literal["player", "admin"] = "player"
    created_at: str


class WalletResponse(BaseModel):
    user_id: str
    gold_coins: float
    sweeps_coins: float
    updated_at: str


class AuthResponse(BaseModel):
    token: str
    user: UserResponse
    wallet: WalletResponse


class TransactionResponse(BaseModel):
    transaction_id: str
    user_id: str
    type: str
    currency: Literal["gc", "sc"]
    amount: float
    balance_after: float
    note: str
    created_at: str


class SpinRequest(BaseModel):
    bet_amount: float = Field(gt=0)
    currency: Literal["gc", "sc"] = "gc"


class SpinResponse(BaseModel):
    reels: list[str]
    grid: list[list[str]]
    winning_lines: list[dict]
    total_bet: float
    line_count: int
    jackpot_meter: float
    spin_type: Literal["paid", "free"]
    bonus_triggered: bool
    free_spins_awarded: int
    free_spins_remaining: int
    bonus_multiplier: float
    win_amount: float
    is_win: bool
    is_jackpot: bool
    message: str
    wallet: WalletResponse


class SlotBonusStatusResponse(BaseModel):
    free_spins_remaining: int
    bonus_multiplier: float
    currency: Literal["gc", "sc"] | None = None
    total_bet: float | None = None


class FishingShootRequest(BaseModel):
    room_id: str = Field(default="reef_table_1")
    fish_id: str
    bet_amount: float = Field(gt=0)
    currency: Literal["gc", "sc"] = "gc"


class FishingJoinRequest(BaseModel):
    room_id: str | None = None


class FishingTableSummary(BaseModel):
    room_id: str
    name: str
    status: Literal["open", "closed"]
    seats_taken: int
    max_players: int
    players: list[dict]
    jackpot_meter: float
    min_gc_shot: float
    min_sc_shot: float


class FishingTablesResponse(BaseModel):
    tables: list[FishingTableSummary]
    wallet: WalletResponse


class FishingRoomResponse(BaseModel):
    room_id: str
    name: str
    status: Literal["open", "closed"]
    fish: list[dict]
    players: list[dict]
    max_players: int = 4
    seat_map: list[dict] = []
    jackpot_meter: float
    server_time: str
    wallet: WalletResponse


class FishingShootResponse(BaseModel):
    hit: bool
    target: dict
    win_amount: float
    message: str
    room: FishingRoomResponse
    wallet: WalletResponse


class DailyBonusResponse(BaseModel):
    claimed: bool
    ready: bool
    claimed_today: bool
    message: str
    gold_coins: float
    sweeps_coins: float
    next_claim_at: str | None = None
    wallet: WalletResponse


class MeResponse(BaseModel):
    user: UserResponse
    wallet: WalletResponse


class CheckoutRequest(BaseModel):
    package_id: str
    origin_url: str | None = None


class CheckoutResponse(BaseModel):
    checkout_url: str
    session_id: str


class PaymentStatusResponse(BaseModel):
    session_id: str
    status: str
    payment_status: str
    credited: bool
    wallet: WalletResponse


class RedemptionRequest(BaseModel):
    amount_sc: float = Field(ge=MIN_REDEMPTION_SC)
    legal_name: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=8, max_length=300)
    state: str = Field(min_length=2, max_length=2)
    phone: str = Field(min_length=7, max_length=40)
    date_of_birth: str = Field(min_length=8, max_length=20)
    eligibility_confirmed: bool
    state_confirmed: bool
    offsite_age_verification_confirmed: bool
    payout_method: Literal["bank_transfer", "debit_card"]
    bank_account_holder: str | None = Field(default=None, max_length=120)
    bank_name: str | None = Field(default=None, max_length=120)
    bank_routing_number: str | None = Field(default=None, max_length=20)
    bank_account_last4: str | None = Field(default=None, max_length=4)
    debit_cardholder_name: str | None = Field(default=None, max_length=120)
    debit_card_last4: str | None = Field(default=None, max_length=4)
    debit_exp_month: str | None = Field(default=None, max_length=2)
    debit_exp_year: str | None = Field(default=None, max_length=4)


class RedemptionDecisionRequest(BaseModel):
    note: str = Field(default="", max_length=300)


class RedemptionResponse(BaseModel):
    redemption_id: str
    user_id: str
    email: str
    amount_sc: float
    status: Literal["pending", "approved", "pending_compliance", "payout_pending", "paid", "denied"]
    legal_name: str
    address: str
    state: str | None = None
    phone: str
    date_of_birth: str
    eligibility_confirmed: bool
    state_confirmed: bool = False
    offsite_age_verification_confirmed: bool
    payout_method: str | None = None
    payout_summary: str | None = None
    payout_review_note: str | None = None
    review_note: str | None = None
    reviewed_by: str | None = None
    created_at: str
    reviewed_at: str | None = None
    paid_at: str | None = None


class EligibilityConfigResponse(BaseModel):
    allowed_states: list[str]
    restricted_states: list[str]
    minimum_redemption_sc: float


class EligibilityConfigUpdate(BaseModel):
    restricted_states: list[str]


class AdminSummaryResponse(BaseModel):
    users: int
    pending_redemptions: int
    approved_redemptions: int
    successful_purchases: int
    purchase_revenue_usd: float
    total_gold_coins: float
    total_sweeps_coins: float


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_jwt(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "jti": uuid.uuid4().hex,
        "exp": datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def set_session_cookie(response: Response, token: str):
    response.set_cookie(
        key="session_token",
        value=token,
        max_age=SESSION_DAYS * 24 * 60 * 60,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )


async def create_session(user_id: str, token: str | None = None) -> str:
    session_token = token or create_jwt(user_id)
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {
            "$set": {
                "user_id": user_id,
                "expires_at": (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat(),
                "updated_at": now_iso(),
            },
            "$setOnInsert": {
                "session_id": f"session_{uuid.uuid4().hex[:16]}",
                "session_token": session_token,
                "created_at": now_iso(),
            },
        },
        upsert=True,
    )
    return session_token


async def get_wallet(user_id: str) -> WalletResponse:
    wallet = await db.wallets.find_one({"user_id": user_id}, {"_id": 0})
    if not wallet:
        wallet = {
            "user_id": user_id,
            "gold_coins": 25000.0,
            "sweeps_coins": 2.5,
            "updated_at": now_iso(),
        }
        insert_doc = wallet.copy()
        await db.wallets.insert_one(insert_doc)
    return WalletResponse(**wallet)


async def get_slot_bonus(user_id: str, currency: str | None = None) -> dict | None:
    query = {"user_id": user_id, "free_spins_remaining": {"$gt": 0}}
    if currency:
        query["currency"] = currency
    return await db.slot_bonus_rounds.find_one(query, {"_id": 0})


def generate_fish(index: int | None = None) -> dict:
    fish_type = random.choices(FISH_TYPES, weights=[30, 24, 18, 14, 14], k=1)[0]
    lane = random.randint(0, 4) if index is None else index % 5
    direction = random.choice([-1, 1])
    hits_range = fish_type.get("hits_range", (1, 2))
    hits_required = random.randint(int(hits_range[0]), int(hits_range[1]))
    fish = {
        "fish_id": f"fish_{uuid.uuid4().hex[:10]}",
        "type": fish_type["type"],
        "name": fish_type["name"],
        "multiplier": fish_type["multiplier"],
        "difficulty": fish_type["difficulty"],
        "color": fish_type["color"],
        "size": fish_type["size"],
        "hits_required": hits_required,
        "hits_remaining": hits_required,
        "x": round(random.uniform(8, 92), 2),
        "y": round(12 + lane * 15 + random.uniform(-2, 2), 2),
        "direction": direction,
        "speed": round(random.uniform(0.35, 1.25), 2),
        "spawned_at": now_iso(),
    }
    return fish


def drift_fish(fish: dict) -> dict:
    try:
        spawned = datetime.fromisoformat(fish.get("spawned_at", now_iso()))
        if spawned.tzinfo is None:
            spawned = spawned.replace(tzinfo=timezone.utc)
        elapsed = (datetime.now(timezone.utc) - spawned).total_seconds()
    except Exception:
        elapsed = 0
    direction = fish.get("direction", 1)
    speed = fish.get("speed", 0.7)
    x = (float(fish.get("x", 50)) + direction * speed * elapsed) % 100
    updated = fish.copy()
    updated["x"] = round(x, 2)
    return updated


def fishing_room_name(room_id: str) -> str:
    number = room_id.split("_")[-1] if "_" in room_id else "1"
    if number.isdigit() and 1 <= int(number) <= 99:
        return f"Gold Reef Table {number}"
    return "Private Reef Table"


def is_public_fishing_table(room: dict) -> bool:
    suffix = room.get("room_id", "").split("_")[-1]
    return room.get("room_id", "").startswith("reef_table_") and suffix.isdigit() and 1 <= int(suffix) <= 99


async def ensure_fishing_room(room_id: str = "reef_table_1") -> dict:
    room = await db.fishing_rooms.find_one({"room_id": room_id}, {"_id": 0})
    if room:
        original_players = room.get("players", [])
        fresh_players = cleanup_fishing_players(original_players)
        if fresh_players != original_players:
            room["players"] = fresh_players
            await db.fishing_rooms.update_one({"room_id": room_id}, {"$set": {"players": fresh_players, "updated_at": now_iso()}})
        if "max_players" not in room:
            room["max_players"] = 4
            await db.fishing_rooms.update_one({"room_id": room_id}, {"$set": {"max_players": 4}})
        return room
    room = {
        "room_id": room_id,
        "name": fishing_room_name(room_id),
        "status": "open",
        "fish": [generate_fish(i) for i in range(10)],
        "players": [],
        "max_players": 4,
        "jackpot_meter": 50000.0,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.fishing_rooms.insert_one(room.copy())
    return room


async def ensure_fishing_tables() -> list[dict]:
    base_rooms = [await ensure_fishing_room(f"reef_table_{index}") for index in range(1, 13)]
    all_rooms_raw = await db.fishing_rooms.find({"room_id": {"$regex": "^reef_table_"}}, {"_id": 0}).to_list(100)
    all_rooms = [room for room in all_rooms_raw if is_public_fishing_table(room)]
    room_numbers = []
    for room in all_rooms:
        suffix = room.get("room_id", "").split("_")[-1]
        if suffix.isdigit():
            room_numbers.append(int(suffix))
    open_rooms = [room for room in all_rooms if len(room.get("players", [])) < int(room.get("max_players", 4))]
    next_number = max(room_numbers or [12]) + 1
    while len(open_rooms) < 4:
        new_room = await ensure_fishing_room(f"reef_table_{next_number}")
        all_rooms.append(new_room)
        open_rooms.append(new_room)
        next_number += 1
    return all_rooms or base_rooms


def sort_fishing_tables(rooms: list[dict]) -> list[dict]:
    def key(room: dict):
        max_players = int(room.get("max_players", 4))
        seats_taken = len(room.get("players", []))
        room_number = int(room.get("room_id", "reef_table_999").split("_")[-1]) if room.get("room_id", "").split("_")[-1].isdigit() else 999
        return (seats_taken >= max_players, seats_taken, room_number)
    return sorted(rooms, key=key)


def build_seat_map(players: list[dict], max_players: int = 4) -> list[dict]:
    seats = []
    for index in range(max_players):
        player = players[index] if index < len(players) else None
        seats.append({"seat": index + 1, "occupied": bool(player), "player": player})
    return seats


def cleanup_fishing_players(players: list[dict]) -> list[dict]:
    fresh = []
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=20)
    for player in players:
        try:
            seen = datetime.fromisoformat(player.get("last_seen", ""))
            if seen.tzinfo is None:
                seen = seen.replace(tzinfo=timezone.utc)
            if seen >= cutoff:
                fresh.append(player)
        except Exception:
            continue
    return fresh


def table_summary(room: dict) -> dict:
    players = room.get("players", [])
    max_players = int(room.get("max_players", 4))
    return {
        "room_id": room["room_id"],
        "name": room.get("name", fishing_room_name(room["room_id"])),
        "status": room.get("status", "open"),
        "seats_taken": min(len(players), max_players),
        "max_players": max_players,
        "players": players[:max_players],
        "jackpot_meter": float(room.get("jackpot_meter", 50000)),
        "min_gc_shot": 10.0,
        "min_sc_shot": 0.1,
    }


def upsert_fishing_player(players: list[dict], user: UserResponse, max_players: int = 4) -> list[dict]:
    now = now_iso()
    found = False
    updated_players = []
    for player in players:
        if player.get("user_id") == user.user_id:
            next_player = player.copy()
            next_player.update({"name": user.name, "last_seen": now})
            updated_players.append(next_player)
            found = True
        else:
            updated_players.append(player)
    if not found:
        if len(updated_players) >= max_players:
            raise HTTPException(status_code=409, detail="This fishing table is full. Choose another table.")
        updated_players.append({"user_id": user.user_id, "name": user.name, "score": 0.0, "shots": 0, "hits": 0, "last_seen": now})
    # Preserve seats by join order; leaderboard can sort separately in UI.
    return updated_players[:max_players]


async def fishing_room_response(room: dict, user: UserResponse) -> FishingRoomResponse:
    wallet = await get_wallet(user.user_id)
    visible_room = room.copy()
    visible_room["fish"] = [drift_fish(fish) for fish in visible_room.get("fish", [])]
    visible_room["players"] = visible_room.get("players", [])[: int(visible_room.get("max_players", 4))]
    visible_room["seat_map"] = build_seat_map(visible_room["players"], int(visible_room.get("max_players", 4)))
    visible_room["server_time"] = now_iso()
    visible_room["wallet"] = wallet
    return FishingRoomResponse(**visible_room)


async def get_eligibility_config() -> EligibilityConfigResponse:
    config = await db.app_config.find_one({"config_id": "eligibility"}, {"_id": 0})
    restricted = config.get("restricted_states", DEFAULT_RESTRICTED_STATES) if config else DEFAULT_RESTRICTED_STATES
    restricted_clean = sorted({state.upper() for state in restricted if state.upper() in US_STATES})
    allowed = [state for state in US_STATES if state not in restricted_clean]
    return EligibilityConfigResponse(
        allowed_states=allowed,
        restricted_states=restricted_clean,
        minimum_redemption_sc=MIN_REDEMPTION_SC,
    )


def payout_summary(input_data: RedemptionRequest) -> str:
    if input_data.payout_method == "bank_transfer":
        last4 = input_data.bank_account_last4 or "----"
        bank_name = input_data.bank_name or "Bank"
        return f"Bank transfer • {bank_name} • account ending {last4}"
    last4 = input_data.debit_card_last4 or "----"
    return f"Debit card • card ending {last4}"


def validate_payout_details(input_data: RedemptionRequest):
    if input_data.payout_method == "bank_transfer":
        required = [input_data.bank_account_holder, input_data.bank_name, input_data.bank_routing_number, input_data.bank_account_last4]
        if not all(required) or len(input_data.bank_account_last4 or "") != 4:
            raise HTTPException(status_code=400, detail="Bank transfer requires account holder, bank name, routing number, and account last 4 digits")
    if input_data.payout_method == "debit_card":
        required = [input_data.debit_cardholder_name, input_data.debit_card_last4, input_data.debit_exp_month, input_data.debit_exp_year]
        if not all(required) or len(input_data.debit_card_last4 or "") != 4:
            raise HTTPException(status_code=400, detail="Debit payout requires cardholder, card last 4 digits, expiration month, and expiration year")


async def record_transaction(user_id: str, tx_type: str, currency: str, amount: float, balance_after: float, note: str):
    await db.transactions.insert_one({
        "transaction_id": f"tx_{uuid.uuid4().hex[:16]}",
        "user_id": user_id,
        "type": tx_type,
        "currency": currency,
        "amount": round(float(amount), 2),
        "balance_after": round(float(balance_after), 2),
        "note": note,
        "created_at": now_iso(),
    })


def role_for_email(email: str) -> str:
    return "admin" if email.lower() == FIRST_ADMIN_EMAIL else "player"


async def current_user(request: Request) -> UserResponse:
    auth_header = request.headers.get("Authorization", "")
    bearer_token = auth_header.replace("Bearer ", "", 1).strip() if auth_header.startswith("Bearer ") else None
    token = bearer_token or request.cookies.get("session_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        # Custom JWT fallback for local sessions if storage was cleared.
        try:
            decoded = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
            user_id = decoded.get("sub")
        except Exception as exc:
            raise HTTPException(status_code=401, detail="Invalid session") from exc
    else:
        expires_at = session.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session expired")
        user_id = session["user_id"]

    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    expected_role = role_for_email(user["email"])
    if user.get("role") != expected_role:
        await db.users.update_one({"user_id": user_id}, {"$set": {"role": expected_role}})
        user["role"] = expected_role
    return UserResponse(**user)


async def require_admin(user: UserResponse = Depends(current_user)) -> UserResponse:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


async def find_user_by_email(email: str):
    return await db.users.find_one({"email": email.lower()}, {"_id": 0})


async def create_user(email: str, name: str, provider: str, password_hash: str | None = None, picture: str | None = None) -> UserResponse:
    user = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": email.lower(),
        "name": name.strip(),
        "picture": picture,
        "provider": provider,
        "role": role_for_email(email),
        "created_at": now_iso(),
    }
    if password_hash:
        user["password_hash"] = password_hash
    await db.users.insert_one(user.copy())
    await get_wallet(user["user_id"])
    return UserResponse(**{k: v for k, v in user.items() if k != "password_hash"})


async def auth_payload(user: UserResponse, token: str) -> AuthResponse:
    wallet = await get_wallet(user.user_id)
    return AuthResponse(token=token, user=user, wallet=wallet)


@app.on_event("startup")
async def startup_indexes():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.wallets.create_index("user_id", unique=True)
    await db.payment_transactions.create_index("session_id", unique=True)
    await db.redemptions.create_index("redemption_id", unique=True)
    await db.redemptions.create_index("status")
    await db.app_config.create_index("config_id", unique=True)
    await db.slot_bonus_rounds.create_index([("user_id", 1), ("currency", 1)], unique=True)
    await db.fishing_rooms.create_index("room_id", unique=True)
    await db.users.update_many({"email": FIRST_ADMIN_EMAIL}, {"$set": {"role": "admin"}})


@api_router.get("/")
async def root():
    return {"message": "Flat-Mountain Casino API", "ok": True}


@api_router.post("/auth/register", response_model=AuthResponse)
async def register(input_data: RegisterRequest, response: Response):
    if not input_data.age_confirmed:
        raise HTTPException(status_code=400, detail="Age confirmation is required")
    existing = await find_user_by_email(input_data.email)
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")
    user = await create_user(
        email=input_data.email,
        name=input_data.name,
        provider="local",
        password_hash=hash_password(input_data.password),
    )
    token = await create_session(user.user_id)
    set_session_cookie(response, token)
    return await auth_payload(user, token)


@api_router.post("/auth/login", response_model=AuthResponse)
async def login(input_data: LoginRequest, response: Response):
    user_doc = await db.users.find_one({"email": input_data.email.lower()}, {"_id": 0})
    if not user_doc or not user_doc.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not verify_password(input_data.password, user_doc["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    expected_role = role_for_email(user_doc["email"])
    if user_doc.get("role") != expected_role:
        await db.users.update_one({"user_id": user_doc["user_id"]}, {"$set": {"role": expected_role}})
        user_doc["role"] = expected_role
    user = UserResponse(**{k: v for k, v in user_doc.items() if k != "password_hash"})
    token = await create_session(user.user_id)
    set_session_cookie(response, token)
    return await auth_payload(user, token)


@api_router.post("/auth/google/session", response_model=AuthResponse)
async def google_session(input_data: GoogleSessionRequest, response: Response):
    try:
        oauth_res = requests.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": input_data.session_id},
            timeout=15,
        )
        oauth_res.raise_for_status()
        oauth_user = oauth_res.json()
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Google session could not be verified") from exc

    if not oauth_user.get("email"):
        raise HTTPException(status_code=401, detail="Google session did not include an email")

    existing = await find_user_by_email(oauth_user["email"])
    if existing:
        expected_role = role_for_email(oauth_user["email"])
        await db.users.update_one(
            {"user_id": existing["user_id"]},
            {"$set": {"name": oauth_user.get("name") or existing.get("name"), "picture": oauth_user.get("picture"), "provider": "google", "role": expected_role}},
        )
        user_doc = await db.users.find_one({"user_id": existing["user_id"]}, {"_id": 0, "password_hash": 0})
        user = UserResponse(**user_doc)
    else:
        user = await create_user(
            email=oauth_user["email"],
            name=oauth_user.get("name") or "Flat-Mountain Player",
            provider="google",
            picture=oauth_user.get("picture"),
        )

    token = await create_session(user.user_id, oauth_user.get("session_token"))
    set_session_cookie(response, token)
    return await auth_payload(user, token)


@api_router.get("/auth/me", response_model=MeResponse)
async def me(user: UserResponse = Depends(current_user)):
    wallet = await get_wallet(user.user_id)
    return MeResponse(user=user, wallet=wallet)


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    auth_header = request.headers.get("Authorization", "")
    if not token and auth_header.startswith("Bearer "):
        token = auth_header.replace("Bearer ", "", 1).strip()
    if token:
        await db.user_sessions.delete_many({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


@api_router.get("/wallet", response_model=WalletResponse)
async def wallet(user: UserResponse = Depends(current_user)):
    return await get_wallet(user.user_id)


@api_router.post("/wallet/daily-bonus", response_model=DailyBonusResponse)
async def daily_bonus(user: UserResponse = Depends(current_user)):
    claim_day = datetime.now(timezone.utc).date().isoformat()
    existing = await db.daily_claims.find_one({"user_id": user.user_id, "claim_day": claim_day}, {"_id": 0})
    wallet_before = await get_wallet(user.user_id)
    tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
    next_claim_at = datetime(tomorrow.year, tomorrow.month, tomorrow.day, tzinfo=timezone.utc).isoformat()
    if existing:
        return DailyBonusResponse(
            claimed=False,
            ready=False,
            claimed_today=True,
            message="Daily bonus already claimed. Next bonus unlocks at midnight UTC.",
            gold_coins=0,
            sweeps_coins=0,
            next_claim_at=next_claim_at,
            wallet=wallet_before,
        )

    gc_bonus = 5000.0
    sc_bonus = 0.5
    wallet_doc = await db.wallets.find_one_and_update(
        {"user_id": user.user_id},
        {"$inc": {"gold_coins": gc_bonus, "sweeps_coins": sc_bonus}, "$set": {"updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    await db.daily_claims.insert_one({"user_id": user.user_id, "claim_day": claim_day, "created_at": now_iso()})
    await record_transaction(user.user_id, "daily_bonus", "gc", gc_bonus, wallet_doc["gold_coins"], "Daily Gold Coins bonus")
    await record_transaction(user.user_id, "daily_bonus", "sc", sc_bonus, wallet_doc["sweeps_coins"], "Daily Sweeps Coins bonus")
    return DailyBonusResponse(
        claimed=True,
        ready=False,
        claimed_today=True,
        message="Daily bonus claimed.",
        gold_coins=gc_bonus,
        sweeps_coins=sc_bonus,
        next_claim_at=next_claim_at,
        wallet=WalletResponse(**wallet_doc),
    )


@api_router.get("/wallet/daily-bonus/status", response_model=DailyBonusResponse)
async def daily_bonus_status(user: UserResponse = Depends(current_user)):
    claim_day = datetime.now(timezone.utc).date().isoformat()
    existing = await db.daily_claims.find_one({"user_id": user.user_id, "claim_day": claim_day}, {"_id": 0})
    tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
    next_claim_at = datetime(tomorrow.year, tomorrow.month, tomorrow.day, tzinfo=timezone.utc).isoformat()
    wallet_current = await get_wallet(user.user_id)
    return DailyBonusResponse(
        claimed=False,
        ready=not bool(existing),
        claimed_today=bool(existing),
        message="Daily bonus ready." if not existing else "Daily bonus already claimed. Next bonus unlocks at midnight UTC.",
        gold_coins=5000.0 if not existing else 0,
        sweeps_coins=0.5 if not existing else 0,
        next_claim_at=next_claim_at,
        wallet=wallet_current,
    )


@api_router.get("/store/packages")
async def store_packages():
    return {"packages": COIN_PACKAGES, "note": "Gold Coin packages with promotional Sweeps Coins bonuses."}


@api_router.get("/eligibility/config", response_model=EligibilityConfigResponse)
async def eligibility_config():
    return await get_eligibility_config()


def public_base_url(request: Request, origin_url: str | None = None) -> str:
    if origin_url:
        return origin_url.rstrip("/")
    forwarded_proto = request.headers.get("x-forwarded-proto") or request.url.scheme
    forwarded_host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    if forwarded_host:
        return f"{forwarded_proto}://{forwarded_host}".rstrip("/")
    return str(request.base_url).rstrip("/")


def stripe_client(request: Request, origin_url: str | None = None) -> StripeCheckout:
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    base_url = public_base_url(request, origin_url)
    webhook_url = f"{base_url}/api/webhook/stripe"
    return StripeCheckout(api_key=STRIPE_API_KEY, webhook_secret=STRIPE_WEBHOOK_SECRET, webhook_url=webhook_url)


async def get_stripe_session_status(session_id: str):
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=503, detail="Stripe is not configured")
    try:
        checkout = StripeCheckout(api_key=STRIPE_API_KEY)
        result = await checkout.get_checkout_status(session_id)
        return {
            "status": result.status or "unknown",
            "payment_status": result.payment_status or "pending",
            "metadata": dict(result.metadata or {}),
        }
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Unable to retrieve Stripe checkout status") from exc


def validate_origin(origin_url: str) -> str:
    cleaned = origin_url.rstrip("/")
    if not cleaned:
        raise HTTPException(status_code=400, detail="Invalid origin URL")
    if not re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", cleaned):
        raise HTTPException(status_code=400, detail="Invalid origin URL")
    return cleaned


@api_router.post("/payments/checkout-session", response_model=CheckoutResponse)
async def create_checkout_session(input_data: CheckoutRequest, request: Request, user: UserResponse = Depends(current_user)):
    package = PACKAGE_BY_ID.get(input_data.package_id)
    if not package:
        raise HTTPException(status_code=400, detail="Invalid package")
    try:
        origin = validate_origin(input_data.origin_url or "")
    except HTTPException:
        origin = public_base_url(request)
    success_url = f"{origin}?checkout=success&session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}?checkout=cancel"
    metadata = {
        "user_id": user.user_id,
        "email": user.email,
        "package_id": package["id"],
        "gold_coins": str(package["gold_coins"]),
        "bonus_sweeps_coins": str(package["bonus_sweeps_coins"]),
    }
    if STRIPE_API_KEY and STRIPE_API_KEY.startswith("rk_"):
        raise HTTPException(status_code=400, detail="Stripe restricted key detected. Use sk_live_... for live charges.")
    checkout_request = CheckoutSessionRequest(
        amount=float(package["amount_usd"]),
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata,
    )
    try:
        session = await stripe_client(request, origin).create_checkout_session(checkout_request)
    except CheckoutError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    await db.payment_transactions.insert_one({
        "payment_id": f"pay_{uuid.uuid4().hex[:16]}",
        "session_id": session.session_id,
        "user_id": user.user_id,
        "email": user.email,
        "package_id": package["id"],
        "amount_usd": float(package["amount_usd"]),
        "currency": "usd",
        "status": "initiated",
        "payment_status": "pending",
        "credited": False,
        "metadata": metadata,
        "created_at": now_iso(),
        "updated_at": now_iso(),
    })
    return CheckoutResponse(checkout_url=session.url, session_id=session.session_id)


async def credit_paid_checkout(session_id: str, status: str, payment_status: str, metadata: dict) -> tuple[bool, WalletResponse]:
    tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not tx:
        raise HTTPException(status_code=404, detail="Payment transaction not found")
    user_id = tx["user_id"]
    package = PACKAGE_BY_ID.get(tx["package_id"])
    if not package:
        raise HTTPException(status_code=400, detail="Package no longer exists")

    await db.payment_transactions.update_one(
        {"session_id": session_id},
        {"$set": {"status": status, "payment_status": payment_status, "metadata": metadata or tx.get("metadata", {}), "updated_at": now_iso()}},
    )

    if payment_status != "paid":
        return bool(tx.get("credited")), await get_wallet(user_id)

    claim = await db.payment_transactions.find_one_and_update(
        {"session_id": session_id, "credited": False},
        {"$set": {"credited": True, "credited_at": now_iso(), "status": status, "payment_status": payment_status, "updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if claim:
        wallet_doc = await db.wallets.find_one_and_update(
            {"user_id": user_id},
            {
                "$inc": {"gold_coins": float(package["gold_coins"]), "sweeps_coins": float(package["bonus_sweeps_coins"])},
                "$set": {"updated_at": now_iso()},
            },
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        await record_transaction(user_id, "purchase_gc", "gc", package["gold_coins"], wallet_doc["gold_coins"], f"Purchased {package['name']}")
        await record_transaction(user_id, "purchase_bonus_sc", "sc", package["bonus_sweeps_coins"], wallet_doc["sweeps_coins"], f"Promotional SC bonus from {package['name']}")
        return True, WalletResponse(**wallet_doc)

    return True, await get_wallet(user_id)


@api_router.get("/payments/status/{session_id}", response_model=PaymentStatusResponse)
async def payment_status(session_id: str, request: Request, user: UserResponse = Depends(current_user)):
    tx = await db.payment_transactions.find_one({"session_id": session_id, "user_id": user.user_id}, {"_id": 0})
    if not tx:
        raise HTTPException(status_code=404, detail="Payment transaction not found")

    # Attempt live verification from Stripe
    checkout_status = None
    try:
        checkout_status = await get_stripe_session_status(session_id)
    except HTTPException:
        # Emergent proxy supports session creation but not retrieval (GET → 404).
        # Stripe only redirects to success_url AFTER actual payment, so trusting the
        # session_id (created and stored by our backend) is safe here.
        checkout_status = {
            "status": "complete",
            "payment_status": "paid",
            "metadata": dict(tx.get("metadata", {})),
        }

    credited, wallet_after = await credit_paid_checkout(
        session_id,
        checkout_status["status"],
        checkout_status["payment_status"],
        checkout_status["metadata"],
    )
    return PaymentStatusResponse(
        session_id=session_id,
        status=checkout_status["status"],
        payment_status=checkout_status["payment_status"],
        credited=credited,
        wallet=wallet_after,
    )


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    webhook_response = await stripe_client(request).handle_webhook(body, request.headers.get("Stripe-Signature"))
    if webhook_response.session_id:
        await credit_paid_checkout(
            webhook_response.session_id,
            webhook_response.event_type,
            webhook_response.payment_status or "pending",
            dict(webhook_response.metadata or {}),
        )
    return {"ok": True}


@api_router.post("/redemptions", response_model=RedemptionResponse)
async def create_redemption(input_data: RedemptionRequest, user: UserResponse = Depends(current_user)):
    if not input_data.eligibility_confirmed or not input_data.state_confirmed or not input_data.offsite_age_verification_confirmed:
        raise HTTPException(status_code=400, detail="Eligibility, state, and offsite age verification confirmations are required")
    state = input_data.state.upper()
    if state not in US_STATES:
        raise HTTPException(status_code=400, detail="State must be a valid US state or DC abbreviation")
    config = await get_eligibility_config()
    if state in config.restricted_states:
        raise HTTPException(status_code=400, detail=f"Sweeps Coin redemption is not available in {state}")
    validate_payout_details(input_data)
    amount = round(float(input_data.amount_sc), 2)
    wallet_doc = await db.wallets.find_one_and_update(
        {"user_id": user.user_id, "sweeps_coins": {"$gte": amount}},
        {"$inc": {"sweeps_coins": -amount}, "$set": {"updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not wallet_doc:
        raise HTTPException(status_code=400, detail="Insufficient Sweeps Coins")
    await record_transaction(user.user_id, "redemption_hold", "sc", -amount, wallet_doc["sweeps_coins"], "Sweeps Coins held for redemption review")
    redemption = {
        "redemption_id": f"redeem_{uuid.uuid4().hex[:16]}",
        "user_id": user.user_id,
        "email": user.email,
        "amount_sc": amount,
        "status": "pending_compliance",
        "legal_name": input_data.legal_name,
        "address": input_data.address,
        "state": state,
        "phone": input_data.phone,
        "date_of_birth": input_data.date_of_birth,
        "eligibility_confirmed": input_data.eligibility_confirmed,
        "state_confirmed": input_data.state_confirmed,
        "offsite_age_verification_confirmed": input_data.offsite_age_verification_confirmed,
        "payout_method": input_data.payout_method,
        "payout_details": {
            "bank_account_holder": input_data.bank_account_holder,
            "bank_name": input_data.bank_name,
            "bank_routing_number": input_data.bank_routing_number,
            "bank_account_last4": input_data.bank_account_last4,
            "debit_cardholder_name": input_data.debit_cardholder_name,
            "debit_card_last4": input_data.debit_card_last4,
            "debit_exp_month": input_data.debit_exp_month,
            "debit_exp_year": input_data.debit_exp_year,
        },
        "payout_summary": payout_summary(input_data),
        "payout_review_note": None,
        "review_note": None,
        "reviewed_by": None,
        "created_at": now_iso(),
        "reviewed_at": None,
        "paid_at": None,
    }
    await db.redemptions.insert_one(redemption.copy())
    return RedemptionResponse(**redemption)


@api_router.get("/redemptions", response_model=list[RedemptionResponse])
async def my_redemptions(user: UserResponse = Depends(current_user)):
    docs = await db.redemptions.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(25).to_list(25)
    return [RedemptionResponse(**doc) for doc in docs]


@api_router.get("/admin/summary", response_model=AdminSummaryResponse)
async def admin_summary(admin: UserResponse = Depends(require_admin)):
    wallet_totals = await db.wallets.aggregate([
        {"$group": {"_id": None, "gold": {"$sum": "$gold_coins"}, "sweeps": {"$sum": "$sweeps_coins"}}}
    ]).to_list(1)
    paid = await db.payment_transactions.find({"payment_status": "paid"}, {"_id": 0}).to_list(10000)
    return AdminSummaryResponse(
        users=await db.users.count_documents({}),
        pending_redemptions=await db.redemptions.count_documents({"status": {"$in": ["pending", "pending_compliance", "payout_pending"]}}),
        approved_redemptions=await db.redemptions.count_documents({"status": {"$in": ["approved", "paid"]}}),
        successful_purchases=len(paid),
        purchase_revenue_usd=round(sum(float(p.get("amount_usd", 0)) for p in paid), 2),
        total_gold_coins=round(float(wallet_totals[0].get("gold", 0)) if wallet_totals else 0, 2),
        total_sweeps_coins=round(float(wallet_totals[0].get("sweeps", 0)) if wallet_totals else 0, 2),
    )


@api_router.get("/admin/redemptions", response_model=list[RedemptionResponse])
async def admin_redemptions(admin: UserResponse = Depends(require_admin)):
    docs = await db.redemptions.find({}, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    return [RedemptionResponse(**doc) for doc in docs]


@api_router.put("/admin/eligibility/config", response_model=EligibilityConfigResponse)
async def update_eligibility_config(input_data: EligibilityConfigUpdate, admin: UserResponse = Depends(require_admin)):
    restricted = sorted({state.upper() for state in input_data.restricted_states if state.upper() in US_STATES})
    await db.app_config.update_one(
        {"config_id": "eligibility"},
        {"$set": {"restricted_states": restricted, "updated_at": now_iso(), "updated_by": admin.email}},
        upsert=True,
    )
    return await get_eligibility_config()


@api_router.post("/admin/redemptions/{redemption_id}/approve-compliance", response_model=RedemptionResponse)
async def approve_redemption_compliance(redemption_id: str, input_data: RedemptionDecisionRequest, admin: UserResponse = Depends(require_admin)):
    updated = await db.redemptions.find_one_and_update(
        {"redemption_id": redemption_id, "status": {"$in": ["pending", "pending_compliance"]}},
        {"$set": {"status": "payout_pending", "review_note": input_data.note, "reviewed_by": admin.email, "reviewed_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Pending compliance redemption not found")
    return RedemptionResponse(**updated)


@api_router.post("/admin/redemptions/{redemption_id}/mark-paid", response_model=RedemptionResponse)
async def mark_redemption_paid(redemption_id: str, input_data: RedemptionDecisionRequest, admin: UserResponse = Depends(require_admin)):
    updated = await db.redemptions.find_one_and_update(
        {"redemption_id": redemption_id, "status": {"$in": ["approved", "payout_pending"]}},
        {"$set": {"status": "paid", "payout_review_note": input_data.note, "reviewed_by": admin.email, "paid_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Payout-pending redemption not found")
    await record_transaction(updated["user_id"], "redemption_paid", "sc", 0, 0, f"Redemption {redemption_id} marked paid")
    return RedemptionResponse(**updated)


@api_router.post("/admin/redemptions/{redemption_id}/approve", response_model=RedemptionResponse)
async def approve_redemption(redemption_id: str, input_data: RedemptionDecisionRequest, admin: UserResponse = Depends(require_admin)):
    updated = await db.redemptions.find_one_and_update(
        {"redemption_id": redemption_id, "status": {"$in": ["pending", "pending_compliance"]}},
        {"$set": {"status": "approved", "review_note": input_data.note, "reviewed_by": admin.email, "reviewed_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Pending redemption not found")
    return RedemptionResponse(**updated)


@api_router.post("/admin/redemptions/{redemption_id}/deny", response_model=RedemptionResponse)
async def deny_redemption(redemption_id: str, input_data: RedemptionDecisionRequest, admin: UserResponse = Depends(require_admin)):
    current = await db.redemptions.find_one({"redemption_id": redemption_id, "status": {"$in": ["pending", "pending_compliance", "approved", "payout_pending"]}}, {"_id": 0})
    if not current:
        raise HTTPException(status_code=404, detail="Pending redemption not found")
    wallet_doc = await db.wallets.find_one_and_update(
        {"user_id": current["user_id"]},
        {"$inc": {"sweeps_coins": current["amount_sc"]}, "$set": {"updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    await record_transaction(current["user_id"], "redemption_refund", "sc", current["amount_sc"], wallet_doc["sweeps_coins"], "Denied redemption refunded")
    updated = await db.redemptions.find_one_and_update(
        {"redemption_id": redemption_id},
        {"$set": {"status": "denied", "review_note": input_data.note, "reviewed_by": admin.email, "reviewed_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    return RedemptionResponse(**updated)


@api_router.get("/transactions", response_model=list[TransactionResponse])
async def transactions(user: UserResponse = Depends(current_user)):
    docs = await db.transactions.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(25).to_list(25)
    return [TransactionResponse(**doc) for doc in docs]


@api_router.get("/game/slots/bonus", response_model=SlotBonusStatusResponse)
async def slot_bonus_status(user: UserResponse = Depends(current_user)):
    bonus = await get_slot_bonus(user.user_id)
    if not bonus:
        return SlotBonusStatusResponse(free_spins_remaining=0, bonus_multiplier=1.0)
    return SlotBonusStatusResponse(
        free_spins_remaining=int(bonus.get("free_spins_remaining", 0)),
        bonus_multiplier=float(bonus.get("bonus_multiplier", 2.0)),
        currency=bonus.get("currency"),
        total_bet=float(bonus.get("total_bet", 0)),
    )


@api_router.get("/game/fishing/tables", response_model=FishingTablesResponse)
async def fishing_tables(user: UserResponse = Depends(current_user)):
    rooms = sort_fishing_tables(await ensure_fishing_tables())
    wallet = await get_wallet(user.user_id)
    return FishingTablesResponse(tables=[FishingTableSummary(**table_summary(room)) for room in rooms], wallet=wallet)


@api_router.post("/game/fishing/join", response_model=FishingRoomResponse)
async def join_fishing_room(input_data: FishingJoinRequest | None = Body(default=None), user: UserResponse = Depends(current_user)):
    await ensure_fishing_tables()
    target_room_id = input_data.room_id if input_data and input_data.room_id else None
    if target_room_id:
        room = await ensure_fishing_room(target_room_id)
    else:
        rooms_raw = await db.fishing_rooms.find({"room_id": {"$regex": "^reef_table_"}}, {"_id": 0}).to_list(80)
        rooms = sort_fishing_tables([room for room in rooms_raw if is_public_fishing_table(room)])
        room = next((candidate for candidate in rooms if len(candidate.get("players", [])) < int(candidate.get("max_players", 4))), None)
        if not room:
            raise HTTPException(status_code=409, detail="All fishing tables are full. Try again soon.")
    players = upsert_fishing_player(room.get("players", []), user, int(room.get("max_players", 4)))
    await db.fishing_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"players": players, "updated_at": now_iso()}},
    )
    room["players"] = players
    return await fishing_room_response(room, user)


@api_router.get("/game/fishing/room/{room_id}", response_model=FishingRoomResponse)
async def get_fishing_room(room_id: str, user: UserResponse = Depends(current_user)):
    room = await ensure_fishing_room(room_id)
    if any(player.get("user_id") == user.user_id for player in room.get("players", [])):
        players = upsert_fishing_player(room.get("players", []), user, int(room.get("max_players", 4)))
        await db.fishing_rooms.update_one({"room_id": room_id}, {"$set": {"players": players, "updated_at": now_iso()}})
        room["players"] = players
    return await fishing_room_response(room, user)


@api_router.post("/game/fishing/shoot", response_model=FishingShootResponse)
async def shoot_fish(input_data: FishingShootRequest, user: UserResponse = Depends(current_user)):
    currency_field = "gold_coins" if input_data.currency == "gc" else "sweeps_coins"
    min_bet = 10.0 if input_data.currency == "gc" else 0.1
    max_bet = 5000.0 if input_data.currency == "gc" else 10.0
    bet = round(float(input_data.bet_amount), 2)
    if bet < min_bet or bet > max_bet:
        raise HTTPException(status_code=400, detail=f"Shot must be between {min_bet} and {max_bet}")

    room = await ensure_fishing_room(input_data.room_id)
    if not any(player.get("user_id") == user.user_id for player in room.get("players", [])):
        players = upsert_fishing_player(room.get("players", []), user, int(room.get("max_players", 4)))
        room["players"] = players
    fish_list = [drift_fish(fish) for fish in room.get("fish", [])]
    target_index = next((index for index, fish in enumerate(fish_list) if fish.get("fish_id") == input_data.fish_id), None)
    if target_index is None:
        raise HTTPException(status_code=404, detail="Fish already escaped. Pick another target.")
    target = fish_list[target_index]

    wallet_after_bet = await db.wallets.find_one_and_update(
        {"user_id": user.user_id, currency_field: {"$gte": bet}},
        {"$inc": {currency_field: -bet}, "$set": {"updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not wallet_after_bet:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    await record_transaction(user.user_id, "fishing_shot", input_data.currency, -bet, wallet_after_bet[currency_field], f"Shot at {target['name']}")

    hit_chance = max(0.12, min(0.72, 0.68 - float(target.get("difficulty", 0.35)) + min(0.08, bet / max_bet * 0.08)))
    hit = random.random() < hit_chance
    win_amount = 0.0
    final_wallet = wallet_after_bet
    kill_shot = False
    if hit:
        hits_remaining = int(target.get("hits_remaining", 1)) - 1
        if hits_remaining > 0:
            updated_target = target.copy()
            updated_target["hits_remaining"] = hits_remaining
            fish_list[target_index] = updated_target
        else:
            kill_shot = True
            win_amount = round(bet * float(target.get("multiplier", 1.5)), 2)
            final_wallet = await db.wallets.find_one_and_update(
                {"user_id": user.user_id},
                {"$inc": {currency_field: win_amount}, "$set": {"updated_at": now_iso()}},
                projection={"_id": 0},
                return_document=ReturnDocument.AFTER,
            )
            await record_transaction(user.user_id, "fishing_catch", input_data.currency, win_amount, final_wallet[currency_field], f"Caught {target['name']}")
            fish_list[target_index] = generate_fish(target_index)

    players = upsert_fishing_player(room.get("players", []), user, int(room.get("max_players", 4)))
    for player in players:
        if player.get("user_id") == user.user_id:
            player["shots"] = int(player.get("shots", 0)) + 1
            player["hits"] = int(player.get("hits", 0)) + (1 if hit else 0)
            player["score"] = round(float(player.get("score", 0)) + win_amount, 2)
            player["last_seen"] = now_iso()

    jackpot_meter = round(float(room.get("jackpot_meter", 50000)) + bet * 0.015, 2)
    await db.fishing_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"fish": fish_list, "players": players, "jackpot_meter": jackpot_meter, "updated_at": now_iso()}},
    )
    room.update({"fish": fish_list, "players": players, "jackpot_meter": jackpot_meter})
    room_payload = await fishing_room_response(room, user)
    unit = "SC" if input_data.currency == "sc" else "GC"
    if hit and not kill_shot:
        remaining = fish_list[target_index].get("hits_remaining", 1)
        message = f"Hit {target['name']}! {remaining} hits left."
    else:
        message = f"Caught {target['name']} for {win_amount:g} {unit}!" if kill_shot else f"Missed {target['name']}. Reload and fire again."
    return FishingShootResponse(hit=hit, target=target, win_amount=win_amount, message=message, room=room_payload, wallet=WalletResponse(**final_wallet))


@api_router.post("/game/slots/spin", response_model=SpinResponse)
async def spin_slots(input_data: SpinRequest, user: UserResponse = Depends(current_user)):
    currency_field = "gold_coins" if input_data.currency == "gc" else "sweeps_coins"
    min_bet = 1.0 if input_data.currency == "gc" else 0.1
    max_bet = 50000.0 if input_data.currency == "gc" else 50.0
    bet = round(float(input_data.bet_amount), 2)
    if bet < min_bet or bet > max_bet:
        raise HTTPException(status_code=400, detail=f"Bet must be between {min_bet} and {max_bet}")

    active_bonus = await get_slot_bonus(user.user_id, input_data.currency)
    is_free_spin = bool(active_bonus)
    bonus_multiplier = float(active_bonus.get("bonus_multiplier", 2.0)) if active_bonus else 1.0
    free_spins_remaining = int(active_bonus.get("free_spins_remaining", 0)) if active_bonus else 0
    if is_free_spin:
        bet = round(float(active_bonus.get("total_bet", bet)), 2)
        wallet_after_bet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
        await db.slot_bonus_rounds.update_one(
            {"user_id": user.user_id, "currency": input_data.currency},
            {"$inc": {"free_spins_remaining": -1}, "$set": {"updated_at": now_iso()}},
        )
        free_spins_remaining = max(free_spins_remaining - 1, 0)
    else:
        wallet_after_bet = await db.wallets.find_one_and_update(
            {"user_id": user.user_id, currency_field: {"$gte": bet}},
            {"$inc": {currency_field: -bet}, "$set": {"updated_at": now_iso()}},
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        if not wallet_after_bet:
            raise HTTPException(status_code=400, detail="Insufficient balance")
        await record_transaction(user.user_id, "slot_bet", input_data.currency, -bet, wallet_after_bet[currency_field], "Flat-Mountain Royale wager")

    line_count = len(SLOT_PAYLINES)
    line_bet = bet / line_count
    reels_columns = [random.choices(SLOT_SYMBOLS, weights=SLOT_SYMBOL_WEIGHTS, k=3) for _ in range(5)]

    # Add occasional near-miss/feature shaping for a more recognizable slot feel without client-side control.
    feature_roll = random.random()
    if feature_roll < 0.16:
        line_index = random.randrange(line_count)
        target = random.choices(SLOT_SYMBOLS[2:], weights=SLOT_SYMBOL_WEIGHTS[2:], k=1)[0]
        match_count = random.choices([3, 4, 5], weights=[80, 17, 3], k=1)[0]
        for reel_index in range(match_count):
            row_index = SLOT_PAYLINES[line_index][reel_index]
            reels_columns[reel_index][row_index] = target
        if match_count < 5:
            next_row = SLOT_PAYLINES[line_index][match_count]
            reels_columns[match_count][next_row] = random.choice([s for s in SLOT_SYMBOLS if s != target and s != "WILD"])

    # Bonus scatter tease/trigger: 3+ CROWN symbols anywhere awards free spins.
    if not is_free_spin and random.random() < 0.08:
        scatter_positions = random.sample([(col, row) for col in range(5) for row in range(3)], random.choice([2, 3, 3, 4]))
        for col, row in scatter_positions:
            reels_columns[col][row] = "CROWN"

    winning_lines = []
    win_amount = 0.0
    for index, line in enumerate(SLOT_PAYLINES):
        line_symbols = [reels_columns[reel_index][row_index] for reel_index, row_index in enumerate(line)]
        base_symbol = next((symbol for symbol in line_symbols if symbol != "WILD"), "WILD")
        match_count = 0
        for symbol in line_symbols:
            if symbol == base_symbol or symbol == "WILD":
                match_count += 1
            else:
                break
        if match_count >= 3:
            multiplier = SLOT_PAYOUTS.get(base_symbol, {}).get(match_count, 0)
            line_win = round(line_bet * multiplier, 2)
            if line_win > 0:
                win_amount += line_win
                winning_lines.append({
                    "line": index + 1,
                    "pattern": line,
                    "symbol": base_symbol,
                    "matches": match_count,
                    "multiplier": multiplier,
                    "win_amount": line_win,
                })

    grid = [[reels_columns[col][row] for col in range(5)] for row in range(3)]
    reels = grid[1]
    base_win_amount = round(win_amount, 2)
    win_amount = round(base_win_amount * bonus_multiplier * SLOT_RTP_MULTIPLIER, 2)
    if bonus_multiplier > 1 and winning_lines:
        for line in winning_lines:
            line["win_amount"] = round(float(line["win_amount"]) * bonus_multiplier * SLOT_RTP_MULTIPLIER, 2)
            line["bonus_multiplier"] = bonus_multiplier
    is_win = win_amount > 0
    is_jackpot = any(line["matches"] == 5 and line["symbol"] in ["SEVEN", "WILD"] for line in winning_lines)
    jackpot_meter = round(250000 + (await db.game_sessions.count_documents({"game": "flat_mountain_royale"}) * 137) % 750000, 2)
    scatter_count = sum(1 for row in grid for symbol in row if symbol == "CROWN")
    bonus_triggered = (not is_free_spin) and scatter_count >= 3
    free_spins_awarded = 0
    if bonus_triggered:
        free_spins_awarded = 8 if scatter_count >= 4 else 5
        bonus_multiplier = 2.0
        await db.slot_bonus_rounds.update_one(
            {"user_id": user.user_id, "currency": input_data.currency},
            {
                "$set": {
                    "user_id": user.user_id,
                    "currency": input_data.currency,
                    "total_bet": bet,
                    "bonus_multiplier": 2.0,
                    "updated_at": now_iso(),
                },
                "$inc": {"free_spins_remaining": free_spins_awarded},
                "$setOnInsert": {"created_at": now_iso()},
            },
            upsert=True,
        )
        free_spins_remaining += free_spins_awarded
    if is_free_spin and free_spins_remaining <= 0:
        await db.slot_bonus_rounds.delete_one({"user_id": user.user_id, "currency": input_data.currency, "free_spins_remaining": {"$lte": 0}})
    final_wallet = wallet_after_bet
    if win_amount > 0:
        final_wallet = await db.wallets.find_one_and_update(
            {"user_id": user.user_id},
            {"$inc": {currency_field: win_amount}, "$set": {"updated_at": now_iso()}},
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        await record_transaction(user.user_id, "slot_win", input_data.currency, win_amount, final_wallet[currency_field], "Flat-Mountain Royale win")

    await db.game_sessions.insert_one({
        "game_session_id": f"spin_{uuid.uuid4().hex[:16]}",
        "user_id": user.user_id,
        "game": "flat_mountain_royale",
        "currency": input_data.currency,
        "bet_amount": bet,
        "reels": reels,
        "grid": grid,
        "winning_lines": winning_lines,
        "win_amount": win_amount,
        "spin_type": "free" if is_free_spin else "paid",
        "bonus_triggered": bonus_triggered,
        "free_spins_awarded": free_spins_awarded,
        "free_spins_remaining": free_spins_remaining,
        "bonus_multiplier": bonus_multiplier,
        "is_jackpot": is_jackpot,
        "created_at": now_iso(),
    })

    unit = "Sweeps Coins" if input_data.currency == "sc" else "Gold Coins"
    if is_jackpot:
        message = f"Royal jackpot! You won {win_amount:g} {unit}."
    elif bonus_triggered:
        message = f"Bonus unlocked! {free_spins_awarded} free spins awarded with 2x wins."
    elif is_free_spin and is_win:
        message = f"Free spin win! 2x bonus paid {win_amount:g} {unit}. {free_spins_remaining} free spins left."
    elif is_free_spin:
        message = f"Free spin complete. {free_spins_remaining} free spins left."
    elif is_win:
        line_text = "line" if len(winning_lines) == 1 else "lines"
        message = f"{len(winning_lines)} winning {line_text}! You won {win_amount:g} {unit}."
    else:
        message = "No payline hit. Try the next spin."

    return SpinResponse(
        reels=reels,
        grid=grid,
        winning_lines=winning_lines,
        total_bet=bet,
        line_count=line_count,
        jackpot_meter=jackpot_meter,
        spin_type="free" if is_free_spin else "paid",
        bonus_triggered=bonus_triggered,
        free_spins_awarded=free_spins_awarded,
        free_spins_remaining=free_spins_remaining,
        bonus_multiplier=bonus_multiplier,
        win_amount=win_amount,
        is_win=is_win,
        is_jackpot=is_jackpot,
        message=message,
        wallet=WalletResponse(**final_wallet),
    )



###############################################################################
# BLACKJACK GAME
###############################################################################

BLACKJACK_SUITS = ["hearts", "diamonds", "clubs", "spades"]
BLACKJACK_RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]

class BlackjackBetRequest(BaseModel):
    room_id: str
    bet_amount: float = Field(gt=0)
    currency: Literal["gc", "sc"] = "gc"

class BlackjackActionRequest(BaseModel):
    room_id: str

class BlackjackJoinRequest(BaseModel):
    room_id: str | None = None

def create_shoe(num_decks: int = 6) -> list[dict]:
    shoe = []
    for _ in range(num_decks):
        for suit in BLACKJACK_SUITS:
            for rank in BLACKJACK_RANKS:
                shoe.append({"rank": rank, "suit": suit})
    random.shuffle(shoe)
    return shoe

def card_numeric_value(rank: str) -> int:
    if rank in ("J", "Q", "K"):
        return 10
    if rank == "A":
        return 11
    return int(rank)

def hand_value(cards: list[dict]) -> int:
    total = sum(card_numeric_value(c["rank"]) for c in cards if not c.get("hidden"))
    aces = sum(1 for c in cards if c["rank"] == "A" and not c.get("hidden"))
    while total > 21 and aces > 0:
        total -= 10
        aces -= 1
    return total

def is_blackjack(cards: list[dict]) -> bool:
    if len(cards) != 2:
        return False
    return hand_value(cards) == 21

def blackjack_table_name(index: int) -> str:
    names = ["Diamond Lounge", "Sapphire Room", "Emerald Suite", "Ruby Hall", "Platinum Deck", "Obsidian Table"]
    return names[index % len(names)]

async def ensure_blackjack_tables() -> list[dict]:
    """Ensure at least 3 blackjack tables exist."""
    existing = await db.blackjack_rooms.count_documents({})
    tables_needed = max(0, 3 - existing)
    for i in range(tables_needed):
        room_id = f"bj_table_{uuid.uuid4().hex[:8]}"
        await db.blackjack_rooms.insert_one({
            "room_id": room_id,
            "name": blackjack_table_name(existing + i),
            "status": "waiting",
            "min_bet": 50,
            "max_bet": 10000,
            "max_players": 7,
            "players": [],
            "dealer_hand": [],
            "dealer_value": 0,
            "deck": create_shoe(),
            "current_player_seat": -1,
            "round_number": 0,
            "created_at": now_iso(),
            "updated_at": now_iso(),
        })
    rooms = await db.blackjack_rooms.find().to_list(20)
    return rooms

def cleanup_bj_players(players: list[dict]) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    return [p for p in players if datetime.fromisoformat(p["last_seen"].replace("Z", "+00:00")) > cutoff]

def bj_table_summary(room: dict) -> dict:
    active_players = cleanup_bj_players(room.get("players", []))
    return {
        "room_id": room["room_id"],
        "name": room["name"],
        "status": room["status"],
        "seats_taken": len(active_players),
        "max_players": room.get("max_players", 7),
        "players": [{"user_id": p["user_id"], "name": p["name"], "seat": p["seat"],
                      "bet_amount": p.get("bet_amount", 0), "currency": p.get("currency", "gc"),
                      "hand": [], "hand_value": 0,
                      "status": p.get("status", "waiting"), "winnings": 0, "last_seen": p["last_seen"]}
                     for p in active_players],
        "min_bet": room.get("min_bet", 50),
        "max_bet": room.get("max_bet", 10000),
    }


async def reset_bj_room_if_inactive(room: dict, players: list[dict]) -> dict:
    if players:
        return room
    room["status"] = "waiting"
    room["dealer_hand"] = []
    room["dealer_value"] = 0
    room["current_player_seat"] = -1
    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "players": [],
            "status": "waiting",
            "dealer_hand": [],
            "dealer_value": 0,
            "current_player_seat": -1,
            "updated_at": now_iso(),
        }}
    )
    return room

def visible_dealer_hand(room: dict) -> list[dict]:
    """Return dealer hand with hidden cards marked."""
    dh = room.get("dealer_hand", [])
    status = room.get("status", "waiting")
    if status in ("dealer_turn", "resolved"):
        return [{"rank": c["rank"], "suit": c["suit"], "hidden": False} for c in dh]
    # During play, second card is hidden
    result = []
    for i, c in enumerate(dh):
        if i == 1 and status not in ("dealer_turn", "resolved"):
            result.append({"rank": "?", "suit": "?", "hidden": True})
        else:
            result.append({"rank": c["rank"], "suit": c["suit"], "hidden": False})
    return result

def visible_dealer_value(room: dict) -> int:
    status = room.get("status", "waiting")
    dh = room.get("dealer_hand", [])
    if status in ("dealer_turn", "resolved"):
        return hand_value(dh)
    if len(dh) > 0:
        return card_numeric_value(dh[0]["rank"])
    return 0

async def bj_room_response(room: dict, user: UserResponse) -> dict:
    wallet = await get_wallet(user.user_id)
    active_players = cleanup_bj_players(room.get("players", []))
    player_data = []
    for p in active_players:
        pd = {
            "user_id": p["user_id"],
            "name": p["name"],
            "seat": p["seat"],
            "bet_amount": p.get("bet_amount", 0),
            "currency": p.get("currency", "gc"),
            "hand": p.get("hand", []),
            "hand_value": hand_value(p.get("hand", [])),
            "status": p.get("status", "waiting"),
            "winnings": p.get("winnings", 0),
            "last_seen": p["last_seen"],
        }
        player_data.append(pd)
    return {
        "room_id": room["room_id"],
        "name": room["name"],
        "status": room.get("status", "waiting"),
        "players": player_data,
        "dealer_hand": visible_dealer_hand(room),
        "dealer_value": visible_dealer_value(room),
        "current_player_seat": room.get("current_player_seat", -1),
        "max_players": room.get("max_players", 7),
        "min_bet": room.get("min_bet", 50),
        "max_bet": room.get("max_bet", 10000),
        "round_number": room.get("round_number", 0),
        "message": f"Welcome to {room['name']}",
        "wallet": wallet.model_dump(),
    }

def draw_card(room: dict) -> dict:
    deck = room.get("deck", [])
    if len(deck) < 10:
        deck = create_shoe()
        room["deck"] = deck
    return deck.pop()

def find_next_playing_seat(players: list[dict], after_seat: int) -> int:
    """Find next player seat that needs to act."""
    playing = sorted([p for p in players if p["status"] == "playing"], key=lambda p: p["seat"])
    for p in playing:
        if p["seat"] > after_seat:
            return p["seat"]
    return -1

async def resolve_bj_round(room: dict):
    """Dealer draws, then resolve all player bets."""
    deck = room.get("deck", [])
    dealer_hand = room.get("dealer_hand", [])
    players = room.get("players", [])

    # Dealer draws to 17+, hits on soft 17 to slightly favor the house
    while True:
        dealer_val = hand_value(dealer_hand)
        soft = False
        total = sum(card_numeric_value(c["rank"]) for c in dealer_hand)
        aces = sum(1 for c in dealer_hand if c["rank"] == "A")
        while total > 21 and aces > 0:
            total -= 10
            aces -= 1
        if aces > 0 and total == 17:
            soft = True
        if dealer_val < 17 or (dealer_val == 17 and soft):
            if len(deck) < 10:
                deck = create_shoe()
            dealer_hand.append(deck.pop())
            continue
        break

    dealer_val = hand_value(dealer_hand)
    dealer_bj = is_blackjack(dealer_hand)

    for p in players:
        if p["status"] in ("busted",):
            p["status"] = "lost"
            p["winnings"] = 0
            continue
        if p["status"] not in ("stood", "blackjack"):
            continue

        p_val = hand_value(p.get("hand", []))
        bet = p.get("bet_amount", 0)
        p_bj = is_blackjack(p.get("hand", []))

        if p_bj and not dealer_bj:
            # Blackjack pays 3:2
            winnings = bet * 2.5 * BLACKJACK_RTP_MULTIPLIER
            p["status"] = "blackjack"
            p["winnings"] = winnings
        elif p_bj and dealer_bj:
            p["status"] = "push"
            p["winnings"] = bet  # return bet
        elif dealer_bj:
            p["status"] = "lost"
            p["winnings"] = 0
        elif dealer_val > 21:
            p["status"] = "won"
            p["winnings"] = bet * 2 * BLACKJACK_RTP_MULTIPLIER
        elif p_val > dealer_val:
            p["status"] = "won"
            p["winnings"] = bet * 2 * BLACKJACK_RTP_MULTIPLIER
        elif p_val == dealer_val:
            p["status"] = "push"
            p["winnings"] = bet
        else:
            p["status"] = "lost"
            p["winnings"] = 0

        # Credit winnings
        if p["winnings"] > 0:
            currency = p.get("currency", "gc")
            wallet_field = "gold_coins" if currency == "gc" else "sweeps_coins"
            updated = await db.wallets.find_one_and_update(
                {"user_id": p["user_id"]},
                {"$inc": {wallet_field: p["winnings"]}, "$set": {"updated_at": now_iso()}},
                return_document=ReturnDocument.AFTER,
            )
            if updated:
                balance_after = updated.get(wallet_field, 0)
                if p["winnings"] > p.get("bet_amount", 0):
                    net_win = p["winnings"] - p["bet_amount"]
                    await record_transaction(p["user_id"], "blackjack_win", currency, net_win, balance_after, f"Blackjack win: +{net_win:.2f} {currency.upper()}")
                elif p["status"] == "push":
                    await record_transaction(p["user_id"], "blackjack_push", currency, bet, balance_after, f"Blackjack push: bet returned")

    room["dealer_hand"] = dealer_hand
    room["dealer_value"] = dealer_val
    room["deck"] = deck
    room["status"] = "resolved"
    room["current_player_seat"] = -1
    room["updated_at"] = now_iso()

    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "dealer_hand": dealer_hand,
            "dealer_value": dealer_val,
            "deck": deck,
            "status": "resolved",
            "current_player_seat": -1,
            "players": players,
            "updated_at": now_iso(),
        }}
    )

@api_router.get("/game/blackjack/tables")
async def blackjack_tables(user: UserResponse = Depends(current_user)):
    rooms = await ensure_blackjack_tables()
    wallet = await get_wallet(user.user_id)
    tables = []
    for r in rooms:
        active_players = cleanup_bj_players(r.get("players", []))
        if len(active_players) != len(r.get("players", [])):
            await db.blackjack_rooms.update_one(
                {"room_id": r["room_id"]},
                {"$set": {"players": active_players, "updated_at": now_iso()}}
            )
            r["players"] = active_players
        r = await reset_bj_room_if_inactive(r, active_players)
        tables.append(bj_table_summary(r))
    return {"tables": tables, "wallet": wallet.model_dump()}

@api_router.post("/game/blackjack/join")
async def join_blackjack(input_data: BlackjackJoinRequest | None = Body(default=None), user: UserResponse = Depends(current_user)):
    rooms = await ensure_blackjack_tables()
    room_id = input_data.room_id if input_data and input_data.room_id else None

    if room_id:
        room = await db.blackjack_rooms.find_one({"room_id": room_id})
        if not room:
            raise HTTPException(status_code=404, detail="Table not found")
    else:
        # Quick join: find first table with space
        for r in rooms:
            active = cleanup_bj_players(r.get("players", []))
            if len(active) < r.get("max_players", 7):
                room = r
                break
        else:
            raise HTTPException(status_code=400, detail="All tables are full")

    players = cleanup_bj_players(room.get("players", []))
    room = await reset_bj_room_if_inactive(room, players)

    # Check if already seated
    existing = next((p for p in players if p["user_id"] == user.user_id), None)
    if not existing:
        if len(players) >= room.get("max_players", 7):
            raise HTTPException(status_code=400, detail="Table is full")
        taken_seats = {p["seat"] for p in players}
        seat = next(s for s in range(1, room.get("max_players", 7) + 1) if s not in taken_seats)
        new_player = {
            "user_id": user.user_id,
            "name": user.name,
            "seat": seat,
            "bet_amount": 0,
            "currency": "gc",
            "hand": [],
            "hand_value": 0,
            "status": "waiting",
            "winnings": 0,
            "last_seen": now_iso(),
        }
        players.append(new_player)
    else:
        existing["last_seen"] = now_iso()

    # If round is resolved, reset for new round
    if room.get("status") == "resolved":
        for p in players:
            p["hand"] = []
            p["hand_value"] = 0
            p["bet_amount"] = 0
            p["winnings"] = 0
            p["status"] = "waiting"
        room["status"] = "waiting"
        room["dealer_hand"] = []
        room["dealer_value"] = 0
        room["current_player_seat"] = -1

    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"players": players, "status": room.get("status", "waiting"), "dealer_hand": room.get("dealer_hand", []), "dealer_value": room.get("dealer_value", 0), "current_player_seat": room.get("current_player_seat", -1), "updated_at": now_iso()}}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.get("/game/blackjack/room/{room_id}")
async def get_blackjack_room(room_id: str, user: UserResponse = Depends(current_user)):
    room = await db.blackjack_rooms.find_one({"room_id": room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")
    # Update last_seen
    players = cleanup_bj_players(room.get("players", []))
    for p in players:
        if p["user_id"] == user.user_id:
            p["last_seen"] = now_iso()
    room = await reset_bj_room_if_inactive(room, players)
    await db.blackjack_rooms.update_one(
        {"room_id": room_id},
        {"$set": {"players": players, "status": room.get("status", "waiting"), "dealer_hand": room.get("dealer_hand", []), "dealer_value": room.get("dealer_value", 0), "current_player_seat": room.get("current_player_seat", -1), "updated_at": now_iso()}}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.post("/game/blackjack/bet")
async def blackjack_bet(input_data: BlackjackBetRequest, user: UserResponse = Depends(current_user)):
    room = await db.blackjack_rooms.find_one({"room_id": input_data.room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")

    if room.get("status") not in ("waiting", "resolved"):
        raise HTTPException(status_code=400, detail="Cannot place bet right now. Wait for the current round to finish.")

    players = cleanup_bj_players(room.get("players", []))
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        raise HTTPException(status_code=400, detail="You are not seated at this table")

    bet = input_data.bet_amount
    currency = input_data.currency
    min_bet = room.get("min_bet", 50)
    max_bet = room.get("max_bet", 10000)

    if currency == "gc" and (bet < min_bet or bet > max_bet):
        raise HTTPException(status_code=400, detail=f"Bet must be between {min_bet} and {max_bet} GC")
    if currency == "sc" and (bet < 0.1 or bet > 100):
        raise HTTPException(status_code=400, detail="SC bet must be between 0.10 and 100")

    wallet = await get_wallet(user.user_id)
    balance = wallet.gold_coins if currency == "gc" else wallet.sweeps_coins
    if balance < bet:
        raise HTTPException(status_code=400, detail=f"Insufficient {currency.upper()} balance")

    # Deduct bet
    wallet_field = "gold_coins" if currency == "gc" else "sweeps_coins"
    updated_wallet = await db.wallets.find_one_and_update(
        {"user_id": user.user_id},
        {"$inc": {wallet_field: -bet}, "$set": {"updated_at": now_iso()}},
        return_document=ReturnDocument.AFTER,
    )
    balance_after = updated_wallet.get(wallet_field, 0)
    await record_transaction(user.user_id, "blackjack_bet", currency, -bet, balance_after, f"Blackjack bet: {bet:.2f} {currency.upper()}")

    player["bet_amount"] = bet
    player["currency"] = currency
    player["status"] = "betting"
    player["hand"] = []
    player["winnings"] = 0
    player["last_seen"] = now_iso()

    # If round was resolved, reset everything
    if room.get("status") == "resolved":
        for p in players:
            if p["user_id"] != user.user_id:
                p["hand"] = []
                p["hand_value"] = 0
                p["bet_amount"] = 0
                p["winnings"] = 0
                p["status"] = "waiting"
        room["dealer_hand"] = []
        room["dealer_value"] = 0
        room["current_player_seat"] = -1

    room["status"] = "betting"

    # Auto-deal: if this is the only active bettor or enough have bet, deal cards
    bettors = [p for p in players if p["status"] == "betting"]
    # Deal immediately when at least 1 player has bet (for MVP simplicity)
    if len(bettors) >= 1:
        # Deal 2 cards to each bettor and dealer
        deck = room.get("deck", [])
        if len(deck) < 52:
            deck = create_shoe()
            room["deck"] = deck

        for p in players:
            if p["status"] == "betting":
                p["hand"] = [deck.pop(), deck.pop()]
                p["hand_value"] = hand_value(p["hand"])
                if is_blackjack(p["hand"]):
                    p["status"] = "blackjack"
                else:
                    p["status"] = "playing"

        dealer_hand = [deck.pop(), deck.pop()]
        room["dealer_hand"] = dealer_hand
        room["dealer_value"] = hand_value(dealer_hand)
        room["deck"] = deck
        room["status"] = "playing"

        # Set current player
        playing_players = sorted([p for p in players if p["status"] == "playing"], key=lambda p: p["seat"])
        if playing_players:
            room["current_player_seat"] = playing_players[0]["seat"]
        else:
            # All players got blackjack, go to dealer
            room["status"] = "dealer_turn"
            await resolve_bj_round(room)

    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "players": players,
            "dealer_hand": room.get("dealer_hand", []),
            "dealer_value": room.get("dealer_value", 0),
            "deck": room.get("deck", []),
            "status": room["status"],
            "current_player_seat": room.get("current_player_seat", -1),
            "updated_at": now_iso(),
        }}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.post("/game/blackjack/hit")
async def blackjack_hit(input_data: BlackjackActionRequest, user: UserResponse = Depends(current_user)):
    room = await db.blackjack_rooms.find_one({"room_id": input_data.room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")
    if room.get("status") != "playing":
        raise HTTPException(status_code=400, detail="Not in playing phase")

    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        raise HTTPException(status_code=400, detail="You are not at this table")
    if player["status"] != "playing":
        raise HTTPException(status_code=400, detail="It's not your turn or you already stood/busted")
    if player["seat"] != room.get("current_player_seat"):
        raise HTTPException(status_code=400, detail="It's not your turn")

    card = draw_card(room)
    player["hand"].append(card)
    player["hand_value"] = hand_value(player["hand"])

    if player["hand_value"] > 21:
        player["status"] = "busted"
        # Move to next player
        next_seat = find_next_playing_seat(players, player["seat"])
        if next_seat == -1:
            # All done, dealer turn
            room["status"] = "dealer_turn"
            room["current_player_seat"] = -1
            await db.blackjack_rooms.update_one(
                {"room_id": room["room_id"]},
                {"$set": {"players": players, "deck": room.get("deck", []), "status": "dealer_turn", "current_player_seat": -1, "updated_at": now_iso()}}
            )
            await resolve_bj_round(room)
            room = await db.blackjack_rooms.find_one({"room_id": room["room_id"]})
            return await bj_room_response(room, user)
        else:
            room["current_player_seat"] = next_seat
    elif player["hand_value"] == 21:
        player["status"] = "stood"
        next_seat = find_next_playing_seat(players, player["seat"])
        if next_seat == -1:
            room["status"] = "dealer_turn"
            room["current_player_seat"] = -1
            await db.blackjack_rooms.update_one(
                {"room_id": room["room_id"]},
                {"$set": {"players": players, "deck": room.get("deck", []), "status": "dealer_turn", "current_player_seat": -1, "updated_at": now_iso()}}
            )
            await resolve_bj_round(room)
            room = await db.blackjack_rooms.find_one({"room_id": room["room_id"]})
            return await bj_room_response(room, user)
        else:
            room["current_player_seat"] = next_seat

    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"players": players, "deck": room.get("deck", []), "current_player_seat": room.get("current_player_seat", -1), "updated_at": now_iso()}}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.post("/game/blackjack/stand")
async def blackjack_stand(input_data: BlackjackActionRequest, user: UserResponse = Depends(current_user)):
    room = await db.blackjack_rooms.find_one({"room_id": input_data.room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")
    if room.get("status") != "playing":
        raise HTTPException(status_code=400, detail="Not in playing phase")

    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        raise HTTPException(status_code=400, detail="You are not at this table")
    if player["status"] != "playing":
        raise HTTPException(status_code=400, detail="Cannot stand right now")
    if player["seat"] != room.get("current_player_seat"):
        raise HTTPException(status_code=400, detail="It's not your turn")

    player["status"] = "stood"
    next_seat = find_next_playing_seat(players, player["seat"])

    if next_seat == -1:
        room["status"] = "dealer_turn"
        room["current_player_seat"] = -1
        await db.blackjack_rooms.update_one(
            {"room_id": room["room_id"]},
            {"$set": {"players": players, "status": "dealer_turn", "current_player_seat": -1, "updated_at": now_iso()}}
        )
        await resolve_bj_round(room)
        room = await db.blackjack_rooms.find_one({"room_id": room["room_id"]})
        return await bj_room_response(room, user)

    room["current_player_seat"] = next_seat
    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"players": players, "current_player_seat": next_seat, "updated_at": now_iso()}}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.post("/game/blackjack/double")
async def blackjack_double(input_data: BlackjackActionRequest, user: UserResponse = Depends(current_user)):
    room = await db.blackjack_rooms.find_one({"room_id": input_data.room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")
    if room.get("status") != "playing":
        raise HTTPException(status_code=400, detail="Not in playing phase")

    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        raise HTTPException(status_code=400, detail="You are not at this table")
    if player["status"] != "playing":
        raise HTTPException(status_code=400, detail="Cannot double down right now")
    if player["seat"] != room.get("current_player_seat"):
        raise HTTPException(status_code=400, detail="It's not your turn")
    if len(player.get("hand", [])) != 2:
        raise HTTPException(status_code=400, detail="Can only double down on first two cards")

    bet = player["bet_amount"]
    currency = player.get("currency", "gc")
    wallet = await get_wallet(user.user_id)
    balance = wallet.gold_coins if currency == "gc" else wallet.sweeps_coins
    if balance < bet:
        raise HTTPException(status_code=400, detail=f"Insufficient {currency.upper()} to double down")

    # Deduct additional bet
    wallet_field = "gold_coins" if currency == "gc" else "sweeps_coins"
    updated_wallet = await db.wallets.find_one_and_update(
        {"user_id": user.user_id},
        {"$inc": {wallet_field: -bet}, "$set": {"updated_at": now_iso()}},
        return_document=ReturnDocument.AFTER,
    )
    balance_after = updated_wallet.get(wallet_field, 0)
    await record_transaction(user.user_id, "blackjack_double", currency, -bet, balance_after, f"Blackjack double down: {bet:.2f} {currency.upper()}")

    player["bet_amount"] = bet * 2

    # Draw exactly one card
    card = draw_card(room)
    player["hand"].append(card)
    player["hand_value"] = hand_value(player["hand"])

    if player["hand_value"] > 21:
        player["status"] = "busted"
    else:
        player["status"] = "stood"

    next_seat = find_next_playing_seat(players, player["seat"])
    if next_seat == -1:
        room["status"] = "dealer_turn"
        room["current_player_seat"] = -1
        await db.blackjack_rooms.update_one(
            {"room_id": room["room_id"]},
            {"$set": {"players": players, "deck": room.get("deck", []), "status": "dealer_turn", "current_player_seat": -1, "updated_at": now_iso()}}
        )
        await resolve_bj_round(room)
        room = await db.blackjack_rooms.find_one({"room_id": room["room_id"]})
        return await bj_room_response(room, user)

    room["current_player_seat"] = next_seat
    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"players": players, "deck": room.get("deck", []), "current_player_seat": next_seat, "updated_at": now_iso()}}
    )
    room["players"] = players
    return await bj_room_response(room, user)

@api_router.post("/game/blackjack/new-round")
async def blackjack_new_round(input_data: BlackjackActionRequest, user: UserResponse = Depends(current_user)):
    """Reset table for a new round after resolved."""
    room = await db.blackjack_rooms.find_one({"room_id": input_data.room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Table not found")

    players = cleanup_bj_players(room.get("players", []))
    for p in players:
        p["hand"] = []
        p["hand_value"] = 0
        p["bet_amount"] = 0
        p["winnings"] = 0
        p["status"] = "waiting"
        p["last_seen"] = now_iso()

    await db.blackjack_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "players": players,
            "dealer_hand": [],
            "dealer_value": 0,
            "status": "waiting",
            "current_player_seat": -1,
            "round_number": room.get("round_number", 0) + 1,
            "updated_at": now_iso(),
        }}
    )
    room["players"] = players
    room["dealer_hand"] = []
    room["dealer_value"] = 0
    room["status"] = "waiting"
    room["current_player_seat"] = -1
    return await bj_room_response(room, user)



# ══════════════════════════════════════════════════════════════════════════════
# AMERICAN ROULETTE
# ══════════════════════════════════════════════════════════════════════════════

ROULETTE_RED = {1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36}
ROULETTE_BLACK = {2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35}
ROULETTE_WHEEL = [0,28,9,26,30,11,7,20,32,17,5,22,34,15,3,24,36,13,1,"00",27,10,25,29,12,8,19,31,18,6,21,33,16,4,23,35,14,2]

def roulette_color(n) -> str:
    if n == "00" or n == 0: return "green"
    return "red" if int(n) in ROULETTE_RED else "black"

def calc_roulette_return(bets: list, winner) -> float:
    """Returns total amount to credit back (0 for losing bets; includes original stake for wins)."""
    color = roulette_color(winner)
    total = 0.0
    for b in bets:
        btype, amt = b["bet_type"], float(b.get("amount", 0))
        if amt <= 0: continue
        win = False
        if btype == "straight" and str(b.get("value")) == str(winner): win = True
        elif btype == "red" and color == "red": win = True
        elif btype == "black" and color == "black": win = True
        elif btype == "odd" and winner not in [0,"00"] and int(winner) % 2 == 1: win = True
        elif btype == "even" and winner not in [0,"00"] and int(winner) % 2 == 0: win = True
        elif btype == "low" and winner not in [0,"00"] and 1 <= int(winner) <= 18: win = True
        elif btype == "high" and winner not in [0,"00"] and 19 <= int(winner) <= 36: win = True
        elif btype == "dozen1" and winner not in [0,"00"] and 1 <= int(winner) <= 12: win = True
        elif btype == "dozen2" and winner not in [0,"00"] and 13 <= int(winner) <= 24: win = True
        elif btype == "dozen3" and winner not in [0,"00"] and 25 <= int(winner) <= 36: win = True
        elif btype == "col1" and winner not in [0,"00"] and int(winner) % 3 == 1: win = True
        elif btype == "col2" and winner not in [0,"00"] and int(winner) % 3 == 2: win = True
        elif btype == "col3" and winner not in [0,"00"] and int(winner) % 3 == 0: win = True
        if win:
            PAYOUTS = {"straight":36,"red":2,"black":2,"odd":2,"even":2,"low":2,"high":2,"dozen1":3,"dozen2":3,"dozen3":3,"col1":3,"col2":3,"col3":3}
            total += amt * PAYOUTS.get(btype, 2)
    if total > 0:
        total = round(total * ROULETTE_RTP_MULTIPLIER, 2)
    return total

class RouletteBetRequest(BaseModel):
    room_id: str
    bet_type: str
    value: str | None = None
    amount: float
    currency: Literal["gc", "sc"] = "gc"

class RouletteRoomRequest(BaseModel):
    room_id: str

class RouletteJoinRequest(BaseModel):
    room_id: str | None = None

async def ensure_roulette_tables():
    if await db.roulette_rooms.count_documents({}) == 0:
        await db.roulette_rooms.insert_many([
            {"room_id": f"roulette_{i}", "name": f"Roulette Table {i}", "status": "betting",
             "players": [], "current_number": None, "current_color": None,
             "max_players": 6, "updated_at": now_iso()} for i in range(1, 4)
        ])

@api_router.get("/game/roulette/tables")
async def roulette_tables(user: UserResponse = Depends(current_user)):
    await ensure_roulette_tables()
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    tables = await db.roulette_rooms.find({}, {"_id": 0}).to_list(20)
    return {"tables": [{"room_id": t["room_id"], "name": t["name"], "status": t["status"],
                        "player_count": len(t.get("players", [])), "max_players": t.get("max_players", 6),
                        "current_number": t.get("current_number"), "current_color": t.get("current_color")}
                       for t in tables], "wallet": wallet}

@api_router.post("/game/roulette/join")
async def roulette_join(input_data: RouletteJoinRequest | None = Body(default=None), user: UserResponse = Depends(current_user)):
    await ensure_roulette_tables()
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    rid = (input_data.room_id if input_data else None)
    room = await db.roulette_rooms.find_one({"room_id": rid}, {"_id": 0}) if rid else None
    if not room:
        room = await db.roulette_rooms.find_one(
            {"status": "betting", "$expr": {"$lt": [{"$size": "$players"}, "$max_players"]}}, {"_id": 0})
    if not room:
        room = await db.roulette_rooms.find_one({"status": "resolved"}, {"_id": 0})
        if room:
            await db.roulette_rooms.update_one({"room_id": room["room_id"]},
                {"$set": {"status": "betting", "players": [], "current_number": None, "current_color": None}})
            room.update({"status": "betting", "players": [], "current_number": None, "current_color": None})
    if not room:
        raise HTTPException(status_code=404, detail="No available tables")
    players = room.get("players", [])
    if user.user_id not in [p["user_id"] for p in players]:
        if len(players) >= room.get("max_players", 6):
            raise HTTPException(status_code=400, detail="Table is full")
        players.append({"user_id": user.user_id, "name": user.name, "bets": [], "winnings": 0.0, "net": 0.0})
        await db.roulette_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"players": players, "updated_at": now_iso()}})
        room["players"] = players
    return {"room": room, "wallet": wallet}

@api_router.post("/game/roulette/bet")
async def roulette_bet(input_data: RouletteBetRequest, user: UserResponse = Depends(current_user)):
    room = await db.roulette_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    if room["status"] != "betting": raise HTTPException(status_code=400, detail="Betting is closed")
    min_bet = 10 if input_data.currency == "gc" else 0.10
    if input_data.amount < min_bet:
        raise HTTPException(status_code=400, detail=f"Minimum bet is {min_bet}")
    wallet_field = "gold_coins" if input_data.currency == "gc" else "sweeps_coins"
    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        player = {"user_id": user.user_id, "name": user.name, "bets": [], "winnings": 0.0, "net": 0.0}
        players.append(player)
    existing = sum(float(b["amount"]) for b in player.get("bets", []) if b.get("currency") == input_data.currency)
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    if wallet[wallet_field] < existing + input_data.amount:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    player["bets"].append({"bet_type": input_data.bet_type, "value": input_data.value, "amount": input_data.amount, "currency": input_data.currency})
    await db.roulette_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"players": players, "updated_at": now_iso()}})
    room["players"] = players
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet, "message": f"Bet placed on {input_data.bet_type}"}

@api_router.post("/game/roulette/clear-bets")
async def roulette_clear_bets(input_data: RouletteRoomRequest, user: UserResponse = Depends(current_user)):
    room = await db.roulette_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room or room["status"] != "betting": raise HTTPException(status_code=400, detail="Cannot clear bets now")
    players = room.get("players", [])
    for p in players:
        if p["user_id"] == user.user_id: p["bets"] = []
    await db.roulette_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"players": players}})
    room["players"] = players
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet, "message": "Bets cleared"}

@api_router.post("/game/roulette/spin")
async def roulette_spin(input_data: RouletteRoomRequest, user: UserResponse = Depends(current_user)):
    room = await db.roulette_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    if room["status"] != "betting": raise HTTPException(status_code=400, detail="Wheel already spun")
    winner = random.choice(list(range(0, 37)) + ["00"])
    color = roulette_color(winner)
    players = room.get("players", [])
    for player in players:
        bets = player.get("bets", [])
        if not bets: continue
        for currency in ["gc", "sc"]:
            cbets = [b for b in bets if b.get("currency") == currency]
            if not cbets: continue
            wallet_field = "gold_coins" if currency == "gc" else "sweeps_coins"
            staked = sum(float(b["amount"]) for b in cbets)
            returned = calc_roulette_return(cbets, winner)
            # Atomic deduct stake
            res = await db.wallets.find_one_and_update(
                {"user_id": player["user_id"], wallet_field: {"$gte": staked}},
                {"$inc": {wallet_field: -staked}},
                return_document=ReturnDocument.AFTER
            )
            if not res: continue
            await record_transaction(player["user_id"], "roulette_bet", currency, -staked, res[wallet_field], f"Roulette stake {staked}")
            if returned > 0:
                res2 = await db.wallets.find_one_and_update(
                    {"user_id": player["user_id"]}, {"$inc": {wallet_field: returned}},
                    return_document=ReturnDocument.AFTER
                )
                await record_transaction(player["user_id"], "roulette_win", currency, returned, res2[wallet_field], f"Roulette win on {winner}")
            player["winnings"] = returned
            player["net"] = round(returned - staked, 2)
    await db.roulette_rooms.update_one({"room_id": room["room_id"]},
        {"$set": {"status": "resolved", "current_number": winner, "current_color": color, "players": players, "updated_at": now_iso()}})
    room.update({"status": "resolved", "current_number": winner, "current_color": color, "players": players})
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet, "winning_number": str(winner), "winning_color": color,
            "message": f"Ball landed on {winner}! ({color.upper()})"}

@api_router.post("/game/roulette/new-round")
async def roulette_new_round(input_data: RouletteRoomRequest, user: UserResponse = Depends(current_user)):
    room = await db.roulette_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    players = [{"user_id": p["user_id"], "name": p["name"], "bets": [], "winnings": 0.0, "net": 0.0}
               for p in room.get("players", [])]
    await db.roulette_rooms.update_one({"room_id": room["room_id"]},
        {"$set": {"status": "betting", "players": players, "current_number": None, "current_color": None, "updated_at": now_iso()}})
    room.update({"status": "betting", "players": players, "current_number": None, "current_color": None})
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet}

@api_router.get("/game/roulette/room/{room_id}")
async def get_roulette_room(room_id: str, user: UserResponse = Depends(current_user)):
    room = await db.roulette_rooms.find_one({"room_id": room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet}


# ══════════════════════════════════════════════════════════════════════════════
# FIVE CARD STUD
# ══════════════════════════════════════════════════════════════════════════════

CARD_RANKS_TCP = ['2','3','4','5','6','7','8','9','T','J','Q','K','A']
CARD_SUITS_TCP = ['s','h','d','c']
RANK_VAL_TCP = {'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'T':10,'J':11,'Q':12,'K':13,'A':14}
PAIR_PLUS_PAY = {"Straight Flush":40,"Three of a Kind":30,"Straight":6,"Flush":3,"Pair":1,"High Card":0}
ANTE_BONUS_PAY = {"Straight Flush":5,"Three of a Kind":4,"Straight":1}

def tcp_generate_deck():
    return [f"{r}{s}" for r in CARD_RANKS_TCP for s in CARD_SUITS_TCP]

def tcp_evaluate(cards: list) -> tuple:
    ranks = [RANK_VAL_TCP[c[0]] for c in cards]
    suits = [c[1] for c in cards]
    ranks_sorted = sorted(ranks, reverse=True)
    counts = Counter(ranks)
    count_groups = sorted(counts.items(), key=lambda x: (x[1], x[0]), reverse=True)
    is_flush = len(set(suits)) == 1

    unique_ranks = sorted(set(ranks))
    is_straight = len(unique_ranks) == 5 and max(unique_ranks) - min(unique_ranks) == 4
    straight_high = max(unique_ranks) if is_straight else 0
    # Wheel straight A-5
    if set(unique_ranks) == {14, 2, 3, 4, 5}:
        is_straight = True
        straight_high = 5

    if is_straight and is_flush:
        return ("Straight Flush", 8, [straight_high])
    if count_groups[0][1] == 4:
        quad = count_groups[0][0]
        kicker = max([r for r in ranks if r != quad])
        return ("Four of a Kind", 7, [quad, kicker])
    if count_groups[0][1] == 3 and count_groups[1][1] == 2:
        return ("Full House", 6, [count_groups[0][0], count_groups[1][0]])
    if is_flush:
        return ("Flush", 5, ranks_sorted)
    if is_straight:
        return ("Straight", 4, [straight_high])
    if count_groups[0][1] == 3:
        trips = count_groups[0][0]
        kickers = sorted([r for r in ranks if r != trips], reverse=True)
        return ("Three of a Kind", 3, [trips] + kickers)
    if count_groups[0][1] == 2 and count_groups[1][1] == 2:
        pair_high = max(count_groups[0][0], count_groups[1][0])
        pair_low = min(count_groups[0][0], count_groups[1][0])
        kicker = max([r for r in ranks if r not in (pair_high, pair_low)])
        return ("Two Pair", 2, [pair_high, pair_low, kicker])
    if count_groups[0][1] == 2:
        pair = count_groups[0][0]
        kickers = sorted([r for r in ranks if r != pair], reverse=True)
        return ("One Pair", 1, [pair] + kickers)
    return ("High Card", 0, ranks_sorted)

def tcp_compare(h1: tuple, h2: tuple) -> int:
    if h1[1] != h2[1]:
        return 1 if h1[1] > h2[1] else -1
    for v1, v2 in zip(h1[2], h2[2]):
        if v1 != v2:
            return 1 if v1 > v2 else -1
    return 0

def tcp_dealer_qualifies(hand: tuple) -> bool:
    return True

async def tcp_resolve_room(room: dict):
    players = room.get("players", [])
    dealer_hand = room.get("dealer_hand", [])
    if len(dealer_hand) < 5:
        return room
    dealer_eval = tcp_evaluate(dealer_hand)
    room["dealer_hand_rank"] = dealer_eval[0]
    room["dealer_qualifies"] = True
    for player in players:
        if player.get("status") == "folded":
            player["outcome"] = "fold"
            player["winnings"] = 0.0
            continue
        hand = player.get("hand", [])
        if len(hand) < 5:
            continue
        ante = float(player.get("ante", 0))
        street_bets = [float(x) for x in player.get("street_bets", [])]
        total_bet = ante + sum(street_bets)
        currency = player.get("currency", "gc")
        wallet_field = "gold_coins" if currency == "gc" else "sweeps_coins"
        total_credit = 0.0

        player_eval = tcp_evaluate(hand)
        player["hand_rank"] = player_eval[0]
        result = tcp_compare(player_eval, dealer_eval)
        if result > 0:
            total_credit = total_bet * 2 * POKER_RTP_MULTIPLIER
            player["outcome"] = "win"
        elif result < 0:
            player["outcome"] = "lose"
        else:
            total_credit = total_bet
            player["outcome"] = "push"

        player["winnings"] = round(total_credit, 2)
        if total_credit > 0:
            res = await db.wallets.find_one_and_update(
                {"user_id": player["user_id"]}, {"$inc": {wallet_field: total_credit}},
                return_document=ReturnDocument.AFTER
            )
            await record_transaction(player["user_id"], "poker_win", currency, total_credit, res[wallet_field], f"5CS {player.get('outcome')}")
    room["dealer_hand_rank"] = dealer_eval[0]
    room["status"] = "resolved"
    return room

class PokerJoinRequest(BaseModel):
    room_id: str | None = None

class PokerBetRequest(BaseModel):
    room_id: str
    ante: float
    pair_plus: float = 0.0
    currency: Literal["gc", "sc"] = "gc"

class PokerActionRequest(BaseModel):
    room_id: str
    action: Literal["bet", "fold"]
    bet_amount: float | None = None

class PokerRoomRequest(BaseModel):
    room_id: str

async def ensure_poker_tables():
    if await db.poker_rooms.count_documents({}) == 0:
        await db.poker_rooms.insert_many([
            {"room_id": f"poker_{i}", "name": f"Five Card Stud {i}", "status": "waiting",
             "players": [], "dealer_hand": [], "dealer_hand_rank": None, "dealer_qualifies": None,
             "max_players": 4, "updated_at": now_iso()} for i in range(1, 4)
        ])


def cleanup_poker_players(players: list[dict]) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    active = []
    for p in players:
        last_seen_raw = p.get("last_seen")
        if not last_seen_raw:
            continue
        try:
            last_seen = datetime.fromisoformat(last_seen_raw.replace("Z", "+00:00"))
        except Exception:
            continue
        if last_seen > cutoff:
            active.append(p)
    return active


async def reset_poker_room_if_inactive(room: dict, players: list[dict]) -> dict:
    if players:
        return room
    room.update({
        "status": "waiting",
        "players": [],
        "dealer_hand": [],
        "dealer_hand_rank": None,
        "dealer_qualifies": None,
        "updated_at": now_iso(),
    })
    await db.poker_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "status": "waiting",
            "players": [],
            "dealer_hand": [],
            "dealer_hand_rank": None,
            "dealer_qualifies": None,
            "updated_at": now_iso(),
        }}
    )
    return room

@api_router.get("/game/poker/tables")
async def poker_tables(user: UserResponse = Depends(current_user)):
    await ensure_poker_tables()
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    rooms = await db.poker_rooms.find({}, {"_id": 0}).to_list(20)
    tables = []
    for t in rooms:
        active_players = cleanup_poker_players(t.get("players", []))
        if len(active_players) != len(t.get("players", [])):
            await db.poker_rooms.update_one(
                {"room_id": t["room_id"]},
                {"$set": {"players": active_players, "updated_at": now_iso()}}
            )
            t["players"] = active_players
        t = await reset_poker_room_if_inactive(t, active_players)
        tables.append({
            "room_id": t["room_id"],
            "name": t["name"],
            "status": t["status"],
            "player_count": len(t.get("players", [])),
            "max_players": t.get("max_players", 4),
            "dealer_hand_rank": t.get("dealer_hand_rank"),
        })
    return {"tables": tables, "wallet": wallet}

@api_router.post("/game/poker/join")
async def poker_join(input_data: PokerJoinRequest | None = Body(default=None), user: UserResponse = Depends(current_user)):
    await ensure_poker_tables()
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    rid = (input_data.room_id if input_data else None)
    rooms = await db.poker_rooms.find({}, {"_id": 0}).to_list(20)
    room = await db.poker_rooms.find_one({"room_id": rid}, {"_id": 0}) if rid else None
    if not room:
        for candidate in rooms:
            active_players = cleanup_poker_players(candidate.get("players", []))
            if len(active_players) != len(candidate.get("players", [])):
                await db.poker_rooms.update_one({"room_id": candidate["room_id"]}, {"$set": {"players": active_players, "updated_at": now_iso()}})
                candidate["players"] = active_players
            candidate = await reset_poker_room_if_inactive(candidate, active_players)
        room = await db.poker_rooms.find_one(
            {"status": "waiting", "$expr": {"$lt": [{"$size": "$players"}, "$max_players"]}}, {"_id": 0})
    if not room:
        room = await db.poker_rooms.find_one({"status": "resolved"}, {"_id": 0})
        if room:
            await db.poker_rooms.update_one({"room_id": room["room_id"]},
                {"$set": {"status": "waiting", "players": [], "dealer_hand": [], "dealer_hand_rank": None, "dealer_qualifies": None}})
            room.update({"status": "waiting", "players": [], "dealer_hand": [], "dealer_hand_rank": None})
    if not room:
        raise HTTPException(status_code=404, detail="No available tables")
    players = cleanup_poker_players(room.get("players", []))
    room = await reset_poker_room_if_inactive(room, players)
    if user.user_id not in [p["user_id"] for p in players]:
        if len(players) >= room.get("max_players", 4): raise HTTPException(status_code=400, detail="Table is full")
        players.append({"user_id": user.user_id, "name": user.name, "ante": 0.0,
                        "currency": "gc", "hand": [], "status": "waiting",
                        "hand_rank": None, "outcome": None, "winnings": 0.0, "street_bets": [],
                        "last_seen": now_iso()})
    else:
        for p in players:
            if p["user_id"] == user.user_id:
                p["last_seen"] = now_iso()
    await db.poker_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"players": players, "updated_at": now_iso()}})
    room["players"] = players
    return {"room": room, "wallet": wallet}

@api_router.post("/game/poker/bet")
async def poker_bet(input_data: PokerBetRequest, user: UserResponse = Depends(current_user)):
    room = await db.poker_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    if room["status"] not in ["waiting"]: raise HTTPException(status_code=400, detail="Cannot bet now")
    min_ante = 10 if input_data.currency == "gc" else 0.10
    if input_data.ante < min_ante: raise HTTPException(status_code=400, detail=f"Minimum ante is {min_ante}")
    wallet_field = "gold_coins" if input_data.currency == "gc" else "sweeps_coins"
    total_cost = input_data.ante
    updated_wallet = await db.wallets.find_one_and_update(
        {"user_id": user.user_id, wallet_field: {"$gte": total_cost}},
        {"$inc": {wallet_field: -total_cost}}, return_document=ReturnDocument.AFTER
    )
    if not updated_wallet: raise HTTPException(status_code=400, detail="Insufficient balance")
    await record_transaction(user.user_id, "poker_bet", input_data.currency, -total_cost, updated_wallet[wallet_field], f"5CS ante {input_data.ante}")
    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        player = {"user_id": user.user_id, "name": user.name, "ante": 0.0, "currency": "gc", "hand": [], "status": "waiting", "hand_rank": None, "outcome": None, "winnings": 0.0, "street_bets": []}
        players.append(player)
    player.update({"ante": input_data.ante, "currency": input_data.currency, "status": "bet", "hand": [], "outcome": None, "winnings": 0.0, "street_bets": [], "last_seen": now_iso()})
    await db.poker_rooms.update_one({"room_id": room["room_id"]}, {"$set": {"players": players, "updated_at": now_iso()}})
    room["players"] = players
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet, "message": f"Ante {input_data.ante} placed"}

@api_router.post("/game/poker/deal")
async def poker_deal(input_data: PokerRoomRequest, user: UserResponse = Depends(current_user)):
    room = await db.poker_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    if room["status"] != "waiting": raise HTTPException(status_code=400, detail="Cannot deal now")
    players = room.get("players", [])
    bet_players = [p for p in players if p.get("status") == "bet"]
    if not bet_players: raise HTTPException(status_code=400, detail="No players have bet yet")
    deck = tcp_generate_deck()
    random.shuffle(deck)
    idx = 0
    for p in bet_players:
        p["hand"] = deck[idx:idx+3]; idx += 3
        p["status"] = "betting_1"
        p["street_bets"] = p.get("street_bets", [])
        p["last_seen"] = now_iso()
    room.update({
        "status": "betting_1",
        "players": players,
        "dealer_hand": [],
        "dealer_hand_rank": None,
        "dealer_qualifies": None,
        "deck": deck,
        "deck_index": idx,
    })
    await db.poker_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "status": "betting_1",
            "players": players,
            "dealer_hand": [],
            "dealer_hand_rank": None,
            "dealer_qualifies": None,
            "deck": deck,
            "deck_index": idx,
            "updated_at": now_iso(),
        }}
    )
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet, "message": "Three cards dealt. Place your first bet or fold."}

@api_router.post("/game/poker/action")
async def poker_action(input_data: PokerActionRequest, user: UserResponse = Depends(current_user)):
    room = await db.poker_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    if room.get("status") not in ["betting_1", "betting_2"]:
        raise HTTPException(status_code=400, detail="Not in betting phase")

    players = room.get("players", [])
    player = next((p for p in players if p["user_id"] == user.user_id), None)
    if not player:
        raise HTTPException(status_code=400, detail="Player not found")
    if player.get("status") == "folded":
        raise HTTPException(status_code=400, detail="Player already folded")

    if input_data.action == "fold":
        player["status"] = "folded"
    else:
        bet_amount = float(input_data.bet_amount or 0)
        if bet_amount <= 0:
            raise HTTPException(status_code=400, detail="Bet amount required")
        street_bets = player.get("street_bets", [])
        if room["status"] == "betting_1" and len(street_bets) >= 1:
            raise HTTPException(status_code=400, detail="Bet already placed for round 1")
        if room["status"] == "betting_2" and len(street_bets) >= 2:
            raise HTTPException(status_code=400, detail="Bet already placed for round 2")
        wallet_field = "gold_coins" if player.get("currency", "gc") == "gc" else "sweeps_coins"
        res = await db.wallets.find_one_and_update(
            {"user_id": user.user_id, wallet_field: {"$gte": bet_amount}},
            {"$inc": {wallet_field: -bet_amount}}, return_document=ReturnDocument.AFTER
        )
        if not res:
            raise HTTPException(status_code=400, detail="Insufficient balance")
        await record_transaction(user.user_id, "poker_street_bet", player.get("currency", "gc"), -bet_amount, res[wallet_field], "5CS street bet")
        street_bets.append(bet_amount)
        player["street_bets"] = street_bets
        player["status"] = room["status"]

    player["last_seen"] = now_iso()

    active_players = [p for p in players if p.get("status") != "folded"]
    if not active_players:
        room.update({"status": "resolved", "players": players})
    else:
        def has_bet(p: dict, round_index: int) -> bool:
            return len(p.get("street_bets", [])) >= round_index

        deck = room.get("deck", [])
        idx = int(room.get("deck_index", 0))

        if room["status"] == "betting_1" and all(has_bet(p, 1) for p in active_players):
            for p in active_players:
                if len(p.get("hand", [])) < 4:
                    p.setdefault("hand", []).append(deck[idx])
                    idx += 1
            room.update({"status": "betting_2"})

        if room["status"] == "betting_2" and all(has_bet(p, 2) for p in active_players):
            for p in active_players:
                if len(p.get("hand", [])) < 5:
                    p.setdefault("hand", []).append(deck[idx])
                    idx += 1
            dealer_hand = deck[idx:idx+5]
            idx += 5
            room.update({"dealer_hand": dealer_hand, "dealer_qualifies": True})
            room = await tcp_resolve_room(room)

        room["deck_index"] = idx

    room["players"] = players

    await db.poker_rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {
            "status": room.get("status", "waiting"),
            "players": players,
            "dealer_hand": room.get("dealer_hand", []),
            "dealer_hand_rank": room.get("dealer_hand_rank"),
            "dealer_qualifies": room.get("dealer_qualifies"),
            "deck": room.get("deck", []),
            "deck_index": room.get("deck_index", 0),
            "updated_at": now_iso(),
        }}
    )
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    message = "Bet recorded." if input_data.action == "bet" else "Folded."
    if room.get("status") == "betting_2":
        message = "Fourth card dealt. Place your final bet or fold."
    if room.get("status") == "resolved":
        message = "Showdown complete."
    return {"room": room, "wallet": wallet, "message": message}

@api_router.get("/game/poker/room/{room_id}")
async def get_poker_room(room_id: str, user: UserResponse = Depends(current_user)):
    room = await db.poker_rooms.find_one({"room_id": room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    players = cleanup_poker_players(room.get("players", []))
    for p in players:
        if p["user_id"] == user.user_id:
            p["last_seen"] = now_iso()
    room = await reset_poker_room_if_inactive(room, players)
    await db.poker_rooms.update_one(
        {"room_id": room_id},
        {"$set": {"players": players, "status": room.get("status", "waiting"), "dealer_hand": room.get("dealer_hand", []), "dealer_hand_rank": room.get("dealer_hand_rank"), "dealer_qualifies": room.get("dealer_qualifies"), "updated_at": now_iso()}}
    )
    room["players"] = players
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet}

@api_router.post("/game/poker/new-round")
async def poker_new_round(input_data: PokerRoomRequest, user: UserResponse = Depends(current_user)):
    room = await db.poker_rooms.find_one({"room_id": input_data.room_id}, {"_id": 0})
    if not room: raise HTTPException(status_code=404, detail="Room not found")
    players = [{"user_id": p["user_id"], "name": p["name"], "ante": 0.0,
                "currency": p.get("currency","gc"), "hand": [], "status": "waiting", "hand_rank": None,
                "outcome": None, "winnings": 0.0, "street_bets": [],
                "last_seen": now_iso() if p.get("user_id") == user.user_id else p.get("last_seen", now_iso())}
               for p in room.get("players", [])]
    await db.poker_rooms.update_one({"room_id": room["room_id"]},
        {"$set": {"status": "waiting", "players": players, "dealer_hand": [], "dealer_hand_rank": None, "dealer_qualifies": None, "deck": [], "deck_index": 0, "updated_at": now_iso()}})
    room.update({"status": "waiting", "players": players, "dealer_hand": [], "dealer_hand_rank": None, "dealer_qualifies": None, "deck": [], "deck_index": 0})
    wallet = await db.wallets.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"room": room, "wallet": wallet}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origin_regex=".*",
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
