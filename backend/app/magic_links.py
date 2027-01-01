"""Zero-login Client Magic Link persistence store (FR-10) using stdlib SQLite.

Zero external dependencies or paid services. Stores temporary clarification
links with cryptographically unguessable tokens, expiration timestamps, and
validated before/after brief snapshots.
"""

from __future__ import annotations

import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from app.schemas import (
    AnalysisResponse,
    DiffSummary,
    InferenceMode,
    MagicLinkDetailResponse,
    MagicLinkQuestion,
    RequirementStatus,
    SubmitMagicLinkAnswer,
)

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "data" / "briefready_magic.db"


class MagicLinkError(Exception):
    """Domain error mapped cleanly to HTTP 404/409/410 responses."""

    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _get_db_path() -> Path:
    configured = os.getenv("MAGIC_LINK_DB_PATH", "").strip()
    path = Path(configured) if configured else DEFAULT_DB_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(_get_db_path()), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS magic_links (
            token TEXT PRIMARY KEY,
            original_message TEXT NOT NULL,
            baseline_analysis_json TEXT NOT NULL,
            updated_analysis_json TEXT,
            diff_json TEXT,
            client_answers_json TEXT,
            combined_message TEXT,
            mode TEXT NOT NULL DEFAULT 'cloud',
            status TEXT NOT NULL DEFAULT 'PENDING',
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            submitted_at TEXT
        )
        """
    )
    return conn


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _format_iso(dt: datetime) -> str:
    return dt.replace(microsecond=0).isoformat()


def _parse_iso(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def extract_open_questions(analysis: AnalysisResponse) -> list[MagicLinkQuestion]:
    """Extract ONLY MISSING and UNCLEAR items for the zero-login client view."""
    items_by_id = {item.id: item for item in analysis.items}
    questions: list[MagicLinkQuestion] = []

    for fq in analysis.follow_up_questions:
        related = items_by_id.get(fq.related_item_id) if fq.related_item_id else None
        status = related.status if related else RequirementStatus.MISSING
        if status == RequirementStatus.CONFIRMED:
            continue
        questions.append(
            MagicLinkQuestion(
                id=fq.id,
                priority=fq.priority,
                category=fq.category,
                status=status,
                label=related.label if related else fq.category,
                question=fq.question,
                current_quote=related.source_quote if (related and status == RequirementStatus.UNCLEAR) else None,
            )
        )
    return questions


def create_magic_link(
    original_message: str,
    analysis: AnalysisResponse,
    mode: InferenceMode = "cloud",
    expires_in_hours: int = 168,
) -> tuple[str, str, str, list[MagicLinkQuestion]]:
    """Persist a new temporary magic link and return (token, created_at, expires_at, questions)."""
    open_questions = extract_open_questions(analysis)
    if not open_questions:
        raise MagicLinkError(
            status_code=422,
            code="NO_OPEN_QUESTIONS",
            message="All core fields are already confirmed — no client clarification link is needed.",
        )

    token = secrets.token_urlsafe(24)
    now = _utc_now()
    created_at = _format_iso(now)
    expires_at = _format_iso(now + timedelta(hours=expires_in_hours))

    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO magic_links (
                token, original_message, baseline_analysis_json, mode, status, created_at, expires_at
            ) VALUES (?, ?, ?, ?, 'PENDING', ?, ?)
            """,
            (
                token,
                original_message,
                analysis.model_dump_json(),
                mode,
                created_at,
                expires_at,
            ),
        )
        conn.commit()

    return token, created_at, expires_at, open_questions


def _load_row(token: str) -> sqlite3.Row:
    with _connect() as conn:
        row = conn.execute(
            "SELECT * FROM magic_links WHERE token = ?", (token,)
        ).fetchone()
    if row is None:
        raise MagicLinkError(
            status_code=404,
            code="MAGIC_LINK_NOT_FOUND",
            message="This clarification link is invalid or no longer exists.",
        )
    return row


def _check_expiry(row: sqlite3.Row) -> None:
    if row["status"] == "PENDING" and _utc_now() > _parse_iso(row["expires_at"]):
        with _connect() as conn:
            conn.execute(
                "UPDATE magic_links SET status = 'EXPIRED' WHERE token = ?",
                (row["token"],),
            )
            conn.commit()
        raise MagicLinkError(
            status_code=410,
            code="MAGIC_LINK_EXPIRED",
            message="This clarification link has expired. Ask the project team for a fresh link.",
        )
    if row["status"] == "EXPIRED":
        raise MagicLinkError(
            status_code=410,
            code="MAGIC_LINK_EXPIRED",
            message="This clarification link has expired. Ask the project team for a fresh link.",
        )


def get_magic_link_detail(token: str) -> MagicLinkDetailResponse:
    """Fetch public details for a magic link (open questions only + submitted state if done)."""
    row = _load_row(token)
    if row["status"] != "SUBMITTED":
        _check_expiry(row)

    baseline = AnalysisResponse.model_validate_json(row["baseline_analysis_json"])
    open_questions = extract_open_questions(baseline)

    updated_analysis: Optional[AnalysisResponse] = None
    if row["updated_analysis_json"]:
        updated_analysis = AnalysisResponse.model_validate_json(row["updated_analysis_json"])

    diff: Optional[DiffSummary] = None
    if row["diff_json"]:
        diff = DiffSummary.model_validate_json(row["diff_json"])

    client_answers: Optional[list[SubmitMagicLinkAnswer]] = None
    if row["client_answers_json"]:
        raw_answers = json.loads(row["client_answers_json"])
        client_answers = [SubmitMagicLinkAnswer.model_validate(a) for a in raw_answers]

    return MagicLinkDetailResponse(
        token=row["token"],
        status=row["status"],
        created_at=row["created_at"],
        expires_at=row["expires_at"],
        submitted_at=row["submitted_at"],
        original_message_excerpt=row["original_message"],
        risk_before=baseline.risk_score,
        risk_level_before=baseline.risk_level,
        open_questions=open_questions,
        client_answers=client_answers,
        combined_message=row["combined_message"],
        updated_analysis=updated_analysis,
        diff=diff,
    )


def get_magic_link_for_submission(token: str) -> tuple[str, AnalysisResponse, InferenceMode]:
    """Validate a link is PENDING and unexpired before processing client answers."""
    row = _load_row(token)
    if row["status"] == "SUBMITTED":
        raise MagicLinkError(
            status_code=409,
            code="MAGIC_LINK_ALREADY_SUBMITTED",
            message="Responses have already been submitted for this link.",
        )
    _check_expiry(row)
    baseline = AnalysisResponse.model_validate_json(row["baseline_analysis_json"])
    mode: InferenceMode = "local" if row["mode"] == "local" else "cloud"
    return row["original_message"], baseline, mode


def mark_magic_link_submitted(
    token: str,
    answers: list[SubmitMagicLinkAnswer],
    combined_message: str,
    updated_analysis: AnalysisResponse,
    diff: DiffSummary,
) -> str:
    """Persist validated client answers and updated brief snapshot atomically."""
    submitted_at = _format_iso(_utc_now())
    answers_json = json.dumps([a.model_dump() for a in answers])
    with _connect() as conn:
        conn.execute(
            """
            UPDATE magic_links
               SET status = 'SUBMITTED',
                   client_answers_json = ?,
                   combined_message = ?,
                   updated_analysis_json = ?,
                   diff_json = ?,
                   submitted_at = ?
             WHERE token = ? AND status = 'PENDING'
            """,
            (
                answers_json,
                combined_message,
                updated_analysis.model_dump_json(),
                diff.model_dump_json(),
                submitted_at,
                token,
            ),
        )
        conn.commit()
    return submitted_at

