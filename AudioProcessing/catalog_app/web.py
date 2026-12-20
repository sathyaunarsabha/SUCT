DASHBOARD_HTML = r"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Audio Catalog Dashboard</title>
  <style>
    :root { --bg:#f6f7fb; --card:#fff; --line:#d9deea; --ink:#1f2937; --muted:#6b7280; --accent:#1f6feb; --warn:#b45309; --ok:#166534; --bad:#b91c1c; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: Segoe UI, Arial, sans-serif; background:var(--bg); color:var(--ink); }
    header { padding:16px 20px; background:#fff; border-bottom:1px solid var(--line); position:sticky; top:0; z-index:2; }
    h1 { margin:0; font-size:20px; }
    .sub { color:var(--muted); font-size:13px; margin-top:4px; }
    .tabs { display:flex; gap:8px; padding:12px 20px; flex-wrap:wrap; background:#fff; border-bottom:1px solid var(--line); }
    .tab { border:1px solid var(--line); background:#fff; padding:8px 12px; border-radius:8px; cursor:pointer; font-size:13px; }
    .tab.active { background:var(--accent); color:#fff; border-color:var(--accent); }
    main { padding:20px; }
    .panel { display:none; }
    .panel.active { display:block; }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:12px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px; }
    .card h3 { margin:0 0 8px 0; font-size:14px; }
    .metric { font-size:24px; font-weight:700; }
    .muted { color:var(--muted); font-size:12px; }
    .ok { color:var(--ok); }
    .warn { color:var(--warn); }
    .bad { color:var(--bad); }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th, td { border-bottom:1px solid var(--line); padding:8px; text-align:left; vertical-align:top; }
    th { background:#f9fafb; position:sticky; top:0; }
    .table-wrap { overflow:auto; max-height:60vh; border:1px solid var(--line); border-radius:8px; background:#fff; }
    .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:10px 0; }
    button { border:1px solid var(--line); background:#fff; padding:8px 12px; border-radius:8px; cursor:pointer; }
    button.primary { background:var(--accent); color:#fff; border-color:var(--accent); }
    button:disabled { opacity:.6; cursor:default; }
    input[type=text], input[type=number], textarea { width:100%; padding:8px; border:1px solid var(--line); border-radius:6px; font:inherit; font-size:13px; }
    textarea { min-height:120px; font-family: Consolas, monospace; }
    label { font-size:12px; color:var(--muted); display:block; margin-bottom:4px; }
    .field { margin-bottom:10px; }
    .two { display:grid; grid-template-columns: 1fr 1fr; gap:12px; }
    pre { white-space:pre-wrap; word-break:break-word; background:#f9fafb; border:1px solid var(--line); padding:10px; border-radius:8px; font-size:12px; }
    .pill { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; background:#eef2ff; }
    .notice { padding:10px 12px; border-radius:8px; background:#fff8e1; border:1px solid #f3d57a; font-size:13px; margin-bottom:12px; }
    .danger { background:#fff1f2; border-color:#fecdd3; }
    @media (max-width: 800px) { .two { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <header>
    <h1>Audio Catalog Dashboard (Phase 1)</h1>
    <div class="sub">Local catalog for <b>D:\Ganesh anna</b> media. <b>Safety:</b> no writes inside media root; preview before apply; backup before Obsidian updates.</div>
  </header>
  <div class="tabs" id="tabs"></div>
  <main>
    <section class="panel active" id="panel-overview">
      <div class="notice"><b>Phase 1:</b> Dashboard + config + backups + Excel preview. Scan/import apply/Obsidian sync actions are wired as safe previews/placeholders where needed. You initiate tasks from this dashboard.</div>
      <div class="grid" id="overview-cards"></div>
      <div class="row">
        <button class="primary" onclick="loadOverview()">Refresh overview</button>
        <button onclick="backupCatalog()">Backup catalog now</button>
        <button onclick="backupObsidian()">Backup Obsidian now</button>
      </div>
      <div class="card">
        <h3>Disk / signature status</h3>
        <pre id="disk-status">Loading...</pre>
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Recent notes</h3>
        <pre id="overview-notes">Loading...</pre>
      </div>
    </section>

    <section class="panel" id="panel-catalog">
      <div class="card">
        <h3>Catalog (Phase 1 placeholder)</h3>
        <div class="muted">Catalog DB is initialized. Scan/import apply will populate this in next phases. Manual status editing UI will be added with the catalog grid.</div>
        <div class="row">
          <button onclick="loadCatalogStats()">Refresh catalog stats</button>
        </div>
        <pre id="catalog-stats">Not loaded.</pre>
      </div>
    </section>

    <section class="panel" id="panel-scan">
      <div class="card">
        <h3>Scan & Review (preview-first)</h3>
        <div class="notice danger"><b>Read-only scan:</b> this will only read the HDD and show a diff/preview. No media files are modified/deleted. No catalog changes are applied unless you use an apply action (to be enabled in Phase 2).</div>
        <div class="row">
          <button class="primary" onclick="scanPreview()">Run scan preview (read-only)</button>
        </div>
        <pre id="scan-output">No scan run yet.</pre>
      </div>
    </section>

    <section class="panel" id="panel-import">
      <div class="card">
        <h3>Import Review (Excel/Google Sheet export)</h3>
        <div class="muted">Source: <span id="excel-path"></span></div>
        <div class="notice">Preview only. No catalog changes applied. Rules: green font =&gt; Complete (flag if status differs); orange font =&gt; To Allocate; yellow fill =&gt; To Tag (review ambiguous). Original row is preserved for audit on apply (Phase 2).</div>
        <div class="row">
          <button class="primary" onclick="loadExcelPreview()">Parse Excel preview</button>
        </div>
        <pre id="import-summary">Not loaded.</pre>
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Conflicts / rows needing review</h3>
        <div class="table-wrap"><table id="conflicts-table"><thead><tr><th>Row</th><th>Suggested</th><th>Conflict</th><th>Tagging status</th><th>Parent</th><th>Sub folder</th><th>File</th><th>Person</th><th>Flags</th></tr></thead><tbody></tbody></table></div>
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Preview rows (first 200 parsed)</h3>
        <div class="table-wrap"><table id="preview-table"><thead><tr><th>Row</th><th>Parent</th><th>Sub folder</th><th>File</th><th>Person</th><th>Full text</th><th>Status</th><th>Suggested</th><th>Other</th><th>Backup</th><th>Ganesh</th><th>Flags</th></tr></thead><tbody></tbody></table></div>
      </div>
    </section>

    <section class="panel" id="panel-obsidian">
      <div class="card">
        <h3>Obsidian Sync (Phase 3 - preview/apply)</h3>
        <div class="notice">Meaning: compare catalog DB (source of truth) with Obsidian notes (view). Show discrepancies and a diff preview. <b>Mandatory backup before apply.</b> Apply updates only managed frontmatter/tag block; never overwrites user-written content outside managed block. No media files touched.</div>
        <div class="muted">Vault: <span id="vault-path"></span></div>
        <div class="row">
          <button disabled>Scan vault & preview diff (Phase 3)</button>
          <button disabled>Apply approved changes (requires backup + preview)</button>
        </div>
      </div>
    </section>

    <section class="panel" id="panel-texttags">
      <div class="card">
        <h3>Text Tag Import (separate tab)</h3>
        <div class="notice">For Thilagavathy/Zoom text tagging files. Will parse .txt/.docx/.pdf (dedupe same-content doc/pdf), extract tagging blocks, match to Excel/catalog candidates (page/order-aware), show potential matches for approval, then preview Obsidian/catalog updates. Backup before apply.</div>
        <pre id="texttag-sources"></pre>
        <div class="row"><button disabled>Scan sources & propose matches (Phase 4)</button></div>
      </div>
    </section>

    <section class="panel" id="panel-normalize">
      <div class="card">
        <h3>Tag Normalization (separate tab)</h3>
        <div class="notice">Scans Obsidian tags (Tamil transliteration) and proposes Tamil transliteration + Tamil text completion. Reviewable mapping table, approval required, backup before apply.</div>
        <div class="row"><button disabled>Scan tags & propose normalization (Phase 4)</button></div>
      </div>
    </section>

    <section class="panel" id="panel-duplicates">
      <div class="card">
        <h3>Duplicates (Phase 5)</h3>
        <div class="muted">Planned: exact hash + raw-audio fingerprint similarity + transcript similarity. Review-only; never auto-delete.</div>
      </div>
    </section>

    <section class="panel" id="panel-backups">
      <div class="grid">
        <div class="card">
          <h3>Catalog backups</h3>
          <div class="muted">Location: <span id="catalog-backup-dir"></span></div>
          <div class="row"><button class="primary" onclick="backupCatalog()">Backup catalog now</button></div>
        </div>
        <div class="card">
          <h3>Obsidian backups</h3>
          <div class="muted">Location: <span id="obsidian-backup-dir"></span></div>
          <div class="row"><button class="primary" onclick="backupObsidian()">Backup Obsidian now</button></div>
        </div>
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Backup history (both)</h3>
        <div class="row"><button onclick="loadBackups()">Refresh</button></div>
        <div class="table-wrap"><table id="backups-table"><thead><tr><th>When</th><th>Target</th><th>Status</th><th>Size</th><th>Path</th><th>Notes</th></tr></thead><tbody></tbody></table></div>
      </div>
    </section>

    <section class="panel" id="panel-settings">
      <div class="notice">Settings are saved to <code>catalog/config.json</code>. Paths can be edited manually here. Never set a backup/signature path inside <code>D:\Ganesh anna</code>.</div>
      <div class="two">
        <div class="card">
          <h3>Disk / signature</h3>
          <div class="field"><label>HDD root (read-only media source)</label><input id="disk.hdd_root" type="text"></div>
          <div class="field"><label>Disk label</label><input id="disk.label" type="text"></div>
          <div class="field"><label>Signature folder (must NOT be inside Ganesh anna)</label><input id="disk.signature_folder" type="text"></div>
          <div class="field"><label>Signature file name</label><input id="disk.signature_file_name" type="text"></div>
          <div class="field"><label>Expected disk ID</label><input id="disk.expected_disk_id" type="text"></div>
          <div class="row"><button onclick="createSignature()">Create signature file (safe location)</button></div>
          <div class="muted">Creates signature only in configured signature folder.</div>
        </div>
        <div class="card">
          <h3>Obsidian / backups</h3>
          <div class="field"><label>Obsidian vault path</label><input id="obsidian.vault_path" type="text"></div>
          <div class="field"><label>Obsidian backup dir</label><input id="obsidian.backup_dir" type="text"></div>
          <div class="field"><label>Catalog backup dir (relative or absolute)</label><input id="catalog.backup_dir" type="text"></div>
          <div class="field"><label>Auto catalog backup interval (minutes)</label><input id="backups.catalog_interval_minutes" type="number" min="1"></div>
          <div class="field"><label>Keep last catalog backups</label><input id="backups.catalog_keep_last" type="number" min="1"></div>
          <div class="field"><label>Keep last Obsidian backups</label><input id="backups.obsidian_keep_last" type="number" min="1"></div>
          <div class="field"><label><input id="backups.catalog_auto_enabled" type="checkbox"> Auto catalog backup while app is open</label></div>
          <div class="field"><label><input id="backups.zip_backups" type="checkbox"> Zip backups</label></div>
          <div class="field"><label><input id="backups.backup_before_obsidian_apply" type="checkbox"> Mandatory backup before Obsidian apply</label></div>
          <div class="field"><label><input id="backups.backup_before_import_apply" type="checkbox"> Backup before import apply</label></div>
        </div>
      </div>
      <div class="card" style="margin-top:12px;">
        <h3>Import sources / status taxonomy (JSON)</h3>
        <div class="field"><label>Excel path</label><input id="import_sources.excel_path" type="text"></div>
        <div class="field"><label>Text tag sources (one per line)</label><textarea id="import_sources.text_tag_sources"></textarea></div>
        <div class="field"><label>Status taxonomy JSON (editable)</label><textarea id="status_taxonomy" style="min-height:220px;"></textarea></div>
        <div class="row">
          <button class="primary" onclick="saveSettings()">Save settings</button>
          <button onclick="loadSettings()">Reload settings</button>
        </div>
        <pre id="settings-status"></pre>
      </div>
    </section>
  </main>

<script>
const TABS = [
  ['overview','Overview'], ['catalog','Catalog'], ['scan','Scan & Review'], ['import','Import Review'],
  ['obsidian','Obsidian Sync'], ['texttags','Text Tag Import'], ['normalize','Tag Normalization'],
  ['duplicates','Duplicates'], ['backups','Backups'], ['settings','Settings']
];
let CONFIG = null;

function esc(s) { return String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function fmtBytes(n) { if (n === null || n === undefined || n === '') return ''; const u=['B','KB','MB','GB','TB']; let i=0,x=Number(n); while(x>=1024&&i<u.length-1){x/=1024;i++;} return `${x.toFixed(i?1:0)} ${u[i]}`; }
async function api(path, opts={}) {
  const res = await fetch(path, {headers:{'Content-Type':'application/json'}, ...opts});
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = {raw:text}; }
  if (!res.ok) throw new Error(data.error || data.message || text);
  return data;
}
function showTab(id) {
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active', t.dataset.tab===id));
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active', p.id==='panel-'+id));
  if (id==='overview') loadOverview();
  if (id==='backups') loadBackups();
  if (id==='settings') loadSettings();
  if (id==='import') loadExcelPreview();
}
function renderTabs() {
  const el = document.getElementById('tabs');
  el.innerHTML = TABS.map(([id,label])=>`<button class="tab ${id==='overview'?'active':''}" data-tab="${id}" onclick="showTab('${id}')">${label}</button>`).join('');
}
function flagText(r){
  const f=[]; if(r.detected_green) f.push('green'); if(r.detected_orange) f.push('orange'); if(r.detected_yellow) f.push('yellow');
  return f.join(', ');
}

async function loadOverview() {
  const d = await api('/api/overview');
  CONFIG = d.config;
  document.getElementById('disk-status').textContent = JSON.stringify(d.disk, null, 2);
  document.getElementById('overview-notes').textContent = [
    `Config: ${d.config_path}`,
    `DB: ${d.db_path} (exists=${d.db_exists})`,
    `Excel: ${d.excel_path} (exists=${d.excel_exists})`,
    `Media root read-only rule: ${d.safety.media_root_read_only}`,
    `Never write inside media root: ${d.safety.never_write_inside_media_root}`,
    `Backup before Obsidian apply: ${d.backups.backup_before_obsidian_apply}`,
    `Preview before apply: ${d.safety.preview_before_apply}`,
    '',
    'Pending confirmations applied: green=>Complete (flag conflicts), yellow=>To Tag (review), orange=>To Allocate.',
    'Signature folder is outside D:\\Ganesh anna as configured.'
  ].join('\n');
  document.getElementById('overview-cards').innerHTML = `
    <div class="card"><h3>Catalog files</h3><div class="metric">${d.counts.files}</div><div class="muted">SQLite catalog records</div></div>
    <div class="card"><h3>Import rows staged</h3><div class="metric">${d.counts.import_rows}</div><div class="muted">From Excel/CSV imports</div></div>
    <div class="card"><h3>Backups recorded</h3><div class="metric">${d.counts.backups}</div><div class="muted">Catalog + Obsidian backup history</div></div>
    <div class="card"><h3>HDD root</h3><div class="metric ${d.disk.root_exists?'ok':'bad'}">${d.disk.root_exists?'Found':'Missing'}</div><div class="muted">${esc(d.disk.located_root || d.disk.configured_root)}</div></div>
    <div class="card"><h3>Signature</h3><div class="metric ${d.disk.signature.exists?'ok':'warn'}">${d.disk.signature.exists?(d.disk.signature_matches?'Match':'Present'):'Missing'}</div><div class="muted">${esc(d.disk.signature.path)}</div></div>
    <div class="card"><h3>Obsidian vault</h3><div class="metric ${d.obsidian_exists?'ok':'warn'}">${d.obsidian_exists?'Found':'Missing'}</div><div class="muted">${esc(d.config.obsidian.vault_path)}</div></div>`;
  document.getElementById('excel-path').textContent = d.excel_path;
  document.getElementById('vault-path').textContent = d.config.obsidian.vault_path;
  document.getElementById('catalog-backup-dir').textContent = d.catalog_backup_dir;
  document.getElementById('obsidian-backup-dir').textContent = d.config.obsidian.backup_dir;
  document.getElementById('texttag-sources').textContent = JSON.stringify(d.config.import_sources, null, 2);
}

async function loadCatalogStats() {
  const d = await api('/api/catalog/stats');
  document.getElementById('catalog-stats').textContent = JSON.stringify(d, null, 2);
}
async function scanPreview() {
  document.getElementById('scan-output').textContent = 'Scanning (read-only)...';
  try {
    const d = await api('/api/scan/preview', {method:'POST'});
    document.getElementById('scan-output').textContent = JSON.stringify(d, null, 2);
  } catch (e) {
    document.getElementById('scan-output').textContent = 'Error: ' + e.message;
  }
}
async function loadExcelPreview() {
  document.getElementById('import-summary').textContent = 'Parsing Excel...';
  try {
    const d = await api('/api/import/excel/preview');
    document.getElementById('import-summary').textContent = JSON.stringify({
      ok:d.ok, path:d.path, sheets:d.sheets, headers:d.headers, total_sheet_rows:d.total_sheet_rows,
      data_rows_parsed:d.data_rows_parsed, green_rows:d.green_rows, orange_rows:d.orange_rows, yellow_rows:d.yellow_rows,
      conflicts_count:d.conflicts_count, status_counts:d.status_counts, notes:d.notes, error:d.error
    }, null, 2);
    const cbody = document.querySelector('#conflicts-table tbody');
    cbody.innerHTML = (d.conflicts||[]).map(r=>`<tr><td>${esc(r.row_number)}</td><td>${esc(r.suggested_tagging_status)}</td><td class="bad">${esc(r.conflict)}</td><td>${esc(r.tagging_status)}</td><td>${esc(r.parent_folder)}</td><td>${esc(r.sub_folder)}</td><td>${esc(r.file)}</td><td>${esc(r.person)}</td><td>${esc(flagText(r))}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">No conflicts detected by color/status rules.</td></tr>';
    const pbody = document.querySelector('#preview-table tbody');
    pbody.innerHTML = (d.preview_rows||[]).map(r=>`<tr><td>${esc(r.row_number)}</td><td>${esc(r.parent_folder)}</td><td>${esc(r.sub_folder)}</td><td>${esc(r.file)}</td><td>${esc(r.person)}</td><td>${esc(r.full_text)}</td><td>${esc(r.tagging_status)}</td><td>${esc(r.suggested_tagging_status)}</td><td>${esc(r.other_status)}</td><td>${esc(r.backup_status)}</td><td>${esc(r.ganesh_sync_status)}</td><td>${esc(flagText(r))}</td></tr>`).join('');
  } catch (e) {
    document.getElementById('import-summary').textContent = 'Error: ' + e.message;
  }
}
async function loadBackups() {
  const d = await api('/api/backups');
  const body = document.querySelector('#backups-table tbody');
  body.innerHTML = (d.items||[]).map(b=>`<tr><td>${esc(b.created_at)}</td><td>${esc(b.target)}</td><td class="${b.status==='ok'?'ok':b.status==='warning'?'warn':'bad'}">${esc(b.status)}</td><td>${esc(fmtBytes(b.size_bytes))}</td><td>${esc(b.path)}</td><td>${esc(b.notes||'')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">No backups recorded yet.</td></tr>';
}
async function backupCatalog() { const d = await api('/api/backups/catalog', {method:'POST'}); alert(d.message + (d.path? '\n' + d.path : '')); loadBackups(); loadOverview(); }
async function backupObsidian() { const d = await api('/api/backups/obsidian', {method:'POST'}); alert(d.message + (d.path? '\n' + d.path : '')); loadBackups(); loadOverview(); }
function getVal(id){ const el=document.getElementById(id); return el.type==='checkbox'?el.checked:el.value; }
function setVal(id,v){ const el=document.getElementById(id); if(!el) return; if(el.type==='checkbox') el.checked=!!v; else el.value = v ?? ''; }
async function loadSettings() {
  const d = await api('/api/config');
  CONFIG = d.config;
  setVal('disk.hdd_root', d.config.disk.hdd_root);
  setVal('disk.label', d.config.disk.label);
  setVal('disk.signature_folder', d.config.disk.signature_folder);
  setVal('disk.signature_file_name', d.config.disk.signature_file_name);
  setVal('disk.expected_disk_id', d.config.disk.expected_disk_id);
  setVal('obsidian.vault_path', d.config.obsidian.vault_path);
  setVal('obsidian.backup_dir', d.config.obsidian.backup_dir);
  setVal('catalog.backup_dir', d.config.catalog.backup_dir);
  setVal('backups.catalog_interval_minutes', d.config.backups.catalog_interval_minutes);
  setVal('backups.catalog_keep_last', d.config.backups.catalog_keep_last);
  setVal('backups.obsidian_keep_last', d.config.backups.obsidian_keep_last);
  setVal('backups.catalog_auto_enabled', d.config.backups.catalog_auto_enabled);
  setVal('backups.zip_backups', d.config.backups.zip_backups);
  setVal('backups.backup_before_obsidian_apply', d.config.backups.backup_before_obsidian_apply);
  setVal('backups.backup_before_import_apply', d.config.backups.backup_before_import_apply);
  setVal('import_sources.excel_path', d.config.import_sources.excel_path);
  setVal('import_sources.text_tag_sources', (d.config.import_sources.text_tag_sources||[]).join('\n'));
  setVal('status_taxonomy', JSON.stringify(d.config.status_taxonomy, null, 2));
  document.getElementById('settings-status').textContent = 'Loaded settings from ' + d.config._config_path;
}
async function saveSettings() {
  const cfg = JSON.parse(JSON.stringify(CONFIG));
  cfg.disk.hdd_root = getVal('disk.hdd_root');
  cfg.disk.label = getVal('disk.label');
  cfg.disk.signature_folder = getVal('disk.signature_folder');
  cfg.disk.signature_file_name = getVal('disk.signature_file_name');
  cfg.disk.expected_disk_id = getVal('disk.expected_disk_id');
  cfg.obsidian.vault_path = getVal('obsidian.vault_path');
  cfg.obsidian.backup_dir = getVal('obsidian.backup_dir');
  cfg.catalog.backup_dir = getVal('catalog.backup_dir');
  cfg.backups.catalog_interval_minutes = Number(getVal('backups.catalog_interval_minutes')||30);
  cfg.backups.catalog_keep_last = Number(getVal('backups.catalog_keep_last')||20);
  cfg.backups.obsidian_keep_last = Number(getVal('backups.obsidian_keep_last')||20);
  cfg.backups.catalog_auto_enabled = getVal('backups.catalog_auto_enabled');
  cfg.backups.zip_backups = getVal('backups.zip_backups');
  cfg.backups.backup_before_obsidian_apply = getVal('backups.backup_before_obsidian_apply');
  cfg.backups.backup_before_import_apply = getVal('backups.backup_before_import_apply');
  cfg.import_sources.excel_path = getVal('import_sources.excel_path');
  cfg.import_sources.text_tag_sources = getVal('import_sources.text_tag_sources').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  cfg.status_taxonomy = JSON.parse(getVal('status_taxonomy'));
  const d = await api('/api/config', {method:'POST', body: JSON.stringify(cfg)});
  document.getElementById('settings-status').textContent = 'Saved: ' + d.path;
  await loadOverview();
}
async function createSignature() {
  if (!confirm('Create disk signature file in the configured signature folder (outside Ganesh anna)?')) return;
  const d = await api('/api/signature/create', {method:'POST', body:'{}'});
  alert((d.ok?'OK: ':'ERROR: ') + d.message + (d.path? '\n'+d.path:''));
  await loadOverview();
}

renderTabs();
loadOverview().catch(e=>{ document.getElementById('overview-notes').textContent = 'Failed to load overview: '+e.message; });
</script>
</body>
</html>
"""
