# BriefReady — Turn Vague Client Messages into Locked, Reviewable Project Briefs

[![Frontend](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite%20%2B%20Tailwind-0f172a.svg)]()
[![Backend](https://img.shields.io/badge/Backend-Python%20FastAPI%20%2B%20Pydantic%20v2-0d9488.svg)]()
[![Tests](https://img.shields.io/badge/Tests-88%20Passed%20%7C%2098%25%20Coverage-10b981.svg)]()
[![Spec](https://img.shields.io/badge/Baseline-BR--SED--2027--V1.0-f59e0b.svg)]()

> **BriefReady** is a production-grade AI-assisted scope validation engine with deterministic schema guardrails, verbatim substring quote verification, and interactive ambiguity analysis. It transforms vague client requests (e.g., *"Build a modern website quickly."*) into auditable, review-ready project briefs without hallucinating missing scope.

---

## Core & Differentiating Features (`FR-01` – `FR-10`)

- **SaaS Home Page & Live Workspace (`#/` ↔ `#/workspace`):** Conversion-grade landing page with an interactive Hero Preview Card, Problem vs. Clarity strip, 6-card Bento Feature Showcase, 3-step workflow, and 4 realistic 1-click sample presets (*Vague Website*, *Mobile App MVP*, *E-Commerce Email*, *Complete Spec*).
- **Three-Status Classification (`CONFIRMED` / `UNCLEAR` / `MISSING`):** Strictly separates verified facts from subjective cues and omitted core requirements (`Deliverables`, `Page/Feature Scope`, `Deadline`, `Budget`, `Content Owner`).
- **Zero-Hallucination Verbatim Quote Verifier:** Every `CONFIRMED` or `UNCLEAR` item must pass a normalized substring check against the raw client message; fabricated quotes are automatically stripped and reset to `MISSING` with an audit warning.
- **Live Ambiguity Heatmap:** Highlights vague modifiers (`"modern"`, `"quickly"`, `"simple"`, `"ASAP"`, `"user-friendly"`, etc.) inline with interactive hover & keyboard-focus risk tooltips.
- **Deterministic Scope Creep Risk Meter (0–100):**
  ```text
  Risk_Score = min(100, (Missing_Core_Fields * 18) + (Unclear_Items * 12) + (Vague_Modifiers * 5))
  ```
  - `0 – 30` (**LOW**): Ready to quote and execute.
  - `31 – 65` (**MODERATE**): Clarifications needed before locking timeline.
  - `66 – 100` (**HIGH**): Severe ambiguity; high rework risk.
- **Brief Studio & Prioritized Questions:** 3-tab right panel (**Editable Brief**, **Follow-Up Questions** with individual 1-click copy, and safe pure-React **Preview Checklist**) auto-populated strictly with Confirmed facts and `[TO BE CONFIRMED]` placeholders.
- **Client Persona Simulator (`FR-09`):** Stress-test follow-up questions against *Indecisive Founder*, *Strict Budget Client*, or *Non-Tech Stakeholder* and preview live before/after risk diffs.
- **Zero-Login Client Magic Link (`FR-10`):** Temporary unguessable `#/magic/<token>` shareable link backed by stdlib SQLite (`backend/app/magic_links.py`) exposing *only* `MISSING`/`UNCLEAR` items with expiry (`410`), duplicate-submit guard (`409`), and automatic deterministic brief updates.
- **Cloud / Local Privacy Mode Toggle:** Supports free-tier **Groq** (`llama-3.3-70b-versatile`), **Google Gemini Flash** (`gemini-2.0-flash`), **100% offline Local Ollama** (`llama3`), and a zero-dependency deterministic fallback parser so demos never crash even without API keys.

---

## Project Structure

```text
briefready/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI server, CORS, HTTP 422 handlers & routes
│   │   ├── schemas.py           # Strict Pydantic v2 data contracts
│   │   ├── analyzer.py          # Multi-provider LLM engine + deterministic fallback
│   │   ├── validator.py         # Substring quote verifier & Risk Score engine
│   │   ├── simulator.py         # Client Persona reply simulator & diff engine
│   │   └── magic_links.py       # FR-10 SQLite zero-login magic link store
│   ├── tests/
│   │   ├── test_validator.py    # Mandatory QA matrix (TC-01 through TC-04)
│   │   ├── test_comprehensive.py# Unit, white-box, black-box & integration tests
│   │   └── test_magic_links.py  # FR-10 lifecycle & edge-case tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── data/
│   │   │   └── sampleTemplates.js
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   ├── WorkspacePage.jsx
│   │   │   └── MagicLinkPage.jsx
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── AmbiguityHeatmap.jsx
│   │   │   ├── RiskMeter.jsx
│   │   │   ├── StatusBoard.jsx
│   │   │   └── BriefEditor.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   └── package.json
├── ARCHITECTURE_CONTRACTS.md
├── QA_VERIFICATION_SUMMARY.md
└── .env.example
```

---

## Local Setup (100% Free & Open-Source)

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate  |  macOS/Linux: source venv/bin/activate
pip install -r requirements.txt

# Optional: configure free-tier LLM keys (falls back deterministically if blank)
cp ../.env.example .env

uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health and configured provider readiness |
| `POST` | `/api/v1/analyze` | Extract requirements, verify quotes verbatim, score risk |
| `POST` | `/api/v1/simulate-reply` | Simulate an in-character client reply and compute diff |
| `POST` | `/api/v1/magic-links` | Create a temporary zero-login client clarification link |
| `GET` | `/api/v1/magic-links/{token}` | Fetch open `MISSING`/`UNCLEAR` questions or submitted diff |
| `POST` | `/api/v1/magic-links/{token}/submit` | Submit client answers and re-analyze brief deterministically |

---

## Verification

```bash
# Run full automated suite (88 tests, 98% coverage)
python -m pytest backend/tests -v --cov=backend/app --cov-report=term-missing

# Production frontend build
cd frontend && npm run build
```

See [QA_VERIFICATION_SUMMARY.md](QA_VERIFICATION_SUMMARY.md) and [ARCHITECTURE_CONTRACTS.md](ARCHITECTURE_CONTRACTS.md) for full details.

---

## Team Mindrift
- **Anurag Jha** — Product Lead & System Architect
- **Mohit Kumar Baghel** — Frontend & UX Engineer
- **Tarun Sisodiya** — Backend & API Engineer
- **Krishna Kumar Sharma** — AI & QA Integration Engineer
