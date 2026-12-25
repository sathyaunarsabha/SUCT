export function generateSingleSpecMarkdown(spec) {
  const lines = [
    `# ${spec.id}: ${spec.title || 'Untitled Requirement'}`,
    '',
    `- **Management Area:** ${spec.area || 'General'}`,
    `- **Level:** ${spec.level || 'L1'}`,
    `- **Requirement Type:** ${spec.reqType || 'Functional'}`,
    `- **Tags:** ${(Array.isArray(spec.tags) ? spec.tags : []).join(', ') || 'Phase 1'}`,
    `- **Priority:** ${spec.priority || 'P0'}`,
    `- **Status:** ${spec.status || 'Draft'}`,
    `- **Version:** v${spec.version || 1}`,
  ];
  if (spec.owner) lines.push(`- **Owner:** ${spec.owner}`);
  if (spec.approver) lines.push(`- **Approver:** ${spec.approver}`);
  if (Array.isArray(spec.allocatedComponents) && spec.allocatedComponents.length > 0) {
    lines.push(`- **Allocated Components:** ${spec.allocatedComponents.join(', ')}`);
  }
  if (spec.verificationMethod || spec.verificationStatus || spec.verificationRef) {
    const vStatus = spec.verificationStatus ? `[${spec.verificationStatus}]` : '';
    const vStr = [spec.verificationMethod, vStatus, spec.verificationRef].filter(Boolean).join(' — ');
    lines.push(`- **Verification:** ${vStr}`);
  }
  if (spec.parentId) lines.push(`- **Parent Requirement:** ${spec.parentId}`);
  if (Array.isArray(spec.dependsOn) && spec.dependsOn.length > 0) {
    lines.push(`- **Depends On:** ${spec.dependsOn.join(', ')}`);
  }
  if (Array.isArray(spec.conflictsWith) && spec.conflictsWith.length > 0) {
    lines.push(`- **Conflicts With:** ${spec.conflictsWith.join(', ')}`);
  }
  if (Array.isArray(spec.linkedDecisions) && spec.linkedDecisions.length > 0) {
    lines.push(`- **Linked Decisions:** ${spec.linkedDecisions.join(', ')}`);
  }
  if (spec.linkedDiagram) lines.push(`- **Linked Canvas Diagram:** ${spec.linkedDiagram}`);
  if (spec.linkedMermaid) lines.push(`- **Linked Mermaid Diagram:** ${spec.linkedMermaid}`);
  if (Array.isArray(spec.supportingDocs) && spec.supportingDocs.length > 0) {
    lines.push('- **Supporting Documents:**');
    spec.supportingDocs.forEach((doc) => {
      lines.push(`  - [${doc.docType || 'Doc'}] ${doc.title || 'Untitled'}${doc.url ? ` (${doc.url})` : ''}`);
    });
  }
  lines.push('');

  if (spec.story?.trim()) {
    lines.push('## Functional Specification / User Story', '', spec.story.trim(), '');
  }

  if (spec.rules?.trim()) {
    lines.push('## Business Rules & Validations', '', spec.rules.trim(), '');
  }

  if (spec.assumptions?.trim()) {
    lines.push('## Assumptions', '', spec.assumptions.trim(), '');
  }

  const acList = Array.isArray(spec.acceptanceCriteria) ? spec.acceptanceCriteria : [];
  if (acList.length > 0) {
    lines.push('## Acceptance Criteria (Given / When / Then)', '');
    acList.forEach((ac, idx) => {
      lines.push(
        `${idx + 1}. **Given** ${ac.given || '...'} **When** ${ac.when || '...'} **Then** ${ac.then || '...'}`
      );
    });
    lines.push('');
  }

  if (spec.techNotes?.trim()) {
    lines.push('## Data & Technical Notes for Implementation', '', spec.techNotes.trim(), '');
  }

  return lines.join('\n');
}

function buildSafeIdMapper() {
  const map = new Map();
  const used = new Set();
  return (raw, prefix = 'N') => {
    if (map.has(raw)) return map.get(raw);
    const base = `${prefix}_${String(raw || 'item').replace(/[^a-zA-Z0-9_]/g, '_')}`;
    let candidate = base;
    let i = 1;
    while (used.has(candidate)) {
      candidate = `${base}_${i++}`;
    }
    used.add(candidate);
    map.set(raw, candidate);
    return candidate;
  };
}

function cleanMermaidText(raw) {
  return String(raw || 'Untitled')
    .replace(/"/g, "'")
    .replace(/\|/g, '/')
    .replace(/`/g, "'")
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
}

function formatMermaidNode(id, node) {
  const shape = node.data?.shape || 'process';
  const label = cleanMermaidText(node.data?.title);
  if (shape === 'decision') return `${id}{"${label}"}`;
  if (shape === 'database') return `${id}[("${label}")]`;
  if (shape === 'terminator') return `${id}(["${label}"])`;
  if (shape === 'document') return `${id}[/"${label}"/]`;
  return `${id}["${label}"]`;
}

function canvasDiagramToMermaid(diag) {
  const nodes = Array.isArray(diag.nodes) ? diag.nodes : [];
  const edges = Array.isArray(diag.edges) ? diag.edges : [];
  const isContainer = (n) => n.data?.shape === 'swimlane' || n.data?.shape === 'group';
  const containers = nodes.filter(isContainer);
  const regularNodes = nodes.filter((n) => !isContainer(n));
  if (regularNodes.length === 0) return '';

  const getSafeId = buildSafeIdMapper();
  const getSize = (n) => ({
    w: n.measured?.width || n.width || n.style?.width || (isContainer(n) ? 760 : 240),
    h: n.measured?.height || n.height || n.style?.height || (isContainer(n) ? 220 : 88),
  });

  // Assign each node/container to smallest enclosing container
  const childrenByContainer = new Map(containers.map((c) => [c.id, []]));
  const parentOf = new Map();
  const standalone = [];

  const findParent = (n) => {
    const { w, h } = getSize(n);
    const cx = (n.position?.x || 0) + w / 2;
    const cy = (n.position?.y || 0) + h / 2;
    let best = null;
    let bestArea = Infinity;
    containers.forEach((c) => {
      if (c.id === n.id) return;
      const cw = c.measured?.width || c.width || c.style?.width || 760;
      const ch = c.measured?.height || c.height || c.style?.height || 220;
      const px = c.position?.x || 0;
      const py = c.position?.y || 0;
      if (cx >= px && cx <= px + cw && cy >= py && cy <= py + ch && cw * ch < bestArea) {
        bestArea = cw * ch;
        best = c;
      }
    });
    return best;
  };

  regularNodes.forEach((n) => {
    const p = findParent(n);
    if (p) {
      childrenByContainer.get(p.id).push(n);
      parentOf.set(n.id, p.id);
    } else {
      standalone.push(n);
    }
  });

  const rootContainers = [];
  containers.forEach((c) => {
    const p = findParent(c);
    if (p) {
      childrenByContainer.get(p.id).push(c);
      parentOf.set(c.id, p.id);
    } else {
      rootContainers.push(c);
    }
  });

  const lines = ['flowchart TD'];

  const emitContainer = (c, indent) => {
    const kids = childrenByContainer.get(c.id) || [];
    if (kids.length === 0) return;
    const sgId = getSafeId(c.id, 'SG');
    const sgTitle = cleanMermaidText(c.data?.title || 'Group');
    lines.push(`${indent}subgraph ${sgId}["${sgTitle}"]`);
    kids.forEach((k) => {
      if (isContainer(k)) {
        emitContainer(k, `${indent}  `);
      } else {
        lines.push(`${indent}  ${formatMermaidNode(getSafeId(k.id), k)}`);
      }
    });
    lines.push(`${indent}end`);
  };

  rootContainers.forEach((c) => emitContainer(c, '  '));
  standalone.forEach((n) => {
    lines.push(`  ${formatMermaidNode(getSafeId(n.id), n)}`);
  });

  const regularSet = new Set(regularNodes.map((n) => n.id));
  edges.forEach((e) => {
    if (!regularSet.has(e.source) || !regularSet.has(e.target) || e.source === e.target) return;
    const src = getSafeId(e.source);
    const tgt = getSafeId(e.target);
    const lbl = cleanMermaidText(e.label || '');
    if (lbl && String(e.label || '').trim()) {
      lines.push(`  ${src} -->|"${lbl}"| ${tgt}`);
    } else {
      lines.push(`  ${src} --> ${tgt}`);
    }
  });

  return lines.join('\n');
}

function canvasEntitiesToErMermaid(diag) {
  const nodes = Array.isArray(diag.nodes) ? diag.nodes : [];
  const edges = Array.isArray(diag.edges) ? diag.edges : [];
  const entityNodes = nodes.filter((n) => n.data?.shape === 'entity');
  if (entityNodes.length === 0) return '';

  const safeEntityName = (raw) =>
    String(raw || 'ENTITY')
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/^_+|_+$/g, '') || 'ENTITY';

  const nameMap = new Map();
  const usedNames = new Set();
  entityNodes.forEach((en) => {
    const base = safeEntityName(en.data?.title);
    let cand = base;
    let i = 1;
    while (usedNames.has(cand)) cand = `${base}_${i++}`;
    usedNames.add(cand);
    nameMap.set(en.id, cand);
  });

  const lines = ['erDiagram'];
  edges.forEach((e) => {
    const src = nameMap.get(e.source);
    const tgt = nameMap.get(e.target);
    if (!src || !tgt || src === tgt) return;
    const rel = cleanMermaidText(e.label || 'relates_to') || 'relates_to';
    lines.push(`  ${src} ||--o{ ${tgt} : "${rel}"`);
  });

  entityNodes.forEach((en) => {
    const eName = nameMap.get(en.id);
    lines.push(`  ${eName} {`);
    (en.data?.columns || []).forEach((col) => {
      const cType = String(col.type || 'string').replace(/[^a-zA-Z0-9_]/g, '') || 'string';
      const cName = String(col.name || 'field').replace(/[^a-zA-Z0-9_]/g, '_') || 'field';
      const key =
        col.key === 'PK' || col.key === 'FK' || col.key === 'UK' ? ` ${col.key}` : '';
      lines.push(`    ${cType} ${cName}${key}`);
    });
    lines.push('  }');
  });

  return lines.join('\n');
}

export function generateFullSddMarkdown({
  projectName = 'SUCT (Sathya Unar Charitable Trust) Digital Trust Management System',
  specs = [],
  diagrams = [],
  mermaidItems = [],
  openDecisions = [],
  decisionNotes = {},
}) {
  const lines = [
    `# ${projectName} — Spec-Driven Development Master Specification`,
    '',
    `> Generated on ${new Date().toLocaleString()} for AI-Agent Spec-Driven Development`,
    '',
    '---',
    '',
    '## 1. Functional Requirements & Acceptance Criteria',
    '',
  ];

  if (specs.length === 0) {
    lines.push('*No structured requirements added yet. Add requirements in the Specs & .md tab.*', '');
  } else {
    const byArea = new Map();
    specs.forEach((s) => {
      const area = s.area || 'General';
      if (!byArea.has(area)) byArea.set(area, []);
      byArea.get(area).push(s);
    });

    lines.push(
      '### Requirement Index (logical reading order)',
      '',
      '| # | ID | Level | Parent | Tags | Title |',
      '|---|---|---|---|---|---|'
    );
    specs.forEach((spec, i) => {
      const tags = Array.isArray(spec.tags) ? spec.tags.join(', ') : '';
      lines.push(
        `| ${i + 1} | ${spec.id || '—'} | ${spec.level || 'L1'} | ${spec.parentId || '—'} | ${tags || '—'} | ${String(spec.title || 'Untitled').replace(/\|/g, '\\|')} |`
      );
    });
    lines.push('');

    byArea.forEach((areaSpecs, area) => {
      lines.push(`### ${area}`, '');
      areaSpecs.forEach((spec) => {
        const tagToken = (Array.isArray(spec.tags) ? spec.tags : []).join(', ') || 'Phase 1';
        lines.push(
          `#### ${spec.id}: ${spec.title || 'Untitled'} \`[${spec.status || 'Draft'}]\` \`[${tagToken}]\` \`[${spec.priority || 'P0'}]\` \`[${spec.reqType || 'Functional'}]\` \`[${spec.level || 'L1'}]\``,
          ''
        );
        lines.push(`- **Version:** v${spec.version || 1}`);
        if (spec.owner) lines.push(`- **Owner:** ${spec.owner}`);
        if (spec.approver) lines.push(`- **Approver:** ${spec.approver}`);
        if (Array.isArray(spec.allocatedComponents) && spec.allocatedComponents.length > 0) {
          lines.push(`- **Allocated Components:** ${spec.allocatedComponents.join(', ')}`);
        }
        if (spec.verificationMethod || spec.verificationStatus || spec.verificationRef) {
          const vStatus = spec.verificationStatus ? `[${spec.verificationStatus}]` : '';
          const vStr = [spec.verificationMethod, vStatus, spec.verificationRef].filter(Boolean).join(' — ');
          lines.push(`- **Verification:** ${vStr}`);
        }
        if (spec.parentId) {
          lines.push(`- **Parent Requirement:** ${spec.parentId}`);
        }
        if (Array.isArray(spec.dependsOn) && spec.dependsOn.length > 0) {
          lines.push(`- **Depends On:** ${spec.dependsOn.join(', ')}`);
        }
        if (Array.isArray(spec.conflictsWith) && spec.conflictsWith.length > 0) {
          lines.push(`- **Conflicts With:** ${spec.conflictsWith.join(', ')}`);
        }
        if (Array.isArray(spec.linkedDecisions) && spec.linkedDecisions.length > 0) {
          lines.push(`- **Linked Decisions:** ${spec.linkedDecisions.join(', ')}`);
        }
        if (spec.linkedDiagram || spec.linkedMermaid) {
          const refs = [
            spec.linkedDiagram ? `Canvas: ${spec.linkedDiagram}` : '',
            spec.linkedMermaid ? `Mermaid: ${spec.linkedMermaid}` : '',
          ]
            .filter(Boolean)
            .join(' | ');
          lines.push(`- **Traceability:** ${refs}`);
        }
        if (Array.isArray(spec.supportingDocs) && spec.supportingDocs.length > 0) {
          lines.push('- **Supporting Documents:**');
          spec.supportingDocs.forEach((doc) => {
            lines.push(`  - [${doc.docType || 'Doc'}] ${doc.title || 'Untitled'}${doc.url ? ` (${doc.url})` : ''}`);
          });
        }
        if (spec.story?.trim()) {
          lines.push(`- **Specification:** ${spec.story.trim()}`);
        }
        if (spec.rules?.trim()) {
          lines.push(`- **Business Rules:**`, ...spec.rules.trim().split('\n').map((r) => `  ${r}`));
        }
        if (spec.assumptions?.trim()) {
          lines.push(`- **Assumptions:**`, ...spec.assumptions.trim().split('\n').map((a) => `  ${a}`));
        }
        const acList = Array.isArray(spec.acceptanceCriteria) ? spec.acceptanceCriteria : [];
        if (acList.length > 0) {
          lines.push('- **Acceptance Criteria:**');
          acList.forEach((ac, idx) => {
            lines.push(
              `  ${idx + 1}. **Given** ${ac.given || '...'} **When** ${ac.when || '...'} **Then** ${ac.then || '...'}`
            );
          });
        }
        if (spec.techNotes?.trim()) {
          lines.push(`- **Implementation Notes:** ${spec.techNotes.trim()}`);
        }
        lines.push('');
      });
    });
  }

  lines.push('---', '', '## 2. Full System & Workflow Specifications (From Canvas)', '');

  if (diagrams.length === 0) {
    lines.push('*No canvas diagrams found.*', '');
  } else {
    diagrams.forEach((diag) => {
      lines.push(`### ${diag.name || diag.id}`, '');
      const nodes = Array.isArray(diag.nodes) ? diag.nodes : [];
      const edges = Array.isArray(diag.edges) ? diag.edges : [];
      const nodeMap = new Map(nodes.map((n) => [n.id, n]));

      const entityNodes = nodes.filter((n) => n.data?.shape === 'entity');
      const flowNodes = nodes.filter((n) => n.data?.shape !== 'entity');

      if (flowNodes.length > 0) {
        lines.push('#### Components & Steps', '');
        flowNodes.forEach((n) => {
          const d = n.data || {};
          const m = d.meta || {};
          lines.push(`- **${d.title || 'Untitled'}**${d.subtitle ? `: ${d.subtitle}` : ''}`);
          if (m.whoRuns) lines.push(`  - Owner / Actor: ${m.whoRuns}`);
          if (m.whoApproves) lines.push(`  - Approver: ${m.whoApproves}`);
          if (m.enters) lines.push(`  - Inputs: ${m.enters}`);
          if (m.happens && m.happens !== d.subtitle) lines.push(`  - Behaviour: ${m.happens}`);
          if (m.outputs) lines.push(`  - Outputs: ${m.outputs}`);
          if (m.openQuestion) lines.push(`  - Open Question: ${m.openQuestion}`);
        });
        lines.push('');
      }

      if (edges.length > 0) {
        lines.push('#### Workflow Transitions', '');
        edges.forEach((e, idx) => {
          const src = nodeMap.get(e.source)?.data?.title || e.source;
          const tgt = nodeMap.get(e.target)?.data?.title || e.target;
          const lbl = String(e.label || '').trim();
          lines.push(`${idx + 1}. **${src}** ${lbl ? `--[${lbl}]-->` : '-->'} **${tgt}**`);
        });
        lines.push('');
      }

      if (entityNodes.length > 0) {
        lines.push('#### Data Entities', '');
        entityNodes.forEach((en) => {
          lines.push(`**${en.data?.title || 'Entity'}**`, '', '| Key | Field | Type |', '|---|---|---|');
          (en.data?.columns || []).forEach((col) => {
            lines.push(`| ${col.key || ''} | ${col.name || ''} | ${col.type || ''} |`);
          });
          lines.push('');
        });
      }

      const erMmd = canvasEntitiesToErMermaid(diag);
      if (erMmd) {
        lines.push('#### ER Diagram (Mermaid)', '', '```mermaid', erMmd, '```', '');
      }

      const mmd = canvasDiagramToMermaid(diag);
      if (mmd) {
        lines.push('#### Flow Diagram (Mermaid)', '', '```mermaid', mmd, '```', '');
      }
    });
  }

  if (mermaidItems.length > 0) {
    lines.push('---', '', '## 3. Sequence, State & ER Diagrams (From Mermaid Studio)', '');
    mermaidItems.forEach((item) => {
      lines.push(`### ${item.name || item.id}`, '', '```mermaid', String(item.code || '').trim(), '```', '');
    });
  }

  if (openDecisions.length > 0) {
    lines.push('---', '', '## 4. Open Decisions & Governance Log', '');
    openDecisions.forEach((d, idx) => {
      const st = decisionNotes[d.id] || {};
      lines.push(
        `${idx + 1}. [${st.resolved ? 'Decided' : 'Open'}] **${d.pillar}:** ${d.question}${st.note ? ` — *Note: ${st.note}*` : ''}`
      );
    });
    lines.push('');
  }

  return lines.join('\n');
}

export function generateSpecKitBundle({
  projectName = 'SUCT (Sathya Unar Charitable Trust) Digital Trust Management System',
  featureSlug = '001-foundation-auth',
  featureTitle = 'Foundation & Core Platform',
  specs = [],
  diagrams = [],
  mermaidItems = [],
  openDecisions = [],
  decisionNotes = {},
}) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const cleanSlug =
    String(featureSlug || '001-suct-trust')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || '001-suct-trust';

  const constitution = [
    `# ${projectName} — Project Constitution`,
    '',
    `> Spec Kit Constitution · Updated ${dateStr}`,
    '',
    '## 1. Core Principles (Non-Negotiable)',
    '- **Single Integrated System:** One unified SUCT application, not 14 separate apps. Exclude IAAS Academy, Police Academy, and other independent entities.',
    '- **One Person, One Member ID:** Every person (Trustee, Donor, Student, Volunteer, Staff, Visitor) has exactly one central `member_id` in MariaDB. Never create duplicate profiles.',
    '- **Maker-Checker Governance:** Initiators (`FINANCE_ADMIN`, `MAGARAGAM_MANAGER`, `CONTENT_COMMS`, `<PROG>_LEAD`) cannot self-approve final enrolments, payouts, purchase orders, or member merges (`HEAD_TRUSTEE` / `TRUSTEE` Checker approves with `maker_id != checker_id`).',
    '- **Traceability & Audit:** Every financial record, approval, certificate issue/re-issue, and auth/role change must write an immutable entry in `audit_logs`.',
    '- **Phase Boundaries:** Phase 1 uses digital Member ID / phone lookup. RFID smart cards and Commerce/Sales (3.11) are deferred to Phase 2+.',
    '',
    '## 2. Locked Technology Stack',
    '- **Frontend:** React (Vite SPA), responsive for Windows desktop, tablets, and mobile.',
    '- **Backend:** Python FastAPI + SQLAlchemy/SQLModel + Alembic + Pydantic.',
    '- **Database:** Existing MariaDB container (`suct` app DB + separate `keycloak` `utf8mb4` DB).',
    '- **Identity & Access (IAM):** Self-hosted Keycloak (Docker) with OIDC/PKCE (`Username+Password`, `Email OTP`, `Phone OTP` SPI, TOTP MFA for privileged roles).',
    '- **Payment Gateway:** ICICI Eazypay behind `PaymentAdapter` interface.',
    '- **Notifications:** Async `NotificationService` (`In-App`, `Push` FCM/APNs/Web Push, `Email`, configurable `SMS` & `WhatsApp` adapters).',
    '',
    '## 3. Coding & Verification Standards for AI Agents',
    '- Validate every FastAPI endpoint with Keycloak RS256 JWKS JWT verification and SUCT Governance + Finance + Campus/Comms + 5-Programme RBAC checks (including `THULIR_FIELD_VISITOR`).',
    '- Every feature must include automated tests mapped directly to its `Given / When / Then` Acceptance Criteria.',
    '',
  ].join('\n');

  const spec = generateFullSddMarkdown({
    projectName: `${projectName} — ${featureTitle}`,
    specs,
    diagrams,
    mermaidItems,
    openDecisions,
    decisionNotes,
  });

  const plan = [
    `# ${projectName} (${featureTitle}) — Technical Implementation Plan`,
    '',
    `> Spec Kit Module: \`${cleanSlug}\` · Generated ${dateStr}`,
    '',
    '## 1. Service Architecture (Docker Compose)',
    '- `mariadb`: Existing container hosting `suct` (application) and `keycloak` (`utf8mb4`) databases.',
    '- `keycloak`: OIDC/OAuth2 IAM (`KC_DB=mariadb`, ~768 MB–1 GB RAM), Username+Password, Email OTP, Phone OTP SPI, TOTP MFA.',
    '- `api` (Python FastAPI): REST API, JWKS JWT verification, Maker-Checker RBAC, ICICI Eazypay adapter, Zoom/YouTube adapters.',
    '- `worker` (Python background worker): Async notifications (Email/SMS/WhatsApp), PDF receipts/certificates, daily birthday/reminder jobs.',
    '- `web` (React + Vite behind Nginx/Caddy): Responsive desktop/tablet/mobile SPA using `react-oidc-context` (PKCE).',
    '',
    '## 2. Core Database Entities (MariaDB)',
    '- `members(id, member_code, unique_uuid, keycloak_sub, first_name, last_name, primary_phone, email, res_address_enc, aadhaar_masked, aadhaar_hmac, is_volunteer, is_active, token_valid_after, created_at)`',
    '- `member_relationships(id, member_id, related_member_id, relationship_type, scope_area, is_active, created_at)`',
    '- `member_associations(id, member_id, management_area, association_type, entity_type, entity_id, is_active, started_at)`',
    '- `member_volunteer_activities(id, member_id, activity_code, is_active, assigned_at)`',
    '- `approval_requests(id, domain, ref_id, maker_member_id, checker_member_id, status, remarks, decided_at)`',
    '- `audit_logs(id, actor_member_id, action, entity_type, entity_id, metadata_json, created_at)`',
    '- `notification_logs(id, member_id, channel, template_key, status, provider_msg_id, created_at)`',
    '- `user_push_tokens(id, member_id, device_token, platform, is_active, updated_at)`',
    '',
    '## 3. Build Phases',
    '1. **Foundation:** Docker Compose + MariaDB migrations + Keycloak realm/roles + FastAPI JWT/RBAC middleware + React OIDC login.',
    '2. **Core Operations:** `3.2 People & Member ID` + `3.3 Programmes (starting with Thulir)` + `3.6 Front Desk & Meal Counts`.',
    '3. **Finance & Stock:** `3.7 Financial Mgmt (ICICI Eazypay + Cash/UPI)` + `3.9 Certificates/Receipts` + `3.8 Inventory`.',
    '4. **Visibility & Audit:** `3.12 Communications` + `3.13 Reporting` + `3.14 Compliance & Audit`.',
    '',
  ].join('\n');

  const approvedSpecs = specs.filter((s) => s.status === 'Approved' || s.status === 'Implemented');
  const draftSpecs = specs.filter((s) => s.status !== 'Approved' && s.status !== 'Implemented');

  const tasks = [
    `# ${projectName} (${featureTitle}) — Implementation Tasks`,
    '',
    `> Spec Kit Module: \`${cleanSlug}\` · Generated ${dateStr}`,
    '',
    '## Phase 0: Infrastructure & Identity Foundation',
    '- [ ] Configure `keycloak` utf8mb4 database and user in existing MariaDB container.',
    '- [ ] Set up Docker Compose (`mariadb`, `keycloak`, `fastapi-api`, `worker`, `react-web`).',
    '- [ ] Configure Keycloak realm, composite Governance/Finance/Campus/Comms & 5-Programme roles (including `THULIR_FIELD_VISITOR`), Username+Password, Email OTP, Phone OTP SPI, and TOTP MFA.',
    '- [ ] Implement FastAPI JWKS JWT verification + `keycloak_sub <-> member_id` first-login linker.',
    '- [ ] Implement SUCT RBAC + programme-scope + Maker-Checker authorization middleware & `audit_logs`.',
    '',
    '## Phase 1: Approved Specification Tasks',
    ...(approvedSpecs.length > 0
      ? approvedSpecs.map(
          (s) =>
            `- [ ] **${s.id}** (${s.area}): Implement **${s.title}** and verify ${(s.acceptanceCriteria || []).length} acceptance criteria.`
        )
      : ['- [ ] Approve specs in Specs & .md to populate this section.']),
    '',
    '## Pending / Draft Specifications (Review Before Build)',
    ...(draftSpecs.length > 0
      ? draftSpecs.map(
          (s) => `- [ ] [${s.status || 'Draft'}] **${s.id}** (${s.area}): Finalize **${s.title}**.`
        )
      : ['- [x] No pending draft specs.']),
    '',
  ].join('\n');

  return { constitution, spec, plan, tasks, featureSlug: cleanSlug };
}

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createSpecKitZipBlob(bundle) {
  const encoder = new TextEncoder();
  const slug = bundle.featureSlug || '001-suct-trust';
  const entries = [
    { path: '.specify/memory/constitution.md', content: bundle.constitution },
    { path: `.specify/specs/${slug}/spec.md`, content: bundle.spec },
    { path: `.specify/specs/${slug}/plan.md`, content: bundle.plan },
    { path: `.specify/specs/${slug}/tasks.md`, content: bundle.tasks },
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32Bytes(dataBytes);

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + dataBytes.length;
  });

  const centralSize = centralParts.reduce((sum, p) => sum + p.byteLength, 0);
  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, endRecord], { type: 'application/zip' });
}

export function parseSpecsFromMarkdown(mdText) {
  const text = String(mdText || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const parsedSpecs = [];

  let currentArea = '5. Shared Platform Services';
  let current = null;
  let section = '';

  const flushCurrent = () => {
    if (!current) return;
    if (current.acceptanceCriteria.length === 0) {
      current.acceptanceCriteria.push({ given: '', when: '', then: '' });
    }
    parsedSpecs.push(current);
    current = null;
    section = '';
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    const areaMatch = line.match(/^###\s+(.+)$/);
    if (areaMatch && !line.startsWith('####')) {
      const heading = areaMatch[1].trim();
      if (/^\d+\./.test(heading)) {
        currentArea = heading;
      }
      continue;
    }

    // Match: #### REQ-XXX-01: Title `[Approved]` ... OR # REQ-XXX-01: Title (single-spec export)
    const reqMatch = line.match(/^(?:####|#)\s+([A-Za-z0-9_-]+):\s+(.+)$/);
    if (reqMatch) {
      flushCurrent();
      const id = reqMatch[1].trim();
      let rest = reqMatch[2].trim();
      const tags = [];
      rest = rest.replace(/`\[([^\]]+)\]`/g, (_m, tag) => {
        tags.push(tag.trim());
        return '';
      });
      current = {
        id,
        title: rest.trim() || 'Untitled Requirement',
        area: currentArea,
        status: tags[0] || 'Draft',
        tags: (tags[1] || 'Phase 1')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        priority: tags[2] || 'P0 Must',
        reqType: tags[3] || 'Functional',
        level: tags[4] || 'L1',
        linkedDiagram: '',
        linkedMermaid: '',
        parentId: '',
        dependsOn: [],
        conflictsWith: [],
        linkedDecisions: [],
        owner: '',
        approver: '',
        allocatedComponents: [],
        verificationMethod: 'Test',
        verificationStatus: 'Pending',
        verificationRef: '',
        supportingDocs: [],
        version: 1,
        story: '',
        rules: '',
        acceptanceCriteria: [],
        techNotes: '',
      };
      section = '';
      continue;
    }

    if (current) {
      if (/^##\s+Functional Specification/i.test(line) || /^##\s+Specification/i.test(line)) {
        section = 'story';
        continue;
      }
      if (/^##\s+Business Rules/i.test(line)) {
        section = 'rules';
        continue;
      }
      if (/^##\s+Assumptions/i.test(line)) {
        section = 'assumptions';
        continue;
      }
      if (/^##\s+Acceptance Criteria/i.test(line)) {
        section = 'ac';
        continue;
      }
      if (/^##\s+(?:Data & Technical Notes|Implementation Notes)/i.test(line)) {
        section = 'techNotes';
        continue;
      }
    }

    if (line.startsWith('---') || line.startsWith('## ')) {
      flushCurrent();
      continue;
    }

    if (!current) continue;

    if (line.startsWith('- **Management Area:**')) {
      current.area = line.replace('- **Management Area:**', '').trim() || current.area;
      section = '';
    } else if (line.startsWith('- **Level:**')) {
      current.level = line.replace('- **Level:**', '').trim() || current.level;
      section = '';
    } else if (line.startsWith('- **Requirement Type:**')) {
      current.reqType = line.replace('- **Requirement Type:**', '').trim() || current.reqType;
      section = '';
    } else if (line.startsWith('- **Tags:**')) {
      current.tags = line
        .replace('- **Tags:**', '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      section = '';
    } else if (line.startsWith('- **Phase:**')) {
      // Legacy import: the old single phase becomes one tag.
      current.tags = [line.replace('- **Phase:**', '').trim() || 'Phase 1'];
      section = '';
    } else if (line.startsWith('- **Priority:**')) {
      current.priority = line.replace('- **Priority:**', '').trim() || current.priority;
      section = '';
    } else if (line.startsWith('- **Status:**')) {
      current.status = line.replace('- **Status:**', '').trim() || current.status;
      section = '';
    } else if (line.startsWith('- **Version:**')) {
      const vNum = parseInt(line.replace('- **Version:**', '').replace(/[^0-9]/g, ''), 10);
      if (vNum > 0) current.version = vNum;
      section = '';
    } else if (line.startsWith('- **Owner:**')) {
      current.owner = line.replace('- **Owner:**', '').trim();
      section = '';
    } else if (line.startsWith('- **Approver:**')) {
      current.approver = line.replace('- **Approver:**', '').trim();
      section = '';
    } else if (line.startsWith('- **Allocated Components:**')) {
      current.allocatedComponents = line
        .replace('- **Allocated Components:**', '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      section = '';
    } else if (line.startsWith('- **Verification:**')) {
      const vVal = line.replace('- **Verification:**', '').trim();
      const parts = vVal.split('—').map((p) => p.trim()).filter(Boolean);
      const statusMatch = vVal.match(/\[(Pending|Passed|Failed|Blocked)\]/);
      if (statusMatch) {
        current.verificationStatus = statusMatch[1];
      }
      const nonStatusParts = parts.filter((p) => !/^\[(Pending|Passed|Failed|Blocked)\]$/.test(p));
      if (nonStatusParts.length >= 2) {
        current.verificationMethod = nonStatusParts[0] || 'Test';
        current.verificationRef = nonStatusParts.slice(1).join(' — ');
      } else if (nonStatusParts.length === 1) {
        if (['Test', 'Inspection', 'Analysis', 'Demo'].includes(nonStatusParts[0])) {
          current.verificationMethod = nonStatusParts[0];
        } else {
          current.verificationRef = nonStatusParts[0];
        }
      }
      section = '';
    } else if (line.startsWith('- **Parent Requirement:**')) {
      current.parentId = line.replace('- **Parent Requirement:**', '').trim();
      section = '';
    } else if (line.startsWith('- **Depends On:**')) {
      current.dependsOn = line
        .replace('- **Depends On:**', '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      section = '';
    } else if (line.startsWith('- **Conflicts With:**')) {
      current.conflictsWith = line
        .replace('- **Conflicts With:**', '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      section = '';
    } else if (line.startsWith('- **Linked Decisions:**')) {
      current.linkedDecisions = line
        .replace('- **Linked Decisions:**', '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      section = '';
    } else if (line.startsWith('- **Linked Canvas Diagram:**')) {
      current.linkedDiagram = line.replace('- **Linked Canvas Diagram:**', '').trim();
      section = '';
    } else if (line.startsWith('- **Linked Mermaid Diagram:**')) {
      current.linkedMermaid = line.replace('- **Linked Mermaid Diagram:**', '').trim();
      section = '';
    } else if (line.startsWith('- **Traceability:**')) {
      const val = line.replace('- **Traceability:**', '').trim();
      const cMatch = val.match(/Canvas:\s*([^|]+)/);
      const mMatch = val.match(/Mermaid:\s*([^|]+)/);
      if (cMatch) current.linkedDiagram = cMatch[1].trim();
      if (mMatch) current.linkedMermaid = mMatch[1].trim();
      section = '';
    } else if (line.startsWith('- **Supporting Documents:**')) {
      section = 'docs';
    } else if (line.startsWith('- **Specification:**')) {
      const firstLine = line.replace('- **Specification:**', '').trim();
      current.story = firstLine;
      section = 'story';
    } else if (line.startsWith('- **Business Rules:**')) {
      section = 'rules';
    } else if (line.startsWith('- **Assumptions:**')) {
      const firstLine = line.replace('- **Assumptions:**', '').trim();
      if (firstLine) current.assumptions = firstLine;
      section = 'assumptions';
    } else if (line.startsWith('- **Acceptance Criteria:**')) {
      section = 'ac';
    } else if (line.startsWith('- **Implementation Notes:**')) {
      const firstLine = line.replace('- **Implementation Notes:**', '').trim();
      current.techNotes = firstLine;
      section = 'techNotes';
    } else if (section === 'story' && line.trim()) {
      const cleanLine = line.replace(/^\s{2}/, '');
      current.story = current.story ? `${current.story}\n${cleanLine}` : cleanLine;
    } else if (section === 'techNotes' && line.trim()) {
      const cleanLine = line.replace(/^\s{2}/, '');
      current.techNotes = current.techNotes ? `${current.techNotes}\n${cleanLine}` : cleanLine;
    } else if (section === 'docs' && line.trim()) {
      const docMatch = line.match(/^\s*-\s+\[([^\]]+)\]\s+([^(]+?)(?:\s*\(([^)]+)\))?\s*$/);
      if (docMatch) {
        current.supportingDocs.push({
          docType: docMatch[1].trim(),
          title: docMatch[2].trim(),
          url: (docMatch[3] || '').trim(),
        });
      }
    } else if (section === 'rules' && line.trim()) {
      const cleanRule = line.replace(/^\s{2}/, '');
      current.rules = current.rules ? `${current.rules}\n${cleanRule}` : cleanRule;
    } else if (section === 'assumptions' && line.trim()) {
      const cleanAssump = line.replace(/^\s{2}/, '');
      current.assumptions = current.assumptions ? `${current.assumptions}\n${cleanAssump}` : cleanAssump;
    } else if (section === 'ac' && line.trim()) {
      const acMatch = line.match(
        /^\s*\d+\.\s+\*\*Given\*\*\s+(.*?)\s+\*\*When\*\*\s+(.*?)\s+\*\*Then\*\*\s+(.*)$/
      );
      if (acMatch) {
        current.acceptanceCriteria.push({
          given: acMatch[1].trim(),
          when: acMatch[2].trim(),
          then: acMatch[3].trim(),
        });
      }
    }
  }

  flushCurrent();
  return parsedSpecs;
}

const SPEC_KIT_MODULE_DEFS = [
  {
    slug: '001-foundation-auth',
    title: '001-foundation-auth (Platform, AuthN, AuthZ, Notif, Adapters)',
    match: (s) =>
      s.id.startsWith('REQ-PLAT-') ||
      s.id.startsWith('REQ-AUTH-') ||
      s.id.startsWith('REQ-AUTHZ-') ||
      s.id.startsWith('REQ-MEM-') ||
      s.id.startsWith('REQ-CMPL-') ||
      String(s.area || '').startsWith('3.2') ||
      s.id.startsWith('REQ-TECH-') ||
      s.id.startsWith('REQ-SEC-') ||
      s.id.startsWith('REQ-NOTIF-') ||
      s.id.startsWith('REQ-INT-'),
  },
  {
    slug: '002-thulir-programme',
    title: '002-thulir-programme (3.3 Programmes)',
    match: (s) =>
      String(s.area || '').startsWith('3.3') ||
      s.id.startsWith('REQ-THULIR-'),
  },
  {
    slug: '003-events-frontdesk',
    title: '003-events-frontdesk (3.4, 3.5, 3.6)',
    match: (s) =>
      String(s.area || '').startsWith('3.4') ||
      String(s.area || '').startsWith('3.5') ||
      String(s.area || '').startsWith('3.6'),
  },
  {
    slug: '004-finance-inventory-certs',
    title: '004-finance-inventory-certs (3.7, 3.8, 3.9)',
    match: (s) =>
      String(s.area || '').startsWith('3.7') ||
      String(s.area || '').startsWith('3.8') ||
      String(s.area || '').startsWith('3.9'),
  },
  {
    slug: '005-reporting-analytics',
    title: '005-reporting-analytics (3.13 Reporting & Analytics)',
    match: (s) =>
      s.id.startsWith('REQ-RPT-') ||
      String(s.area || '').startsWith('3.13'),
  },
];

export function buildAllSpecKitFiles({
  allSpecs = [],
  diagrams = [],
  mermaidItems = [],
  openDecisions = [],
  decisionNotes = {},
  workspaceBundle = null,
}) {
  const assigned = new Set();
  const files = [];
  let constitutionContent = '';

  const addModule = (slug, title, modSpecs) => {
    const linkedDiagNames = new Set(modSpecs.map((s) => s.linkedDiagram).filter(Boolean));
    const linkedMmdNames = new Set(modSpecs.map((s) => s.linkedMermaid).filter(Boolean));
    const modDiagrams =
      linkedDiagNames.size > 0 ? diagrams.filter((d) => linkedDiagNames.has(d.name)) : diagrams;
    const modMermaid = mermaidItems.filter((m) => linkedMmdNames.has(m.name));

    const bundle = generateSpecKitBundle({
      featureSlug: slug,
      featureTitle: title,
      specs: modSpecs,
      diagrams: modDiagrams,
      mermaidItems: modMermaid,
      openDecisions,
      decisionNotes,
    });
    if (!constitutionContent) constitutionContent = bundle.constitution;
    files.push(
      { path: `.specify/specs/${slug}/spec.md`, content: bundle.spec },
      { path: `.specify/specs/${slug}/plan.md`, content: bundle.plan },
      { path: `.specify/specs/${slug}/tasks.md`, content: bundle.tasks }
    );
  };

  SPEC_KIT_MODULE_DEFS.forEach((mod) => {
    const modSpecs = allSpecs.filter((s) => !assigned.has(s.id) && mod.match(s));
    if (modSpecs.length > 0) {
      modSpecs.forEach((s) => assigned.add(s.id));
      addModule(mod.slug, mod.title, modSpecs);
    }
  });

  const remaining = allSpecs.filter((s) => !assigned.has(s.id));
  if (remaining.length > 0 || files.length === 0) {
    addModule('006-general-specs', 'General & Custom Requirements', remaining);
  }

  files.unshift({
    path: '.specify/memory/constitution.md',
    content: constitutionContent,
  });

  if (workspaceBundle) {
    files.push({
      path: 'docs/suct-rms-workspace.json',
      content: JSON.stringify(workspaceBundle, null, 2),
    });
  }

  return files;
}

export function createZipFromFiles(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32Bytes(dataBytes);

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + dataBytes.length;
  });

  const centralSize = centralParts.reduce((sum, p) => sum + p.byteLength, 0);
  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, endRecord], { type: 'application/zip' });
}

export function buildAiBreakdownPrompt(spec, specsById = new Map(), children = [], glossary = []) {
  if (!spec) return '';
  const level = spec.level || 'L1';
  const nextLevel = level === 'L1' ? 'L2' : 'L3';
  const parent = spec.parentId ? specsById.get(spec.parentId) : null;
  const deps = Array.isArray(spec.dependsOn)
    ? spec.dependsOn.map((id) => specsById.get(id)).filter(Boolean)
    : [];

  const lines = [
    `You are a senior systems architect refining requirements for the **SUCT (Sathya Unar Charitable Trust) Digital Trust Management System** (React + Python FastAPI + MariaDB + Keycloak).`,
    '',
    `## Target Requirement to Refine / Break Down`,
    `- **ID:** ${spec.id}`,
    `- **Title:** ${spec.title}`,
    `- **Area:** ${spec.area}`,
    `- **Level:** ${level} | **Type:** ${spec.reqType || 'Functional'} | **Status:** ${spec.status || 'Draft'}`,
  ];
  if (parent) lines.push(`- **Parent:** ${parent.id} — ${parent.title}`);
  if (deps.length > 0) {
    lines.push(`- **Depends On:** ${deps.map((d) => `${d.id} (${d.title})`).join(', ')}`);
  }
  if (spec.story?.trim()) lines.push(`- **Specification:** ${spec.story.trim()}`);
  if (spec.rules?.trim()) lines.push(`- **Business Rules:**\n${spec.rules.trim()}`);
  if (children.length > 0) {
    lines.push(
      `- **Existing Children:** ${children.map((c) => `${c.id} (${c.title})`).join(', ')}`
    );
  }
  if (Array.isArray(glossary) && glossary.length > 0) {
    lines.push('', '## Domain Glossary (Use Exact Terms)');
    glossary.slice(0, 12).forEach((g) => {
      if (g?.term) lines.push(`- **${g.term}:** ${g.definition || ''}`);
    });
  }
  lines.push(
    '',
    `## Task`,
    `1. Refine ${spec.id} if vague, and break it down into clear **${nextLevel}** child requirements (covering Functional, Non-Functional with measurable numeric SLAs, and Constraint aspects where relevant).`,
    `2. Output valid SUCT Spec Kit Markdown using this exact format so it can be imported directly via **Import From .md**:`,
    '',
    '```markdown',
    `### ${spec.area || '5. Shared Platform Services'}`,
    '',
    `#### REQ-XXX: Clear Actionable Title \`[Draft]\` \`[${(Array.isArray(spec.tags) ? spec.tags : []).join(', ') || 'Phase 1'}]\` \`[P0 Must]\` \`[Functional]\` \`[${nextLevel}]\``,
    '',
    `- **Owner:** Backend Lead / Architect`,
    `- **Verification:** Test — pytest / playwright spec ID`,
    `- **Parent Requirement:** ${spec.id}`,
    `- **Depends On:** ${deps.length > 0 ? deps.map((d) => d.id).join(', ') : ''}`,
    `- **Specification:** Clear single-paragraph specification.`,
    `- **Business Rules:**`,
    `  - Rule 1`,
    `- **Acceptance Criteria:**`,
    `  1. **Given** precondition **When** action **Then** verifiable outcome`,
    `- **Implementation Notes:** API/DB/Keycloak details.`,
    '```'
  );
  return lines.join('\n');
}

export function generateAiWorkspaceJson({
  projectName = 'SUCT (Sathya Unar Charitable Trust) Digital Trust Management System',
  specs = [],
  glossary = [],
  diagrams = [],
  mermaidItems = [],
}) {
  return JSON.stringify(
    {
      $schema: 'https://suct.dev/schemas/rms-ai-workspace-v1.json',
      generatedAt: new Date().toISOString(),
      projectName,
      summary: {
        totalRequirements: specs.length,
        suspectCount: specs.filter((s) => s.suspect).length,
        verifiedCount: specs.filter((s) => s.status === 'Verified').length,
      },
      glossary,
      requirements: specs.map((s) => ({
        id: s.id,
        title: s.title,
        area: s.area,
        level: s.level || 'L1',
        reqType: s.reqType || 'Functional',
        tags: Array.isArray(s.tags) ? s.tags : [],
        priority: s.priority || 'P0 Must',
        status: s.status || 'Draft',
        version: s.version || 1,
        owner: s.owner || '',
        approver: s.approver || '',
        allocatedComponents: Array.isArray(s.allocatedComponents) ? s.allocatedComponents : [],
        parentId: s.parentId || null,
        dependsOn: Array.isArray(s.dependsOn) ? s.dependsOn : [],
        conflictsWith: Array.isArray(s.conflictsWith) ? s.conflictsWith : [],
        linkedDecisions: Array.isArray(s.linkedDecisions) ? s.linkedDecisions : [],
        linkedDiagram: s.linkedDiagram || null,
        linkedMermaid: s.linkedMermaid || null,
        verification: {
          method: s.verificationMethod || 'Test',
          status: s.verificationStatus || 'Pending',
          ref: s.verificationRef || '',
        },
        supportingDocs: Array.isArray(s.supportingDocs) ? s.supportingDocs : [],
        suspect: Boolean(s.suspect),
        suspectReason: s.suspectReason || '',
        story: s.story || '',
        rules: s.rules || '',
        assumptions: s.assumptions || '',
        acceptanceCriteria: Array.isArray(s.acceptanceCriteria) ? s.acceptanceCriteria : [],
        techNotes: s.techNotes || '',
        updatedAt: s.updatedAt || null,
      })),
      diagrams: diagrams.map((d) => ({
        id: d.id,
        name: d.name,
        nodeCount: Array.isArray(d.nodes) ? d.nodes.length : 0,
      })),
      mermaidDiagrams: mermaidItems.map((m) => ({
        id: m.id,
        name: m.name,
      })),
    },
    null,
    2
  );
}

/**
 * Build a focused, token-efficient AI Context Slice for implementing or reviewing a single requirement:
 * includes the target spec, ancestor chain, direct children/dependencies/dependents, linked open decisions,
 * matched glossary terms, and linked Canvas/Mermaid diagrams.
 */
export function buildAiContextSlice(
  spec,
  {
    specsById = new Map(),
    children = [],
    usedBy = [],
    glossary = [],
    diagrams = [],
    mermaidItems = [],
    openDecisions = [],
    decisionNotes = {},
  } = {}
) {
  if (!spec) return '';
  const lines = [
    `# AI Implementation Context Slice: ${spec.id} — ${spec.title || 'Untitled'}`,
    '',
    '## 1. Target Requirement',
    '',
    generateSingleSpecMarkdown(spec).trim(),
    '',
  ];

  // Ancestor chain
  const ancestors = [];
  const seenAnc = new Set([spec.id]);
  let currParentId = spec.parentId;
  while (currParentId && !seenAnc.has(currParentId) && specsById.has(currParentId)) {
    seenAnc.add(currParentId);
    const anc = specsById.get(currParentId);
    ancestors.unshift(anc);
    currParentId = anc.parentId;
  }
  if (ancestors.length > 0) {
    lines.push('## 2. Parent / Ancestor Context', '');
    ancestors.forEach((a) => {
      lines.push(`- **${a.id} (${a.level || 'L1'}) — ${a.title}:** ${a.story || ''}`);
    });
    lines.push('');
  }

  // Dependencies & Children
  const deps = (Array.isArray(spec.dependsOn) ? spec.dependsOn : [])
    .map((id) => specsById.get(id))
    .filter(Boolean);
  if (deps.length > 0 || children.length > 0 || usedBy.length > 0) {
    lines.push('## 3. Related Requirements', '');
    if (deps.length > 0) {
      lines.push('### Depends On (Upstream Contracts)');
      deps.forEach((d) => {
        lines.push(`- **${d.id} [${d.status || 'Draft'}]: ${d.title}**`);
        if (d.story) lines.push(`  - Spec: ${d.story.trim()}`);
      });
      lines.push('');
    }
    if (children.length > 0) {
      lines.push('### Child Breakdown');
      children.forEach((c) => {
        lines.push(`- **${c.id} (${c.level || 'L2'}) [${c.status || 'Draft'}]: ${c.title}**`);
      });
      lines.push('');
    }
    if (usedBy.length > 0) {
      lines.push('### Used By (Downstream Consumers)');
      usedBy.forEach((u) => {
        lines.push(`- **${u.id} [${u.status || 'Draft'}]: ${u.title}**`);
      });
      lines.push('');
    }
  }

  // Linked Open Decisions
  const linkedDecIds = Array.isArray(spec.linkedDecisions) ? spec.linkedDecisions : [];
  if (linkedDecIds.length > 0 && Array.isArray(openDecisions)) {
    const decMap = new Map(openDecisions.map((d) => [d.id, d]));
    const matchedDecs = linkedDecIds.map((id) => decMap.get(id)).filter(Boolean);
    if (matchedDecs.length > 0) {
      lines.push('## 4. Linked Governance / Open Decisions', '');
      matchedDecs.forEach((d) => {
        const note = decisionNotes[d.id] || {};
        lines.push(
          `- **${d.id}** [${note.resolved ? 'Resolved' : 'OPEN'}]: ${d.question || d.title || ''}`
        );
        if (note.note) lines.push(`  - Decision Note: ${note.note}`);
      });
      lines.push('');
    }
  }

  // Matched Glossary Terms
  if (Array.isArray(glossary) && glossary.length > 0) {
    const corpus = `${spec.title || ''}\n${spec.story || ''}\n${spec.rules || ''}\n${spec.techNotes || ''}`.toLowerCase();
    const matchedTerms = glossary.filter(
      (g) => g?.term && corpus.includes(String(g.term).toLowerCase().split('/')[0].trim())
    );
    const termsToEmit = matchedTerms.length > 0 ? matchedTerms : glossary.slice(0, 8);
    if (termsToEmit.length > 0) {
      lines.push('## 5. Relevant Domain Glossary', '');
      termsToEmit.forEach((g) => {
        lines.push(`- **${g.term}:** ${g.definition || ''}`);
      });
      lines.push('');
    }
  }

  // Linked Visual Diagrams
  const linkedCanvas = spec.linkedDiagram
    ? diagrams.find((d) => d.name === spec.linkedDiagram)
    : null;
  const linkedMmd = spec.linkedMermaid
    ? mermaidItems.find((m) => m.name === spec.linkedMermaid)
    : null;
  if (linkedCanvas || linkedMmd) {
    lines.push('## 6. Linked Diagrams', '');
    if (linkedCanvas) {
      const flowMmd = canvasDiagramToMermaid(linkedCanvas);
      const erMmd = canvasEntitiesToErMermaid(linkedCanvas);
      if (flowMmd) {
        lines.push(`### Canvas Flow: ${linkedCanvas.name}`, '```mermaid', flowMmd, '```', '');
      }
      if (erMmd) {
        lines.push(`### Canvas Data Model: ${linkedCanvas.name}`, '```mermaid', erMmd, '```', '');
      }
    }
    if (linkedMmd?.code) {
      lines.push(`### Mermaid: ${linkedMmd.name}`, '```mermaid', linkedMmd.code.trim(), '```', '');
    }
  }

  return lines.join('\n');
}
