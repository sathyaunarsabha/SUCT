from __future__ import annotations

import html as html_module
import json
import re
import unicodedata
from html.parser import HTMLParser
from typing import Any, Iterable, Mapping

MIME_EXTENSIONS = {
    "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif",
    "image/webp": "webp", "image/svg+xml": "svg", "application/pdf": "pdf",
}
GUID_RE = re.compile(r"(?i)(?:evernote:///view/[^/]+/[^/]+/|/shard/[^/]+/(?:nl|view)/)([0-9a-f-]{16,}|[a-z0-9]{16,})")


def _first(mapping: Mapping[str, Any], keys: Iterable[str]) -> Any:
    for key in keys:
        if key in mapping and mapping[key] not in (None, ""):
            return mapping[key]
    return None


def normalize_tag(value: Any, space_replacement: str = "-") -> str:
    text = str(value).strip().lstrip("#")
    chars: list[str] = []
    for char in text:
        if char.isspace():
            chars.append(space_replacement)
        elif char in "-_/" or unicodedata.category(char)[0] in ("L", "M", "N"):
            # Keep Unicode letters and combining marks (e.g. Tamil vowel signs).
            chars.append(char)
        else:
            chars.append(space_replacement)
    text = "".join(chars)
    text = re.sub(rf"{re.escape(space_replacement)}+", space_replacement, text)
    text = re.sub(r"/+", "/", text).strip(f"{space_replacement}/")
    return text or "untagged"


def _tag_identity(tag: Mapping[str, Any]) -> Any:
    return _first(tag, ("id", "guid", "tagId", "tagGuid", "name"))


def _tag_parent(tag: Mapping[str, Any]) -> Any:
    parent = _first(tag, ("parentId", "parentGuid", "parent_id", "parent_guid", "parent"))
    if isinstance(parent, Mapping):
        return _tag_identity(parent)
    return parent


def build_tag_paths(
    tags: Iterable[Mapping[str, Any]],
    separator: str = "/",
    space_replacement: str = "-",
) -> dict[Any, str]:
    """Resolve tag parent chains into Obsidian-compatible nested tag strings."""
    by_id: dict[Any, Mapping[str, Any]] = {}
    ordered: list[Mapping[str, Any]] = []
    for tag in tags:
        identity = _tag_identity(tag)
        if identity is None:
            continue
        by_id[identity] = tag
        ordered.append(tag)

    paths: dict[Any, str] = {}
    for tag in ordered:
        chain: list[str] = []
        current: Mapping[str, Any] | None = tag
        seen: set[Any] = set()
        while current is not None:
            identity = _tag_identity(current)
            if identity in seen:
                break
            seen.add(identity)
            name = _first(current, ("name", "label", "title")) or str(identity)
            chain.append(normalize_tag(name, space_replacement))
            parent_id = _tag_parent(current)
            current = by_id.get(parent_id) if parent_id is not None else None
        paths[_tag_identity(tag)] = separator.join(reversed(chain))
    return paths


def frontmatter(metadata: Mapping[str, Any], tags: Iterable[str]) -> str:
    lines = ["---"]
    for key in ("title", "created", "updated", "source", "notebook", "stack", "evernote_guid"):
        value = metadata.get(key)
        if value not in (None, ""):
            lines.append(f"{key}: {json.dumps(str(value), ensure_ascii=False)}")
    tag_list = list(tags)
    if tag_list:
        lines.append("tags:")
        lines.extend(f"  - {json.dumps(tag, ensure_ascii=False)}" for tag in tag_list)
    lines.append("---")
    return "\n".join(lines) + "\n\n"


class _MarkdownParser(HTMLParser):
    HEADINGS = {f"h{i}": i for i in range(1, 7)}

    def __init__(
        self,
        resource_map: Mapping[str, str],
        note_link_map: Mapping[str, str],
        resources_dir: str,
    ) -> None:
        super().__init__(convert_charrefs=True)
        self.resource_map = resource_map
        self.note_link_map = note_link_map
        self.resources_dir = resources_dir
        self.parts: list[str] = []
        self.tags: list[str] = []
        self.hrefs: list[str | None] = []
        self.wiki_links: list[bool] = []
        self.wiki_display: list[str] = []
        self.list_stack: list[str] = []
        self.list_counters: list[int] = []
        self.in_pre = False
        self.warnings: list[str] = []

    def emit(self, text: str) -> None:
        self.parts.append(text)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {key.lower(): (value or "") for key, value in attrs}
        self.tags.append(tag)
        if tag in self.HEADINGS:
            self.emit("\n\n" + "#" * self.HEADINGS[tag] + " ")
        elif tag in ("p", "div", "section", "article", "table", "tr"):
            self.emit("\n\n")
        elif tag == "br":
            self.emit("\n")
        elif tag == "hr":
            self.emit("\n\n---\n\n")
        elif tag in ("strong", "b"):
            self.emit("**")
        elif tag in ("em", "i", "u"):
            self.emit("*" if tag != "u" else "_")
        elif tag == "code" and not self.in_pre:
            self.emit("`")
        elif tag == "pre":
            self.emit("\n\n```\n")
            self.in_pre = True
        elif tag in ("ul", "ol"):
            self.list_stack.append(tag)
            self.list_counters.append(0)
            self.emit("\n")
        elif tag == "li":
            self.emit("\n")
            if self.list_stack and self.list_stack[-1] == "ol":
                self.list_counters[-1] += 1
                self.emit(f"{self.list_counters[-1]}. ")
            else:
                self.emit("- ")
        elif tag == "blockquote":
            self.emit("\n\n> ")
        elif tag == "a":
            href = attributes.get("href")
            match = GUID_RE.search(href or "")
            target = self.note_link_map.get(match.group(1)) if match else None
            self.hrefs.append(href)
            self.wiki_links.append(bool(target))
            self.wiki_display.append("")
            self.emit(f"[[{target}|" if target else "[")
        elif tag in ("td", "th"):
            self.emit(" | ")
        elif tag == "en-todo":
            self.emit("- [x] " if attributes.get("checked", "").lower() in ("true", "1") else "- [ ] ")
        elif tag == "en-crypt":
            self.warnings.append("encrypted content skipped")
            self.emit("\n\n> [!warning] Encrypted content could not be imported\n\n")
        elif tag in ("img", "en-media"):
            key = attributes.get("hash") or attributes.get("src") or attributes.get("data")
            mime = attributes.get("type", "")
            filename = self.resource_map.get(key) if key else None
            if not filename and key:
                extension = MIME_EXTENSIONS.get(mime, "bin")
                filename = f"{re.sub(r'[^A-Za-z0-9_.-]', '_', key)}.{extension}"
            if filename:
                self.emit(f"\n\n![[{self.resources_dir}/{filename}]]\n\n")
            elif tag == "img" and attributes.get("src"):
                self.emit(f"\n\n![]({attributes['src']})\n\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in self.tags:
            while self.tags and self.tags[-1] != tag:
                self.tags.pop()
            if self.tags:
                self.tags.pop()
        if tag in self.HEADINGS:
            self.emit("\n\n")
        elif tag in ("p", "div", "section", "article", "table", "tr"):
            self.emit("\n\n")
        elif tag in ("strong", "b"):
            self.emit("**")
        elif tag in ("em", "i", "u"):
            self.emit("*" if tag != "u" else "_")
        elif tag == "code" and not self.in_pre:
            self.emit("`")
        elif tag == "pre":
            self.in_pre = False
            self.emit("\n```\n\n")
        elif tag in ("ul", "ol"):
            if self.list_stack:
                self.list_stack.pop()
            if self.list_counters:
                self.list_counters.pop()
            self.emit("\n")
        elif tag == "li":
            self.emit("\n")
        elif tag == "blockquote":
            self.emit("\n\n")
        elif tag == "a":
            href = self.hrefs.pop() if self.hrefs else None
            is_wiki = self.wiki_links.pop() if self.wiki_links else False
            display = self.wiki_display.pop() if self.wiki_display else ""
            if is_wiki:
                self.emit(display.strip() + "]]")
            elif href:
                self.emit(f"]({href})")
            else:
                self.emit("]")

    def handle_data(self, data: str) -> None:
        text = data if self.in_pre else re.sub(r"[ \t\r\n]+", " ", data)
        if self.wiki_links and self.wiki_links[-1]:
            if self.wiki_display:
                self.wiki_display[-1] += text
            return
        self.emit(text)

    def result(self) -> tuple[str, list[str]]:
        text = "".join(self.parts)
        text = re.sub(r"[\t ]+\n", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip() + "\n", sorted(set(self.warnings))


def html_to_markdown(
    source: str | None,
    resource_map: Mapping[str, str] | None = None,
    note_link_map: Mapping[str, str] | None = None,
    resources_dir: str = "_resources",
) -> tuple[str, list[str]]:
    parser = _MarkdownParser(resource_map or {}, note_link_map or {}, resources_dir)
    if source:
        parser.feed(html_module.unescape(source) if "&lt;" in source else source)
        parser.close()
    return parser.result()
