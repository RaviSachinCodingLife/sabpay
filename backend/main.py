import os, hashlib, hmac, secrets
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import jwt
from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, String, Numeric, ForeignKey, func, select, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session

engine = create_engine(os.getenv("DATABASE_URL", "postgresql+psycopg://postgres:sabpay@localhost:5432/sabpay"))
SECRET = os.getenv("SECRET_KEY", "dev-only-change-this-secret-key-please")
ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:5173")
EARLY_LIMIT, RATE, CAP = 100, Decimal("0.50"), Decimal("100")

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    phone: Mapped[str] = mapped_column(String(10), unique=True)
    password: Mapped[str] = mapped_column(String(200))
    pin: Mapped[str] = mapped_column(String(200))
    balance: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0)
    early: Mapped[bool] = mapped_column(default=False)
    api_key: Mapped[str] = mapped_column(String(64), unique=True)
class Txn(Base):
    __tablename__ = "txns"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    title: Mapped[str] = mapped_column(String(160))
    at: Mapped[datetime] = mapped_column(server_default=func.now())
class Order(Base):
    __tablename__ = "orders"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    merchant_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    note: Mapped[str] = mapped_column(String(100))
    status: Mapped[str] = mapped_column(String(10), default="PENDING")

Base.metadata.create_all(engine)
app = FastAPI(title="SabPay API")
app.add_middleware(CORSMiddleware, allow_origins=[ORIGIN], allow_methods=["*"], allow_headers=["*"])

def db():
    with Session(engine) as s: yield s
def fail(code, msg): raise HTTPException(code, msg)
def hashed(value, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + "$" + hashlib.pbkdf2_hmac("sha256", value.encode(), salt.encode(), 200_000).hex()
def check(value, stored): return hmac.compare_digest(hashed(value, stored.split("$")[0]), stored)
def token(u): return {"token": jwt.encode({"sub": str(u.id), "exp": datetime.now(timezone.utc) + timedelta(hours=12)}, SECRET, "HS256")}
def me(authorization: str = Header(""), s: Session = Depends(db)):
    try: uid = int(jwt.decode(authorization.removeprefix("Bearer "), SECRET, ["HS256"])["sub"])
    except Exception: fail(401, "Please log in again")
    return s.get(User, uid) or fail(401, "Account not found")

PHONE = r"^[6-9]\d{9}$"
class Signup(BaseModel):
    name: str = Field(min_length=2, max_length=60); phone: str = Field(pattern=PHONE)
    password: str = Field(min_length=8); pin: str = Field(pattern=r"^\d{4}$")
class Login(BaseModel): phone: str; password: str
class Amount(BaseModel): amount: Decimal = Field(gt=0, le=100000, decimal_places=2)
class Pay(BaseModel):
    kind: str; pin: str
    amount: Decimal | None = Field(None, gt=0, le=100000, decimal_places=2)
    target: str = Field("", max_length=40)
    item: str = ""
class OrderIn(Amount): note: str = Field(max_length=100)
class Pin(BaseModel): pin: str

# Demo catalogue. Prices stay on the server so the browser cannot change them.
CATALOG = {
  "flight": {"f1": ("Pune to Delhi", 4899), "f2": ("Mumbai to Goa", 2799)},
  "train": {"t1": ("Pune to Mumbai, AC chair", 560), "t2": ("Delhi to Jaipur, 3AC", 745)},
  "bus": {"b1": ("Pune to Nashik", 450), "b2": ("Bengaluru to Mysuru", 320)},
}

@app.post("/api/register")
def register(d: Signup, s: Session = Depends(db)):
    s.execute(text("select pg_advisory_xact_lock(1)"))  # exact first-100 count
    if s.scalar(select(User).where(User.phone == d.phone)): fail(409, "Phone already registered")
    u = User(name=d.name, phone=d.phone, password=hashed(d.password), pin=hashed(d.pin),
             early=s.scalar(select(func.count(User.id))) < EARLY_LIMIT, api_key=secrets.token_hex(24))
    s.add(u); s.commit(); return token(u)

@app.post("/api/login")
def login(d: Login, s: Session = Depends(db)):
    u = s.scalar(select(User).where(User.phone == d.phone))
    if not u or not check(d.password, u.password): fail(401, "Wrong phone or password")
    return token(u)

@app.get("/api/me")
def profile(u: User = Depends(me), s: Session = Depends(db)):
    rows = s.scalars(select(Txn).where(Txn.user_id == u.id).order_by(Txn.id.desc()).limit(30))
    return {"name": u.name, "phone": u.phone, "balance": u.balance, "early": u.early, "api_key": u.api_key,
            "txns": [{"id": t.id, "amount": t.amount, "title": t.title} for t in rows], "catalog": CATALOG}

@app.post("/api/add-money")
def add_money(d: Amount, u: User = Depends(me), s: Session = Depends(db)):
    s.refresh(u, with_for_update=True); u.balance += d.amount
    s.add(Txn(user_id=u.id, amount=d.amount, title="Added test money")); s.commit(); return {"ok": True}

def move(s, payer_id, pin, amount, title, payee_id=None):
    ids = sorted({payer_id, payee_id or payer_id})  # fixed lock order avoids deadlocks
    users = {x.id: x for x in s.scalars(select(User).where(User.id.in_(ids)).order_by(User.id)
             .with_for_update().execution_options(populate_existing=True))}
    u = users[payer_id]
    if not check(pin, u.pin): fail(403, "Wrong UPI PIN")
    if u.balance < amount: fail(400, "Not enough balance. Add money first.")
    u.balance -= amount
    s.add(Txn(user_id=u.id, amount=-amount, title=title))
    if payee_id:
        users[payee_id].balance += amount
        s.add(Txn(user_id=payee_id, amount=amount, title=f"Received from {u.name}"))
    back = min(amount * RATE, CAP).quantize(Decimal("0.01")) if u.early else Decimal(0)
    if back:
        u.balance += back
        s.add(Txn(user_id=u.id, amount=back, title="Early bird cashback"))
    return back

@app.post("/api/pay")
def pay(d: Pay, u: User = Depends(me), s: Session = Depends(db)):
    payee, amount = None, d.amount
    if d.kind in CATALOG:
        item = CATALOG[d.kind].get(d.item) or fail(404, "Choose a trip")
        amount, title = Decimal(item[1]), f"{d.kind.title()}: {item[0]}"
    elif d.kind == "phone":
        other = s.scalar(select(User).where(User.phone == d.target)) or fail(404, "No SabPay user with this number")
        if other.id == u.id: fail(400, "You cannot pay yourself")
        payee, title = other.id, f"Paid {other.name}"
    elif d.kind in ("recharge", "bank", "electricity", "credit-card"):
        if not d.target: fail(400, "Enter the number or account")
        title = f"{d.kind.title()} to {d.target}"
    else: fail(400, "Unknown payment type")
    if not amount: fail(400, "Enter an amount")
    back = move(s, u.id, d.pin, amount, title, payee); s.commit()
    return {"cashback": back}

# Payment gateway for your other projects
@app.post("/api/merchant/orders")
def create_order(d: OrderIn, x_api_key: str = Header(), s: Session = Depends(db)):
    m = s.scalar(select(User).where(User.api_key == x_api_key)) or fail(401, "Bad API key")
    o = Order(id=secrets.token_hex(16), merchant_id=m.id, amount=d.amount, note=d.note)
    s.add(o); s.commit()
    return {"order_id": o.id, "pay_url": f"{ORIGIN}/?order={o.id}"}

@app.get("/api/orders/{oid}")
def order(oid: str, s: Session = Depends(db)):
    o = s.get(Order, oid) or fail(404, "Order not found")
    return {"amount": o.amount, "note": o.note, "status": o.status, "merchant": s.get(User, o.merchant_id).name}

@app.post("/api/orders/{oid}/pay")
def pay_order(oid: str, d: Pin, u: User = Depends(me), s: Session = Depends(db)):
    o = s.get(Order, oid, with_for_update=True) or fail(404, "Order not found")
    if o.status != "PENDING": fail(409, "Order already paid")
    if o.merchant_id == u.id: fail(400, "You cannot pay your own order")
    back = move(s, u.id, d.pin, o.amount, f"Paid order: {o.note}", o.merchant_id)
    o.status = "PAID"; s.commit(); return {"cashback": back}
