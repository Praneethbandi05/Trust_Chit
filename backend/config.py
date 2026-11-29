"""Centralized configuration loaded from backend/.env."""

from pathlib import Path
import os
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")


def _resolve_database_url() -> str:
    raw_url = os.getenv("DATABASE_URL") or f"sqlite:///{(BACKEND_DIR / 'chitfund.db').as_posix()}"
    if raw_url.startswith("sqlite:///./"):
        rel_path = raw_url[len("sqlite:///./"):]
        return f"sqlite:///{(BACKEND_DIR / rel_path).as_posix()}"
    return raw_url


def _resolve_upload_root() -> Path:
    configured = os.getenv("UPLOAD_DIR")
    return Path(configured) if configured else BACKEND_DIR / "uploads"


def _parse_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "*")
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or ["*"]


DATABASE_URL: str = _resolve_database_url()
SQL_ECHO: bool = os.getenv("SQL_ECHO", "false").lower() in ("1", "true", "yes")

JWT_SECRET: str = os.getenv("JWT_SECRET", "chitfund_secret_2024")
JWT_ALGORITHM: str = "HS256"
JWT_EXPIRE_DAYS: int = 30

ALLOWED_ORIGINS: list[str] = _parse_allowed_origins()
UPLOAD_ROOT: Path = _resolve_upload_root()
ADMIN_DEFAULT_PASSWORD: str = os.getenv("ADMIN_DEFAULT_PASSWORD", "Admin@123")

TWILIO_ACCOUNT_SID: str = os.getenv("TWILIO_ACCOUNT_SID", "")
TWILIO_AUTH_TOKEN: str = os.getenv("TWILIO_AUTH_TOKEN", "")
TWILIO_PHONE_NUMBER: str = os.getenv("TWILIO_PHONE_NUMBER", "")
