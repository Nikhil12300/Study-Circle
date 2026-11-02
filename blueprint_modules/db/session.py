from typing import Generator, List, Union
from uuid import UUID
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """Dependency that yields a database session and closes it on finish."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def set_rls_context(
    db: Session,
    branch_ids: Union[str, UUID, List[Union[str, UUID]]] | None = None,
    institute_ids: Union[str, UUID, List[Union[str, UUID]]] | None = None,
    user_id: Union[str, UUID] | None = None,
) -> None:
    """Sets transaction-local configuration variables for PostgreSQL RLS policies.
    Policies match app_allowed_branch_ids() and app_allowed_institute_ids() in schema.sql.
    """
    if branch_ids is not None:
        if isinstance(branch_ids, (list, tuple, set)):
            b_val = ",".join(str(b) for b in branch_ids)
        else:
            b_val = str(branch_ids)
        db.execute(text("SELECT set_config('app.allowed_branch_ids', :val, true)"), {"val": b_val})

    if institute_ids is not None:
        if isinstance(institute_ids, (list, tuple, set)):
            i_val = ",".join(str(i) for i in institute_ids)
        else:
            i_val = str(institute_ids)
        db.execute(text("SELECT set_config('app.allowed_institute_ids', :val, true)"), {"val": i_val})

    if user_id is not None:
        db.execute(text("SELECT set_config('app.current_user_id', :val, true)"), {"val": str(user_id)})
