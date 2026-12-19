from __future__ import annotations

import asyncio
import json
import queue
import random
import re
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Iterable, Mapping
from urllib.parse import parse_qs, urlparse

import httpx2
from mcp.client.auth import AuthorizationCodeResult, OAuthClientProvider, TokenStorage
from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp.shared.auth import (
    OAuthClientInformationFull,
    OAuthClientMetadata,
    OAuthToken,
)
from pydantic import AnyUrl

from .. import converter
from ..config import Config
from ..state import JsonStore, utcnow

RATE_LIMIT_PATTERN = re.compile(r"(?i)(rate.?limit|too many requests|429|retry.after|quota)")
ROW_RE = re.compile(r"^\s*\d+\.\s+([0-9a-fA-F-]{36})\s+[—–-]\s+(.+?)\s*$")
SUMMARY_RE = re.compile(r"Showing\s+(\d+)\s+of\s+(\d+)\s+\(startIndex=(\d+)(.*)\)")
STACK_RE = re.compile(r"^(.*?)\s+\(Stack:\s*(.*?)\)\s*$")
URL_RE = re.compile(r"https?://[^\s\"'<>]+")
PAGE_SIZE = 100


class JsonFileTokenStorage(TokenStorage):
    """Persist MCP OAuth tokens and DCR client registration outside git."""

    def __init__(self, path: Path) -> None:
        self.store = JsonStore(path)

    def _read(self) -> dict[str, Any]:
        data = self.store.load({})
        return data if isinstance(data, dict) else {}

    def _write(self, **updates: Any) -> None:
        data = self._read()
        data.update(updates)
        self.store.save(data)

    async def get_tokens(self) -> OAuthToken | None:
        raw = self._read().get("tokens")
        return OAuthToken.model_validate(raw) if raw else None

    async def set_tokens(self, tokens: OAuthToken) -> None:
        self._write(
            tokens=json.loads(tokens.model_dump_json()),
            obtained_at=time.time(),
        )

    async def get_client_info(self) -> OAuthClientInformationFull | None:
        raw = self._read().get("client_info")
        return OAuthClientInformationFull.model_validate(raw) if raw else None

    async def set_client_info(self, client_info: OAuthClientInformationFull) -> None:
        self._write(client_info=json.loads(client_info.model_dump_json()))


class _CallbackHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        params = parse_qs(urlparse(self.path).query)
        if "code" in params or "error" in params:
            self.server.result.put(params)  # type: ignore[attr-defined]
            body = b"<html><body><h1>Authorization received</h1><p>You can close this window.</p></body></html>"
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_error(404)

    def log_message(self, *_: Any) -> None:
        return


def _tool_schema(tool: Any) -> dict[str, Any]:
    schema = getattr(tool, "input_schema", None) or getattr(tool, "inputSchema", None) or {}
    return schema if isinstance(schema, dict) else {}


class McpSource:
    """Evernote official MCP server with OAuth DCR/PKCE and text-result parsing."""

    name = "mcp"

    def __init__(self, config: Config) -> None:
        self.config = config
        self.url = str(config.get("mcpUrl", "https://mcp.evernote.com/mcp"))
        self.port = int(config.get("callbackPort", 8080))
        self.redirect_uri = f"http://127.0.0.1:{self.port}/callback"
        self.storage = JsonFileTokenStorage(config.path("tokenStoragePath"))
        self.session: ClientSession | None = None
        self.tools: dict[str, Any] = {}
        self.http_client: Any = None
        self.transport_cm: Any = None
        self.callback_server: ThreadingHTTPServer | None = None
        self.callback_thread: threading.Thread | None = None
        self.callback_result: queue.Queue[dict[str, list[str]]] | None = None
        self.checkpoint_callback: Any = None
        self._loop = asyncio.new_event_loop()
        self._loop_thread = threading.Thread(target=self._run_loop, name="mcp-loop", daemon=True)
        self._loop_thread.start()

    def set_checkpoint_callback(self, callback: Any) -> None:
        self.checkpoint_callback = callback

    # ---------- event loop plumbing ----------

    def _run_loop(self) -> None:
        asyncio.set_event_loop(self._loop)
        self._loop.run_forever()

    def _call(self, coroutine: Any, timeout: float = 900.0) -> Any:
        future = asyncio.run_coroutine_threadsafe(coroutine, self._loop)
        return future.result(timeout=timeout)

    # ---------- local OAuth callback ----------

    def _start_callback_server(self) -> None:
        if self.callback_server:
            return
        self.callback_result = queue.Queue()
        server = ThreadingHTTPServer(("127.0.0.1", self.port), _CallbackHandler)
        server.result = self.callback_result  # type: ignore[attr-defined]
        self.callback_server = server
        self.callback_thread = threading.Thread(target=server.serve_forever, daemon=True)
        self.callback_thread.start()

    async def _redirect_handler(self, authorization_url: str) -> None:
        print("\nOpen this URL in your browser to authorize Evernote:")
        print(authorization_url)
        await asyncio.to_thread(webbrowser.open, authorization_url)

    async def _callback_handler(self) -> AuthorizationCodeResult:
        if self.callback_result is None:
            raise RuntimeError(
                "Evernote session needs re-authorization. Run `python -m evernote_migrate auth` again."
            )
        params = await asyncio.to_thread(self.callback_result.get, True, 300)
        if "error" in params:
            raise RuntimeError(f"Evernote authorization failed: {params['error']}")
        code = params.get("code", [None])[0]
        if not code:
            raise RuntimeError("Evernote callback did not include an authorization code.")
        return AuthorizationCodeResult(
            code=code,
            state=params.get("state", [None])[0],
            iss=params.get("iss", [None])[0],
        )

    # ---------- connection / authorization ----------

    async def _connect_async(self) -> None:
        if self.session:
            return
        metadata = OAuthClientMetadata(
            client_name="Evernote to Obsidian Migrator",
            redirect_uris=[AnyUrl(self.redirect_uri)],
            grant_types=["authorization_code", "refresh_token"],
            response_types=["code"],
            token_endpoint_auth_method="none",
        )
        oauth = OAuthClientProvider(
            server_url=self.url,
            client_metadata=metadata,
            storage=self.storage,
            redirect_handler=self._redirect_handler,
            callback_handler=self._callback_handler,
        )
        # The SDK tracks expiry only in memory. Restore it from persisted issue time
        # so a fresh process refreshes the token instead of triggering full re-auth.
        await oauth._initialize()
        tokens = oauth.context.current_tokens
        raw = self.storage._read()
        obtained_at = raw.get("obtained_at") or self.storage.store.path.stat().st_mtime
        if tokens and tokens.expires_in:
            oauth.context.token_expiry_time = float(obtained_at) + float(tokens.expires_in) - 60
        self.http_client = httpx2.AsyncClient(auth=oauth, timeout=httpx2.Timeout(30.0, read=300.0))
        self.transport_cm = streamable_http_client(url=self.url, http_client=self.http_client)
        streams = await self.transport_cm.__aenter__()
        self.session = ClientSession(streams[0], streams[1])
        await self.session.__aenter__()
        await self.session.initialize()
        tools_result = await self.session.list_tools()
        self.tools = {tool.name: tool for tool in getattr(tools_result, "tools", [])}
        self._dump_schemas()

    def _dump_schemas(self) -> None:
        path = self.config.path("workspacePath") / "tool_schemas.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            name: {
                "description": getattr(tool, "description", ""),
                "inputSchema": _tool_schema(tool),
            }
            for name, tool in self.tools.items()
        }
        JsonStore(path).save(payload)

    def authorize(self) -> None:
        self._start_callback_server()
        self._call(self._connect_async())
        print(f"Tools discovered: {len(self.tools)}. Schemas written to work/tool_schemas.json")

    # ---------- tool calls ----------

    @staticmethod
    def _extract(result: Any) -> Any:
        structured = getattr(result, "structuredContent", None)
        if structured not in (None, {}, []):
            return structured
        contents = getattr(result, "content", None) or []
        texts = [getattr(item, "text", "") for item in contents if getattr(item, "text", None)]
        joined = "\n".join(texts).strip()
        if not joined:
            return {}
        try:
            return json.loads(joined)
        except json.JSONDecodeError:
            return joined

    @staticmethod
    def _is_rate_limit(value: Any) -> bool:
        return bool(RATE_LIMIT_PATTERN.search(json.dumps(value, ensure_ascii=False, default=str)))

    @staticmethod
    def _is_connection_error(value: Any) -> bool:
        text = json.dumps(value, ensure_ascii=False, default=str)
        return bool(re.search(r"(?i)(connection closed|session closed|disconnected|broken pipe|connection reset)", text))

    async def _reset_session_async(self) -> None:
        for close in (
            lambda: self.session.__aexit__(None, None, None) if self.session else None,
            lambda: self.transport_cm.__aexit__(None, None, None) if self.transport_cm else None,
        ):
            coroutine = close()
            if coroutine is None:
                continue
            try:
                await asyncio.wait_for(coroutine, timeout=5)
            except Exception:
                pass
        self.session = None
        self.transport_cm = None
        if self.http_client:
            try:
                await asyncio.wait_for(self.http_client.aclose(), timeout=5)
            except Exception:
                pass
            self.http_client = None

    def _default_argument(self, key: str) -> Any:
        lowered = key.lower()
        if any(word in lowered for word in ("query", "search", "filter")):
            return ""
        if any(word in lowered for word in ("limit", "count", "size", "page")):
            return PAGE_SIZE
        if any(word in lowered for word in ("offset", "start", "skip", "index")):
            return 0
        return ""

    def _prepare_arguments(self, tool_name: str, supplied: Mapping[str, Any]) -> dict[str, Any]:
        schema = _tool_schema(self.tools.get(tool_name))
        properties = schema.get("properties", {})
        args = {key: value for key, value in supplied.items() if not properties or key in properties}
        for key in schema.get("required", []):
            if key not in args:
                args[key] = self._default_argument(key)
        return args

    def call_tool(self, name: str, arguments: Mapping[str, Any] | None = None) -> Any:
        return self._call(self._call_tool_async(name, dict(arguments or {})))

    async def _call_tool_async(self, name: str, arguments: dict[str, Any]) -> Any:
        if self.session is None:
            try:
                await self._connect_async()
            except Exception as exc:
                raise RuntimeError(
                    "Not connected to Evernote MCP. Run `python -m evernote_migrate auth` first. "
                    f"Details: {exc}"
                ) from exc
        assert self.session is not None
        prepared = self._prepare_arguments(name, arguments)
        max_retries = int(self.config.get("maxRetries", 6))
        base = float(self.config.get("retryBaseSeconds", 2.0))
        ceiling = float(self.config.get("retryMaxSeconds", 120.0))
        attempt = 0
        while True:
            try:
                result = await self.session.call_tool(name, prepared)
                data = self._extract(result)
                rate_limited = self._is_rate_limit(data)
                short_text = isinstance(data, str) and len(data) < 500 and "\n" not in data.strip()
                if rate_limited and (getattr(result, "isError", False) or short_text):
                    raise RuntimeError(f"rate limit: {data}")
                return data
            except Exception as exc:
                connection_error = self._is_connection_error(exc)
                rate_limited = self._is_rate_limit(exc)
                if not (connection_error or rate_limited) or attempt >= max_retries:
                    raise
                delay = min(ceiling, base * (2 ** attempt)) + random.uniform(0, base / 2)
                attempt += 1
                if self.checkpoint_callback:
                    self.checkpoint_callback()
                if connection_error:
                    print(f"[{name}] connection closed; checkpointing then reconnecting")
                    await self._reset_session_async()
                    await self._connect_async()
                    await asyncio.sleep(min(delay, 5.0))
                else:
                    print(f"[{name}] rate limited; checkpointing then waiting {delay:.1f}s")
                    await asyncio.sleep(delay)

    def _connect_or_fail(self) -> None:
        try:
            self._call(self._connect_async())
        except Exception as exc:
            raise RuntimeError(
                "Not connected to Evernote MCP. Run `python -m evernote_migrate auth` first. "
                f"Details: {exc}"
            ) from exc

    # ---------- paginated text parsing ----------

    @staticmethod
    def _parse_rows(text: str) -> list[dict[str, str]]:
        rows: list[dict[str, str]] = []
        for line in text.splitlines():
            match = ROW_RE.match(line)
            if not match:
                continue
            guid, name = match.group(1), match.group(2)
            stack_match = STACK_RE.match(name)
            rows.append(
                {
                    "guid": guid,
                    "name": (stack_match.group(1) if stack_match else name).strip(),
                    "stack": stack_match.group(2).strip() if stack_match else "",
                    "raw": name.strip(),
                }
            )
        return rows

    @staticmethod
    def _truncated(text: str, tool_name: str) -> bool:
        summary = SUMMARY_RE.search(text)
        if not summary:
            return False
        shown, total = int(summary.group(1)), int(summary.group(2))
        if "more available" in summary.group(4).lower() or shown < total:
            return True
        # search_tags saturates at 500 with no explicit "more available" flag.
        return tool_name == "search_tags" and shown >= 500

    def _search_all(self, tool_name: str, extra: Mapping[str, Any] | None = None) -> list[dict[str, str]]:
        extra = dict(extra or {})
        schema = _tool_schema(self.tools.get(tool_name))
        supports_index = "startIndex" in schema.get("properties", {})

        if supports_index:
            rows: list[dict[str, str]] = []
            seen: set[str] = set()
            start = 0
            for _ in range(200):
                text = str(self.call_tool(tool_name, {"maxResults": PAGE_SIZE, "startIndex": start, **extra}))
                batch = [row for row in self._parse_rows(text) if row["guid"] not in seen]
                for row in batch:
                    seen.add(row["guid"])
                rows.extend(batch)
                summary = SUMMARY_RE.search(text)
                if not summary or not batch:
                    break
                shown, total, index = (int(summary.group(i)) for i in (1, 2, 3))
                more = "more available" in summary.group(4).lower()
                if total > 0 and not batch:
                    raise RuntimeError(f"{tool_name} reported {total} results but returned none: {text[:200]}")
                start = index + max(shown, len(batch))
                if not more or shown == 0 or start >= total:
                    break
            return rows

        # Tools without a paging parameter: enumerate by substring partitions.
        collected: dict[str, dict[str, str]] = {}
        tried: set[str] = set()
        chars = set("abcdefghijklmnopqrstuvwxyz0123456789_-. \\/&'(),:;!#@")

        def fetch(query: str) -> tuple[list[dict[str, str]], str]:
            text = str(self.call_tool(tool_name, {"query": query, "maxResults": PAGE_SIZE, **extra}))
            batch = self._parse_rows(text)
            for row in batch:
                collected[row["guid"]] = row
            return batch, text

        initial, text = fetch("")
        if not self._truncated(text, tool_name):
            return list(collected.values())
        chars.update(char for row in initial for char in row["name"].lower())
        while True:
            pending = chars - tried
            if not pending:
                break
            for char in sorted(pending):
                tried.add(char)
                batch, _ = fetch(char)
                chars.update(c for row in batch for c in row["name"].lower())
        return list(collected.values())

    # ---------- discovery ----------

    def discover(self) -> dict[str, Any]:
        self._connect_or_fail()
        required = {"search_notebooks", "search_tags", "search_notes", "get_note", "get_attachment"}
        missing = required - set(self.tools)
        if missing:
            raise RuntimeError(f"MCP server is missing required tools: {', '.join(sorted(missing))}")

        notebook_rows = self._search_all("search_notebooks")
        space_rows = self._search_all("search_spaces") if "search_spaces" in self.tools else []
        tag_rows = self._search_all("search_tags")
        note_rows = self._search_all("search_notes", {"query": ""})

        notebooks_by_id: dict[str, dict[str, str]] = {}
        for row in notebook_rows:
            notebooks_by_id[row["guid"]] = {"name": row["name"], "stack": row["stack"]}
        space_names = {row["guid"]: row["name"] for row in space_rows}

        tags: list[dict[str, Any]] = [
            {"id": row["guid"], "name": row["name"], "parentId": None, "parentGuid": None}
            for row in tag_rows
        ]
        tag_paths = converter.build_tag_paths(tags)

        notes: dict[str, dict[str, Any]] = {}
        for row in note_rows:
            notes[row["guid"]] = {
                "title": row["name"],
                "notebook": "",
                "notebookId": "",
                "stack": row["stack"],
                "tags": [],
            }

        # search_notes rows omit notebook/stack; resolve them with the nbGuid filter.
        for notebook_id, info in notebooks_by_id.items():
            query = f'nbGuid:"{notebook_id}"'
            for row in self._search_all("search_notes", {"query": query}):
                note = notes.get(row["guid"])
                if note is None:
                    note = {"title": row["name"], "tags": []}
                    notes[row["guid"]] = note
                note.update(
                    title=note.get("title") or row["name"],
                    notebook=info["name"],
                    notebookId=notebook_id,
                    stack=info["stack"],
                )

        by_notebook: dict[str, dict[str, Any]] = {}
        by_stack: dict[str, dict[str, Any]] = {}
        for info in notebooks_by_id.values():
            stack = info["stack"] or "(no stack)"
            by_notebook.setdefault(info["name"], {"name": info["name"], "stack": stack, "notes": 0})
            by_stack.setdefault(stack, {"name": stack, "notebooks": set(), "notes": 0})
            by_stack[stack]["notebooks"].add(info["name"])
        for note in notes.values():
            nb = note.get("notebook") or "(unnamed)"
            stack = note.get("stack") or "(no stack)"
            by_notebook.setdefault(nb, {"name": nb, "stack": stack, "notes": 0})["notes"] += 1
            by_stack.setdefault(stack, {"name": stack, "notebooks": set(), "notes": 0})
            by_stack[stack]["notes"] += 1

        return {
            "source": self.name,
            "generated_at": utcnow(),
            "totals": {
                "notes": len(notes),
                "notebooks": len(notebooks_by_id),
                "stacks": len(by_stack),
                "tags": len(tag_rows),
                "attachments": 0,
            },
            "stacks": {
                name: {"name": name, "notebooks": len(info["notebooks"]), "notes": info["notes"]}
                for name, info in by_stack.items()
            },
            "notebooks": by_notebook,
            "notebooksById": notebooks_by_id,
            "spaces": space_names,
            "tags": tags,
            "tagPaths": {str(k): v for k, v in tag_paths.items()},
            "notes": notes,
        }

    # ---------- note retrieval ----------

    def _argument_name(self, tool_name: str, candidates: Iterable[str]) -> str:
        properties = _tool_schema(self.tools.get(tool_name)).get("properties", {})
        for candidate in candidates:
            if candidate in properties:
                return candidate
        return next(iter(candidates))

    def get_note(self, guid: str) -> dict[str, Any]:
        key = self._argument_name("get_note", ("noteId", "note_id", "guid", "id"))
        text = str(self.call_tool("get_note", {key: guid}))
        lines = text.split("\n", 2)
        title = (lines[0] if lines else "").strip()
        satellite: dict[str, Any] = {}
        if len(lines) > 1:
            try:
                satellite = json.loads(lines[1])
            except json.JSONDecodeError:
                satellite = {}
        content = lines[2] if len(lines) > 2 else ""

        attachments = []
        for item in satellite.get("resources", []) or []:
            attachments.append(
                {
                    "id": str(item.get("id") or ""),
                    "hash": str(item.get("hash") or ""),
                    "filename": str(item.get("name") or ""),
                    "mime": str(item.get("mime") or ""),
                    "size": item.get("sizeBytes"),
                }
            )
        tags = []
        for item in satellite.get("tags", []) or []:
            tags.append(
                {
                    "id": str(item.get("id") or ""),
                    "name": str(item.get("name") or ""),
                    "parentId": item.get("parentId"),
                }
            )
        return {
            "title": title,
            "content": content,
            "notebookId": satellite.get("notebookId"),
            "tags": tags,
            "attachments": attachments,
            "tasks": satellite.get("tasks", []) or [],
            "created": satellite.get("created"),
            "updated": satellite.get("updated"),
            "source": satellite.get("sourceUrl"),
        }

    def get_attachment(self, note_guid: str, identifier: str) -> bytes:
        """identifier is the resource hash; the MCP tool needs noteId + hash."""
        text = str(
            self.call_tool(
                "get_attachment",
                {"noteId": note_guid, "hash": identifier},
            )
        )
        match = URL_RE.search(text)
        if not match:
            raise RuntimeError(f"No download URL in get_attachment response: {text[:300]}")
        return self._call(self._download(match.group(0)))

    async def _download(self, url: str) -> bytes:
        async with httpx2.AsyncClient(timeout=httpx2.Timeout(30.0, read=300.0)) as client:
            response = await client.get(url)
            response.raise_for_status()
            return response.content

    # ---------- cleanup ----------

    async def _shutdown_async(self) -> None:
        if self.session:
            await self.session.__aexit__(None, None, None)
            self.session = None
        if self.transport_cm:
            await self.transport_cm.__aexit__(None, None, None)
            self.transport_cm = None
        if self.http_client:
            await self.http_client.aclose()
            self.http_client = None

    def close(self) -> None:
        if self.session or self.http_client:
            try:
                self._call(self._shutdown_async(), timeout=30)
            except Exception:
                pass
        self._loop.call_soon_threadsafe(self._loop.stop)
        self._loop_thread.join(timeout=5)
        if self.callback_server:
            self.callback_server.shutdown()
            self.callback_server.server_close()
