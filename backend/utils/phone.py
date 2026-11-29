"""Phone number normalization and lookup helpers."""

import re


def clean_phone_number(phone: str) -> str:
    """Normalize an Indian phone number into canonical E.164 format (+91...)."""
    cleaned = re.sub(r"[^\d+]", "", phone or "")
    if cleaned.startswith("+"):
        return cleaned
    if len(cleaned) == 10:
        return f"+91{cleaned}"
    if len(cleaned) == 12 and cleaned.startswith("91"):
        return f"+{cleaned}"
    return f"+{cleaned}" if cleaned else ""


def phone_lookup_candidates(raw_phone: str) -> list[str]:
    """Generate unique phone number formats for exact matching against stored users."""
    trimmed = (raw_phone or "").strip()
    digits = re.sub(r"\D", "", trimmed)
    candidates = [trimmed, clean_phone_number(trimmed)]
    if len(digits) >= 10:
        candidates.append(digits[-10:])
    return [c for c in dict.fromkeys(candidates) if c]
