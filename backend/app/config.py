import os


class Settings:
    """Environment-driven settings. Defaults are for local development only."""

    def __init__(self) -> None:
        self.database_url: str = os.environ.get("DATABASE_URL", "sqlite:///./study_circle.db")
        self.secret_key: str = os.environ.get("SECRET_KEY", "dev-only-change-me")
        self.access_token_minutes: int = int(os.environ.get("ACCESS_TOKEN_MINUTES", "720"))
        self.cors_origins: list[str] = [
            o.strip()
            for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip()
        ]
        self.app_env: str = os.environ.get("APP_ENV", "development")

    def validate(self) -> None:
        if self.app_env == "production" and self.secret_key == "dev-only-change-me":
            raise RuntimeError("SECRET_KEY must be set when APP_ENV=production")


settings = Settings()
