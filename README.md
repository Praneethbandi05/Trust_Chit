# Trust Chit (ChitFund Digital)

Trust Chit (branded in the application as ChitFund Digital) is a web platform for managing community chit funds. It replaces informal spreadsheets and manual ledger tracking with structured group rules, document verification, monthly payment tracking, reverse bidding auctions, and digital receipts.

Detailed technical and architectural documentation is also available in [ChitFund_Digital_Project_Documentation.pdf](ChitFund_Digital_Project_Documentation.pdf).

---

## Core Capabilities

- **Account Security and KYC Vault:** Users register with a username, mobile number, location, and profile photo, then upload Aadhaar and PAN documents into a private Profile Vault. Documents are validated by magic bytes (JPG, PNG, WEBP, PDF up to 5 MB) and served only through authenticated API endpoints.
- **Role-Based Access Control:**
  - **Platform Admin:** Verifies or rejects user KYC applications, edits user profiles, places temporary or permanent account holds, places chit groups on temporary hold or permanently deletes them, transfers group leadership, publishes platform announcements, reviews audit logs, views analytics, and resolves support tickets.
  - **Verified Member:** Creates new chit groups (becoming Group Leader), joins nearby or code-searched groups, submits monthly UPI payment proofs, participates in live reverse auctions, views personal passbook receipts, and raises support tickets.
  - **Group Leader:** Invites registered users, inspects shared KYC documents before admitting members, approves or rejects monthly payment screenshots, sets bid/penalty rules, opens and closes monthly auctions, uploads winner payout receipts (UTR + screenshot), posts group notices, and exports group ledgers as CSV.
- **Reverse Bidding Auctions and Yield Estimator:** Each month, eligible members who have not yet won a payout compete by bidding the lowest payout they will accept from the pool. An in-app Chit Yield Estimator previews leader commission and net in-hand payout before submitting a bid.
- **Automated Reminders and Ledger Integrity:** Members receive dashboard reminders starting 3 days before each group's monthly due day, late fees apply after the grace period, and group accounting enforces `total_collected == total_paid_out + total_commission_earned + pool_balance`.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| Backend | Python, FastAPI `0.111.0`, Uvicorn `0.30.1`, SQLAlchemy `2.0.30`, Pydantic `2.7.1` |
| Database | SQLite (`backend/chitfund.db` by default, 12 relational tables) |
| Authentication & Security | `HS256` JWT via `python-jose` (30-day expiry), `bcrypt` password hashing, magic-byte upload inspection |
| Frontend | React `18.2.0`, React Router `6.23.1`, Axios `1.7.2`, Recharts `2.12.7`, `qrcode.react` |
| Notifications | Persistent in-app notification bell + optional Twilio SMS alerts (falls back to console logging when unset) |

---

## Project Structure

```text
chitfund-digital-v3/
├── backend/
│   ├── main.py                  # FastAPI app, router registration, startup migrations
│   ├── config.py                # Environment configuration loader
│   ├── database.py              # SQLAlchemy engine and session management
│   ├── dependencies.py          # JWT, role, and account-hold route dependencies
│   ├── models.py                # 12 ORM tables (users, chit_groups, auctions, bids, etc.)
│   ├── schemas.py               # Pydantic request and response models
│   ├── requirements.txt         # Python dependencies
│   ├── .env.example             # Sample backend environment configuration
│   ├── routers/                 # auth, users, documents, groups, leader, contributions, auctions, admin_extras, extras
│   ├── services/                # Business logic, audit trail, notifications, group deletion cleanup
│   └── utils/                   # JWT helpers, bcrypt & magic-byte validation, migrations, storage, SMS
├── frontend/
│   ├── package.json             # Node dependencies and CRA proxy configuration
│   ├── .env.example             # Sample frontend environment configuration
│   └── src/
│       ├── App.jsx              # Route definitions and role-based route guards
│       ├── index.css            # Light and dark theme design tokens and layout styles
│       ├── context/             # AuthContext session state
│       ├── pages/               # Login, Dashboard, AdminPanel, GroupPage, LeaderDashboard, AuctionRoom, PaymentPage, Passbook, SupportPage, VerifyDocuments
│       ├── components/          # Navbar, SecureMedia, modals, and role-specific UI modules
│       └── utils/               # Axios API client and formatting helpers
└── ChitFund_Digital_Project_Documentation.pdf
```

---

## Local Setup

### 1. Backend Setup

```bash
cd backend
python -m venv venv
```

Activate the virtual environment:

- Windows (PowerShell):
  ```powershell
  .\venv\Scripts\Activate.ps1
  ```
- macOS / Linux:
  ```bash
  source venv/bin/activate
  ```

Install dependencies and configure environment variables:

```bash
pip install -r requirements.txt
cp .env.example .env
```

Update `backend/.env` with a strong `JWT_SECRET` (and optional Twilio credentials if SMS alerts are needed). Start the backend server:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

On first startup, the backend initializes `chitfund.db`, creates protected upload directories under `backend/uploads/`, and seeds a default Platform Admin account (`username: admin`, default password from `ADMIN_DEFAULT_PASSWORD` or `Admin@123`).

### 2. Frontend Setup

In a separate terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm start
```

The frontend runs on `http://localhost:3000` and proxies `/api/*` requests to `http://localhost:8000`.

To create an optimized production build:

```bash
npm run build
```

---

## Storage and Security Notes

- Uploaded KYC documents, profile pictures, payment screenshots, and payout receipts are stored locally under `backend/uploads/` outside static web roots and are only served via authenticated endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- Environment files (`.env`), local databases (`backend/chitfund.db`), uploaded binaries (`backend/uploads/`), virtual environments (`backend/venv/`), and `node_modules/` are excluded from version control via `.gitignore`.
