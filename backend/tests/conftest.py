from __future__ import annotations
import os
import sys
import tempfile
from pathlib import Path
from typing import Optional

# Must be set before the app is imported so it binds to a throwaway database.
os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"
os.environ["SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.seed import DEMO_PASSWORD, SUPER_EMAIL, SUPER_PASSWORD, seed


@pytest.fixture(scope="session")
def client():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed(db)
    with TestClient(app) as c:
        yield c


_tokens: dict[str, dict] = {}


@pytest.fixture(scope="session")
def auth(client):
    """auth('srt.admin@studycircle.in') -> Authorization headers (cached per account)."""

    def _auth(email: str, password: Optional[str] = None) -> dict:
        if email not in _tokens:
            pw = password or (SUPER_PASSWORD if email == SUPER_EMAIL else DEMO_PASSWORD)
            r = client.post("/api/auth/login", json={"email": email, "password": pw})
            assert r.status_code == 200, r.text
            _tokens[email] = {"Authorization": f"Bearer {r.json()['access_token']}"}
        return _tokens[email]

    return _auth


@pytest.fixture(scope="session")
def branches(client, auth):
    rows = client.get("/api/branches", headers=auth(SUPER_EMAIL)).json()
    return {b["code"]: b["id"] for b in rows}
