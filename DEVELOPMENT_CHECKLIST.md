# HC-01 Development Checklist

## Phase 1: Workspace Inspection & Architecture
- [x] Inspect workspace and available local runtimes (`Python 3.11.6`, `Node v26.13.1`, `npm 11.20.0`)
- [x] Verify PostgreSQL runtime capability (`pgserver` PostgreSQL 16.2 + `psycopg2-binary`)
- [x] Verify `scikit-learn` and `pandas` availability
- [x] Produce `ARCHITECTURE.md` and `implementation_plan.md`

## Phase 2: Project Scaffolding
- [x] Scaffold `backend/` structure, `requirements.txt`, `.env.example`, Alembic config
- [x] Scaffold `frontend/` Vite + React + TypeScript + Tailwind + dependencies

## Phase 3: Database & Core APIs
- [x] Implement SQLAlchemy models (10 core tables) and Alembic initial migration
- [x] Implement idempotent seed script with demo/unvalidated labels
- [x] Implement JWT authentication, `bcrypt` hashing, RBAC (`admin`, `nurse`), and Audit Log writer
- [x] Implement Patient Registration, pre-assessment Edit, Vital Signs, Patient Records, and Dashboard APIs

## Phase 4: Clinical Rules, Multilingual & AI/ML Triage Engine
- [x] Implement multilingual language detector & complaint normalizer (preserving original complaint)
- [x] Implement deterministic Clinical Rule Engine (`clinical_rules` DB-backed + importable)
- [x] Generate synthetic strictly-split train/val/test dataset and train Scikit-learn triage & department models
- [x] Implement 9-step Triage Engine with mandatory emergency override & `"Cannot safely assess — send to nurse now."` abstention

## Phase 5: Live Queue, Alerts & Analytics/Simulation
- [x] Implement Priority + FIFO queue service + WebSocket live updates
- [x] Implement non-dismissible Emergency Alerts requiring authorized clinical action
- [x] Implement Asymmetric (~20x under-triage penalty) Evaluation Engine (no hidden-label leakage)
- [x] Implement Arrival-Log Waiting-Time Simulator (FCFS vs Priority; simulated vs measured separation)

## Phase 6: Enterprise Hospital Command-Center Frontend
- [x] Build navigation shell, auth login, role guards, persistent unvalidated-dev disclaimer banner
- [x] Build all 10 application pages with real backend integration and no dead buttons

## Phase 7: Automated Testing
- [x] Write and run comprehensive `pytest` suite covering all 10 test modules + DB persistence (`10 passed`)
- [x] Run TypeScript check (`tsc -b`) and Vite production build (`vite build`)

## Phase 8: Full-Stack Execution & Verification
- [x] Start PostgreSQL, backend API (`http://127.0.0.1:8000`), and frontend dev server (`http://127.0.0.1:5173`)
- [x] Verify end-to-end registration, triage override, queue, alerts, analytics, and persistence across backend restart
- [x] Finalize `README.md` with exact setup, run, and test instructions
