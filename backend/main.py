import os, hashlib, hmac, secrets, time
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pymongo import MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError

load_dotenv(Path(__file__).with_name(".env"), override=True)
SECRET = os.getenv("SECRET_KEY", "dev-only-change-this-secret-key-please")
ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:5173")
EARLY_LIMIT, CAP = 100, 100_00  # money is stored in paise

client = MongoClient(os.getenv("MONGO_URL", "mongodb://127.0.0.1:27017/sabpay"), serverSelectionTimeoutMS=8000)
client.admin.command("ping")  # stop at startup with a clear error if MongoDB is unreachable
db = client["sabpay"]  # always this database, whatever name the URL contains
for name in {"users", "txns", "orders", "counters"} - set(db.list_collection_names()):
    db.create_collection(name)
print(f"Connected to MongoDB database: {db.name}, users: {db.users.count_documents({})}")
db.users.create_index("phone", unique=True)
db.users.create_index("api_key", unique=True)

app = FastAPI(title="PaySaathi API")
app.add_middleware(CORSMiddleware, allow_origins=[ORIGIN], allow_methods=["*"], allow_headers=["*"])

def fail(code, msg): raise HTTPException(code, msg)
def hashed(value, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + "$" + hashlib.pbkdf2_hmac("sha256", value.encode(), salt.encode(), 200_000).hex()
def check(value, stored): return hmac.compare_digest(hashed(value, stored.split("$")[0]), stored)
def token(uid): return {"token": jwt.encode({"sub": str(uid), "exp": datetime.now(timezone.utc) + timedelta(hours=12)}, SECRET, "HS256")}
def me(authorization: str = Header("")):
    try: uid = int(jwt.decode(authorization.removeprefix("Bearer "), SECRET, ["HS256"])["sub"])
    except Exception: fail(401, "Please log in again")
    return db.users.find_one({"_id": uid}) or fail(401, "Account not found")
def log(uid, paise, title): return db.txns.insert_one({"user": uid, "amount": paise, "title": title}).inserted_id

PHONE = r"^[6-9]\d{9}$"
class Signup(BaseModel):
    name: str = Field(min_length=2, max_length=60); phone: str = Field(pattern=PHONE)
    password: str = Field(min_length=8); pin: str = Field(pattern=r"^\d{4}$")
    ref: str = Field("", max_length=12)
class Login(BaseModel): phone: str; password: str
class Amount(BaseModel): amount: Decimal = Field(gt=0, le=100000, decimal_places=2)
class Pay(BaseModel):
    kind: str; pin: str
    amount: Decimal | None = Field(None, gt=0, le=100000, decimal_places=2)
    target: str = Field("", max_length=40)
    item: str = ""
    method: str = Field("wallet", pattern=r"^(wallet|upi|card)$")
    passenger: str = Field("", max_length=40)
    date: str = Field("", pattern=r"^(\d{4}-\d{2}-\d{2})?$")
class OrderIn(Amount): note: str = Field(max_length=100)
class Pin(BaseModel): pin: str

# Demo catalogue. Prices stay on the server so the browser cannot change them.
CATALOG = {
  "hotel": {"h1": ("Sea view room, Goa, 1 night", 3200), "h2": ("City hotel, Pune, 1 night", 1850), "h3": ("Heritage stay, Jaipur, 1 night", 2600)},
  "movie": {"m1": ("Standard seat, evening show", 220), "m2": ("Recliner seat, evening show", 450)},
  "event": {"e1": ("Live music night, Mumbai", 999), "e2": ("Tech conference pass, Bengaluru", 1499)},
  "flight": {"f1": ("Pune to Delhi", 4899), "f2": ("Mumbai to Goa", 2799), "f3": ("Delhi to Mumbai", 5199)},
  "train": {"t1": ("Pune to Mumbai, AC chair", 560), "t2": ("Delhi to Jaipur, 3AC", 745), "t3": ("Mumbai to Pune, Chair car", 540)},
  "bus": {"b1": ("Pune to Nashik", 450), "b2": ("Bengaluru to Mysuru", 320), "b3": ("Nashik to Pune", 450)},
}

@app.post("/api/register")
def register(d: Signup):
    if db.users.find_one({"phone": d.phone}): fail(409, "Phone already registered")
    friend = db.users.find_one({"ref": d.ref.strip().upper()}) if d.ref.strip() else None
    if d.ref.strip() and not friend: fail(404, "Invalid referral code")
    seq = db.counters.find_one_and_update({"_id": "users"}, {"$inc": {"n": 1}}, upsert=True,
                                          return_document=ReturnDocument.AFTER)["n"]
    try:
        db.users.insert_one({"_id": seq, "name": d.name, "phone": d.phone, "password": hashed(d.password),
            "pin": hashed(d.pin), "balance": 0, "early": seq <= EARLY_LIMIT, "api_key": secrets.token_hex(24),
            "ref": "PS" + secrets.token_hex(3).upper()})
    except DuplicateKeyError as e:
        print("Duplicate key on sign-up:", e.details)
        fail(409, "Phone already registered" if "phone" in str(e.details) else "Sign-up clashed with old data. Please try again.")
    if friend:  # Rs 50 test money for both people
        for uid in (seq, friend["_id"]):
            db.users.update_one({"_id": uid}, {"$inc": {"balance": 50_00}}); log(uid, 50_00, "Referral bonus")
    return token(seq)

@app.post("/api/login")
def login(d: Login):
    u = db.users.find_one({"phone": d.phone})
    if not u or not check(d.password, u["password"]): fail(401, "Wrong phone or password")
    return token(u["_id"])

@app.get("/api/me")
def profile(u=Depends(me)):
    if "ref" not in u:  # accounts created before referrals
        u["ref"] = "PS" + secrets.token_hex(3).upper()
        db.users.update_one({"_id": u["_id"]}, {"$set": {"ref": u["ref"]}})
    rows = db.txns.find({"user": u["_id"]}).sort("_id", -1).limit(200)
    return {"name": u["name"], "phone": u["phone"], "upi": u["phone"] + "@paysaathi", "balance": u["balance"] / 100, "early": u["early"],
            "api_key": u["api_key"], "ref": u["ref"], "catalog": CATALOG,
            "txns": [{"id": str(t["_id"]), "amount": t["amount"] / 100, "title": t["title"], "at": t["_id"].generation_time.isoformat()} for t in rows]}

@app.post("/api/add-money")
def add_money(d: Amount, u=Depends(me)):
    paise = int(d.amount * 100)
    db.users.update_one({"_id": u["_id"]}, {"$inc": {"balance": paise}})
    log(u["_id"], paise, "Added test money"); return {"ok": True}

def move(u, pin, paise, title, payee=None, method="wallet"):
    if u.get("locked_until", 0) > time.time(): fail(429, "Too many wrong PINs. Try again in 5 minutes.")
    if not check(pin, u["pin"]):
        n = db.users.find_one_and_update({"_id": u["_id"]}, {"$inc": {"pin_fails": 1}}, return_document=ReturnDocument.AFTER)["pin_fails"]
        if n >= 3: db.users.update_one({"_id": u["_id"]}, {"$set": {"locked_until": time.time() + 300, "pin_fails": 0}})
        fail(403, "Wrong UPI PIN")
    db.users.update_one({"_id": u["_id"]}, {"$set": {"pin_fails": 0}})
    # one atomic update: the balance can never go below zero
    if method == "wallet":
        r = db.users.update_one({"_id": u["_id"], "balance": {"$gte": paise}}, {"$inc": {"balance": -paise}})
        if not r.modified_count: fail(400, "Not enough balance. Add money first.")
    else:  # simulated UPI or test card: the wallet is not debited
        title += " via test UPI" if method == "upi" else " via test card"
    ref = log(u["_id"], -paise, title)
    if payee:
        db.users.update_one({"_id": payee}, {"$inc": {"balance": paise}})
        log(payee, paise, f"Received from {u['name']}")
    back = min(paise // 2, CAP) if u["early"] else 0
    if back:
        db.users.update_one({"_id": u["_id"]}, {"$inc": {"balance": back}})
        log(u["_id"], back, "Early bird cashback")
    return {"cashback": back / 100, "ref": "PS" + str(ref).upper()}

@app.post("/api/pay")
def pay(d: Pay, u=Depends(me)):
    payee, amount = None, d.amount
    if d.kind in CATALOG:
        item = CATALOG[d.kind].get(d.item) or fail(404, "Choose a trip")
        amount, title = Decimal(item[1]), f"{d.kind.title()}: {item[0]} {d.date}".strip()
    elif d.kind == "phone":
        other = db.users.find_one({"phone": d.target.strip().lower().removesuffix("@paysaathi")}) or fail(404, "No PaySaathi user with this number or UPI ID")
        if other["_id"] == u["_id"]: fail(400, "You cannot pay yourself")
        payee, title = other["_id"], f"Paid {other['name']}"
    elif d.kind in ("recharge", "bank", "electricity", "credit-card", "dth", "fastag", "broadband", "insurance", "loan", "gas", "water", "metro", "landline"):
        if not d.target: fail(400, "Enter the number or account")
        title = f"{d.kind.title()} to {d.target}"
    else: fail(400, "Unknown payment type")
    if not amount: fail(400, "Enter an amount")
    if d.kind in ("phone", "bank") and d.method != "wallet": fail(400, "Transfers are paid from your wallet")
    if d.passenger.strip(): title += f" ({d.passenger.strip()})"
    return move(u, d.pin, int(amount * 100), title, payee, d.method)

class Split(Amount):
    people: str = Field(max_length=300)  # numbers or UPI IDs, comma separated
    note: str = Field(min_length=1, max_length=60)

# Split a bill: each person gets a payment request (an order you are the merchant of)
@app.post("/api/split")
def split(d: Split, u=Depends(me)):
    phones = {p.strip().lower().removesuffix("@paysaathi") for p in d.people.split(",") if p.strip()} - {u["phone"]}
    friends = list(db.users.find({"phone": {"$in": list(phones)}}))
    if not friends or len(friends) != len(phones): fail(404, "Every person must be a PaySaathi user")
    share = int(d.amount * 100) // (len(friends) + 1)  # your own share is included
    if not share: fail(400, "Amount is too small to split")
    db.orders.insert_many([{"_id": secrets.token_hex(16), "merchant": u["_id"], "payer": f["_id"],
        "amount": share, "note": d.note, "status": "PENDING"} for f in friends])
    return {"share": share / 100}

@app.get("/api/requests")
def requests_for_me(u=Depends(me)):
    return [{"id": o["_id"], "amount": o["amount"] / 100, "note": o["note"],
             "from": db.users.find_one({"_id": o["merchant"]})["name"]}
            for o in db.orders.find({"payer": u["_id"], "status": "PENDING"})]

# Payment gateway for your other projects
@app.post("/api/merchant/orders")
def create_order(d: OrderIn, x_api_key: str = Header()):
    m = db.users.find_one({"api_key": x_api_key}) or fail(401, "Bad API key")
    oid = secrets.token_hex(16)
    db.orders.insert_one({"_id": oid, "merchant": m["_id"], "amount": int(d.amount * 100), "note": d.note, "status": "PENDING"})
    return {"order_id": oid, "pay_url": f"{ORIGIN}/order/{oid}"}

@app.get("/api/orders/{oid}")
def order(oid: str):
    o = db.orders.find_one({"_id": oid}) or fail(404, "Order not found")
    return {"amount": o["amount"] / 100, "note": o["note"], "status": o["status"],
            "merchant": db.users.find_one({"_id": o["merchant"]})["name"]}

@app.post("/api/orders/{oid}/pay")
def pay_order(oid: str, d: Pin, u=Depends(me)):
    o = db.orders.find_one({"_id": oid}) or fail(404, "Order not found")
    if o.get("payer", u["_id"]) != u["_id"]: fail(403, "This request is for someone else")
    if o["merchant"] == u["_id"]: fail(400, "You cannot pay your own order")
    if not db.orders.update_one({"_id": oid, "status": "PENDING"}, {"$set": {"status": "PAID"}}).modified_count:
        fail(409, "Order already paid")
    try: back = move(u, d.pin, o["amount"], f"Paid order: {o['note']}", o["merchant"])
    except HTTPException:
        db.orders.update_one({"_id": oid}, {"$set": {"status": "PENDING"}}); raise
    return back
