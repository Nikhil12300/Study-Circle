import os


class Settings:
    """Environment-driven settings. Defaults are for local development only."""

    def __init__(self) -> None:
        database_url = os.environ.get("DATABASE_URL", "sqlite:///./study_circle.db")
        if database_url.startswith("postgres://"):
            database_url = "postgresql+psycopg://" + database_url.removeprefix("postgres://")
        elif database_url.startswith("postgresql://"):
            database_url = "postgresql+psycopg://" + database_url.removeprefix("postgresql://")
        self.database_url: str = database_url
        self.secret_key: str = os.environ.get("SECRET_KEY", "dev-only-change-me")
        self.access_token_minutes: int = int(os.environ.get("ACCESS_TOKEN_MINUTES", "720"))
        self.reset_token_minutes: int = int(os.environ.get("RESET_TOKEN_MINUTES", "15"))
        self.max_login_attempts: int = int(os.environ.get("MAX_LOGIN_ATTEMPTS", "5"))
        self.login_window_seconds: int = int(os.environ.get("LOGIN_WINDOW_SECONDS", "300"))
        self.cors_origins: list[str] = [
            o.strip()
            for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip()
        ]
        self.app_env: str = os.environ.get("APP_ENV", "development")

    def validate(self) -> None:
        if self.app_env == "production":
            if self.secret_key == "dev-only-change-me":
                raise RuntimeError("SECRET_KEY must be set when APP_ENV=production")
            if len(self.secret_key) < 32:
                raise RuntimeError("SECRET_KEY must be at least 32 characters long in production")


settings = Settings()
