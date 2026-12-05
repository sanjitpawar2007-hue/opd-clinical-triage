# HC-01 — AI Powered OPD Triage Assistant

An Outpatient Department (OPD) clinical triage, safety guardrail, and live patient queue command center built with **React + TypeScript + Tailwind CSS v4** and **FastAPI + SQLAlchemy + PostgreSQL + Scikit-learn**, plus a **standalone zero-install `index.html` portable build**.

---

## Highlights

- **9-Step Clinical Triage Safety Pipeline** (`backend/app/services/triage_engine.py`):
  - Vital plausibility & missing-vital safety checks (`SpO2 > 100`, `SBP <= DBP`, extreme bounds).
  - Deterministic clinical safety rules (`OVERRIDE_EMERGENCY`, `ABSTAIN`) — the ML model can **never** downgrade an active emergency rule.
  - Safety abstention (`"Cannot safely assess — send to nurse now."`) when essential vitals are missing/invalid, complaints are too brief/ambiguous, or calibrated confidence is below threshold.
  - Demographic & anatomical department guardrails (prevents `GYN` routing for male patients and pediatric routing for adults).
- **Multilingual UI & Complaint Normalization**:
  - Instant **`EN | हिंदी | मराठी`** interface language tabs persisted in `localStorage`.
  - Preserves patient `original_complaint` verbatim while normalizing clinical concepts across English, **Hindi / Hinglish**, **Marathi**, Tamil, Telugu, Bengali, and Spanish (`backend/app/services/multilingual.py`).
- **Live Priority + FIFO Queue (`/queue`)**:
  - Real-time WebSocket synchronization (`/ws/queue`), priority ordering by acuity level (L1–L5) with strict FIFO tiebreaking within each tier, and live wait timers.
- **Non-Dismissible Emergency Alerts (`/alerts`)**:
  - Critical overrides and safety abstentions create mandatory alerts requiring documented clinical intervention notes before resolution.
- **Analytics & Asymmetric Safety Evaluation (`/analytics`)**:
  - Confusion matrix, per-level precision/recall/F1, emergency recall, and **Weighted Asymmetric Error Score** (~20x base penalty for under-triaging emergencies), plus **FCFS vs. Priority** queue waiting-time simulator with CSV upload support.
- **Portable Offline Bundle (`index.html`)**:
  - Single-file self-contained `index.html` generated via `vite-plugin-singlefile` backed by a client-side triage demo engine (`frontend/src/api/portableDemoAdapter.ts`).

---

## Application Modules

| Route | Module | Purpose |
| --- | --- | --- |
| `/login` | Staff Authentication | JWT + RBAC (`nurse` / `admin`) with 1-click quick staff fill buttons |
| `/` | Hospital Dashboard | Live KPI cards, department & triage distribution charts, recent registrations, open alerts |
| `/register` | Patient Registration | Auto-assigned `OPD-YYYYMMDD-XXXX` IDs, live vital validation, multilingual complaint input, pre-assessment edit |
| `/triage` | AI Triage Assessment | Editable intake/vitals, 9-step pipeline results, red flags, explanations, triggered rules & confidence chart |
| `/queue` | Live Patient Queue | Priority + FIFO queue table, status transitions, WebSocket live updates |
| `/records` | Patient Records | Longitudinal patient directory, vital history, original vs. normalized complaints |
| `/analytics` | Analytics & Evaluation | Model safety evaluation metrics & FCFS vs. Priority wait-time simulator |
| `/alerts` | Emergency Alerts | Acknowledge & resolve safety escalations with mandatory clinical action notes |
| `/rules` | Clinical Rules | View/toggle safety rules and import official clinical rulesets (Admin) |
| `/settings` | System Settings | Database & ML status, abstention thresholds, RBAC user management (Admin) |
| `/audit-logs` | Audit Logs | Immutable clinical & security audit trail |

---

## Quick Start

### Option 1: Instant Offline Demo (Zero Setup)
Open the repository root [`index.html`](./index.html) directly in any modern browser — no Python, Node.js, or database server required.

### Option 2: Full-Stack Local Setup (FastAPI + PostgreSQL + React)

#### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **PostgreSQL 16** (either via `docker-compose.yml` or zero-Docker auto-managed local `pgserver` — default `DATABASE_URL=pgserver://local`)

#### 1. Backend Setup
```powershell
Copy-Item .env.example backend\.env
cd backend
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
*Windows note: When Application Control blocks script `.exe` wrappers, run `python -m pip`, `python -m alembic`, `python -m uvicorn`, and `python -m pytest`.*

- API Docs (Swagger): `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

#### 2. Frontend Setup
```powershell
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```
Open `http://localhost:5173/` (Vite proxies `/api` and `/ws` to `http://127.0.0.1:8000`).

#### 3. Build Single-File Portable `index.html`
```powershell
cd frontend
npm run build:portable
Copy-Item -Force dist-portable\index.html ..\index.html
```

---

## Staff Login Accounts (Demo)

| Role | Username | Password | Capabilities |
| --- | --- | --- | --- |
| **Nurse** | `nurse` | `Nurse@OPD2026` | Patient intake, pre-assessment edit, AI triage, queue management, alert clinical resolution |
| **Admin** | `admin` | `Admin@OPD2026` | Full nurse access + clinical rule management/import, ML retraining, evaluation CSV upload, user/settings admin |

---

## Testing & Verification

Run backend automated tests (patient validation, PostgreSQL persistence, emergency overrides, abstention gates, demographic department guardrails, multilingual complaint preservation, priority+FIFO queue, RBAC):
```powershell
cd backend
python -m pytest -v
```

Run frontend TypeScript check and production build:
```powershell
cd frontend
npm run build
```

---

## Project Structure

```text
opd/
├── index.html                  # Standalone zero-backend portable HTML build
├── docker-compose.yml          # Optional PostgreSQL 16 container setup
├── .env.example                # Environment configuration template
├── ARCHITECTURE.md             # System design overview
├── backend/
│   ├── alembic/                # PostgreSQL schema migrations
│   ├── app/
│   │   ├── api/routes/         # Auth, Patients, Triage, Queue, WS, Alerts, Analytics, Rules, Settings, Audit
│   │   ├── core/               # Config, pgserver/PostgreSQL session, JWT security
│   │   ├── db/                 # SQLAlchemy models base & startup seeding
│   │   ├── models/             # ORM tables
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   └── services/           # Triage engine, rule engine, multilingual NLP, ML model, simulator
│   ├── data/                   # Synthetic triage dataset & arrival log CSVs + generator
│   ├── ml_artifacts/           # Calibrated Scikit-learn triage & department pipelines
│   └── tests/                  # Pytest safety, persistence, queue, and RBAC test suite
└── frontend/
    └── src/
        ├── api/                # Axios client & portable single-file demo adapter
        ├── components/         # AppShell (with Account menu & Language tabs), badges
        ├── context/            # AuthContext & LanguageContext (EN / हिंदी / मराठी)
        └── pages/              # Dashboard, Registration, Triage, Queue, Records, Analytics, Alerts, Rules, Settings, Audit
```

---

## Clinical Safety Notice
Default clinical rules, synthetic evaluation datasets, and demo ML artifacts are included for prototype demonstration and testing workflows; before clinical deployment, import your institution's validated ruleset JSON via **Clinical Rules (`/rules`)** and validate on local hospital data.
