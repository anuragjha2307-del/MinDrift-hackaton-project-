# BriefReady — Architecture & Data Contracts (BR-SED-2027-V1.0)

**Document Authority:** Team Mindrift — Anurag Jha (Product Lead & System Architect)  
**Baseline:** `BR-SED-2027-V1.0`  
**Design Principle:** *AI helps interpret language; deterministic validation rules and human review prevent assumptions from becoming facts.*

---

## 1. Repository Layout

```text
briefready/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # FastAPI entry point, CORS, routes, HTTP 422 handlers
│   │   ├── schemas.py           # Strict Pydantic v2 data contracts
│   │   ├── analyzer.py          # Multi-provider LLM engine (Groq/Gemini/Ollama/Fallback)
│   │   ├── validator.py         # Substring quote verifier, core field injector, Risk Scorer
│   │   └── simulator.py         # Client Persona Reply simulator & re-analysis diff
│   ├── tests/
│   │   └── test_validator.py    # Mandatory QA matrix (TC-01 through TC-04 + edge cases)
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── src/
│       ├── data/
│       │   └── sampleTemplates.js    # Canonical pre-loaded SaaS demo templates
│       ├── pages/
│       │   ├── HomePage.jsx          # Conversion-grade B2B SaaS landing page
│       │   └── WorkspacePage.jsx     # Interactive BriefReady analysis workspace
│       ├── components/
│       │   ├── Navbar.jsx            # Glassmorphic sticky header & geometric logo
│       │   ├── Footer.jsx            # SaaS footer with system status & credits
│       │   ├── AmbiguityHeatmap.jsx  # Inline vague-modifier highlighter & tooltips
│       │   ├── RiskMeter.jsx         # Precision SVG radial risk gauge (0–100)
│       │   ├── StatusBoard.jsx       # Tabbed Three-Status Review cards
│       │   └── BriefEditor.jsx       # Split-tab Brief, Questions & Simulator modal
│       ├── App.jsx                   # Hash-synced view router (Home <-> Workspace)
│       ├── main.jsx
│       └── index.css
├── ARCHITECTURE_CONTRACTS.md
├── .env.example
└── QA_VERIFICATION_SUMMARY.md
```

---

## 1.1 SaaS Application Routing & Sample Templates

| Route | Component | Purpose |
| :--- | :--- | :--- |
| `#/` | `HomePage.jsx` | SaaS marketing landing page: Hero with interactive live preview card, Problem vs. Clarity strip, 6-card Bento feature showcase, 3-step workflow, clickable scenario launcher, and obsidian CTA banner. |
| `#/workspace` | `WorkspacePage.jsx` | Interactive BriefReady workspace with breadcrumb navigation (`← Back to Home`), sample preset switcher pills, Cloud/Local Privacy Mode toggle, Risk Meter, Ambiguity Heatmap, Status Board, Brief Editor, Follow-Up Questions tab, Share Magic Link modal, and Client Persona Simulator modal. |
| `#/magic/<token>` | `MagicLinkPage.jsx` | FR-10 Zero-Login Client Clarification page exposing ONLY `MISSING`/`UNCLEAR` items backed by SQLite persistence (`backend/app/magic_links.py`), token expiry, and automatic deterministic brief updates upon submission. |

### Canonical Pre-Loaded Sample Templates
1. **Vague Website Request** — `"Build a modern website quickly."` (TC-01 canonical demo, `HIGH` risk `88/100`).
2. **Mobile App MVP Chat** — Realistic informal Slack/WhatsApp message requesting a `"simple, user-friendly"` iOS/Android booking app MVP `"ASAP"` with unstated budget and content owner.
3. **E-Commerce Redesign Email** — Client email requesting a `"sleek"` online store redesign with checkout/Stripe billing and `"affordable"` budget cues, omitting exact launch date and asset ownership.
4. **Complete Website Spec** — ~190-word fully specified brief covering all 5 mandatory core categories (`LOW` risk `0/100`, `0` critical questions).

---

## 2. Canonical JSON Data Contracts

### 2.1 Request: `POST /api/v1/analyze`

```json
{
  "raw_message": "Build a modern website quickly.",
  "mode": "cloud"
}
```

| Field | Type | Constraints |
| :--- | :--- | :--- |
| `raw_message` | `string` | Required, trimmed length `1..10000`, must contain at least one alphanumeric character (reject whitespace-only or special-character-only strings with HTTP `422`). |
| `mode` | `"cloud" \| "local"` | Optional, default `"cloud"`. `"local"` enforces offline Ollama inference (or deterministic local fallback if Ollama is unreachable) with zero third-party egress. |
| `provider` | `"auto" \| "groq" \| "gemini" \| "ollama" \| "fallback"` | Optional, default `"auto"`. Allows explicit provider override while respecting `mode: "local"`. |

### 2.2 Response: `AnalysisResponse`

Canonical fields required by `BR-SED-2027-V1.0` Section 4.3, plus strictly typed additive fields powering the UI visualizers and audit trail:

```json
{
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "risk_score": 94,
  "risk_level": "HIGH",
  "items": [
    {
      "id": "item_01",
      "category": "Deliverables",
      "label": "Website",
      "status": "CONFIRMED",
      "source_quote": "Build a modern website quickly.",
      "clarification_needed": null
    },
    {
      "id": "item_02",
      "category": "Design Style",
      "label": "Modern aesthetic",
      "status": "UNCLEAR",
      "source_quote": "modern website",
      "clarification_needed": "Do you have reference websites or brand guidelines?"
    },
    {
      "id": "item_03",
      "category": "Content Owner",
      "label": "Copywriting & Media Assets",
      "status": "MISSING",
      "source_quote": null,
      "clarification_needed": "Will your team provide the text and images, or should we include content creation?"
    }
  ],
  "draft_brief_markdown": "## Project Brief\n- **Deliverables:** Website (Confirmed)\n- **Deadline:** [TO BE CONFIRMED]",
  "vague_modifiers": [
    {
      "term": "modern",
      "start_index": 8,
      "end_index": 14,
      "severity": "medium",
      "risk_reason": "Subjective aesthetic term; causes revision loops without visual references."
    }
  ],
  "follow_up_questions": [
    {
      "id": "q_01",
      "priority": 1,
      "category": "Deadline",
      "related_item_id": "item_04",
      "question": "What exact launch date or sprint timeline do you need?"
    }
  ],
  "risk_breakdown": {
    "missing_core_fields": 4,
    "unclear_items": 2,
    "vague_modifiers": 2,
    "formula": "min(100, (Missing_Core_Fields * 18) + (Unclear_Items * 12) + (Vague_Modifiers * 5))"
  },
  "validation_warnings": [],
  "provider_used": "deterministic-fallback",
  "mode": "cloud"
}
```

### 2.3 Strict Status Enumeration (`RequirementStatus`)

| Status | Rule |
| :--- | :--- |
| `CONFIRMED` | Explicitly stated in `raw_message`. MUST carry a non-empty `source_quote` verified verbatim (case-insensitive whitespace-normalized substring) inside `raw_message`. |
| `UNCLEAR` | Mentioned using subjective, vague, or incomplete language. MUST carry a verified verbatim `source_quote` and a concrete `clarification_needed`. |
| `MISSING` | Critical project detail omitted from `raw_message` (or downgraded due to fabricated/unverifiable `source_quote`). `source_quote` MUST be `null`, and `clarification_needed` MUST be non-empty. |

### 2.4 Request & Response: `POST /api/v1/simulate-reply`

Request:
```json
{
  "original_message": "Build a modern website quickly.",
  "persona": "strict_budget",
  "questions": [
    {
      "id": "q_01",
      "priority": 1,
      "category": "Budget",
      "question": "What is your target budget range?"
    }
  ],
  "previous_analysis": { "...": "optional prior AnalysisResponse for live diff" },
  "mode": "cloud"
}
```

Supported `persona` values:
- `"indecisive_founder"` — Indecisive Founder (adds tentative preferences while keeping some items fuzzy)
- `"strict_budget"` — Strict Budget Client (locks budget cap, MVP scope, and cost boundaries)
- `"non_tech_stakeholder"` — Non-Tech Stakeholder (explains business goals plainly, defers technical choices)

Response includes:
- `persona`: normalized persona identifier
- `persona_label`: display name
- `simulated_reply`: in-character client reply answering the follow-up questions
- `combined_message`: merged original request + client reply fed into re-analysis
- `updated_analysis`: full validated `AnalysisResponse` on `combined_message`
- `diff`: `{ risk_before, risk_after, risk_delta, resolved_items, newly_unclear_items, still_missing_items }`

---

## 3. Deterministic Scope Creep Risk Score Specification

```text
Risk_Score = min(100, (Missing_Core_Fields * 18) + (Unclear_Items * 12) + (Vague_Modifiers * 5))
```

### 3.1 Five Mandatory Core Categories
Every `AnalysisResponse.items` array MUST contain at least one item mapping to each mandatory core category (injected automatically under `MISSING` if omitted by the LLM):

1. `Deliverables` (aliases accepted during normalization: `deliverable`, `product`, `project type`, `output`)
2. `Page/Feature Scope` (aliases: `page scope`, `feature scope`, `scope`, `features`, `pages`, `functional scope`)
3. `Deadline` (aliases: `timeline`, `schedule`, `launch date`, `due date`, `delivery date`)
4. `Budget` (aliases: `cost`, `pricing`, `investment`, `funding`)
5. `Content Owner` (aliases: `content ownership`, `assets`, `copywriting`, `media`, `branding owner`)

### 3.2 Risk Level Thresholds

| Score Range | `risk_level` | Operational Guidance |
| :--- | :--- | :--- |
| `0 – 30` | `LOW` | Ready to quote and begin execution. |
| `31 – 65` | `MODERATE` | Minor clarifications required before locking timeline. |
| `66 – 100` | `HIGH` | Severe ambiguity; high probability of rework if started immediately. |

### 3.3 Substring Quote Verification Invariant
1. Normalize both `source_quote` and `raw_message` by collapsing consecutive whitespace to a single space, stripping outer whitespace, and lowercasing.
2. For any item with status `CONFIRMED` or `UNCLEAR`:
   - If `source_quote` is empty/null OR the normalized quote is NOT a substring of the normalized `raw_message`:
     - Record an explicit audit warning in `validation_warnings`.
     - Strip `source_quote` to `null`.
     - If the item maps to a mandatory Core Category, downgrade status to `MISSING` and populate a targeted `clarification_needed`.
     - Otherwise, downgrade status to `MISSING` (resetting unverified claims so fabricated budgets like `"$500"` can never enter `CONFIRMED` or the draft brief).
3. `draft_brief_markdown` is deterministically synthesized from validated `CONFIRMED` items ONLY; every `UNCLEAR` or `MISSING` field is explicitly rendered as `[TO BE CONFIRMED]`.

---

## 4. Environment Configuration & Zero-Cost Policy

- Zero paid dependencies or proprietary SaaS services.
- Free-tier cloud options: Groq (`llama-3.3-70b-versatile`) and Google Gemini Flash (`gemini-2.0-flash`).
- Offline/local option: Ollama (`OLLAMA_BASE_URL`, default `http://localhost:11434`, model `llama3`).
- Resilient fallback: If no API keys are set or Ollama is offline, `analyzer.py` executes a deterministic rule-based parser so the prototype always stays operational.

