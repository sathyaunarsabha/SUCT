from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from .config import Config
from .migrator import Migrator


def make_source(config: Config) -> Any:
    mode = str(config.get("sourceMode", "mcp")).lower()
    if mode == "mcp":
        from .sources.mcp import McpSource

        return McpSource(config)
    raise SystemExit(f"Unknown sourceMode {mode!r}; expected 'mcp'.")


def _print_summary(data: dict[str, Any]) -> None:
    totals = data.get("totals", {})
    print(
        f"notes {totals.get('done', 0)}/{totals.get('notes', 0)} | "
        f"fetched {totals.get('fetched', 0)} | pending {totals.get('pending', 0)} | failed {totals.get('failed', 0)} | "
        f"stacks {totals.get('stacks', 0)} | notebooks {totals.get('notebooks', 0)} | "
        f"tags {totals.get('tags', 0)}"
    )
    for row in data.get("stacks", []):
        print(f"  {row['name']}: {row['done']}/{row['total']} (failed {row['failed']})")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="evernote-migrate")
    parser.add_argument("--config", type=Path, help="Path to config.json")
    parser.add_argument("--dry-run", action="store_true", help="Do not write to the vault")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("auth", help="Authorize the Evernote MCP server in your browser")

    manifest = sub.add_parser("manifest", help="Discover structure and write manifest.json")
    manifest.add_argument("--refresh", action="store_true")

    pilot = sub.add_parser("pilot", help="Small end-to-end verification run")
    pilot.add_argument("--limit", type=int, default=10)
    pilot.add_argument("--write", action="store_true", help="Allow pilot to write to the vault")

    run = sub.add_parser("run", help="Full migration; resumes automatically")
    run.add_argument("--limit", type=int)
    run.add_argument("--refresh", action="store_true")

    sub.add_parser("status", help="Print progress summary and refresh dashboard")
    sub.add_parser("verify", help="Check vault files and links against state")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    config = Config.load(args.config)
    config.ensure_workspace()
    if args.command == "pilot":
        # Keep pilot checkpoints separate so a dry run can never mark real work done.
        config.data["statePath"] = "work/pilot_state.json"
        config.data["progressPath"] = "work/pilot_progress.json"
        config.data["dashboardPath"] = "work/pilot_dashboard.html"
    source = make_source(config)
    migrator = Migrator(config, source, dry_run=args.dry_run)
    try:
        if args.command == "auth":
            source.authorize()
            print("Authorization complete. Tokens stored outside git.")
        elif args.command == "manifest":
            data = migrator.manifest(refresh=args.refresh)
            totals = data.get("totals", {})
            print(json.dumps(totals, indent=2))
            print(f"Manifest written to {config.path('manifestPath')}")
        elif args.command == "pilot":
            dry_run = not args.write and not args.dry_run
            migrator.dry_run = dry_run
            migrator.vault.dry_run = dry_run
            state = migrator.run(pilot=True, limit=args.limit)
            _print_summary(migrator.status())
            print(f"Pilot finished: {state['counters']} (dry run: {dry_run})")
        elif args.command == "run":
            state = migrator.run(limit=args.limit, refresh=args.refresh)
            _print_summary(migrator.status())
            print(f"Run finished: {state['counters']} (dry run: {args.dry_run})")
        elif args.command == "status":
            _print_summary(migrator.status())
            print(f"Dashboard: {config.path('dashboardPath')}")
        elif args.command == "verify":
            result = migrator.verify()
            print(json.dumps(result, indent=2))
    finally:
        source.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
