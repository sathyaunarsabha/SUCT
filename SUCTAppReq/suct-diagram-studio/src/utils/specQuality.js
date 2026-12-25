/**
 * Detect whether a requirement participates in a circular `dependsOn` chain.
 */
export function findDependencyCycle(startId, specsById) {
  if (!startId || !specsById.has(startId)) return null;
  const visiting = new Set();
  const visited = new Set();

  const dfs = (id, path) => {
    if (visiting.has(id)) return [...path, id];
    if (visited.has(id)) return null;
    visiting.add(id);
    const node = specsById.get(id);
    const deps = Array.isArray(node?.dependsOn) ? node.dependsOn : [];
    for (const depId of deps) {
      if (!specsById.has(depId)) continue;
      const cycle = dfs(depId, [...path, depId]);
      if (cycle) return cycle;
    }
    visiting.delete(id);
    visited.add(id);
    return null;
  };

  return dfs(startId, [startId]);
}

/**
 * Lightweight requirement completeness and structural integrity check.
 */
export function analyzeSpecQuality(
  spec,
  specsById = new Map(),
  childrenByParent = new Map(),
  diagramNames = new Set(),
  mermaidNames = new Set()
) {
  if (!spec) {
    return { score: 0, errors: [], warnings: [], canApprove: false };
  }

  const errors = [];
  const warnings = [];

  const title = String(spec.title || '').trim();
  if (!title || title === 'New Functional Requirement' || title === 'Untitled Requirement') {
    errors.push('Missing a specific requirement title.');
  }

  if (!String(spec.story || '').trim()) {
    errors.push('Missing Specification / User Story.');
  }

  const cleanRules = String(spec.rules || '').replace(/^[-\s]+$/gm, '').trim();
  if (!cleanRules) {
    errors.push('Missing Business Rules.');
  }

  const acList = Array.isArray(spec.acceptanceCriteria) ? spec.acceptanceCriteria : [];
  if (acList.length === 0) {
    errors.push('At least 1 Given/When/Then Acceptance Criterion is required.');
  } else {
    const hasIncompleteAc = acList.some(
      (ac) => !String(ac?.given || '').trim() || !String(ac?.when || '').trim() || !String(ac?.then || '').trim()
    );
    if (hasIncompleteAc) {
      errors.push('All Acceptance Criteria must fill Given, When, and Then.');
    }
  }

  if (spec.parentId) {
    if (spec.parentId === spec.id) {
      errors.push('Requirement cannot be its own parent.');
    } else if (!specsById.has(spec.parentId)) {
      errors.push(`Broken Parent Reference: "${spec.parentId}" does not exist.`);
    }
  }

  const deps = Array.isArray(spec.dependsOn) ? spec.dependsOn : [];
  const brokenDeps = deps.filter((d) => !specsById.has(d));
  if (brokenDeps.length > 0) {
    errors.push(`Broken Depends On reference(s): ${brokenDeps.join(', ')}.`);
  }

  // --- Structural consistency (see REQUIREMENTS_DEEP_REVIEW.md) ---
  const parent = spec.parentId ? specsById.get(spec.parentId) : null;
  if (parent) {
    const parentLevel = Number(String(parent.level || 'L1')[1]);
    const childLevel = Number(String(spec.level || 'L1')[1]);
    if (
      Number.isFinite(parentLevel) &&
      Number.isFinite(childLevel) &&
      childLevel !== parentLevel + 1
    ) {
      errors.push(
        `Hierarchy level must be exactly one below its parent (${parent.id} is ${parent.level}, this is ${spec.level}).`
      );
    }
    if (parent.area && spec.area && parent.area !== spec.area) {
      warnings.push(
        `Area "${spec.area}" differs from parent ${parent.id} area "${parent.area}". Children inherit the parent area.`
      );
    }
    if (deps.includes(spec.parentId)) {
      warnings.push('Parent is also listed in Depends On; the parent link already implies build order.');
    }
  }

  // Narrative references to requirements that do not exist are real bugs, not style issues.
  const narrative = [
    spec.story,
    spec.rules,
    spec.assumptions,
    spec.techNotes,
    ...acList.flatMap((ac) => [ac?.given, ac?.when, ac?.then]),
  ]
    .filter(Boolean)
    .join('\n');
  const referenced = new Set(String(narrative).match(/REQ-[A-Z]+-\d+/g) || []);
  const brokenRefs = [...referenced].filter(
    (id) => id !== spec.id && id !== spec.parentId && !specsById.has(id)
  );
  if (brokenRefs.length > 0) {
    errors.push(`Narrative references unknown requirement(s): ${brokenRefs.join(', ')}.`);
  }

  if (!Array.isArray(spec.tags) || spec.tags.length === 0) {
    warnings.push('No planning tags (phase / release / stream) assigned.');
  }

  if (acList.length === 1) {
    warnings.push('Only one acceptance criterion: most rules in this requirement are unverified.');
  }

  if (!String(spec.owner || '').trim()) {
    warnings.push('No requirement owner assigned.');
  }
  if (spec.status === 'Approved' && !String(spec.approver || '').trim()) {
    warnings.push('Status is Approved but no approver is recorded.');
  }

  const cycle = findDependencyCycle(spec.id, specsById);
  if (cycle) {
    errors.push(`Circular dependency detected: ${cycle.join(' -> ')}.`);
  }

  if (!String(spec.techNotes || '').trim()) {
    warnings.push('Technical Notes for AI Agents are empty.');
  }

  if (spec.linkedDiagram && diagramNames.size > 0 && !diagramNames.has(spec.linkedDiagram)) {
    warnings.push(`Linked Canvas diagram "${spec.linkedDiagram}" was not found.`);
  }

  if (spec.linkedMermaid && mermaidNames.size > 0 && !mermaidNames.has(spec.linkedMermaid)) {
    warnings.push(`Linked Mermaid diagram "${spec.linkedMermaid}" was not found.`);
  }

  const children = childrenByParent.get(spec.id) || [];
  if ((spec.level || 'L1') === 'L1' && children.length === 0) {
    warnings.push('L1 requirement has no L2 child breakdown yet.');
  }

  const deduction = errors.length * 18 + warnings.length * 6;
  const score = Math.max(0, Math.min(100, 100 - deduction));

  return {
    score,
    errors,
    warnings,
    canApprove: errors.length === 0,
  };
}

const DIFF_FIELDS = [
  'title',
  'area',
  'level',
  'reqType',
  'tags',
  'priority',
  'status',
  'parentId',
  'dependsOn',
  'owner',
  'allocatedComponents',
  'verificationRef',
  'supportingDocs',
  'story',
  'rules',
  'assumptions',
  'acceptanceCriteria',
  'techNotes',
];

/**
 * Compute Added / Updated / Unchanged diff between existing specs and incoming imported specs.
 */
export function computeImportDiff(existingSpecs, incomingSpecs) {
  const existingMap = new Map(existingSpecs.map((s) => [s.id, s]));
  const added = [];
  const updated = [];
  const unchanged = [];

  incomingSpecs.forEach((inc) => {
    const prev = existingMap.get(inc.id);
    if (!prev) {
      added.push(inc);
      return;
    }
    const changedFields = DIFF_FIELDS.filter((field) => {
      const a = prev[field] ?? '';
      const b = inc[field] ?? '';
      return JSON.stringify(a) !== JSON.stringify(b);
    });
    if (changedFields.length > 0) {
      updated.push({ spec: inc, prev, changedFields });
    } else {
      unchanged.push(inc);
    }
  });

  return { added, updated, unchanged };
}
