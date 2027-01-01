"""Client Persona Reply Simulator (FR-09) with live re-analysis diff."""

from __future__ import annotations

from typing import Optional

from app.analyzer import analyze_raw_message, call_llm_text
from app.schemas import (
    AnalysisResponse,
    DiffSummary,
    InferenceMode,
    PersonaId,
    ProviderPreference,
    RequirementStatus,
    SimulateReplyResponse,
    SimulationQuestionInput,
)

PERSONA_PROFILES: dict[PersonaId, dict[str, str]] = {
    "indecisive_founder": {
        "label": "Indecisive Founder",
        "summary": "Fast-moving startup founder who pins down core direction but leaves a couple of preferences flexible.",
        "system_prompt": (
            "You are roleplaying as an indecisive early-stage startup founder replying concisely to a project "
            "scoping email. Answer some questions clearly (like basic pages and a rough budget or team owner), "
            "but leave one aesthetic or timeline detail slightly open-ended in a realistic, human way. "
            "Keep your reply under 90 words, plain text only."
        ),
    },
    "strict_budget": {
        "label": "Strict Budget Client",
        "summary": "Cost-disciplined buyer who locks exact page count, MVP scope, fixed budget cap, launch date, and content owner.",
        "system_prompt": (
            "You are roleplaying as a pragmatic, budget-conscious client replying concisely to a scoping email. "
            "Give crystal-clear, unambiguous answers covering deliverables, exact page/feature scope, a hard launch "
            "date, a fixed dollar budget cap, and confirm your team will provide all copy, images, and logos. "
            "Avoid vague adjectives like 'modern', 'simple', 'clean', 'ASAP', or 'quickly'. Plain text under 90 words."
        ),
    },
    "non_tech_stakeholder": {
        "label": "Non-Tech Stakeholder",
        "summary": "Business owner who speaks in plain English, sets clear business goals and content ownership, and defers tech stack.",
        "system_prompt": (
            "You are roleplaying as a friendly non-technical business stakeholder replying concisely to a scoping email. "
            "Explain your required pages, target date, budget range, and who provides the text/photos in plain English, "
            "without naming complex frameworks. Plain text under 90 words."
        ),
    },
}


def _deterministic_persona_reply(
    persona: PersonaId,
    questions: list[SimulationQuestionInput],
) -> str:
    """Produce a realistic, in-character reply deterministically when no LLM key is configured."""
    categories = {q.category.lower() for q in questions}

    if persona == "strict_budget":
        parts = [
            "Thanks for checking before quoting — I want zero surprise costs.",
            "Please build a 4-page website (Home, Services, About, Contact) with a contact form and newsletter signup using React and Tailwind CSS.",
            "Hard launch deadline is August 15, 2027.",
            "Our fixed budget cap is $3,500.",
            "Our team will provide all final copywriting, logos, and photography by July 25, 2027.",
        ]
        if "design style" in categories:
            parts.append("Match our existing PDF brand kit (#0F172A navy and #0D9488 teal) with no custom animations.")
        return " ".join(parts)

    if persona == "indecisive_founder":
        parts = [
            "Great questions! For v1 we probably want a landing page, Pricing, and About section with a waitlist signup form.",
            "Our budget is around $2,500 to $3,500, and my co-founder will provide the copy and logo once we finalize the pitch deck.",
            "For design, keep it clean and sleek like Linear or Stripe — and launch soon, maybe within 6 weeks if possible.",
        ]
        return " ".join(parts)

    # non_tech_stakeholder
    parts = [
        "Hi! I am not technical, so please recommend whatever tools work best.",
        "Customers mainly need 3 pages (Home, Menu, Contact) plus a contact form so they can reach our shop.",
        "We hope to go live by September 1, 2027 with a budget of $3,000.",
        "My office manager will provide all text, store logos, and product photos.",
    ]
    return " ".join(parts)


def compute_analysis_diff(
    before: AnalysisResponse,
    after: AnalysisResponse,
) -> DiffSummary:
    """Compare before/after validated analyses to surface resolved and remaining items."""
    before_status: dict[str, RequirementStatus] = {
        item.category: item.status for item in before.items
    }
    after_by_cat: dict[str, RequirementStatus] = {}
    label_by_cat: dict[str, str] = {}

    rank = {
        RequirementStatus.CONFIRMED: 3,
        RequirementStatus.UNCLEAR: 2,
        RequirementStatus.MISSING: 1,
    }

    for item in after.items:
        cur = after_by_cat.get(item.category)
        if cur is None or rank[item.status] > rank[cur]:
            after_by_cat[item.category] = item.status
            label_by_cat[item.category] = f"{item.category}: {item.label}"

    resolved: list[str] = []
    newly_unclear: list[str] = []
    still_missing: list[str] = []

    for cat, new_status in after_by_cat.items():
        old_status = before_status.get(cat, RequirementStatus.MISSING)
        display = label_by_cat[cat]
        if new_status == RequirementStatus.CONFIRMED and old_status != RequirementStatus.CONFIRMED:
            resolved.append(display)
        elif new_status == RequirementStatus.UNCLEAR and old_status == RequirementStatus.MISSING:
            newly_unclear.append(display)
        elif new_status == RequirementStatus.MISSING:
            still_missing.append(display)

    return DiffSummary(
        risk_before=before.risk_score,
        risk_after=after.risk_score,
        risk_delta=after.risk_score - before.risk_score,
        resolved_items=resolved,
        newly_unclear_items=newly_unclear,
        still_missing_items=still_missing,
    )


async def simulate_client_reply(
    original_message: str,
    persona: PersonaId,
    questions: list[SimulationQuestionInput],
    previous_analysis: Optional[AnalysisResponse] = None,
    mode: InferenceMode = "cloud",
    provider: ProviderPreference = "auto",
) -> SimulateReplyResponse:
    """Generate an in-character reply, re-analyze the combined thread, and compute a live diff."""
    profile = PERSONA_PROFILES[persona]

    baseline = previous_analysis
    if baseline is None:
        baseline = await analyze_raw_message(raw_message=original_message, mode=mode, provider=provider)

    question_lines = [
        f"{idx}. [{q.category}] {q.question}" for idx, q in enumerate(questions, start=1)
    ] or ["1. [General] Please clarify pages, features, timeline, budget, and who provides content."]

    user_prompt = (
        f"Original client request:\n\"{original_message}\"\n\n"
        f"Agency follow-up questions:\n" + "\n".join(question_lines) + "\n\n"
        "Write the client's reply now:"
    )

    llm_reply, _ = await call_llm_text(
        system_prompt=profile["system_prompt"],
        user_prompt=user_prompt,
        mode=mode,
        provider=provider,
    )
    simulated_reply = llm_reply.strip() if llm_reply else _deterministic_persona_reply(persona, questions)

    combined_message = f"{original_message.strip()}\n\nClient Follow-up Reply:\n{simulated_reply}"
    updated_analysis = await analyze_raw_message(
        raw_message=combined_message,
        mode=mode,
        provider=provider,
    )

    diff = compute_analysis_diff(baseline, updated_analysis)

    return SimulateReplyResponse(
        persona=persona,
        persona_label=profile["label"],
        persona_summary=profile["summary"],
        simulated_reply=simulated_reply,
        combined_message=combined_message,
        updated_analysis=updated_analysis,
        diff=diff,
    )

