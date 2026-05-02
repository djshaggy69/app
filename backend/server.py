from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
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
import random
import bcrypt
import jwt
import requests
from pymongo import ReturnDocument


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

JWT_SECRET = os.environ.get("JWT_SECRET")
if not JWT_SECRET:
    raise RuntimeError("JWT_SECRET must be configured")
JWT_ALGORITHM = "HS256"
SESSION_DAYS = 7

COIN_PACKAGES = [
    {"id": "starter", "name": "Starter Stack", "gold_coins": 25000, "bonus_sweeps_coins": 1.0, "price_label": "Entry"},
    {"id": "gold", "name": "Gold Reserve", "gold_coins": 150000, "bonus_sweeps_coins": 5.0, "price_label": "Popular"},
    {"id": "royal", "name": "Royal Vault", "gold_coins": 500000, "bonus_sweeps_coins": 20.0, "price_label": "VIP"},
]

SLOT_SYMBOLS = ["7", "BAR", "CROWN", "GEM", "CHERRY", "BELL"]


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
    win_amount: float
    is_win: bool
    is_jackpot: bool
    message: str
    wallet: WalletResponse


class DailyBonusResponse(BaseModel):
    claimed: bool
    message: str
    gold_coins: float
    sweeps_coins: float
    wallet: WalletResponse


class MeResponse(BaseModel):
    user: UserResponse
    wallet: WalletResponse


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
    await db.user_sessions.insert_one({
        "session_id": f"session_{uuid.uuid4().hex[:16]}",
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat(),
        "created_at": now_iso(),
    })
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


async def current_user(request: Request) -> UserResponse:
    auth_header = request.headers.get("Authorization", "")
    bearer_token = auth_header.replace("Bearer ", "", 1).strip() if auth_header.startswith("Bearer ") else None
    token = request.cookies.get("session_token") or bearer_token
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
    return UserResponse(**user)


async def find_user_by_email(email: str):
    return await db.users.find_one({"email": email.lower()}, {"_id": 0})


async def create_user(email: str, name: str, provider: str, password_hash: str | None = None, picture: str | None = None) -> UserResponse:
    user = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "email": email.lower(),
        "name": name.strip(),
        "picture": picture,
        "provider": provider,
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

    existing = await find_user_by_email(oauth_user["email"])
    if existing:
        await db.users.update_one(
            {"user_id": existing["user_id"]},
            {"$set": {"name": oauth_user.get("name") or existing.get("name"), "picture": oauth_user.get("picture"), "provider": "google"}},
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
    if existing:
        return DailyBonusResponse(
            claimed=False,
            message="Daily bonus already claimed. Come back tomorrow.",
            gold_coins=0,
            sweeps_coins=0,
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
        message="Daily bonus claimed.",
        gold_coins=gc_bonus,
        sweeps_coins=sc_bonus,
        wallet=WalletResponse(**wallet_doc),
    )


@api_router.get("/store/packages")
async def store_packages():
    return {"packages": COIN_PACKAGES, "note": "Gold Coin packages with promotional Sweeps Coins bonuses."}


@api_router.get("/transactions", response_model=list[TransactionResponse])
async def transactions(user: UserResponse = Depends(current_user)):
    docs = await db.transactions.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(25).to_list(25)
    return [TransactionResponse(**doc) for doc in docs]


@api_router.post("/game/slots/spin", response_model=SpinResponse)
async def spin_slots(input_data: SpinRequest, user: UserResponse = Depends(current_user)):
    currency_field = "gold_coins" if input_data.currency == "gc" else "sweeps_coins"
    min_bet = 1.0 if input_data.currency == "gc" else 0.1
    max_bet = 50000.0 if input_data.currency == "gc" else 50.0
    bet = round(float(input_data.bet_amount), 2)
    if bet < min_bet or bet > max_bet:
        raise HTTPException(status_code=400, detail=f"Bet must be between {min_bet} and {max_bet}")

    wallet_after_bet = await db.wallets.find_one_and_update(
        {"user_id": user.user_id, currency_field: {"$gte": bet}},
        {"$inc": {currency_field: -bet}, "$set": {"updated_at": now_iso()}},
        projection={"_id": 0},
        return_document=ReturnDocument.AFTER,
    )
    if not wallet_after_bet:
        raise HTTPException(status_code=400, detail="Insufficient balance")

    await record_transaction(user.user_id, "slot_bet", input_data.currency, -bet, wallet_after_bet[currency_field], "Flat-Mountain Slots wager")

    win_chance = 0.20 if input_data.currency == "gc" else 0.12
    jackpot_chance = 0.015 if input_data.currency == "gc" else 0.008
    is_win = random.random() < win_chance
    is_jackpot = is_win and random.random() < jackpot_chance

    if is_jackpot:
        symbol = random.choice(SLOT_SYMBOLS[:4])
        reels = [symbol, symbol, symbol]
        multiplier = 25
    elif is_win:
        symbol = random.choice(SLOT_SYMBOLS)
        other = random.choice([s for s in SLOT_SYMBOLS if s != symbol])
        reels = [symbol, symbol, other]
        random.shuffle(reels)
        multiplier = random.choice([1.5, 2, 3, 5])
    else:
        if random.random() < 0.24:
            symbol = random.choice(SLOT_SYMBOLS)
            other = random.choice([s for s in SLOT_SYMBOLS if s != symbol])
            reels = [symbol, symbol, other]
            random.shuffle(reels)
        else:
            reels = random.sample(SLOT_SYMBOLS, 3)
        multiplier = 0

    win_amount = round(bet * multiplier, 2)
    final_wallet = wallet_after_bet
    if win_amount > 0:
        final_wallet = await db.wallets.find_one_and_update(
            {"user_id": user.user_id},
            {"$inc": {currency_field: win_amount}, "$set": {"updated_at": now_iso()}},
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
        await record_transaction(user.user_id, "slot_win", input_data.currency, win_amount, final_wallet[currency_field], "Flat-Mountain Slots win")

    await db.game_sessions.insert_one({
        "game_session_id": f"spin_{uuid.uuid4().hex[:16]}",
        "user_id": user.user_id,
        "game": "flat_mountain_slots",
        "currency": input_data.currency,
        "bet_amount": bet,
        "reels": reels,
        "win_amount": win_amount,
        "is_jackpot": is_jackpot,
        "created_at": now_iso(),
    })

    unit = "Sweeps Coins" if input_data.currency == "sc" else "Gold Coins"
    if is_jackpot:
        message = f"Royal jackpot! You won {win_amount:g} {unit}."
    elif is_win:
        message = f"Elegant hit! You won {win_amount:g} {unit}."
    else:
        message = "So close. The mountain reels are warming up."

    return SpinResponse(
        reels=reels,
        win_amount=win_amount,
        is_win=is_win,
        is_jackpot=is_jackpot,
        message=message,
        wallet=WalletResponse(**final_wallet),
    )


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
