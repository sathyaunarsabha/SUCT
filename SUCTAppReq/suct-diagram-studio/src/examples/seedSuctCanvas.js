import { MarkerType } from '@xyflow/react';
import { PILLARS, ROLES_SUMMARY } from './trustHierarchy';

const EDGE_STYLE = {
  type: 'smoothstep',
  animated: false,
  style: { stroke: '#60a5fa', strokeWidth: 2 },
  labelStyle: { fill: '#f1f5f9', fontWeight: 600, fontSize: 11 },
  labelBgStyle: { fill: '#0f172a', fillOpacity: 0.95, stroke: '#334155', strokeWidth: 1 },
  labelBgPadding: [6, 3],
  labelBgBorderRadius: 5,
  markerEnd: { type: MarkerType.ArrowClosed, color: '#60a5fa' },
};

export function buildSuctCanvasHierarchy() {
  const diagrams = [];

  // 1. Root Diagram: SUCT Full Trust Management
  const rootNodes = [
    // Left Column: Channels & Inputs
    {
      id: 'suct-in-web',
      type: 'shapeNode',
      position: { x: 40, y: 80 },
      data: {
        shape: 'terminator',
        color: 'green',
        title: 'suct.in & sathyaunarsabha.org',
        subtitle: 'Public forms, Thulir, Gurukulam, Spiritual',
      },
    },
    {
      id: 'suct-in-donate',
      type: 'shapeNode',
      position: { x: 40, y: 220 },
      data: {
        shape: 'terminator',
        color: 'green',
        title: 'donate.suct.in & Cash Desk',
        subtitle: 'Online payments, UPI, cash & kind donations',
      },
    },
    {
      id: 'suct-in-staff',
      type: 'shapeNode',
      position: { x: 40, y: 360 },
      data: {
        shape: 'terminator',
        color: 'amber',
        title: 'Reception, Coordinators & Staff',
        subtitle: 'Walk-ins, room check-ins, meals & stock',
      },
    },

    // Center: Central Member Directory (links to DB Entities Sub-Flow)
    {
      id: 'suct-member-db',
      type: 'shapeNode',
      position: { x: 430, y: 215 },
      data: {
        shape: 'database',
        color: 'purple',
        title: 'Central Member Directory',
        subtitle: 'One unique Member ID per person across all 5 pillars',
        subDiagramId: 'diag-suct-db',
        mermaidIds: ['tpl-er'],
      },
    },

    // 5 Core Trust Pillars arranged around the Central Member Directory
    ...PILLARS.map((p, idx) => {
      const positions = [
        { x: 410, y: 20 },
        { x: 790, y: 40 },
        { x: 790, y: 195 },
        { x: 790, y: 350 },
        { x: 410, y: 410 },
      ];
      return {
        id: `suct-pillar-${p.id}`,
        type: 'shapeNode',
        position: positions[idx] || { x: 420, y: 20 + idx * 120 },
        data: {
          shape: 'system',
          color: 'blue',
          title: `${p.number}. ${p.title}`,
          subtitle: p.tagline,
          subDiagramId: `diag-pillar-${p.id}`,
          meta: {
            status: 'Confirmed',
            whoRuns: p.owner,
            happens: p.summary,
          },
        },
      };
    }),

    // Right Column: Key System Outputs
    {
      id: 'suct-out-docs',
      type: 'shapeNode',
      position: { x: 1160, y: 80 },
      data: {
        shape: 'document',
        color: 'slate',
        title: 'Receipts, 80G & Certificates',
        subtitle: 'Auto-generated PDFs saved to Member ID',
      },
    },
    {
      id: 'suct-out-msg',
      type: 'shapeNode',
      position: { x: 1160, y: 220 },
      data: {
        shape: 'document',
        color: 'slate',
        title: 'WhatsApp, SMS, Email & Live',
        subtitle: 'Notifications, birthday wishes, Zoom & YouTube',
      },
    },
    {
      id: 'suct-out-audit',
      type: 'shapeNode',
      position: { x: 1160, y: 360 },
      data: {
        shape: 'document',
        color: 'slate',
        title: 'Trustee Dashboards & Audit',
        subtitle: 'Real-time funds, budgets & compliance reports',
      },
    },

    // Bottom Band: Roles & Ownership
    {
      id: 'suct-roles-group',
      type: 'shapeNode',
      position: { x: 40, y: 560 },
      zIndex: -1,
      style: { width: 1320, height: 185 },
      data: {
        shape: 'swimlane',
        color: 'slate',
        title: 'Who Owns What in SUCT Trust Management',
        subtitle: 'Clear separation between Trust leadership, technology, daily staff, and community',
      },
    },
    ...ROLES_SUMMARY.map((r, idx) => ({
      id: `suct-role-${r.id}`,
      type: 'shapeNode',
      position: { x: 65 + idx * 325, y: 625 },
      data: {
        shape: 'note',
        color: 'amber',
        title: r.role,
        subtitle: `${r.tag}: ${r.owns}`,
      },
    })),
  ];

  const rootEdges = [
    {
      id: 're-in-1',
      source: 'suct-in-web',
      target: 'suct-member-db',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Apply / Register',
      ...EDGE_STYLE,
    },
    {
      id: 're-in-2',
      source: 'suct-in-donate',
      target: 'suct-member-db',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Donate / Pay',
      ...EDGE_STYLE,
    },
    {
      id: 're-in-3',
      source: 'suct-in-staff',
      target: 'suct-member-db',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Manage / Check-in',
      ...EDGE_STYLE,
    },
    ...PILLARS.map((p, idx) => ({
      id: `suct-root-e-${idx}`,
      source: 'suct-member-db',
      target: `suct-pillar-${p.id}`,
      sourceHandle: idx === 0 ? 'top' : idx === 4 ? 'bottom' : 'right',
      targetHandle: idx === 0 ? 'bottom' : idx === 4 ? 'top' : 'left',
      label: `${p.subAreas.length} ops · ${p.flows.length} flows`,
      ...EDGE_STYLE,
    })),
    {
      id: 're-out-1',
      source: 'suct-pillar-money',
      target: 'suct-out-docs',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Issue PDFs',
      ...EDGE_STYLE,
    },
    {
      id: 're-out-2',
      source: 'suct-pillar-comms',
      target: 'suct-out-msg',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Notify',
      ...EDGE_STYLE,
    },
    {
      id: 're-out-3',
      source: 'suct-pillar-comms',
      target: 'suct-out-audit',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Report',
      ...EDGE_STYLE,
    },
  ];

  diagrams.push({
    id: 'suct-overview',
    parentId: null,
    name: 'SUCT Full Trust Management',
    nodes: rootNodes,
    edges: rootEdges,
  });

  // 2. DB Entity Relationship Sub-Diagram for Central Member Directory
  diagrams.push({
    id: 'diag-suct-db',
    parentId: 'suct-overview',
    name: 'Member Data Model (DB Entities)',
    nodes: [
      {
        id: 'ent-member',
        type: 'shapeNode',
        position: { x: 420, y: 180 },
        data: {
          shape: 'entity',
          color: 'purple',
          title: 'MEMBER',
          columns: [
            { key: 'PK', name: 'member_id', type: 'uuid' },
            { key: '', name: 'full_name', type: 'text' },
            { key: '', name: 'phone', type: 'text' },
            { key: '', name: 'email', type: 'text' },
            { key: '', name: 'date_of_birth', type: 'date' },
            { key: '', name: 'roles', type: 'text[]' },
          ],
        },
      },
      {
        id: 'ent-enrolment',
        type: 'shapeNode',
        position: { x: 60, y: 40 },
        data: {
          shape: 'entity',
          color: 'blue',
          title: 'PROGRAMME_ENROLMENT',
          columns: [
            { key: 'PK', name: 'enrolment_id', type: 'uuid' },
            { key: 'FK', name: 'member_id', type: 'uuid' },
            { key: '', name: 'programme', type: 'enum' },
            { key: '', name: 'status', type: 'text' },
          ],
        },
      },
      {
        id: 'ent-donation',
        type: 'shapeNode',
        position: { x: 60, y: 290 },
        data: {
          shape: 'entity',
          color: 'green',
          title: 'DONATION',
          columns: [
            { key: 'PK', name: 'receipt_no', type: 'text' },
            { key: 'FK', name: 'member_id', type: 'uuid' },
            { key: '', name: 'amount', type: 'numeric' },
            { key: '', name: 'cause', type: 'text' },
            { key: '', name: 'mode', type: 'enum' },
          ],
        },
      },
      {
        id: 'ent-booking',
        type: 'shapeNode',
        position: { x: 780, y: 40 },
        data: {
          shape: 'entity',
          color: 'amber',
          title: 'ROOM_BOOKING',
          columns: [
            { key: 'PK', name: 'booking_id', type: 'uuid' },
            { key: 'FK', name: 'member_id', type: 'uuid' },
            { key: '', name: 'room_code', type: 'text' },
            { key: '', name: 'check_in', type: 'date' },
          ],
        },
      },
      {
        id: 'ent-cert',
        type: 'shapeNode',
        position: { x: 780, y: 290 },
        data: {
          shape: 'entity',
          color: 'slate',
          title: 'CERTIFICATE',
          columns: [
            { key: 'PK', name: 'cert_id', type: 'uuid' },
            { key: 'FK', name: 'member_id', type: 'uuid' },
            { key: '', name: 'cert_type', type: 'enum' },
            { key: '', name: 'pdf_url', type: 'text' },
          ],
        },
      },
    ],
    edges: [
      {
        id: 'db-e1',
        source: 'ent-member',
        target: 'ent-enrolment',
        sourceHandle: 'left',
        targetHandle: 'right',
        label: '1 : N',
        ...EDGE_STYLE,
      },
      {
        id: 'db-e2',
        source: 'ent-member',
        target: 'ent-donation',
        sourceHandle: 'left',
        targetHandle: 'right',
        label: '1 : N',
        ...EDGE_STYLE,
      },
      {
        id: 'db-e3',
        source: 'ent-member',
        target: 'ent-booking',
        sourceHandle: 'right',
        targetHandle: 'left',
        label: '1 : N',
        ...EDGE_STYLE,
      },
      {
        id: 'db-e4',
        source: 'ent-member',
        target: 'ent-cert',
        sourceHandle: 'right',
        targetHandle: 'left',
        label: '1 : N',
        ...EDGE_STYLE,
      },
    ],
  });

  // 3. Level 2: Pillar Diagrams + Level 3: Flow Sub-Diagrams
  const flowMermaidMap = {
    'flow-thulir': ['tpl-thulir-seq', 'tpl-state'],
    'flow-donation': ['tpl-donation-seq'],
  };

  PILLARS.forEach((p) => {
    const pillarDiagId = `diag-pillar-${p.id}`;
    const pillarNodes = [
      {
        id: `hub-${p.id}`,
        type: 'shapeNode',
        position: { x: 40, y: 180 },
        data: {
          shape: 'system',
          color: 'blue',
          title: `${p.number}. ${p.title}`,
          subtitle: p.summary,
          meta: {
            status: 'Confirmed',
            whoRuns: p.owner,
          },
        },
      },
      ...p.subAreas.map((sub, idx) => ({
        id: `sub-${sub.id}`,
        type: 'shapeNode',
        position: { x: 380, y: 30 + idx * 145 },
        data: {
          shape: 'process',
          color: sub.openQuestion ? 'amber' : 'slate',
          title: sub.title,
          subtitle: sub.happens,
          meta: {
            status: sub.status || 'Confirmed',
            whoRuns: sub.whoRuns || '',
            whoApproves: sub.whoApproves || '',
            enters: sub.enters || '',
            happens: sub.happens || '',
            memberUpdate: sub.memberUpdate || '',
            outputs: sub.outputs || '',
            openQuestion: sub.openQuestion || '',
          },
        },
      })),
      ...p.flows.map((f, idx) => ({
        id: `flow-${f.id}`,
        type: 'shapeNode',
        position: { x: 760, y: 60 + idx * 155 },
        data: {
          shape: 'terminator',
          color: 'green',
          title: f.title,
          subtitle: `${f.steps.length} steps · ${f.goal}`,
          subDiagramId: `diag-flow-${f.id}`,
          ...(flowMermaidMap[f.id] ? { mermaidIds: flowMermaidMap[f.id] } : {}),
        },
      })),
    ];

    const pillarEdges = [
      ...p.subAreas.map((sub, idx) => ({
        id: `pe-sub-${idx}`,
        source: `hub-${p.id}`,
        target: `sub-${sub.id}`,
        sourceHandle: 'right',
        targetHandle: 'left',
        ...EDGE_STYLE,
      })),
      ...p.flows.map((f, idx) => ({
        id: `pe-flow-${idx}`,
        source: p.subAreas[0] ? `sub-${p.subAreas[0].id}` : `hub-${p.id}`,
        target: `flow-${f.id}`,
        sourceHandle: 'right',
        targetHandle: 'left',
        label: 'Flow',
        ...EDGE_STYLE,
      })),
    ];

    diagrams.push({
      id: pillarDiagId,
      parentId: 'suct-overview',
      name: `${p.number}. ${p.title}`,
      nodes: pillarNodes,
      edges: pillarEdges,
    });

    // Level 3: Step-by-step Flow Diagrams
    p.flows.forEach((f) => {
      const flowDiagId = `diag-flow-${f.id}`;
      const flowNodes = f.steps.map((st, idx) => ({
        id: `st-${st.step}`,
        type: 'shapeNode',
        position: { x: 60 + idx * 300, y: 120 },
        data: {
          shape: idx === 0 ? 'terminator' : 'process',
          color: idx === 0 ? 'green' : 'blue',
          title: `${st.step}. ${st.who}`,
          subtitle: st.action,
          meta: {
            status: 'Confirmed',
            whoRuns: st.who,
            happens: st.action,
            memberUpdate: st.memberUpdate,
            outputs: st.output,
          },
        },
      }));

      if (f.rules && f.rules.length > 0) {
        flowNodes.push({
          id: `rules-${f.id}`,
          type: 'shapeNode',
          position: { x: 60, y: 310 },
          style: { width: 460 },
          data: {
            shape: 'note',
            color: 'amber',
            title: 'Important Trust Rules',
            subtitle: f.rules.map((r) => `• ${r}`).join('\n'),
          },
        });
      }

      const flowEdges = f.steps.slice(1).map((st, idx) => ({
        id: `fe-${idx}`,
        source: `st-${f.steps[idx].step}`,
        target: `st-${st.step}`,
        sourceHandle: 'right',
        targetHandle: 'left',
        label: st.output,
        ...EDGE_STYLE,
      }));

      diagrams.push({
        id: flowDiagId,
        parentId: pillarDiagId,
        name: f.title,
        nodes: flowNodes,
        edges: flowEdges,
      });
    });
  });

  diagrams.push(buildSuct14AreaBlockDiagram('suct-overview'));
  diagrams.push(buildSuctCoreVsSharedDiagram('suct-overview'));

  return diagrams;
}

export function buildSuctCoreVsSharedDiagram(parentId = null) {
  const nodes = [
    // Top Band: Core Trust Services (14 Management Areas)
    {
      id: 'cs-core-lane',
      type: 'shapeNode',
      position: { x: 40, y: 20 },
      zIndex: -1,
      style: { width: 1180, height: 470 },
      data: {
        shape: 'swimlane',
        color: 'blue',
        title: 'CORE TRUST SERVICES — 14 Management Areas (Section 3)',
        subtitle: 'Business domains owning SUCT records, workflows, approvals & daily operations',
      },
    },
    // Column 1: Governance & Central People
    {
      id: 'cs-31',
      type: 'shapeNode',
      position: { x: 70, y: 100 },
      data: {
        shape: 'process',
        color: 'purple',
        title: '3.1 Trust Management',
        subtitle: 'Trustees, departments, policies & decisions',
      },
    },
    {
      id: 'cs-32',
      type: 'shapeNode',
      position: { x: 70, y: 220 },
      data: {
        shape: 'database',
        color: 'purple',
        title: '3.2 People & Member ID',
        subtitle: 'Central Member Master, multi-role links & DOB',
      },
    },
    {
      id: 'cs-314',
      type: 'shapeNode',
      position: { x: 70, y: 350 },
      data: {
        shape: 'process',
        color: 'purple',
        title: '3.14 Compliance & Audit',
        subtitle: 'Audit logs, approval trails & retention',
      },
    },

    // Column 2: Programmes, Events, Facilities & Front Desk
    {
      id: 'cs-33',
      type: 'shapeNode',
      position: { x: 355, y: 100 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.3 Programmes & Offerings',
        subtitle: 'Thulir, Gurukulam, Spiritual & approvals',
      },
    },
    {
      id: 'cs-34',
      type: 'shapeNode',
      position: { x: 355, y: 200 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.4 Activities & Events',
        subtitle: 'In-person & Zoom/YouTube Live sessions',
      },
    },
    {
      id: 'cs-35',
      type: 'shapeNode',
      position: { x: 355, y: 300 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.5 Facilities & Resources',
        subtitle: 'Buildings, halls, bookings & maintenance',
      },
    },
    {
      id: 'cs-36',
      type: 'shapeNode',
      position: { x: 355, y: 400 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.6 Front Desk & Operations',
        subtitle: 'Walk-ins, attendance, meal counts (Ph 2+: RFID)',
      },
    },

    // Column 3: Finance, Inventory, Certificates & Archive/Commerce
    {
      id: 'cs-37',
      type: 'shapeNode',
      position: { x: 640, y: 100 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.7 Financial Management',
        subtitle: 'Donations, receipts, expenses, budgets & 80G',
      },
    },
    {
      id: 'cs-38',
      type: 'shapeNode',
      position: { x: 640, y: 200 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.8 Inventory & Procurement',
        subtitle: 'Groceries, stock-in/out, POs & consumption',
      },
    },
    {
      id: 'cs-39',
      type: 'shapeNode',
      position: { x: 640, y: 300 },
      data: {
        shape: 'document',
        color: 'amber',
        title: '3.9 Certificates & Credentials',
        subtitle: 'Templates, PDF issue, numbering & QR verify',
      },
    },
    {
      id: 'cs-310',
      type: 'shapeNode',
      position: { x: 640, y: 400 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.10 Archive & 3.11 Commerce',
        subtitle: 'Books, media archive; Phase 2+ sales',
      },
    },

    // Column 4: Communications & Reporting
    {
      id: 'cs-312',
      type: 'shapeNode',
      position: { x: 925, y: 140 },
      data: {
        shape: 'process',
        color: 'green',
        title: '3.12 Communication Mgmt',
        subtitle: 'Broadcasts, reminders, birthday wishes & templates',
      },
    },
    {
      id: 'cs-313',
      type: 'shapeNode',
      position: { x: 925, y: 280 },
      data: {
        shape: 'process',
        color: 'green',
        title: '3.13 Reporting & Analytics',
        subtitle: 'Operations, finance, stock & Trustee dashboards',
      },
    },

    // Bottom Band: Shared Platform Services (8 Capabilities - Section 5)
    {
      id: 'cs-shared-lane',
      type: 'shapeNode',
      position: { x: 40, y: 550 },
      zIndex: -1,
      style: { width: 1180, height: 290 },
      data: {
        shape: 'swimlane',
        color: 'slate',
        title: 'SHARED PLATFORM SERVICES — 8 Enabling Capabilities (Section 5)',
        subtitle: 'Common technical & platform services consumed by all 14 Core Trust Management Areas',
      },
    },
    // Row 1 of Shared Services
    {
      id: 'sh-iam',
      type: 'shapeNode',
      position: { x: 70, y: 630 },
      data: {
        shape: 'database',
        color: 'slate',
        title: 'Identity & Access Control',
        subtitle: 'Accounts, auth, RBAC roles & privileged access',
      },
    },
    {
      id: 'sh-workflow',
      type: 'shapeNode',
      position: { x: 355, y: 630 },
      data: {
        shape: 'process',
        color: 'slate',
        title: 'Workflow & Approvals',
        subtitle: 'Task routing, configurable approvals & escalation',
      },
    },
    {
      id: 'sh-storage',
      type: 'shapeNode',
      position: { x: 640, y: 630 },
      data: {
        shape: 'database',
        color: 'slate',
        title: 'Document & Asset Storage',
        subtitle: 'Secure files, metadata, versioning & retention',
      },
    },
    {
      id: 'sh-notify',
      type: 'shapeNode',
      position: { x: 925, y: 630 },
      data: {
        shape: 'process',
        color: 'slate',
        title: 'Notification Service',
        subtitle: 'Common in-app & external message delivery',
      },
    },
    // Row 2 of Shared Services
    {
      id: 'sh-audit',
      type: 'shapeNode',
      position: { x: 70, y: 740 },
      data: {
        shape: 'database',
        color: 'slate',
        title: 'Audit, Backup & Monitoring',
        subtitle: 'Protected audit events, health & recovery',
      },
    },
    {
      id: 'sh-search',
      type: 'shapeNode',
      position: { x: 355, y: 740 },
      data: {
        shape: 'process',
        color: 'slate',
        title: 'Unified Search',
        subtitle: 'Permission-aware search across all 14 areas',
      },
    },
    {
      id: 'sh-jobs',
      type: 'shapeNode',
      position: { x: 640, y: 740 },
      data: {
        shape: 'process',
        color: 'slate',
        title: 'Background Processing',
        subtitle: 'Scheduled jobs, PDF generation & bulk imports',
      },
    },
    {
      id: 'sh-integrations',
      type: 'shapeNode',
      position: { x: 925, y: 740 },
      data: {
        shape: 'terminator',
        color: 'slate',
        title: 'Integration Services',
        subtitle: 'Zoom, YouTube Live, Payment Gateways, SMS/WA',
      },
    },
  ];

  const edges = [
    {
      id: 'cs-e-1',
      source: 'cs-314',
      target: 'sh-iam',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'RBAC & Audit',
      ...EDGE_STYLE,
    },
    {
      id: 'cs-e-2',
      source: 'cs-36',
      target: 'sh-workflow',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'Approvals & Search',
      ...EDGE_STYLE,
    },
    {
      id: 'cs-e-3',
      source: 'cs-310',
      target: 'sh-storage',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'PDFs, Media & Jobs',
      ...EDGE_STYLE,
    },
    {
      id: 'cs-e-4',
      source: 'cs-313',
      target: 'sh-notify',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'Alerts & External APIs',
      ...EDGE_STYLE,
    },
  ];

  return {
    id: 'diag-suct-core-vs-shared',
    parentId,
    name: 'Core Services vs Shared Services (v2.1)',
    nodes,
    edges,
  };
}

export function buildSuct14AreaBlockDiagram(parentId = null) {
  // 2x2 Functional Quadrant Map around Central Member ID & Trust Governance (no swimlane boxes)
  const blockNodes = [
    // Center Core: Governance & Central Member Master
    {
      id: 'blk-31',
      type: 'shapeNode',
      position: { x: 500, y: 150 },
      data: {
        shape: 'process',
        color: 'purple',
        title: '3.1 Trust Management',
        subtitle: 'Trustees, departments, policies & approvals',
      },
    },
    {
      id: 'blk-32',
      type: 'shapeNode',
      position: { x: 500, y: 310 },
      data: {
        shape: 'database',
        color: 'purple',
        title: '3.2 People & Relationship Mgmt',
        subtitle: 'Unique Member ID, multi-role links, DOB & import',
        ...(parentId ? { subDiagramId: 'diag-suct-db' } : {}),
      },
    },

    // Top-Left Quadrant: Intake, Front Desk, Facilities & Events
    {
      id: 'blk-36',
      type: 'shapeNode',
      position: { x: 60, y: 60 },
      data: {
        shape: 'terminator',
        color: 'green',
        title: '3.6 Front Desk & Operations',
        subtitle: 'Walk-ins, check-in, meal counts & daily logs',
      },
    },
    {
      id: 'blk-35',
      type: 'shapeNode',
      position: { x: 60, y: 190 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.5 Facility & Resource Mgmt',
        subtitle: 'Buildings, halls, bookings & maintenance',
      },
    },
    {
      id: 'blk-34',
      type: 'shapeNode',
      position: { x: 60, y: 320 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.4 Activity & Event Mgmt',
        subtitle: 'In-person & Zoom/YouTube sessions, attendance',
      },
    },

    // Top-Right Quadrant: Programmes, Credentials & Archive
    {
      id: 'blk-33',
      type: 'shapeNode',
      position: { x: 940, y: 60 },
      data: {
        shape: 'process',
        color: 'blue',
        title: '3.3 Programme & Offering Mgmt',
        subtitle: 'Thulir, Gurukulam, Spiritual & approvals',
      },
    },
    {
      id: 'blk-39',
      type: 'shapeNode',
      position: { x: 940, y: 190 },
      data: {
        shape: 'document',
        color: 'amber',
        title: '3.9 Certificate & Credential',
        subtitle: 'Templates, PDF issue, numbering & QR verify',
      },
    },
    {
      id: 'blk-310',
      type: 'shapeNode',
      position: { x: 940, y: 320 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.10 Digital Archive & 3.11 Commerce',
        subtitle: 'Books, media archive & approvals; Phase 2+ sales',
      },
    },

    // Bottom-Left Quadrant: Finance & Inventory
    {
      id: 'blk-37',
      type: 'shapeNode',
      position: { x: 60, y: 470 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.7 Financial Management',
        subtitle: 'Donations, receipts, expenses, budgets & 80G',
      },
    },
    {
      id: 'blk-38',
      type: 'shapeNode',
      position: { x: 60, y: 600 },
      data: {
        shape: 'process',
        color: 'amber',
        title: '3.8 Inventory & Procurement',
        subtitle: 'Groceries, stock-in/out, POs & consumption',
      },
    },

    // Bottom-Right & Lower Core: Comms, Analytics, Audit & Shared Platform
    {
      id: 'blk-312',
      type: 'shapeNode',
      position: { x: 940, y: 470 },
      data: {
        shape: 'process',
        color: 'slate',
        title: '3.12 Communication Mgmt',
        subtitle: 'Broadcasts, reminders, birthday wishes & alerts',
      },
    },
    {
      id: 'blk-313',
      type: 'shapeNode',
      position: { x: 940, y: 600 },
      data: {
        shape: 'process',
        color: 'slate',
        title: '3.13 Reporting & Analytics',
        subtitle: 'Finance, attendance, stock & Trustee KPIs',
      },
    },
    {
      id: 'blk-314',
      type: 'shapeNode',
      position: { x: 500, y: 490 },
      data: {
        shape: 'process',
        color: 'slate',
        title: '3.14 Compliance & Audit',
        subtitle: 'Audit logs, approval trails & record versions',
      },
    },
    {
      id: 'blk-shared',
      type: 'shapeNode',
      position: { x: 500, y: 620 },
      data: {
        shape: 'database',
        color: 'slate',
        title: 'Shared Platform Services',
        subtitle: 'IAM/RBAC, Workflow, Search, Storage & Backup',
      },
    },
  ];

  const blockEdges = [
    {
      id: 'blk-e-1',
      source: 'blk-31',
      target: 'blk-32',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'Policies & Approvals',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-2',
      source: 'blk-36',
      target: 'blk-32',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Check-In / Register',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-3',
      source: 'blk-34',
      target: 'blk-32',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Attendance',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-4',
      source: 'blk-32',
      target: 'blk-33',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Enrolments',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-5',
      source: 'blk-32',
      target: 'blk-37',
      sourceHandle: 'left',
      targetHandle: 'right',
      label: 'Donor Ledger',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-6',
      source: 'blk-32',
      target: 'blk-312',
      sourceHandle: 'right',
      targetHandle: 'left',
      label: 'Alerts & Wishes',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-7',
      source: 'blk-32',
      target: 'blk-314',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'Audit Trail',
      ...EDGE_STYLE,
    },
    {
      id: 'blk-e-8',
      source: 'blk-314',
      target: 'blk-shared',
      sourceHandle: 'bottom',
      targetHandle: 'top',
      label: 'Platform Core',
      ...EDGE_STYLE,
    },
  ];

  return {
    id: 'diag-suct-block-architecture',
    parentId,
    name: 'SUCT 14-Area Quadrant Map (v2.1)',
    nodes: blockNodes,
    edges: blockEdges,
  };
}

export function exportCanvasTreeMarkdown(diagrams, openDecisions, decisionNotes) {
  const lines = [
    '# SUCT Digital Trust Management System — Architecture & Requirements',
    '',
    `*Exported on ${new Date().toLocaleString()}*`,
    '',
  ];

  const visited = new Set();
  const writeDiagram = (diag, depth) => {
    if (!diag || visited.has(diag.id)) return;
    visited.add(diag.id);

    const headingPrefix = '#'.repeat(Math.min(6, depth + 2));
    lines.push(`${headingPrefix} ${diag.name}`, '');

    (diag.nodes || []).forEach((n) => {
      const d = n.data || {};
      const m = d.meta || {};
      const statusTag = m.status ? ` [${m.status}]` : '';
      lines.push(`- **${d.title || 'Untitled'}**${statusTag}${d.subtitle ? `: ${d.subtitle}` : ''}`);
      if (m.whoRuns) lines.push(`  - **Who Runs It:** ${m.whoRuns}`);
      if (m.whoApproves) lines.push(`  - **Who Approves:** ${m.whoApproves}`);
      if (m.enters) lines.push(`  - **What Enters:** ${m.enters}`);
      if (m.happens && m.happens !== d.subtitle) lines.push(`  - **What Happens:** ${m.happens}`);
      if (m.memberUpdate) lines.push(`  - **Member Profile Update:** ${m.memberUpdate}`);
      if (m.outputs) lines.push(`  - **What Goes Out:** ${m.outputs}`);
      if (m.openQuestion) lines.push(`  - **Open Question:** ${m.openQuestion}`);
    });

    lines.push('');

    diagrams
      .filter((child) => (child.parentId || null) === diag.id)
      .forEach((child) => writeDiagram(child, depth + 1));
  };

  diagrams
    .filter((d) => !d.parentId)
    .forEach((root) => writeDiagram(root, 0));

  diagrams.forEach((d) => {
    if (!visited.has(d.id)) writeDiagram(d, 0);
  });

  lines.push('## Open Decisions');
  openDecisions.forEach((d, idx) => {
    const st = decisionNotes[d.id] || {};
    lines.push(
      `${idx + 1}. [${st.resolved ? 'Decided' : 'Open'}] **${d.pillar}:** ${d.question}${st.note ? ` — *Note: ${st.note}*` : ''}`
    );
  });

  return lines.join('\n');
}
