"""Multi-provider zero-cost LLM inference engine & deterministic fallback parser.

Supported providers (100% free-tier / local):
1. Groq Free API (`llama-3.3-70b-versatile`) via `GROQ_API_KEY`
2. Google Gemini Flash Free Tier (`gemini-2.0-flash`) via `GEMINI_API_KEY`
3. Local Ollama (`llama3`) via `OLLAMA_BASE_URL` (used exclusively in `mode="local"`)
4. Smart deterministic fallback parser (zero-dependency offline guarantee)

Every output — regardless of provider — MUST pass `validate_analysis_payload`
before returning to callers.
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Optional

import httpx

from app.schemas import (
    AnalysisResponse,
    InferenceMode,
    ProviderPreference,
    RawLLMItem,
    RawLLMOutput,
    RequirementStatus,
)
from app.validator import validate_analysis_payload

logger = logging.getLogger("briefready.analyzer")

SYSTEM_PROMPT = """You are BriefReady, a strict zero-hallucination requirement extraction engine.

TASK:
Analyze the client's raw project request and extract ONLY items explicitly mentioned in the text.
Return STRICT JSON matching this exact structure (no markdown code fences, no commentary):
{
  "items": [
    {
      "id": "item_01",
      "category": "Deliverables | Page/Feature Scope | Deadline | Budget | Content Owner | Design Style | Tech Stack | Constraints",
      "label": "Short concise requirement label",
      "status": "CONFIRMED | UNCLEAR | MISSING",
      "source_quote": "Exact verbatim substring copied character-for-character from the client message, or null for MISSING",
      "clarification_needed": "Targeted question for UNCLEAR or MISSING items, or null for CONFIRMED"
    }
  ]
}

CRITICAL RULES (ZERO-HALLUCINATION):
1. NEVER invent, guess, or assume budgets, deadlines, page counts, features, or content ownership.
2. Every item with status CONFIRMED or UNCLEAR MUST include an EXACT verbatim substring `source_quote` copied from the client message. If no exact quote exists, mark the item MISSING and set `source_quote` to null.
3. Subjective adjectives (e.g., "modern", "simple", "user-friendly", "clean", "quickly", "ASAP", "fast", "soon", "flexible", "cheap") MUST be marked UNCLEAR with their exact quote and a concrete clarification question.
4. Use canonical core category names: "Deliverables", "Page/Feature Scope", "Deadline", "Budget", "Content Owner".
5. If a mandatory core category is absent from the message, either mark it MISSING with `source_quote: null` or omit it (the deterministic validator will inject it as MISSING).
"""


def get_configured_providers() -> dict[str, bool]:
    """Return availability status of configured free-tier/local providers."""
    return {
        "groq": bool(os.getenv("GROQ_API_KEY", "").strip()),
        "gemini": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "ollama": bool(os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip()),
        "deterministic_fallback": True,
    }


def _extract_json_object(raw_text: str) -> Optional[dict]:
    """Safely parse JSON from raw LLM output, stripping optional markdown fences."""
    if not raw_text:
        return None
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


async def _call_groq(raw_message: str, api_key: str) -> Optional[str]:
    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip() or "llama-3.3-70b-versatile"
    payload = {
        "model": model,
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"Client project request:\n\"\"\"\n{raw_message}\n\"\"\""},
        ],
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]


async def _call_gemini(raw_message: str, api_key: str) -> Optional[str]:
    model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [
            {"role": "user", "parts": [{"text": f"Client project request:\n\"\"\"\n{raw_message}\n\"\"\""}]}
        ],
        "generationConfig": {
            "temperature": 0.0,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(url, params={"key": api_key}, json=payload)
        resp.raise_for_status()
        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            return None
        parts = candidates[0].get("content", {}).get("parts") or []
        return parts[0].get("text") if parts else None


async def _call_ollama(raw_message: str, base_url: str) -> Optional[str]:
    model = os.getenv("OLLAMA_MODEL", "llama3").strip() or "llama3"
    endpoint = f"{base_url.rstrip('/')}/api/generate"
    payload = {
        "model": model,
        "prompt": f"{SYSTEM_PROMPT}\n\nClient project request:\n\"\"\"\n{raw_message}\n\"\"\"\n\nJSON:",
        "format": "json",
        "stream": False,
        "options": {"temperature": 0.0},
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(endpoint, json=payload)
        resp.raise_for_status()
        data = resp.json()
        return data.get("response")


async def call_llm_text(
    system_prompt: str,
    user_prompt: str,
    mode: InferenceMode = "cloud",
    provider: ProviderPreference = "auto",
) -> tuple[Optional[str], str]:
    """Call an available free-tier/local LLM for plain text generation (e.g., simulator)."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    ollama_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip()

    if provider == "fallback":
        return None, "deterministic-fallback"

    order: list[str] = []
    if mode == "local" or provider == "ollama":
        order = ["ollama"]
    elif provider == "groq":
        order = ["groq"]
    elif provider == "gemini":
        order = ["gemini"]
    else:
        if groq_key:
            order.append("groq")
        if gemini_key:
            order.append("gemini")

    for target in order:
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                if target == "groq" and groq_key:
                    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
                    resp = await client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={"Authorization": f"Bearer {groq_key}"},
                        json={
                            "model": model,
                            "temperature": 0.4,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        },
                    )
                    resp.raise_for_status()
                    return resp.json()["choices"][0]["message"]["content"].strip(), "groq"
                if target == "gemini" and gemini_key:
                    model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
                    resp = await client.post(
                        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                        params={"key": gemini_key},
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                            "generationConfig": {"temperature": 0.4},
                        },
                    )
                    resp.raise_for_status()
                    parts = resp.json()["candidates"][0]["content"]["parts"]
                    return parts[0]["text"].strip(), "gemini"
                if target == "ollama" and ollama_url:
                    model = os.getenv("OLLAMA_MODEL", "llama3").strip()
                    resp = await client.post(
                        f"{ollama_url.rstrip('/')}/api/generate",
                        json={
                            "model": model,
                            "prompt": f"{system_prompt}\n\n{user_prompt}",
                            "stream": False,
                            "options": {"temperature": 0.4},
                        },
                    )
                    resp.raise_for_status()
                    return resp.json().get("response", "").strip(), "ollama"
        except Exception as exc:
            logger.warning("LLM text call via %s failed: %s", target, exc)

    return None, "deterministic-fallback"


def _find_span_quote(pattern: str, text: str) -> Optional[str]:
    match = re.search(pattern, text, flags=re.IGNORECASE)
    return match.group(0).strip() if match else None


def deterministic_extract_items(raw_message: str) -> list[RawLLMItem]:
    """Extract grounded requirements deterministically using exact verbatim substrings.

    Used when no LLM API key is configured or local Ollama is offline, ensuring
    100% reproducible, hallucination-free demo and QA behavior.
    """
    items: list[RawLLMItem] = []

    # 1. Deliverables
    deliverable_quote = _find_span_quote(
        r"(?:\d+[- ]page\s+)?(?:marketing\s+|e-?commerce\s+|portfolio\s+|company\s+|corporate\s+|business\s+|saas\s+|web\s+|mobile\s+)?(?:website|web\s+app(?:lication)?|mobile\s+app|landing\s+page|dashboard|online\s+store|e-?commerce\s+platform|portal|api|redesign|marketplace|platform)",
        raw_message,
    )
    if deliverable_quote:
        items.append(
            RawLLMItem(
                category="Deliverables",
                label=deliverable_quote.strip().title(),
                status=RequirementStatus.CONFIRMED.value,
                source_quote=deliverable_quote,
                clarification_needed=None,
            )
        )

    # 2. Page / Feature Scope
    scope_matches = re.findall(
        r"(?:\d+[- ]page[s]?[^.;!?\n]{0,90}|(?:home|features|pricing|about|contact|checkout|admin|blog|portfolio|dashboard)\s*(?:,\s*(?:home|features|pricing|about|contact|checkout|admin|blog|portfolio|dashboard|and\s+\w+))+|(?:contact\s+form|newsletter\s+signup|blog\s+cms|cms|stripe\s+billing|payment(?:s|\s+gateway)?|authentication|auth|login|sign\s*-?\s*up|user\s+accounts?|booking\s+system|search|ga4\s+analytics|analytics|api\s+integration|admin\s+panel|responsive\s+design|mobile\s+responsiveness)[^.;!?\n]{0,40})",
        raw_message,
        flags=re.IGNORECASE,
    )
    if scope_matches:
        best_scope_quote = max(scope_matches, key=len).strip(" ,.;")
        # Trim trailing dangling stop-words / prepositions while keeping an exact verbatim substring
        best_scope_quote = re.sub(
            r"(?:\s+(?:using|with|and|or|for|in|on|to|by|of|the|a|an|that|which))+$",
            "",
            best_scope_quote,
            flags=re.IGNORECASE,
        ).strip(" ,.;")
        items.append(
            RawLLMItem(
                category="Page/Feature Scope",
                label="Defined pages & functional features",
                status=RequirementStatus.CONFIRMED.value,
                source_quote=best_scope_quote,
                clarification_needed=None,
            )
        )
    else:
        vague_scope = _find_span_quote(
            r"\b(?:simple|basic|minimal|few\s+pages|some\s+features|mvp)\b[^.;\n]{0,25}",
            raw_message,
        )
        if vague_scope:
            items.append(
                RawLLMItem(
                    category="Page/Feature Scope",
                    label=f"Vague scope cue ({vague_scope})",
                    status=RequirementStatus.UNCLEAR.value,
                    source_quote=vague_scope,
                    clarification_needed="Which exact pages, screens, and features must be included in version 1?",
                )
            )

    # 3. Tech Stack (additive Confirmed item when explicitly stated)
    stack_quote = _find_span_quote(
        r"(?:using|built\s+with|with|stack\s*:)\s*(?:react|next\.?js|vue|angular|svelte|wordpress|webflow|shopify|tailwind\s+css|fastapi|django|node\.?js|postgresql|supabase|firebase)(?:[,\s]+(?:and\s+)?(?:react|next\.?js|vue|angular|svelte|wordpress|webflow|shopify|tailwind\s+css|typescript|fastapi|django|node\.?js|postgresql|supabase|firebase))*",
        raw_message,
    )
    if stack_quote:
        items.append(
            RawLLMItem(
                category="Tech Stack",
                label=stack_quote.strip(),
                status=RequirementStatus.CONFIRMED.value,
                source_quote=stack_quote,
                clarification_needed=None,
            )
        )

    # 4. Design Style (subjective buzzwords -> UNCLEAR)
    design_quote = _find_span_quote(
        r"\b(?:modern|sleek|clean|minimal|professional|nice|amazing|user-friendly|intuitive)\b(?:\s+(?:website|design|ui|ux|look|aesthetic|dashboard|app|interface))?",
        raw_message,
    )
    if design_quote:
        items.append(
            RawLLMItem(
                category="Design Style",
                label=f"Subjective style: '{design_quote}'",
                status=RequirementStatus.UNCLEAR.value,
                source_quote=design_quote,
                clarification_needed="Do you have 2–3 reference websites, wireframes, or brand guidelines we should follow?",
            )
        )

    # 5. Deadline (concrete dates/durations -> CONFIRMED; vague urgency -> UNCLEAR)
    concrete_deadline = _find_span_quote(
        r"(?:(?:hard\s+)?(?:launch\s+)?(?:deadline|due\s+date|launch(?:ing)?\s+(?:date|on|by)|deliver(?:y|ed)?\s+by|target\s+date|by|before|within|in)\s*(?:is\s+)?(?:\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?|\d+\s+(?:days?|weeks?|months?)|Q[1-4]\s+\d{4}))",
        raw_message,
    )
    if concrete_deadline:
        items.append(
            RawLLMItem(
                category="Deadline",
                label=concrete_deadline.strip(),
                status=RequirementStatus.CONFIRMED.value,
                source_quote=concrete_deadline,
                clarification_needed=None,
            )
        )
    else:
        vague_deadline = _find_span_quote(
            r"\b(?:quickly|asap|urgent|urgently|soon|fast|rush|right\s+away)\b",
            raw_message,
        )
        if vague_deadline:
            items.append(
                RawLLMItem(
                    category="Deadline",
                    label=f"Unquantified timeline ('{vague_deadline}')",
                    status=RequirementStatus.UNCLEAR.value,
                    source_quote=vague_deadline,
                    clarification_needed="What exact target launch date or number of weeks does this timeline represent?",
                )
            )

    # 6. Budget (explicit amount -> CONFIRMED; vague wording -> UNCLEAR)
    concrete_budget = _find_span_quote(
        r"(?:budget(?:\s+(?:cap|range|limit))?\s*(?:is|of|:)?\s*)?(?:\$|€|£|₹|USD\s*|EUR\s*|GBP\s*|INR\s*)\d[\d,]*(?:\.\d{1,2})?(?:\s*[kK])?(?:\s*(?:to|-|–)\s*(?:\$|€|£|₹)?\d[\d,]*(?:\s*[kK])?)?",
        raw_message,
    )
    if concrete_budget:
        items.append(
            RawLLMItem(
                category="Budget",
                label=f"Stated budget ({concrete_budget.strip()})",
                status=RequirementStatus.CONFIRMED.value,
                source_quote=concrete_budget,
                clarification_needed=None,
            )
        )
    else:
        vague_budget = _find_span_quote(
            r"(?:budget\s+(?:is\s+)?(?:flexible|tbd|open|tight|low|limited|negotiable)|\b(?:cheap|affordable)\b)",
            raw_message,
        )
        if vague_budget:
            items.append(
                RawLLMItem(
                    category="Budget",
                    label=f"Unclear budget cue ('{vague_budget}')",
                    status=RequirementStatus.UNCLEAR.value,
                    source_quote=vague_budget,
                    clarification_needed="What concrete budget range or maximum cap should we design this scope around?",
                )
            )

    # 7. Content Owner
    content_owner_quote = _find_span_quote(
        r"(?:(?:our|my|the|client(?:'s)?)\s+(?:[a-z]+\s+){0,3}(?:\([^)]{1,35}\)\s+)?(?:will\s+(?:provide|supply|deliver|handle|send)|provides?)|we(?:'ll|\s+will)\s+(?:provide|supply|send|handle)|(?:agency|developer|your\s+team|vendor)\s+will\s+(?:handle|write|create|provide))[^.;\n]{0,80}(?:copy(?:writing)?|text|content|images?|photos?|photography|logos?|media|assets?|branding)[^.;\n]{0,40}",
        raw_message,
    )
    if content_owner_quote:
        items.append(
            RawLLMItem(
                category="Content Owner",
                label="Explicit content & asset ownership",
                status=RequirementStatus.CONFIRMED.value,
                source_quote=content_owner_quote.strip(" ,.;"),
                clarification_needed=None,
            )
        )

    return items


def _parse_raw_llm_items(raw_json_text: str) -> Optional[list[RawLLMItem]]:
    parsed = _extract_json_object(raw_json_text)
    if parsed is None:
        return None
    try:
        validated = RawLLMOutput.model_validate(parsed)
        return validated.items
    except Exception as exc:
        logger.warning("Failed to parse LLM output into RawLLMOutput: %s", exc)
        return None


async def analyze_raw_message(
    raw_message: str,
    mode: InferenceMode = "cloud",
    provider: ProviderPreference = "auto",
) -> AnalysisResponse:
    """Orchestrate LLM extraction + deterministic guardrails for a raw project request."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    ollama_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").strip()

    provider_order: list[str] = []
    if provider == "fallback":
        provider_order = []
    elif mode == "local" or provider == "ollama":
        # Strict privacy guarantee: never send requests to cloud endpoints in local mode.
        provider_order = ["ollama"]
    elif provider == "groq":
        provider_order = ["groq"] if groq_key else []
    elif provider == "gemini":
        provider_order = ["gemini"] if gemini_key else []
    else:
        if groq_key:
            provider_order.append("groq")
        if gemini_key:
            provider_order.append("gemini")

    extracted_items: Optional[list[RawLLMItem]] = None
    provider_used = "deterministic-fallback"

    for candidate in provider_order:
        try:
            raw_text: Optional[str] = None
            if candidate == "groq" and groq_key:
                raw_text = await _call_groq(raw_message, groq_key)
            elif candidate == "gemini" and gemini_key:
                raw_text = await _call_gemini(raw_message, gemini_key)
            elif candidate == "ollama" and ollama_url:
                raw_text = await _call_ollama(raw_message, ollama_url)

            if raw_text:
                parsed_items = _parse_raw_llm_items(raw_text)
                if parsed_items is not None:
                    extracted_items = parsed_items
                    provider_used = candidate
                    break
                logger.warning("Provider %s returned malformed JSON; trying next fallback.", candidate)
        except Exception as exc:
            logger.warning("Provider %s inference failed: %s", candidate, exc)

    if extracted_items is None:
        extracted_items = deterministic_extract_items(raw_message)
        provider_used = "deterministic-fallback"

    return validate_analysis_payload(
        raw_items=extracted_items,
        raw_message=raw_message,
        provider_used=provider_used,
        mode=mode,
    )

