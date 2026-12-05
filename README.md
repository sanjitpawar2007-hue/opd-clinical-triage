# HC-01 — AI Powered OPD Triage Assistant

An enterprise hospital Outpatient Department (OPD) triage, clinical safety override, and live queue command-center application built with **React + TypeScript + Tailwind CSS** and **FastAPI + SQLAlchemy + PostgreSQL + Scikit-learn**.

> **Clinical Validation Notice:**  
> Because no official hospital domain primer, triage scale document, clinical training corpus, or OPD arrival log was supplied in the workspace, all default clinical rules, ML classifications, evaluation benchmarks, and arrival-log waiting-time simulations are explicitly tagged **`DEV_ONLY_UNVALIDATED` / Synthetic**. Model probabilities are never treated as clinically validated confidence scores, and simulated waiting-time reductions are strictly separated from measured live database wait times.

---

## Core Architecture & Features

### 1. Application Modules (Frontend)
1. **Hospital Dashboard** (`/`) — Live KPI counters, department-wise & triage-level Recharts distributions, recent patient registrations, and open emergency alerts backed by PostgreSQL.
2. **Patient Registration** (`/register`) — React Hook Form + Zod intake with auto-assigned `OPD-YYYYMMDD-XXXX` IDs, anonymized ID generator, Fahrenheit/Celsius conversion, missing/invalid vital warnings, complaint language tagging, and pre-assessment editing.
3. **AI Triage Assessment** (`/triage`) — Executes the 9-step triage pipeline displaying final acuity level (1–5), recommended department, red-flag symptoms, original vs. normalized complaint text, triggered safety rules, emergency overrides, ML probability distribution, and abstention banners.
4. **Live Patient Queue** (`/queue`) — Priority-based scheduling with strict FIFO ordering within the same acuity tier, live wait-duration timers, search & multi-filter toolbar, workflow status transitions, and WebSocket (`/ws/queue`) real-time synchronization.
5. **Patient Records** (`/records`) — Searchable longitudinal registry with full vital sign history, multilingual complaint provenance, and assessment history.
6. **Analytics & Evaluation** (`/analytics`) — Hold-out test confusion matrix, per-level precision/recall/F1, emergency recall, under/over-triage rates, abstention rate, and **Weighted Asymmetric Error Score** (~20x base penalty for under-triaging true emergencies vs. 1x for mild over-triage), plus **FCFS vs. Priority** discrete-event waiting-time comparison with CSV upload support.
7. **Emergency Alerts** (`/alerts`) — Mandatory override & abstention escalation queue; alerts cannot be dismissed without an authorized clinician documenting a clinical action and resolution notes.
8. **Clinical Rules** (`/rules`) — Configurable PostgreSQL-backed safety rules (`VITAL_THRESHOLD`, `RED_FLAG_SYMPTOM`, `MISSING_VITAL`, `ABSTENTION`) with Admin-only creation, toggling, and official ruleset JSON import.
9. **Settings** (`/settings`) — PostgreSQL health diagnostics, ML artifact status, abstention threshold configuration, and Admin staff account provisioning.
10. **Audit Logs** (`/audit-logs`) — Immutable audit trail of authentication, registrations, edits, triage outputs, rule overrides, alert interventions, queue transitions, and setting changes.

### 2. Safety Guardrails & AI Triage Pipeline
- **9-Step Pipeline (`backend/app/services/triage_engine.py`)**:
  1. Validate intake schema & demographics.
  2. Detect missing and physiologically implausible vitals (`SBP <= DBP`, `SpO2 > 100`, etc.).
  3. Evaluate deterministic safety rules (`backend/app/services/rule_engine.py`).
  4. Detect complaint language (English, Hindi/Hinglish, Tamil/Tanglish, Telugu, Bengali, Marathi, Spanish) and normalize concepts while preserving `original_complaint` verbatim (`backend/app/services/multilingual.py`).
  5. Run Scikit-learn TF-IDF + clinical numeric `CalibratedClassifierCV` triage & department classifiers (`backend/app/services/ml_model.py`).
  6. Combine rule-directed and ML department recommendations.
  7. Extract matched red-flag symptoms.
  8. Apply mandatory safety escalation (ML can never downgrade a triggered emergency rule) and **Abstention** (`"Cannot safely assess — send to nurse now."`) when essential vitals are missing, vitals are invalid, complaint is ambiguous, or confidence is below threshold.
  9. Persist assessment, emergency alert, priority-FIFO queue entry, and audit log atomically.

---

## Setup & Installation

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **PostgreSQL 16**:
  - **Option A (Docker Compose)**: Run `docker compose up -d postgres` using the provided [`docker-compose.yml`](./docker-compose.yml) and set `DATABASE_URL=postgresql+psycopg2://hc01_user:hc01_dev_password@localhost:5432/hc01_opd` in `.env`.
  - **Option B (Zero-Docker Local PostgreSQL)**: Leave `DATABASE_URL=pgserver://local` (default) to auto-provision persistent local PostgreSQL 16.2 via `pgserver` stored in `backend/pgdata`.

### 1. Environment Configuration
Copy `.env.example` to `.env` in `backend/` (or repository root) and set a strong `JWT_SECRET_KEY` for non-development deployments:
```powershell
Copy-Item .env.example backend\.env
```

### 2. Backend Setup & Run
```powershell
cd backend
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
*Note: On Windows environments with Application Control policies blocking `Scripts\pip.exe` or `uvicorn.exe`, invoke via `python -m pip`, `python -m alembic`, `python -m uvicorn`, and `python -m pytest`.*

Backend endpoints:
- API Docs (Swagger): `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

### 3. Frontend Setup & Run
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite proxies `/api` and `/ws` directly to `http://127.0.0.1:8000`.

### 4. Demo Credentials (Development Mode Only)
| Role | Username | Password | Permissions |
| --- | --- | --- | --- |
| **Nurse** | `nurse` | `Nurse@OPD2026` | Patient registration, pre-assessment edit, AI triage, queue transitions, alert clinical resolution, read-only rules/analytics |
| **Admin** | `admin` | `Admin@OPD2026` | Full nurse permissions + clinical rule CRUD/import, ML retraining, evaluation/arrival CSV upload, settings & staff management |

---

## Automated Testing

Run the backend test suite (includes PostgreSQL persistence across restart, emergency overrides, abstention, multilingual preservation, queue priority + FIFO, asymmetric evaluation, and RBAC):
```powershell
cd backend
python -m pytest -v
```

Run frontend type-check and production bundle:
```powershell
cd frontend
npm run build
```
