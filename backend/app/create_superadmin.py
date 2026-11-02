"""Create the first central (super admin) account without loading any demo data.

Usage:  python -m app.create_superadmin you@example.com "Your Name"
"""
import getpass
import sys

from sqlalchemy import func, select

from . import models as m
from .database import Base, SessionLocal, engine
from .security import hash_password


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit('Usage: python -m app.create_superadmin <email> "<full name>"')
    email, name = sys.argv[1].strip().lower(), sys.argv[2].strip()
    password = getpass.getpass("Password (min 8 characters): ")
    if len(password) < 8 or password != getpass.getpass("Repeat password: "):
        sys.exit("Passwords must match and be at least 8 characters.")
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        if db.scalar(select(m.User.id).where(func.lower(m.User.email) == email)):
            sys.exit("A user with that email already exists.")
        db.add(m.User(email=email, password_hash=hash_password(password), full_name=name, role=m.Role.super_admin.value))
        db.commit()
    print(f"Super admin created: {email}")


if __name__ == "__main__":
    main()
