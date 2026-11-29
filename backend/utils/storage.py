"""Local upload filesystem utilities for private KYC and screenshot files."""

import os
from pathlib import Path

from config import UPLOAD_ROOT


def get_upload_root() -> Path:
    """Ensure and return the local upload root directory."""
    UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
    return UPLOAD_ROOT


def get_upload_subdir(subdir: str) -> Path:
    """Ensure and return a category subdirectory under the upload root."""
    path = get_upload_root() / subdir
    path.mkdir(parents=True, exist_ok=True)
    return path


def safe_extension(filename: str | None, default: str = "bin") -> str:
    """Extract a sanitized lowercase filename extension without the leading dot."""
    if not filename or "." not in filename:
        return default
    ext = os.path.splitext(filename)[1].lstrip(".").lower()
    return ext if ext.isalnum() else default
