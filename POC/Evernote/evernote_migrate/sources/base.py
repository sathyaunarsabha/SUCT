from __future__ import annotations

from typing import Any, Protocol


class Source(Protocol):
    """Interface the migrator depends on; implementations own auth and retries."""

    name: str

    def authorize(self) -> None:
        """Interactive browser authorization, if required."""
        ...

    def discover(self) -> dict[str, Any]:
        """Return a manifest with notebooks, tags, and a note index."""
        ...

    def get_note(self, guid: str) -> dict[str, Any]:
        """Return note content, metadata, tag references and attachments."""
        ...

    def get_attachment(self, note_guid: str, identifier: str) -> bytes:
        """Return raw attachment bytes for a resource hash on a note."""
        ...

    def close(self) -> None:
        ...
