import os
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent

# Load .env from backend/ or repo root if present
for env_path in (BACKEND_DIR / ".env", ROOT_DIR / ".env"):
    if env_path.exists():
        load_dotenv(env_path, override=False)


class Settings:
    """Application configuration loaded exclusively from environment variables with safe dev defaults."""

    def __init__(self) -> None:
        self.app_name: str = "HC-01 AI Powered OPD Triage Assistant"
        self.app_version: str = "1.0.0"
        self.environment: str = os.getenv("ENVIRONMENT", "development")
        self.demo_mode: bool = os.getenv("DEMO_MODE", "true").lower() == "true"

        self.database_url: str = os.getenv("DATABASE_URL", "pgserver://local")
        pgdata_raw = os.getenv("PGDATA_DIR", str(BACKEND_DIR / "pgdata"))
        pgdata_path = Path(pgdata_raw)
        if not pgdata_path.is_absolute():
            pgdata_path = (BACKEND_DIR / pgdata_path).resolve()
        self.pgdata_dir: Path = pgdata_path

        env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
        self.using_default_jwt_secret: bool = len(env_secret) == 0
        self.jwt_secret_key: str = env_secret or "dev-only-hc01-insecure-default-change-in-env-32bytes"
        self.jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
        self.jwt_expire_minutes: int = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "480"))

        cors_raw = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        )
        self.cors_origins: list[str] = [o.strip() for o in cors_raw.split(",") if o.strip()]

        self.ml_artifacts_dir: Path = BACKEND_DIR / "ml_artifacts"
        self.data_dir: Path = BACKEND_DIR / "data"


@lru_cache
def get_settings() -> Settings:
    return Settings()
