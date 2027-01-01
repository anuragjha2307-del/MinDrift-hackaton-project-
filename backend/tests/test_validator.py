"""Mandatory QA verification test suite for BriefReady (BR-SED-2027-V1.0 Section 5.1).

Covers:
- TC-01: Ultra-vague prompt ("Build a modern website quickly.") -> Risk > 75.
- TC-02: Hallucination rejection (fabricated quote/budget "$500" reset to MISSING).
- TC-03: Complete specification (~200-word brief) -> All core fields CONFIRMED, Risk < 20.
- TC-04: Empty / whitespace / symbol-only input -> HTTP 422 validation error with guidance.
Plus edge-case tests for quote normalization, completeness injection, risk clamping,
privacy mode isolation, and the Client Persona Simulator.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure backend/ is importable regardless of pytest invocation cwd
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.analyzer import analyze_raw_message, deterministic_extract_items
from app.main import app
from app.schemas import RawLLMItem, RequirementStatus, RiskLevel
from app.validator import (
    CORE_CATEGORIES,
    compute_risk_score,
    detect_vague_modifiers,
    validate_analysis_payload,
    verify_source_quote,
)

client = TestClient(app)


# ---------------------------------------------------------------------------
# TC-01: Ultra-Vague Prompt
# ---------------------------------------------------------------------------
def test_tc01_ultra_vague_prompt() -> None:
    """TC-01: 'Build a modern website quickly.' -> Website=CONFIRMED, Modern/Quickly=UNCLEAR, Risk > 75."""
    raw = "Build a modern website quickly."
    response = client.post(
        "/api/v1/analyze",
        json={"raw_message": raw, "mode": "cloud", "provider": "fallback"},
    )
    assert response.status_code == 200
    data = response.json()

    items_by_cat = {}
    for item in data["items"]:
        items_by_cat.setdefault(item["category"], []).append(item)

    # Website deliverable must be CONFIRMED with verbatim quote
    deliverables = items_by_cat.get("Deliverables", [])
    assert any(i["status"] == "CONFIRMED" and i["source_quote"] for i in deliverables)

    # Modern & Quickly must be UNCLEAR
    unclear_quotes = " ".join(
        (i["source_quote"] or "").lower()
        for i in data["items"]
        if i["status"] == "UNCLEAR"
    )
    assert "modern" in unclear_quotes
    assert "quickly" in unclear_quotes

    # Page/Feature Scope, Budget, and Content Owner must be MISSING
    assert all(i["status"] == "MISSING" for i in items_by_cat["Page/Feature Scope"])
    assert all(i["status"] == "MISSING" for i in items_by_cat["Budget"])
    assert all(i["status"] == "MISSING" for i in items_by_cat["Content Owner"])

    # Risk must be strictly > 75 and HIGH
    assert data["risk_score"] > 75
    assert data["risk_level"] == RiskLevel.HIGH.value
    assert "[TO BE CONFIRMED]" in data["draft_brief_markdown"]


# ---------------------------------------------------------------------------
# TC-02: Hallucination Rejection
# ---------------------------------------------------------------------------
def test_tc02_hallucination_rejection_resets_budget_to_missing() -> None:
    """TC-02: Prompt mentions no budget, LLM hallucinates '$500' -> quote stripped & reset to MISSING."""
    raw = "Build a landing page for our coffee roastery with a contact form."
    hallucinated_llm_items = [
        RawLLMItem(
            category="Deliverables",
            label="Landing Page",
            status="CONFIRMED",
            source_quote="landing page for our coffee roastery",
            clarification_needed=None,
        ),
        RawLLMItem(
            category="Budget",
            label="$500 fixed budget",
            status="CONFIRMED",
            source_quote="$500",  # Fabricated — does NOT exist in raw prompt!
            clarification_needed=None,
        ),
    ]

    result = validate_analysis_payload(
        raw_items=hallucinated_llm_items,
        raw_message=raw,
        provider_used="simulated-hallucinating-llm",
    )

    budget_items = [i for i in result.items if i.category == "Budget"]
    assert len(budget_items) == 1
    assert budget_items[0].status == RequirementStatus.MISSING
    assert budget_items[0].source_quote is None
    assert budget_items[0].clarification_needed is not None

    # Audit warning must explicitly record the guardrail trigger
    assert any("Hallucination guardrail" in w and "$500" in w for w in result.validation_warnings)
    # Fabricated budget must NEVER leak into the draft brief
    assert "$500" not in result.draft_brief_markdown
    assert "**Budget:** [TO BE CONFIRMED]" in result.draft_brief_markdown


# ---------------------------------------------------------------------------
# TC-03: Complete Specification
# ---------------------------------------------------------------------------
def test_tc03_complete_specification_low_risk() -> None:
    """TC-03: Detailed ~200-word spec with all core fields -> all CONFIRMED, Risk < 20, zero critical questions."""
    complete_brief = (
        "Build a 5-page marketing website (Home, Features, Pricing, About, Contact) using React "
        "and Tailwind CSS with a contact form, newsletter signup, and blog CMS powered by headless "
        "Markdown files. The site requires responsive layouts verified on iOS Safari, Android Chrome, "
        "and desktop Chrome, plus GA4 analytics tracking for form submissions and button clicks. "
        "Each page must follow the approved Figma wireframes and typography tokens shared in the "
        "project folder. Include automated Lighthouse checks targeting performance score 90 or higher "
        "and WCAG AA keyboard focus states across navigation, forms, and footer links. "
        "Hard launch deadline is July 15, 2027, with staging review scheduled for July 1, 2027 and "
        "final deployment to Vercel on July 14, 2027. "
        "Approved fixed budget is $4,500 USD paid in two milestones: 50 percent at kickoff and "
        "50 percent upon staging acceptance. "
        "Our marketing team (Sarah Chen) will provide all final copywriting, logos, photography, "
        "and legal privacy policy text by June 20, 2027 so engineering can integrate assets without "
        "waiting on drafts. Post-launch handoff includes a 30-minute walkthrough video and repository "
        "documentation covering environment variables and deployment steps."
    )

    # Confirm the fixture is ~190-220 words as specified by TC-03
    assert len(complete_brief.split()) >= 170

    response = client.post(
        "/api/v1/analyze",
        json={"raw_message": complete_brief, "mode": "cloud", "provider": "fallback"},
    )
    assert response.status_code == 200
    data = response.json()

    items_by_cat = {}
    for item in data["items"]:
        items_by_cat.setdefault(item["category"], []).append(item)

    # All 5 mandatory core fields must be CONFIRMED with verified verbatim quotes
    for core_cat in CORE_CATEGORIES:
        assert core_cat in items_by_cat, f"Missing mandatory category: {core_cat}"
        assert any(
            i["status"] == "CONFIRMED" and i["source_quote"] for i in items_by_cat[core_cat]
        ), f"Core category '{core_cat}' was not confirmed."

    assert data["risk_score"] < 20
    assert data["risk_level"] == RiskLevel.LOW.value
    assert data["follow_up_questions"] == []


# ---------------------------------------------------------------------------
# TC-04: Empty / Whitespace / Special-Character Input -> HTTP 422
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    "bad_input",
    [
        "",
        "   ",
        "\n\t  \r\n",
        "!!! ??? --- ...",
        "@@@###$$$%%%",
    ],
)
def test_tc04_empty_and_malformed_input_returns_422(bad_input: str) -> None:
    """TC-04: Empty, whitespace-only, or symbol-only requests must return HTTP 422 with guidance."""
    response = client.post("/api/v1/analyze", json={"raw_message": bad_input, "mode": "cloud"})
    assert response.status_code == 422
    body = response.json()
    assert body["error"] == "VALIDATION_ERROR"
    assert body["message"]
    assert body["guidance"]


# ---------------------------------------------------------------------------
# Additional Guardrail, Formula & Integration Tests
# ---------------------------------------------------------------------------
def test_oversized_input_rejected_with_422() -> None:
    """FR-01: Requests exceeding 10,000 characters must fail validation cleanly with HTTP 422."""
    huge = "Build a website " * 700  # > 11,000 characters
    response = client.post("/api/v1/analyze", json={"raw_message": huge, "mode": "cloud"})
    assert response.status_code == 422


def test_core_category_completeness_injection() -> None:
    """NFR-02: Omitted mandatory core categories must be injected under MISSING."""
    result = validate_analysis_payload(raw_items=[], raw_message="Hello world project.")
    present = {item.category for item in result.items}
    assert set(CORE_CATEGORIES).issubset(present)
    assert all(item.status == RequirementStatus.MISSING for item in result.items)
    assert len(result.validation_warnings) == len(CORE_CATEGORIES)


def test_substring_verifier_normalizes_case_and_whitespace() -> None:
    raw = "Build   a\nModern   Website."
    assert verify_source_quote("build a modern website", raw) is True
    assert verify_source_quote("build an iOS app", raw) is False
    assert verify_source_quote("   ", raw) is False
    assert verify_source_quote(None, raw) is False


def test_risk_score_formula_and_cap() -> None:
    score, level = compute_risk_score(missing_core_fields=5, unclear_items=4, vague_modifier_count=5)
    assert score == 100
    assert level == RiskLevel.HIGH

    low_score, low_level = compute_risk_score(missing_core_fields=0, unclear_items=1, vague_modifier_count=1)
    assert low_score == 17
    assert low_level == RiskLevel.LOW

    mod_score, mod_level = compute_risk_score(missing_core_fields=2, unclear_items=1, vague_modifier_count=0)
    assert mod_score == 48
    assert mod_level == RiskLevel.MODERATE


def test_vague_modifier_exact_spans() -> None:
    raw = "Build a modern website quickly and keep it user-friendly."
    mods = detect_vague_modifiers(raw)
    terms = [m.term.lower() for m in mods]
    assert "modern" in terms
    assert "quickly" in terms
    assert "user-friendly" in terms
    for mod in mods:
        assert raw[mod.start_index : mod.end_index] == mod.term


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "providers_configured" in body
    assert body["providers_configured"]["deterministic_fallback"] is True


@pytest.mark.parametrize(
    "persona",
    ["indecisive_founder", "strict_budget", "non_tech_stakeholder"],
)
def test_simulate_reply_endpoint_all_personas(persona: str) -> None:
    """FR-09: Client Persona Simulator returns reply, re-analyzed brief, and valid risk diff."""
    initial = client.post(
        "/api/v1/analyze",
        json={"raw_message": "Build a modern website quickly.", "mode": "cloud", "provider": "fallback"},
    ).json()

    sim_resp = client.post(
        "/api/v1/simulate-reply",
        json={
            "original_message": "Build a modern website quickly.",
            "persona": persona,
            "questions": [
                {
                    "id": q["id"],
                    "priority": q["priority"],
                    "category": q["category"],
                    "question": q["question"],
                }
                for q in initial["follow_up_questions"]
            ],
            "previous_analysis": initial,
            "mode": "cloud",
            "provider": "fallback",
        },
    )
    assert sim_resp.status_code == 200
    sim_data = sim_resp.json()
    assert sim_data["persona"] == persona
    assert sim_data["simulated_reply"]
    assert sim_data["diff"]["risk_before"] == initial["risk_score"]
    assert sim_data["diff"]["risk_after"] == sim_data["updated_analysis"]["risk_score"]
    assert (
        sim_data["diff"]["risk_delta"]
        == sim_data["diff"]["risk_after"] - sim_data["diff"]["risk_before"]
    )
    if persona == "strict_budget":
        assert sim_data["diff"]["risk_delta"] < 0


@pytest.mark.asyncio
async def test_local_privacy_mode_never_invokes_cloud(monkeypatch: pytest.MonkeyPatch) -> None:
    """NFR-03: Local Privacy Mode must never invoke Groq or Gemini even if keys exist."""
    monkeypatch.setenv("GROQ_API_KEY", "fake-key-should-not-be-used")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key-should-not-be-used")
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:9")  # guaranteed unreachable port

    result = await analyze_raw_message(
        raw_message="Build a modern website quickly.",
        mode="local",
        provider="auto",
    )
    assert result.mode == "local"
    assert result.provider_used == "deterministic-fallback"
    assert result.risk_score > 75

