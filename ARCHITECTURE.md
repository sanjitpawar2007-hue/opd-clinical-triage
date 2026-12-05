# HC-01 — AI Powered OPD Triage Assistant Architecture

## Overview
HC-01 is a full-stack Hospital Outpatient Department (OPD) Triage & Command-Center system engineered with clinical safety guardrails, deterministic emergency overrides, explicit abstention handling, multilingual complaint normalization, priority-FIFO queue orchestration, and asymmetric clinical risk evaluation.

## Clinical Validation Notice
Unless an official clinical domain primer, triage scale, training dataset, and hospital arrival log are imported into the platform:
- All pre-loaded vital thresholds and red-flag rules are labeled **`DEV_ONLY_UNVALIDATED`**.
- ML triage probabilities and synthetic calibration scores are labeled **`UNVALIDATED_DEV_ONLY`** and are never treated as clinically validated confidence.
- Queue waiting-time reduction benchmarks from arrival logs are explicitly separated into **Simulated Estimates** vs. **Measured Live Results**.

## Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Lucide React, Recharts, React Router, Axios, React Hook Form + Zod.
- **Backend**: Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 (`psycopg2-binary` + persistent local `pgserver` fallback when no external `DATABASE_URL` is provided), Scikit-learn, Pandas, Pytest.

## Module Map
- **Backend (`backend/app/`)**:
  - `core/`: Config, JWT/bcrypt security, PostgreSQL session & persistent local cluster management.
  - `models/`: `users`, `departments`, `patients`, `vital_signs`, `triage_assessments`, `emergency_alerts`, `queue_entries`, `clinical_rules`, `audit_logs`, `system_settings`.
  - `services/`: `multilingual.py`, `rule_engine.py`, `ml_model.py`, `triage_engine.py`, `queue_service.py`, `evaluation_service.py`, `queue_simulator.py`, `audit_service.py`.
  - `api/routes/`: `auth`, `dashboard`, `patients`, `triage`, `queue`, `alerts`, `rules`, `analytics`, `audit_logs`, `settings`, `ws`.
- **Frontend (`frontend/src/`)**:
  - 10 enterprise modules: Dashboard, Patient Registration, AI Triage Assessment, Live Patient Queue, Patient Records, Analytics & Evaluation, Emergency Alerts, Clinical Rules, Settings, Audit Logs + Login & RBAC guard.
