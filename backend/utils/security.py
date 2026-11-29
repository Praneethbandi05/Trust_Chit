"""Security helpers for password hashing, upload validation, and authorization."""

import bcrypt
from fastapi import HTTPException, UploadFile

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

IMAGE_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
DOCUMENT_MIME_TYPES = IMAGE_MIME_TYPES | {"application/pdf"}


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    if not password or len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    if not password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def detect_mime_from_bytes(data: bytes) -> str | None:
    """Inspect magic bytes to identify safe image/PDF file types."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    return None


async def read_and_validate_upload(
    file: UploadFile,
    allowed_mimes: set[str],
    max_bytes: int = MAX_UPLOAD_BYTES,
) -> tuple[bytes, str, str]:
    """
    Read an uploaded file, enforce size limit and magic-byte validation.
    Returns (bytes, detected_mime, canonical_extension).
    """
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(data) > max_bytes:
        raise HTTPException(status_code=400, detail="File exceeds 5 MB limit")

    detected_mime = detect_mime_from_bytes(data)
    if not detected_mime or detected_mime not in allowed_mimes:
        raise HTTPException(
            status_code=400,
            detail="Unsupported or invalid file content. Only valid JPG, PNG, WEBP, or PDF files are allowed.",
        )

    ext_map = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "application/pdf": "pdf",
    }
    return data, detected_mime, ext_map[detected_mime]
