"""Unit, edge-case, black-box, and integration tests for FR-10 Zero-Login Client Magic Links."""

from __future__ import annotations

import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def isolated_magic_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Use an isolated temporary SQLite database for every test."""
    db_file = tmp_path / "test_magic.db"
    monkeypatch.setenv("MAGIC_LINK_DB_PATH", str(db_file))
    return db_file


def _analyze(message: str) -> dict:
    resp = client.post(
        "/api/v1/analyze",
        json={"raw_message": message, "mode": "cloud", "provider": "fallback"},
    )
    assert resp.status_code == 200
    return resp.json()


def test_create_get_submit_magic_link_full_lifecycle() -> None:
    """Happy path: create link -> client fetches open items only -> submits answers -> risk drops."""
    raw = "Build a modern website quickly."
    baseline = _analyze(raw)
    assert baseline["risk_score"] > 75

    # 1. Create magic link
    create_resp = client.post(
        "/api/v1/magic-links",
        json={"original_message": raw, "analysis": baseline, "mode": "cloud"},
    )
    assert create_resp.status_code == 200
    created = create_resp.json()
    token = created["token"]
    assert created["share_path"] == f"#/magic/{token}"
    assert created["status"] == "PENDING"
    assert len(created["open_questions"]) >= 4
    # Must expose ONLY MISSING or UNCLEAR items (never CONFIRMED)
    assert all(q["status"] in {"MISSING", "UNCLEAR"} for q in created["open_questions"])

    # 2. Client fetches the link without login
    get_resp = client.get(f"/api/v1/magic-links/{token}")
    assert get_resp.status_code == 200
    detail = get_resp.json()
    assert detail["status"] == "PENDING"
    assert detail["risk_before"] == baseline["risk_score"]
    assert detail["updated_analysis"] is None

    # 3. Client submits answers
    answers = []
    for q in detail["open_questions"]:
        cat = q["category"]
        if cat == "Page/Feature Scope":
            ans = "4-page website (Home, Services, About, Contact) with a contact form and newsletter signup."
        elif cat == "Deadline":
            ans = "Hard launch deadline is September 15, 2027."
        elif cat == "Budget":
            ans = "Fixed budget is $4,000."
        elif cat == "Content Owner":
            ans = "Our team will provide all final copywriting, logos, and photography."
        else:
            ans = "Follow our PDF brand guidelines with navy and teal."
        answers.append({"question_id": q["id"], "category": cat, "answer": ans})

    submit_resp = client.post(
        f"/api/v1/magic-links/{token}/submit",
        json={"answers": answers},
    )
    assert submit_resp.status_code == 200
    submitted = submit_resp.json()
    assert submitted["status"] == "SUBMITTED"
    assert submitted["diff"]["risk_after"] < submitted["diff"]["risk_before"]
    assert submitted["diff"]["risk_delta"] < 0
    assert len(submitted["diff"]["resolved_items"]) >= 3

    # 4. Agency polls link and receives persisted SUBMITTED state + diff
    poll_resp = client.get(f"/api/v1/magic-links/{token}")
    assert poll_resp.status_code == 200
    polled = poll_resp.json()
    assert polled["status"] == "SUBMITTED"
    assert polled["updated_analysis"]["risk_score"] == submitted["updated_analysis"]["risk_score"]
    assert polled["diff"]["risk_after"] == submitted["diff"]["risk_after"]


def test_partial_answers_leave_unanswered_items_open() -> None:
    """Zero-hallucination: answering only Budget resolves Budget while leaving others MISSING."""
    raw = "Build a website."
    baseline = _analyze(raw)
    created = client.post(
        "/api/v1/magic-links",
        json={"original_message": raw, "analysis": baseline, "mode": "cloud"},
    ).json()
    budget_q = next(q for q in created["open_questions"] if q["category"] == "Budget")

    resp = client.post(
        f"/api/v1/magic-links/{created['token']}/submit",
        json={
            "answers": [
                {"question_id": budget_q["id"], "category": "Budget", "answer": "Budget is $3,200."}
            ]
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert any("Budget" in s for s in data["diff"]["resolved_items"])
    assert any("Content Owner" in s for s in data["diff"]["still_missing_items"])


def test_duplicate_submit_rejected_409() -> None:
    raw = "Build a website."
    baseline = _analyze(raw)
    created = client.post(
        "/api/v1/magic-links",
        json={"original_message": raw, "analysis": baseline},
    ).json()
    first_q = created["open_questions"][0]
    payload = {"answers": [{"question_id": first_q["id"], "category": first_q["category"], "answer": "$2,000"}]}

    assert client.post(f"/api/v1/magic-links/{created['token']}/submit", json=payload).status_code == 200
    second = client.post(f"/api/v1/magic-links/{created['token']}/submit", json=payload)
    assert second.status_code == 409
    assert second.json()["detail"]["error"] == "MAGIC_LINK_ALREADY_SUBMITTED"


def test_invalid_token_returns_404() -> None:
    assert client.get("/api/v1/magic-links/nonexistent-token-123").status_code == 404
    resp = client.post(
        "/api/v1/magic-links/nonexistent-token-123/submit",
        json={"answers": [{"question_id": "q_01", "category": "Budget", "answer": "$1,000"}]},
    )
    assert resp.status_code == 404


def test_expired_token_returns_410(isolated_magic_db: Path) -> None:
    raw = "Build a modern website quickly."
    baseline = _analyze(raw)
    created = client.post(
        "/api/v1/magic-links",
        json={"original_message": raw, "analysis": baseline},
    ).json()
    token = created["token"]

    # Force expires_at into the past directly in SQLite
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).replace(microsecond=0).isoformat()
    with sqlite3.connect(str(isolated_magic_db)) as conn:
        conn.execute("UPDATE magic_links SET expires_at = ? WHERE token = ?", (past, token))
        conn.commit()

    get_resp = client.get(f"/api/v1/magic-links/{token}")
    assert get_resp.status_code == 410
    assert get_resp.json()["detail"]["error"] == "MAGIC_LINK_EXPIRED"

    submit_resp = client.post(
        f"/api/v1/magic-links/{token}/submit",
        json={"answers": [{"question_id": "q_01", "category": "Budget", "answer": "$1,000"}]},
    )
    assert submit_resp.status_code == 410


def test_create_magic_link_complete_spec_returns_422() -> None:
    complete = (
        "Build a 5-page marketing website (Home, Features, Pricing, About, Contact) using React "
        "and Tailwind CSS with a contact form, newsletter signup, and blog CMS. Hard launch deadline "
        "is July 15, 2027. Approved fixed budget is $4,500. Our marketing team (Sarah Chen) will "
        "provide all final copywriting, logos, and photography by June 20, 2027."
    )
    baseline = _analyze(complete)
    assert baseline["follow_up_questions"] == []
    resp = client.post(
        "/api/v1/magic-links",
        json={"original_message": complete, "analysis": baseline},
    )
    assert resp.status_code == 422
    assert resp.json()["detail"]["error"] == "NO_OPEN_QUESTIONS"


def test_empty_or_whitespace_answers_rejected_422() -> None:
    raw = "Build a website."
    baseline = _analyze(raw)
    created = client.post(
        "/api/v1/magic-links",
        json={"original_message": raw, "analysis": baseline},
    ).json()
    assert (
        client.post(f"/api/v1/magic-links/{created['token']}/submit", json={"answers": []}).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/magic-links/{created['token']}/submit",
            json={"answers": [{"question_id": "q_01", "category": "Budget", "answer": "   "}]},
        ).status_code
        == 422
    )

