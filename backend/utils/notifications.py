"""Optional SMS notification helpers with local console demo fallback."""

from twilio.rest import Client

from config import TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
from utils.phone import clean_phone_number

_PLACEHOLDER_VALUES = {"", "ACyour_twilio_sid", "your_twilio_token", "your_twilio_phone"}


def is_sms_configured() -> bool:
    """Return True only when real Twilio credentials and sender number are set."""
    return (
        TWILIO_ACCOUNT_SID not in _PLACEHOLDER_VALUES
        and TWILIO_AUTH_TOKEN not in _PLACEHOLDER_VALUES
        and TWILIO_PHONE_NUMBER not in _PLACEHOLDER_VALUES
        and TWILIO_ACCOUNT_SID.startswith("AC")
    )


def send_sms(to_phone: str, message: str) -> dict:
    """Send an SMS via Twilio when configured, otherwise log to local console."""
    phone = clean_phone_number(to_phone)
    if not is_sms_configured():
        print(f"[DEMO SMS -> {phone}] {message}")
        return {"success": True, "demo": True, "status": "logged"}

    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        sms = client.messages.create(body=message, from_=TWILIO_PHONE_NUMBER, to=phone)
        return {"success": True, "sid": sms.sid, "status": sms.status}
    except Exception as exc:
        print(f"SMS delivery error: {exc}")
        return {"success": False, "error": str(exc)}


def send_auction_winner_notification(phone: str, name: str, group: str, amount: float) -> dict:
    """Notify the winning member after an auction closes."""
    message = (
        f"Congratulations {name}! You won the auction for group {group}. "
        f"Amount: Rs.{amount:,.0f}. Payout will be transferred within 24 hours."
    )
    return send_sms(phone, message)
