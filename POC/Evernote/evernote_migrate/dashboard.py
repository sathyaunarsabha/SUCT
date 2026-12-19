from __future__ import annotations

import html
import json
from pathlib import Path
from typing import Any

TEMPLATE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Evernote to Obsidian - progress</title>
<style>
body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 1100px; color: #222; background: #fafafa; }
h1 { margin-bottom: .2rem; }
.muted { color: #666; font-size: .9rem; }
.cards { display: flex; flex-wrap: wrap; gap: .8rem; margin: 1.4rem 0; }
.card { background: #fff; border: 1px solid #ddd; border-radius: 8px; padding: .7rem 1rem; min-width: 110px; }
.card b { display: block; font-size: 1.5rem; }
table { border-collapse: collapse; width: 100%; background: #fff; }
th, td { text-align: left; padding: .45rem .6rem; border-bottom: 1px solid #eee; font-size: .9rem; }
th { background: #f0f0f0; }
.bar { background: #e5e5e5; border-radius: 4px; height: 8px; min-width: 90px; }
.bar > span { display: block; background: #4a90d9; height: 100%; border-radius: 4px; }
.bad { color: #b00020; }
.warn { color: #a06000; }
details { margin-top: 1.5rem; }
</style>
</head>
<body>
<h1>Evernote to Obsidian</h1>
<div class="muted" id="meta"></div>
<div class="cards" id="cards"></div>
<h2>By stack</h2>
<table><thead><tr><th>Stack</th><th>Notebooks</th><th>Done / Total</th><th>Pending</th><th>Failed</th><th></th></tr></thead><tbody id="stacks"></tbody></table>
<h2>By notebook</h2>
<table><thead><tr><th>Notebook</th><th>Stack</th><th>Done / Total</th><th>Pending</th><th>Failed</th><th></th></tr></thead><tbody id="notebooks"></tbody></table>
<details><summary>Failures and skips</summary><table><thead><tr><th>Note</th><th>Notebook</th><th>Status</th><th>Reason</th></tr></thead><tbody id="failures"></tbody></table></details>
<script id="progress-data" type="application/json">__DATA__</script>
<script>
const d = JSON.parse(document.getElementById('progress-data').textContent);
const t = d.totals;
document.getElementById('meta').textContent =
  `Run ${d.run_id || '-'} | ${d.source || '-'} | ${d.status} | updated ${d.generated_at}` +
  (d.eta_seconds !== null ? ` | ETA ${Math.round(d.eta_seconds/60)} min` : '');
const card = (label, value) => `<div class="card"><span>${label}</span><b>${value}</b></div>`;
document.getElementById('cards').innerHTML = [
  card('Notes done', `${t.done}/${t.notes}`), card('Fetched', t.fetched || 0), card('Pending', t.pending),
  card('Failed', t.failed), card('Stacks', t.stacks),
  card('Notebooks', t.notebooks), card('Tags', t.tags), card('Attachments', t.attachments)
].join('');
const row = (r, nameKey) => {
  const pct = r.total ? Math.round(r.done / r.total * 100) : 0;
  const extra = nameKey === 'stack' ? `<td>${r.stack}</td>` : '';
  return `<tr><td>${r.name}</td>${extra}<td>${r.done} / ${r.total}</td>` +
    `<td>${r.pending}</td><td class="${r.failed ? 'bad' : ''}">${r.failed}</td>` +
    `<td><div class="bar"><span style="width:${pct}%"></span></div></td></tr>`;
};
document.getElementById('stacks').innerHTML = d.stacks.map(r => row(r, 'stack')).join('');
document.getElementById('notebooks').innerHTML = d.notebooks.map(r => row(r, 'notebook')).join('');
document.getElementById('failures').innerHTML = d.failures.length
  ? d.failures.map(f => `<tr><td>${f.title}</td><td>${f.notebook}</td><td class="warn">${f.status}</td><td>${f.reason}</td></tr>`).join('')
  : '<tr><td colspan="4">None</td></tr>';
</script>
</body>
</html>
"""


def render(progress: dict[str, Any]) -> str:
    # Escape any literal closing script tag that could appear in note titles.
    data = json.dumps(progress, ensure_ascii=False).replace("</", "<\\/")
    return TEMPLATE.replace("__DATA__", data)


def write(path: Path, progress: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd = path.open("w", encoding="utf-8")
    try:
        fd.write(render(progress))
    finally:
        fd.close()


def escape(value: Any) -> str:
    return html.escape(str(value))
