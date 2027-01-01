"""Deterministic validation guardrails, substring quote verifier, and Risk Scorer.

Enforces all BR-SED-2027-V1.0 invariants:
1. Substring Quote Verifier — strips fabricated quotes and resets items to MISSING.
2. Core Category Completeness — guarantees all 5 mandatory core categories exist.
3. Vague Modifier Detection — exact character spans for the Ambiguity Heatmap.
4. Deterministic Scope Creep Risk Score — objective 0–100 weighted formula.
5. Grounded Draft Brief Markdown — Confirmed facts only; open items marked [TO BE CONFIRMED].
"""

from __future__ import annotations

import re
import uuid
from typing import Iterable, Optional

from app.schemas import (
    AnalysisResponse,
    FollowUpQuestion,
    InferenceMode,
    RawLLMItem,
    RequirementItem,
    RequirementStatus,
    RiskBreakdown,
    RiskLevel,
    VagueModifier,
)

# Canonical 5 Mandatory Core Categories (BR-SED-2027-V1.0 Section 4.4)
CORE_CATEGORIES: tuple[str, ...] = (
    "Deliverables",
    "Page/Feature Scope",
    "Deadline",
    "Budget",
    "Content Owner",
)

# Default clarification prompts when a mandatory core category is missing or reset
CORE_DEFAULT_METADATA: dict[str, dict[str, str]] = {
    "Deliverables": {
        "label": "Primary Deliverable",
        "clarification": "What exact final deliverable(s) should we build (e.g., marketing website, web app, mobile app, redesign)?",
    },
    "Page/Feature Scope": {
        "label": "Pages & Required Features",
        "clarification": "Which specific pages/screens and core features (forms, auth, CMS, payments, integrations) are in scope?",
    },
    "Deadline": {
        "label": "Target Deadline & Milestones",
        "clarification": "What is your exact target launch date or preferred milestone schedule?",
    },
    "Budget": {
        "label": "Budget Range",
        "clarification": "What is your target budget range or pricing constraint for this project?",
    },
    "Content Owner": {
        "label": "Copywriting & Media Assets",
        "clarification": "Will your team provide final copy, images, and brand assets, or should we include content creation?",
    },
}

# Alias map for normalizing LLM category labels into canonical Core Categories
_CATEGORY_ALIAS_MAP: dict[str, str] = {
    "deliverable": "Deliverables",
    "deliverables": "Deliverables",
    "product": "Deliverables",
    "project type": "Deliverables",
    "output": "Deliverables",
    "page/feature scope": "Page/Feature Scope",
    "page scope": "Page/Feature Scope",
    "feature scope": "Page/Feature Scope",
    "pages": "Page/Feature Scope",
    "features": "Page/Feature Scope",
    "functional scope": "Page/Feature Scope",
    "scope": "Page/Feature Scope",
    "requirements": "Page/Feature Scope",
    "deadline": "Deadline",
    "timeline": "Deadline",
    "schedule": "Deadline",
    "launch date": "Deadline",
    "due date": "Deadline",
    "delivery date": "Deadline",
    "target date": "Deadline",
    "budget": "Budget",
    "cost": "Budget",
    "pricing": "Budget",
    "investment": "Budget",
    "funding": "Budget",
    "fee": "Budget",
    "content owner": "Content Owner",
    "content ownership": "Content Owner",
    "content": "Content Owner",
    "assets": "Content Owner",
    "copywriting": "Content Owner",
    "media": "Content Owner",
    "branding owner": "Content Owner",
    "copy": "Content Owner",
}

# Subjective / vague modifiers flagged in the Ambiguity Heatmap and Risk Scorer
VAGUE_MODIFIER_LEXICON: tuple[tuple[str, str, str], ...] = (
    (
        "asap",
        "high",
        "Creates extreme schedule ambiguity; teams often interpret ASAP as days instead of weeks.",
    ),
    (
        "urgent",
        "high",
        "Signals rush delivery risk without specifying a concrete launch date or overtime budget.",
    ),
    (
        "urgently",
        "high",
        "Signals rush delivery risk without specifying a concrete launch date or overtime budget.",
    ),
    (
        "quickly",
        "high",
        "Unquantified timeline term; can cause missed deadlines and rushed QA without a fixed date.",
    ),
    (
        "fast",
        "medium",
        "Ambiguous term — may mean either rapid delivery speed or page-load performance targets.",
    ),
    (
        "soon",
        "medium",
        "Open-ended timeline expectation that prevents reliable sprint and resource planning.",
    ),
    (
        "modern",
        "medium",
        "Subjective aesthetic descriptor; leads to revision loops without concrete design references.",
    ),
    (
        "sleek",
        "medium",
        "Subjective visual style term that varies widely between stakeholders.",
    ),
    (
        "simple",
        "medium",
        "Often hides unstated workflows (e.g., auth, admin panels, or responsive edge cases).",
    ),
    (
        "easy",
        "medium",
        "Downplays complexity and creates risk of under-scoping backend or UX effort.",
    ),
    (
        "user-friendly",
        "medium",
        "Unmeasurable UX goal without explicit user journeys, accessibility targets, or testing criteria.",
    ),
    (
        "intuitive",
        "medium",
        "Subjective usability claim that requires wireframes or acceptance criteria to verify.",
    ),
    (
        "nice",
        "low",
        "Non-specific quality descriptor; provides no objective sign-off criterion.",
    ),
    (
        "clean",
        "low",
        "Subjective design preference that needs brand guidelines or example sites.",
    ),
    (
        "professional",
        "low",
        "Broad expectation that means different visual and content standards to different teams.",
    ),
    (
        "minimal",
        "low",
        "Unclear whether this refers to visual layout style or stripped-down MVP functionality.",
    ),
    (
        "cheap",
        "high",
        "Implies strict cost sensitivity without providing a dollar cap or trade-off priorities.",
    ),
    (
        "affordable",
        "medium",
        "Subjective budget phrase; different clients anchor vastly different price ranges.",
    ),
    (
        "flexible",
        "medium",
        "Unclear scope or timeline boundaries increase risk of late-stage scope creep.",
    ),
    (
        "scalable",
        "medium",
        "Implies architecture investment without specifying expected traffic, users, or SLAs.",
    ),
    (
        "seamless",
        "medium",
        "Vague integration requirement that conceals edge-case sync, error, and auth complexity.",
    ),
    (
        "amazing",
        "low",
        "Emotional adjective with no testable acceptance criterion.",
    ),
)

_STATUS_RANK: dict[RequirementStatus, int] = {
    RequirementStatus.CONFIRMED: 3,
    RequirementStatus.UNCLEAR: 2,
    RequirementStatus.MISSING: 1,
}


def normalize_whitespace_lower(text: str) -> str:
    """Collapse consecutive whitespace to single spaces, trim, and lowercase for substring checks."""
    return re.sub(r"\s+", " ", text).strip().lower()


def canonicalize_category(category: str) -> str:
    """Map category aliases onto canonical Core Category labels when applicable."""
    cleaned = category.strip()
    if not cleaned:
        return "General"
    return _CATEGORY_ALIAS_MAP.get(cleaned.lower(), cleaned)


def verify_source_quote(source_quote: Optional[str], raw_message: str) -> bool:
    """Return True iff source_quote is non-empty and exists verbatim (normalized) in raw_message."""
    if not source_quote or not isinstance(source_quote, str):
        return False
    norm_quote = normalize_whitespace_lower(source_quote)
    if not norm_quote:
        return False
    norm_message = normalize_whitespace_lower(raw_message)
    return norm_quote in norm_message


def detect_vague_modifiers(raw_message: str) -> list[VagueModifier]:
    """Detect subjective/vague modifiers with exact character offsets inside raw_message."""
    modifiers: list[VagueModifier] = []
    occupied_spans: list[tuple[int, int]] = []

    for term, severity, risk_reason in VAGUE_MODIFIER_LEXICON:
        pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(term)}(?![A-Za-z0-9])", re.IGNORECASE)
        for match in pattern.finditer(raw_message):
            start, end = match.start(), match.end()
            if any(not (end <= s or start >= e) for s, e in occupied_spans):
                continue
            occupied_spans.append((start, end))
            modifiers.append(
                VagueModifier(
                    term=raw_message[start:end],
                    start_index=start,
                    end_index=end,
                    severity=severity,  # type: ignore[arg-type]
                    risk_reason=risk_reason,
                )
            )

    modifiers.sort(key=lambda mod: mod.start_index)
    return modifiers


def compute_risk_score(
    missing_core_fields: int,
    unclear_items: int,
    vague_modifier_count: int,
) -> tuple[int, RiskLevel]:
    """Compute the deterministic Scope Creep Risk Score (0–100) and RiskLevel band.

    Formula (BR-SED-2027-V1.0 Section 4.4):
        Risk_Score = min(100, (Missing_Core_Fields * 18) + (Unclear_Items * 12) + (Vague_Modifiers * 5))
    """
    raw_score = (
        (max(0, missing_core_fields) * 18)
        + (max(0, unclear_items) * 12)
        + (max(0, vague_modifier_count) * 5)
    )
    score = min(100, max(0, raw_score))
    if score <= 30:
        level = RiskLevel.LOW
    elif score <= 65:
        level = RiskLevel.MODERATE
    else:
        level = RiskLevel.HIGH
    return score, level


def _default_clarification_for(category: str, label: str) -> str:
    if category in CORE_DEFAULT_METADATA:
        return CORE_DEFAULT_METADATA[category]["clarification"]
    return f"Please clarify the concrete requirement and acceptance criteria for '{label}'."


def validate_and_enrich_items(
    raw_items: Iterable[RawLLMItem | RequirementItem],
    raw_message: str,
) -> tuple[list[RequirementItem], list[str]]:
    """Run Substring Quote Verification and Core Category Completeness injection."""
    warnings: list[str] = []
    validated: list[RequirementItem] = []

    for index, raw_item in enumerate(raw_items, start=1):
        category = canonicalize_category(raw_item.category)
        label = raw_item.label.strip() or category
        raw_status = (
            raw_item.status
            if isinstance(raw_item.status, RequirementStatus)
            else RequirementStatus(str(raw_item.status).strip().upper())
        )
        quote = raw_item.source_quote.strip() if isinstance(raw_item.source_quote, str) else None
        if quote == "":
            quote = None
        clarification = (
            raw_item.clarification_needed.strip()
            if isinstance(raw_item.clarification_needed, str)
            else None
        )
        if clarification == "":
            clarification = None

        if raw_status in {RequirementStatus.CONFIRMED, RequirementStatus.UNCLEAR}:
            if not verify_source_quote(quote, raw_message):
                quote_display = f"'{quote}'" if quote else "empty quote"
                warnings.append(
                    f"Hallucination guardrail triggered on '{category} — {label}': "
                    f"source_quote {quote_display} was not found verbatim in the client message. "
                    "Quote stripped and status reset to MISSING."
                )
                raw_status = RequirementStatus.MISSING
                quote = None
                clarification = clarification or _default_clarification_for(category, label)

        if raw_status == RequirementStatus.MISSING:
            quote = None
            clarification = clarification or _default_clarification_for(category, label)
        elif raw_status == RequirementStatus.UNCLEAR:
            clarification = clarification or _default_clarification_for(category, label)
        else:
            clarification = None

        validated.append(
            RequirementItem(
                id=f"item_{index:02d}",
                category=category,
                label=label,
                status=raw_status,
                source_quote=quote,
                clarification_needed=clarification,
            )
        )

    # Guarantee every mandatory Core Category exists in items
    present_core_categories = {
        item.category for item in validated if item.category in CORE_CATEGORIES
    }
    next_idx = len(validated) + 1
    for core_cat in CORE_CATEGORIES:
        if core_cat not in present_core_categories:
            defaults = CORE_DEFAULT_METADATA[core_cat]
            warnings.append(
                f"Completeness guardrail injected omitted mandatory category '{core_cat}' as MISSING."
            )
            validated.append(
                RequirementItem(
                    id=f"item_{next_idx:02d}",
                    category=core_cat,
                    label=defaults["label"],
                    status=RequirementStatus.MISSING,
                    source_quote=None,
                    clarification_needed=defaults["clarification"],
                )
            )
            next_idx += 1

    # Re-index sequentially for deterministic stable IDs
    for idx, item in enumerate(validated, start=1):
        item.id = f"item_{idx:02d}"

    return validated, warnings


def count_missing_core_fields(items: list[RequirementItem]) -> int:
    """Count distinct mandatory Core Categories whose strongest status is MISSING."""
    best_status_by_category: dict[str, RequirementStatus] = {}
    for item in items:
        if item.category not in CORE_CATEGORIES:
            continue
        current = best_status_by_category.get(item.category)
        if current is None or _STATUS_RANK[item.status] > _STATUS_RANK[current]:
            best_status_by_category[item.category] = item.status

    missing_count = 0
    for core_cat in CORE_CATEGORIES:
        if best_status_by_category.get(core_cat, RequirementStatus.MISSING) == RequirementStatus.MISSING:
            missing_count += 1
    return missing_count


def build_follow_up_questions(items: list[RequirementItem]) -> list[FollowUpQuestion]:
    """Generate ranked follow-up questions strictly for MISSING and UNCLEAR items."""
    actionable = [
        item
        for item in items
        if item.status in {RequirementStatus.MISSING, RequirementStatus.UNCLEAR}
        and item.clarification_needed
    ]

    # Rank MISSING core categories first, then other MISSING, then UNCLEAR core, then other UNCLEAR
    def sort_key(item: RequirementItem) -> tuple[int, int, str]:
        is_missing = 0 if item.status == RequirementStatus.MISSING else 1
        is_core = 0 if item.category in CORE_CATEGORIES else 1
        core_order = CORE_CATEGORIES.index(item.category) if item.category in CORE_CATEGORIES else 99
        return (is_missing, is_core * 100 + core_order, item.id)

    actionable.sort(key=sort_key)

    questions: list[FollowUpQuestion] = []
    seen_questions: set[str] = set()
    for item in actionable:
        q_text = (item.clarification_needed or "").strip()
        norm_q = normalize_whitespace_lower(q_text)
        if not q_text or norm_q in seen_questions:
            continue
        seen_questions.add(norm_q)
        questions.append(
            FollowUpQuestion(
                id=f"q_{len(questions) + 1:02d}",
                priority=len(questions) + 1,
                category=item.category,
                related_item_id=item.id,
                question=q_text,
            )
        )
    return questions


def build_draft_brief_markdown(
    items: list[RequirementItem],
    risk_score: int,
    risk_level: RiskLevel,
) -> str:
    """Synthesize a clean Markdown brief using ONLY Confirmed facts and [TO BE CONFIRMED] markers."""
    lines: list[str] = [
        "## Project Brief (Draft)",
        f"- **Readiness Status:** {risk_level.value} Risk ({risk_score}/100)",
        "",
        "### Core Scope Checklist",
    ]

    for core_cat in CORE_CATEGORIES:
        cat_items = [item for item in items if item.category == core_cat]
        confirmed = [item for item in cat_items if item.status == RequirementStatus.CONFIRMED]
        if confirmed:
            details = "; ".join(
                f"{item.label} (Confirmed — \"{item.source_quote}\")"
                for item in confirmed
            )
            lines.append(f"- [x] **{core_cat}:** {details}")
        else:
            unclear = [item for item in cat_items if item.status == RequirementStatus.UNCLEAR]
            if unclear:
                hints = ", ".join(item.label for item in unclear)
                lines.append(f"- [ ] **{core_cat}:** [TO BE CONFIRMED] *(unclear cue: {hints})*")
            else:
                lines.append(f"- [ ] **{core_cat}:** [TO BE CONFIRMED]")

    additional_confirmed = [
        item
        for item in items
        if item.category not in CORE_CATEGORIES and item.status == RequirementStatus.CONFIRMED
    ]
    additional_unclear = [
        item
        for item in items
        if item.category not in CORE_CATEGORIES and item.status == RequirementStatus.UNCLEAR
    ]

    if additional_confirmed:
        lines.extend(["", "### Additional Confirmed Requirements"])
        for item in additional_confirmed:
            lines.append(
                f"- [x] **{item.category}:** {item.label} (Confirmed — \"{item.source_quote}\")"
            )

    if additional_unclear:
        lines.extend(["", "### Open / Subjective Notes"])
        for item in additional_unclear:
            lines.append(
                f"- [ ] **{item.category}:** {item.label} — [TO BE CONFIRMED] *(source: \"{item.source_quote}\")*"
            )

    open_questions = build_follow_up_questions(items)
    lines.extend(["", "### Next Clarification Questions"])
    if open_questions:
        for q in open_questions:
            lines.append(f"{q.priority}. **[{q.category}]** {q.question}")
    else:
        lines.append("- None. All core project fields are confirmed and ready for quoting.")

    return "\n".join(lines)


def validate_analysis_payload(
    raw_items: Iterable[RawLLMItem | RequirementItem],
    raw_message: str,
    provider_used: str = "deterministic-fallback",
    mode: InferenceMode = "cloud",
    request_id: Optional[str] = None,
) -> AnalysisResponse:
    """Apply the complete deterministic guardrail pipeline and return a strict AnalysisResponse."""
    validated_items, warnings = validate_and_enrich_items(raw_items, raw_message)
    vague_modifiers = detect_vague_modifiers(raw_message)

    missing_core = count_missing_core_fields(validated_items)
    unclear_count = sum(1 for item in validated_items if item.status == RequirementStatus.UNCLEAR)

    risk_score, risk_level = compute_risk_score(
        missing_core_fields=missing_core,
        unclear_items=unclear_count,
        vague_modifier_count=len(vague_modifiers),
    )
    follow_up_questions = build_follow_up_questions(validated_items)
    draft_brief = build_draft_brief_markdown(validated_items, risk_score, risk_level)

    return AnalysisResponse(
        request_id=request_id or str(uuid.uuid4()),
        risk_score=risk_score,
        risk_level=risk_level,
        items=validated_items,
        draft_brief_markdown=draft_brief,
        vague_modifiers=vague_modifiers,
        follow_up_questions=follow_up_questions,
        risk_breakdown=RiskBreakdown(
            missing_core_fields=missing_core,
            unclear_items=unclear_count,
            vague_modifiers=len(vague_modifiers),
        ),
        validation_warnings=warnings,
        provider_used=provider_used,
        mode=mode,
    )

