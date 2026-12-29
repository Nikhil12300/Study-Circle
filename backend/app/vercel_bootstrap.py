"""Create the first central administrator during a Vercel deployment."""

import os

from sqlalchemy import func, select

from . import models as m
from .database import SessionLocal
from .security import hash_password


def main() -> None:
    email = os.environ.get("INITIAL_SUPERADMIN_EMAIL", "").strip().lower()
    password = os.environ.get("INITIAL_SUPERADMIN_PASSWORD", "")
    name = os.environ.get("INITIAL_SUPERADMIN_NAME", "Study Circle Central HQ").strip()

    if not email or not password:
        print("Initial superadmin environment variables are unset; skipping account bootstrap.")
        return

    with SessionLocal() as db:
        existing = db.scalar(select(m.User.id).where(func.lower(m.User.email) == email))
        if existing:
            print("Initial superadmin account already exists; leaving it unchanged.")
            return

        db.add(
            m.User(
                email=email,
                password_hash=hash_password(password),
                full_name=name or "Study Circle Central HQ",
                role=m.Role.super_admin.value,
                is_active=True,
            )
        )
        db.commit()
        print("Initial superadmin account created.")


if __name__ == "__main__":
    main()
