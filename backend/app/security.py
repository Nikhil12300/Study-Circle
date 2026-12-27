from __future__ import annotations
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import bcrypt
import jwt

from .config import settings

ALGORITHM = "HS256"


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode()[:72], bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode()[:72], hashed.encode())
    except ValueError:
        return False


def create_access_token(user_id: int, role: str, branch_id: Optional[int]) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    payload = {"sub": str(user_id), "role": role, "branch_id": branch_id, "exp": exp, "type": "access"}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        if payload.get("type") and payload.get("type") != "access":
            return None
        return payload
    except jwt.PyJWTError:
        return None


def create_password_reset_token(user_id: int, email: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.reset_token_minutes)
    payload = {
        "sub": str(user_id),
        "email": email.lower(),
        "type": "pwd_reset",
        "exp": exp,
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_password_reset_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
        if payload.get("type") != "pwd_reset":
            return None
        return payload
    except jwt.PyJWTError:
        return None


class InMemoryRateLimiter:
    """Sliding window in-memory rate limiter for brute-force protection."""

    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._history: Dict[str, List[float]] = defaultdict(list)

    def is_rate_limited(self, key: str) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - self.window_seconds
        # Clean older entries
        self._history[key] = [t for t in self._history[key] if t > cutoff]

        if len(self._history[key]) >= self.max_attempts:
            oldest = self._history[key][0]
            retry_after = max(1, int(oldest + self.window_seconds - now))
            return True, retry_after

        return False, 0

    def record_attempt(self, key: str) -> None:
        self._history[key].append(time.time())

    def reset(self, key: str) -> None:
        self._history.pop(key, None)


login_rate_limiter = InMemoryRateLimiter(
    max_attempts=settings.max_login_attempts,
    window_seconds=settings.login_window_seconds,
)
