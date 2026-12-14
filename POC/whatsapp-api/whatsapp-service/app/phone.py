"""Phone number clean-up. WhatsApp wants the full number with country code, digits only."""

import re


class InvalidPhone(ValueError):
    pass


def normalize_phone(raw: str, default_country_code: str = "91") -> str:
    """Return digits with country code, e.g. '98765 43210' -> '919876543210'.

    Accepts +91 98765 43210, 0091-98765-43210, 098765 43210 and 9876543210.
    """
    if raw is None:
        raise InvalidPhone("phone number is empty")
    digits = re.sub(r"[\s\-().]", "", str(raw))
    if digits.startswith("+"):
        digits = digits[1:]
    elif digits.startswith("00"):
        digits = digits[2:]
    if not digits.isdigit():
        raise InvalidPhone(f"phone number has invalid characters: {raw!r}")

    if default_country_code == "91":
        if len(digits) == 11 and digits.startswith("0"):
            digits = digits[1:]
        if len(digits) == 10:
            if digits[0] not in "6789":
                raise InvalidPhone(f"not a valid Indian mobile number: {raw!r}")
            digits = "91" + digits
    elif len(digits) <= 10:
        digits = default_country_code + digits.lstrip("0")

    if not 8 <= len(digits) <= 15:
        raise InvalidPhone(f"phone number has the wrong length: {raw!r}")
    return digits


def mask_phone(phone: str) -> str:
    """For logs: 919876543210 -> 91******3210."""
    if len(phone) <= 6:
        return "***"
    return phone[:2] + "*" * (len(phone) - 6) + phone[-4:]
