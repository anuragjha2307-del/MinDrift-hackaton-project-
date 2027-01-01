"""FastAPI application entry point for BriefReady (BR-SED-2027-V1.0)."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.analyzer import analyze_raw_message, get_configured_providers
from app.magic_links import (
    MagicLinkError,
    create_magic_link,
    get_magic_link_detail,
    get_magic_link_for_submission,
    mark_magic_link_submitted,
)
from app.schemas import (
    AnalysisResponse,
    AnalyzeRequest,
    CreateMagicLinkRequest,
    CreateMagicLinkResponse,
    HealthResponse,
    MagicLinkDetailResponse,
    SimulateReplyRequest,
    SimulateReplyResponse,
    SubmitMagicLinkRequest,
    SubmitMagicLinkResponse,
)
from app.simulator import compute_analysis_diff, simulate_client_reply

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("briefready.api")

app = FastAPI(
    title="BriefReady API",
    description=(
        "AI-assisted workflow engine with deterministic schema validation, "
        "substring quote verification, and interactive ambiguity analysis."
    ),
    version="1.0.0",
)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Return user-friendly HTTP 422 guidance for empty, symbol-only, or malformed inputs."""
    friendly_errors: list[dict[str, str]] = []
    for err in exc.errors():
        loc_parts = [str(part) for part in err.get("loc", []) if part != "body"]
        field_name = ".".join(loc_parts) or "request"
        message = str(err.get("msg", "Invalid input value.")).removeprefix("Value error, ")
        friendly_errors.append({"field": field_name, "message": message})

    summary = friendly_errors[0]["message"] if friendly_errors else "Invalid request payload."
    return JSONResponse(
        status_code=422,
        content={
            "error": "VALIDATION_ERROR",
            "message": summary,
            "guidance": (
                "Provide a clear project request (e.g., 'Build a 5-page marketing website "
                "with a contact form and CMS by June 15, budget $4,000, client provides copy.')."
            ),
            "details": friendly_errors,
        },
    )


@app.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    """Report service health and which zero-cost LLM providers are currently configured."""
    return HealthResponse(
        status="ok",
        providers_configured=get_configured_providers(),
        ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"),
    )


@app.post(
    "/api/v1/analyze",
    response_model=AnalysisResponse,
    tags=["Analysis"],
    summary="Analyze raw client request with deterministic guardrails",
)
async def analyze_endpoint(payload: AnalyzeRequest) -> AnalysisResponse:
    """Extract requirements, verify source quotes verbatim, and calculate Scope Creep Risk Score."""
    try:
        return await analyze_raw_message(
            raw_message=payload.raw_message,
            mode=payload.mode,
            provider=payload.provider,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={"error": "INVALID_INPUT", "message": str(exc)},
        ) from exc
    except Exception as exc:  # pragma: no cover - defensive runtime barrier
        logger.exception("Unexpected error during /api/v1/analyze")
        raise HTTPException(
            status_code=500,
            detail={
                "error": "ANALYSIS_FAILED",
                "message": "Unable to complete analysis right now. Please try again.",
            },
        ) from exc


@app.post(
    "/api/v1/simulate-reply",
    response_model=SimulateReplyResponse,
    tags=["Simulation"],
    summary="Simulate an in-character client reply and return a live re-analysis diff",
)
async def simulate_reply_endpoint(payload: SimulateReplyRequest) -> SimulateReplyResponse:
    """Generate a persona-driven reply answering open follow-up questions and re-analyze."""
    try:
        return await simulate_client_reply(
            original_message=payload.original_message,
            persona=payload.persona,
            questions=payload.questions,
            previous_analysis=payload.previous_analysis,
            mode=payload.mode,
            provider=payload.provider,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={"error": "INVALID_INPUT", "message": str(exc)},
        ) from exc
    except Exception as exc:  # pragma: no cover - defensive runtime barrier
        logger.exception("Unexpected error during /api/v1/simulate-reply")
        raise HTTPException(
            status_code=500,
            detail={
                "error": "SIMULATION_FAILED",
                "message": "Unable to simulate client reply right now. Please try again.",
            },
        ) from exc


def get_app_metadata() -> dict[str, Any]:
    """Expose minimal app descriptor for diagnostics and testing."""
    return {
        "title": app.title,
        "version": app.version,
        "routes": [route.path for route in app.routes],
    }


# ---------------------------------------------------------------------------
# FR-10: Zero-Login Client Magic Link Endpoints
# ---------------------------------------------------------------------------
@app.post(
    "/api/v1/magic-links",
    response_model=CreateMagicLinkResponse,
    tags=["Magic Links"],
    summary="Generate a temporary zero-login client clarification link",
)
async def create_magic_link_endpoint(payload: CreateMagicLinkRequest) -> CreateMagicLinkResponse:
    """Create an unguessable shareable link exposing only MISSING/UNCLEAR items."""
    try:
        token, created_at, expires_at, open_questions = create_magic_link(
            original_message=payload.original_message,
            analysis=payload.analysis,
            mode=payload.mode,
            expires_in_hours=payload.expires_in_hours,
        )
        return CreateMagicLinkResponse(
            token=token,
            share_path=f"#/magic/{token}",
            status="PENDING",
            created_at=created_at,
            expires_at=expires_at,
            open_questions=open_questions,
        )
    except MagicLinkError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message},
        ) from exc


@app.get(
    "/api/v1/magic-links/{token}",
    response_model=MagicLinkDetailResponse,
    tags=["Magic Links"],
    summary="Retrieve open clarification questions or submitted brief updates",
)
async def get_magic_link_endpoint(token: str) -> MagicLinkDetailResponse:
    """Fetch a magic link's open items for the client or submitted diff for the agency."""
    try:
        return get_magic_link_detail(token)
    except MagicLinkError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message},
        ) from exc


@app.post(
    "/api/v1/magic-links/{token}/submit",
    response_model=SubmitMagicLinkResponse,
    tags=["Magic Links"],
    summary="Submit client answers via magic link and update the brief deterministically",
)
async def submit_magic_link_endpoint(
    token: str, payload: SubmitMagicLinkRequest
) -> SubmitMagicLinkResponse:
    """Accept zero-login client answers, re-analyze through guardrails, and persist diff."""
    try:
        original_message, baseline, mode = get_magic_link_for_submission(token)
        answer_lines = [
            f"{ans.category}: {ans.answer}" for ans in payload.answers
        ]
        combined_message = (
            f"{original_message.strip()}\n\nClient Clarification Answers:\n"
            + "\n".join(answer_lines)
        )
        updated_analysis = await analyze_raw_message(
            raw_message=combined_message,
            mode=mode,
        )
        diff = compute_analysis_diff(baseline, updated_analysis)
        submitted_at = mark_magic_link_submitted(
            token=token,
            answers=payload.answers,
            combined_message=combined_message,
            updated_analysis=updated_analysis,
            diff=diff,
        )
        return SubmitMagicLinkResponse(
            token=token,
            status="SUBMITTED",
            submitted_at=submitted_at,
            combined_message=combined_message,
            updated_analysis=updated_analysis,
            diff=diff,
        )
    except MagicLinkError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message},
        ) from exc


# ---------------------------------------------------------------------------
# Single-Service Production Hosting: Serve built React SPA when present
# ---------------------------------------------------------------------------
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="static-assets")

    @app.get("/", include_in_schema=False)
    async def serve_spa_root() -> FileResponse:
        return FileResponse(str(FRONTEND_DIST / "index.html"))

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa_fallback(full_path: str) -> FileResponse:
        candidate = (FRONTEND_DIST / full_path).resolve()
        if (
            candidate.is_file()
            and str(candidate).startswith(str(FRONTEND_DIST.resolve()))
        ):
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))

