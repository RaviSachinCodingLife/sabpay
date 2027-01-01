# PaySaathi: Every payment, one app
*Sabka Paisa, Sabka App*

Practice project. All money, recharges and bookings are simulated.

## Run (needs MongoDB, Python 3.10+, Node 18+)
Install MongoDB Community Server (run as a service), or put an Atlas URL in backend/.env.

    cd backend && python -m venv .venv && .venv\Scripts\activate   # Mac/Linux: source .venv/bin/activate
    pip install -r requirements.txt && python -m uvicorn main:app --reload --port 8000
    cd frontend && npm install && npm run dev        # new terminal, open http://localhost:5173

## Features
UPI ID, phone and QR payments, bill splitting with money requests, spending insights, searchable history with CSV export, UPI PIN lock after 3 wrong tries, early member cashback, and a payment API for other projects.

## Use payments in another project (call from that project's server, never its browser)
    curl -X POST http://localhost:8000/api/merchant/orders -H "X-API-Key: YOUR_KEY" \
      -H "Content-Type: application/json" -d '{"amount": 250, "note": "Course fee"}'
Send the customer to `pay_url`, then check `GET /api/orders/{order_id}` until status is `PAID`
and confirm the amount matches.

## Rewards
First 100 accounts: 50% cashback, maximum Rs 100 per payment (change RATE, CAP, EARLY_LIMIT in main.py).

## Before any real use
Set SECRET_KEY, add HTTPS and login/PIN attempt limits, and use a licensed payment gateway
(for example Razorpay or Cashfree) plus real recharge and travel booking APIs.
Camera scanning needs localhost or HTTPS.
