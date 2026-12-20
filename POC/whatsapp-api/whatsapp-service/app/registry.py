"""The event registry: which approved WhatsApp template to use for which event.

Callers never name a template or its parameter order. They send an event name and a dict of
data; this file (events.json) turns that into the template call. To support a new sector:
create and get approval for the template in WhatsApp Manager, then add one entry here.
"""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class EventDef:
    name: str
    template: str
    language: str
    category: str = "UTILITY"
    description: str = ""
    body_params: list[str] = field(default_factory=list)


class MissingData(ValueError):
    def __init__(self, missing: list[str]):
        super().__init__(f"missing data fields: {', '.join(missing)}")
        self.missing = missing


def load_registry(path: str | Path) -> dict[str, EventDef]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    registry: dict[str, EventDef] = {}
    for name, spec in raw.items():
        registry[name] = EventDef(
            name=name,
            template=spec["template"],
            language=spec.get("language", "en"),
            category=spec.get("category", "UTILITY"),
            description=spec.get("description", ""),
            body_params=list(spec.get("body_params", [])),
        )
    return registry


def clean_param(value: Any) -> str:
    """WhatsApp rejects template parameters with new lines, tabs or more than 4 spaces in a row."""
    text = str(value)
    text = re.sub(r"[\r\n\t]+", " ", text)
    text = re.sub(r" {4,}", "   ", text)
    return text.strip()


def build_template_payload(event: EventDef, to_phone: str, data: dict[str, Any]) -> dict[str, Any]:
    """Build the Cloud API request body for one template message."""
    missing = [p for p in event.body_params if data.get(p) in (None, "")]
    if missing:
        raise MissingData(missing)

    template: dict[str, Any] = {"name": event.template, "language": {"code": event.language}}
    if event.body_params:
        template["components"] = [
            {
                "type": "body",
                "parameters": [{"type": "text", "text": clean_param(data[p])} for p in event.body_params],
            }
        ]
    return {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_phone,
        "type": "template",
        "template": template,
    }
