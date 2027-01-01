"""Strict Pydantic v2 data contracts for BriefReady (BR-SED-2027-V1.0)."""

from __future__ import annotations

import re
from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MAX_RAW_MESSAGE_LENGTH = 10_000
_ALNUM_PATTERN = re.compile(r"[A-Za-z0-9]")


class RequirementStatus(str, Enum):
    """Strictly governed classification states for extracted requirements."""

    CONFIRMED = "CONFIRMED"
    UNCLEAR = "UNCLEAR"
    MISSING = "MISSING"


class RiskLevel(str, Enum):
    """Deterministic Scope Creep Risk Score bands."""

    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"


InferenceMode = Literal["cloud", "local"]
ProviderPreference = Literal["auto", "groq", "gemini", "ollama", "fallback"]
PersonaId = Literal["indecisive_founder", "strict_budget", "non_tech_stakeholder"]


def validate_meaningful_text(value: str, field_name: str = "raw_message") -> str:
    """Validate that user text is non-empty, within bounds, and contains alphanumeric content."""
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be a valid text string.")
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(
            f"Please enter a project request in {field_name}. Empty or whitespace-only text cannot be analyzed."
        )
    if len(cleaned) > MAX_RAW_MESSAGE_LENGTH:
        raise ValueError(
            f"{field_name} exceeds the {MAX_RAW_MESSAGE_LENGTH:,}-character limit. Please shorten the request."
        )
    if not _ALNUM_PATTERN.search(cleaned):
        raise ValueError(
            f"{field_name} contains only symbols or punctuation. Please include a real project request "
            "(for example: 'Build a 5-page marketing website with a contact form by June 15')."
        )
    return cleaned


class AnalyzeRequest(BaseModel):
    """Incoming request payload for POST /api/v1/analyze."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)

    raw_message: str = Field(
        ...,
        description="Unstructured client project request (1 to 10,000 characters).",
    )
    mode: InferenceMode = Field(
        default="cloud",
        description="Inference privacy mode: 'cloud' (Groq/Gemini) or 'local' (Ollama offline).",
    )
    provider: ProviderPreference = Field(
        default="auto",
        description="Optional explicit inference provider override.",
    )

    @field_validator("raw_message")
    @classmethod
    def check_raw_message(cls, value: str) -> str:
        return validate_meaningful_text(value, field_name="raw_message")


class RequirementItem(BaseModel):
    """Single requirement item classified into CONFIRMED, UNCLEAR, or MISSING."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, description="Stable item identifier (e.g., item_01).")
    category: str = Field(..., min_length=1, description="Requirement category name.")
    label: str = Field(..., min_length=1, description="Concise human-readable requirement label.")
    status: RequirementStatus = Field(..., description="Strictly CONFIRMED, UNCLEAR, or MISSING.")
    source_quote: Optional[str] = Field(
        default=None,
        description="Exact verbatim substring from raw_message for CONFIRMED/UNCLEAR items; null for MISSING.",
    )
    clarification_needed: Optional[str] = Field(
        default=None,
        description="Targeted clarification question required when status is UNCLEAR or MISSING.",
    )


class RawLLMItem(BaseModel):
    """Permissive item schema used to parse raw LLM output before deterministic validation."""

    model_config = ConfigDict(extra="ignore")

    id: Optional[str] = None
    category: str = Field(default="General", min_length=1)
    label: str = Field(default="Unspecified requirement", min_length=1)
    status: str = Field(default="UNCLEAR")
    source_quote: Optional[str] = None
    clarification_needed: Optional[str] = None

    @field_validator("status")
    @classmethod
    def normalize_status(cls, value: str) -> str:
        upper = str(value).strip().upper()
        if upper not in {s.value for s in RequirementStatus}:
            return RequirementStatus.UNCLEAR.value
        return upper


class RawLLMOutput(BaseModel):
    """Schema validating the raw JSON object returned by an LLM before rule guardrails."""

    model_config = ConfigDict(extra="ignore")

    items: list[RawLLMItem] = Field(default_factory=list)


class VagueModifier(BaseModel):
    """Detected subjective or vague term inside the raw client message."""

    model_config = ConfigDict(extra="forbid")

    term: str = Field(..., min_length=1)
    start_index: int = Field(..., ge=0)
    end_index: int = Field(..., gt=0)
    severity: Literal["low", "medium", "high"] = "medium"
    risk_reason: str = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_span(self) -> "VagueModifier":
        if self.end_index <= self.start_index:
            raise ValueError("end_index must be greater than start_index")
        return self


class FollowUpQuestion(BaseModel):
    """Ranked clarification question mapped directly to a MISSING or UNCLEAR item."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1)
    priority: int = Field(..., ge=1)
    category: str = Field(..., min_length=1)
    related_item_id: Optional[str] = None
    question: str = Field(..., min_length=1)


class RiskBreakdown(BaseModel):
    """Transparent breakdown of the deterministic Scope Creep Risk Score formula."""

    model_config = ConfigDict(extra="forbid")

    missing_core_fields: int = Field(..., ge=0)
    unclear_items: int = Field(..., ge=0)
    vague_modifiers: int = Field(..., ge=0)
    formula: str = Field(
        default="min(100, (Missing_Core_Fields * 18) + (Unclear_Items * 12) + (Vague_Modifiers * 5))"
    )


class AnalysisResponse(BaseModel):
    """Canonical validated JSON payload returned to the BriefReady frontend."""

    model_config = ConfigDict(extra="forbid")

    request_id: str = Field(..., min_length=1)
    risk_score: int = Field(..., ge=0, le=100)
    risk_level: RiskLevel
    items: list[RequirementItem]
    draft_brief_markdown: str
    vague_modifiers: list[VagueModifier] = Field(default_factory=list)
    follow_up_questions: list[FollowUpQuestion] = Field(default_factory=list)
    risk_breakdown: RiskBreakdown
    validation_warnings: list[str] = Field(default_factory=list)
    provider_used: str = Field(default="deterministic-fallback")
    mode: InferenceMode = Field(default="cloud")


class SimulationQuestionInput(BaseModel):
    """Question passed to the Client Persona Simulator."""

    model_config = ConfigDict(extra="ignore")

    id: Optional[str] = None
    priority: int = Field(default=1, ge=1)
    category: str = Field(default="General", min_length=1)
    question: str = Field(..., min_length=1)


class SimulateReplyRequest(BaseModel):
    """Request payload for POST /api/v1/simulate-reply."""

    model_config = ConfigDict(extra="forbid")

    original_message: str = Field(..., description="Original client project request.")
    persona: PersonaId = Field(
        ...,
        description="Simulated client persona: indecisive_founder, strict_budget, or non_tech_stakeholder.",
    )
    questions: list[SimulationQuestionInput] = Field(
        default_factory=list,
        description="Follow-up clarification questions the persona should answer.",
    )
    previous_analysis: Optional[AnalysisResponse] = Field(
        default=None,
        description="Optional prior analysis used to compute the live before/after diff.",
    )
    mode: InferenceMode = Field(default="cloud")
    provider: ProviderPreference = Field(default="auto")

    @field_validator("original_message")
    @classmethod
    def check_original_message(cls, value: str) -> str:
        return validate_meaningful_text(value, field_name="original_message")


class DiffSummary(BaseModel):
    """Live before/after diff computed after applying a simulated client reply."""

    model_config = ConfigDict(extra="forbid")

    risk_before: int = Field(..., ge=0, le=100)
    risk_after: int = Field(..., ge=0, le=100)
    risk_delta: int
    resolved_items: list[str] = Field(default_factory=list)
    newly_unclear_items: list[str] = Field(default_factory=list)
    still_missing_items: list[str] = Field(default_factory=list)


class SimulateReplyResponse(BaseModel):
    """Response payload for POST /api/v1/simulate-reply."""

    model_config = ConfigDict(extra="forbid")

    persona: PersonaId
    persona_label: str
    persona_summary: str
    simulated_reply: str
    combined_message: str
    updated_analysis: AnalysisResponse
    diff: DiffSummary


class HealthResponse(BaseModel):
    """Health check response payload for GET /health."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"] = "ok"
    service: str = "BriefReady API"
    version: str = "1.0.0"
    providers_configured: dict[str, bool]
    ollama_base_url: str


# ---------------------------------------------------------------------------
# FR-10: Zero-Login Client Magic Link Contracts
# ---------------------------------------------------------------------------
MagicLinkStatus = Literal["PENDING", "SUBMITTED", "EXPIRED"]


class MagicLinkQuestion(BaseModel):
    """Open MISSING or UNCLEAR item displayed on the zero-login client link page."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1)
    priority: int = Field(..., ge=1)
    category: str = Field(..., min_length=1)
    status: RequirementStatus
    label: str = Field(..., min_length=1)
    question: str = Field(..., min_length=1)
    current_quote: Optional[str] = None


class CreateMagicLinkRequest(BaseModel):
    """Request payload for POST /api/v1/magic-links."""

    model_config = ConfigDict(extra="forbid")

    original_message: str
    analysis: AnalysisResponse
    mode: InferenceMode = Field(default="cloud")
    expires_in_hours: int = Field(default=168, ge=1, le=720)

    @field_validator("original_message")
    @classmethod
    def check_original_message(cls, value: str) -> str:
        return validate_meaningful_text(value, field_name="original_message")


class CreateMagicLinkResponse(BaseModel):
    """Response payload for POST /api/v1/magic-links."""

    model_config = ConfigDict(extra="forbid")

    token: str
    share_path: str
    status: MagicLinkStatus
    created_at: str
    expires_at: str
    open_questions: list[MagicLinkQuestion]


class SubmitMagicLinkAnswer(BaseModel):
    """Single client answer submitted via a zero-login magic link."""

    model_config = ConfigDict(extra="forbid")

    question_id: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    answer: str = Field(..., min_length=1, max_length=2000)

    @field_validator("answer")
    @classmethod
    def check_answer(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Answer cannot be empty or whitespace-only.")
        return cleaned


class SubmitMagicLinkRequest(BaseModel):
    """Request payload for POST /api/v1/magic-links/{token}/submit."""

    model_config = ConfigDict(extra="forbid")

    answers: list[SubmitMagicLinkAnswer] = Field(..., min_length=1)


class MagicLinkDetailResponse(BaseModel):
    """Public response payload for GET /api/v1/magic-links/{token}."""

    model_config = ConfigDict(extra="forbid")

    token: str
    status: MagicLinkStatus
    created_at: str
    expires_at: str
    submitted_at: Optional[str] = None
    original_message_excerpt: str
    risk_before: int = Field(..., ge=0, le=100)
    risk_level_before: RiskLevel
    open_questions: list[MagicLinkQuestion]
    client_answers: Optional[list[SubmitMagicLinkAnswer]] = None
    combined_message: Optional[str] = None
    updated_analysis: Optional[AnalysisResponse] = None
    diff: Optional[DiffSummary] = None


class SubmitMagicLinkResponse(BaseModel):
    """Response payload for POST /api/v1/magic-links/{token}/submit."""

    model_config = ConfigDict(extra="forbid")

    token: str
    status: MagicLinkStatus
    submitted_at: str
    combined_message: str
    updated_analysis: AnalysisResponse
    diff: DiffSummary

