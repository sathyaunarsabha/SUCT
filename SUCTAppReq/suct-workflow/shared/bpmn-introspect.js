/**
 * Lightweight, zero-dependency BPMN 2.0 XML introspector shared by server and UI.
 * Extracts process metadata, roles/lanes, user tasks, gateway decision choices,
 * timer variables, service task implementations, and end events.
 */

function decodeXmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseAttrs(attrString = '') {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(attrString)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2]);
  }
  return attrs;
}

function stripNs(tag) {
  return tag.includes(':') ? tag.split(':').pop() : tag;
}

export function introspectBpmn(xml = '') {
  const result = {
    processId: null,
    processName: null,
    lanes: [],
    nodeToLane: {},
    userTasks: {},
    gateways: {},
    flows: {},
    endEvents: {},
    services: [],
    timerVariables: [],
    dataVariables: [],
  };

  if (!xml || typeof xml !== 'string') return result;

  // 1. Process metadata
  const procMatch = xml.match(/<(?:[a-zA-Z0-9_-]+:)?process\b([^>]*)>/);
  if (procMatch) {
    const attrs = parseAttrs(procMatch[1]);
    result.processId = attrs.id || null;
    result.processName = attrs.name || attrs.id || null;
  }

  // 2. Lanes -> nodeToLane
  const laneRe = /<(?:[a-zA-Z0-9_-]+:)?lane\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?lane>/g;
  let lm;
  while ((lm = laneRe.exec(xml)) !== null) {
    const attrs = parseAttrs(lm[1]);
    const laneName = attrs.name || attrs.id || 'Unassigned';
    const nodeIds = [];
    const refRe = /<(?:[a-zA-Z0-9_-]+:)?flowNodeRef>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?flowNodeRef>/g;
    let rm;
    while ((rm = refRe.exec(lm[2])) !== null) {
      const nodeId = rm[1].trim();
      nodeIds.push(nodeId);
      result.nodeToLane[nodeId] = laneName;
    }
    result.lanes.push({ id: attrs.id || laneName, name: laneName, nodeIds });
  }

  // 3. Sequence flows + conditionExpression
  const flowBlockRe =
    /<(?:[a-zA-Z0-9_-]+:)?sequenceFlow\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?sequenceFlow>)/g;
  let fm;
  while ((fm = flowBlockRe.exec(xml)) !== null) {
    const attrs = parseAttrs(fm[1]);
    const body = fm[2] || '';
    const condMatch = body.match(
      /<(?:[a-zA-Z0-9_-]+:)?conditionExpression\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?conditionExpression>/
    );
    const condition = condMatch ? condMatch[1].trim() : null;
    if (attrs.id) {
      result.flows[attrs.id] = {
        id: attrs.id,
        name: attrs.name || null,
        sourceRef: attrs.sourceRef || null,
        targetRef: attrs.targetRef || null,
        condition,
      };
    }
  }

  // 4. End events
  const endRe = /<(?:[a-zA-Z0-9_-]+:)?endEvent\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?endEvent>)/g;
  let em;
  while ((em = endRe.exec(xml)) !== null) {
    const attrs = parseAttrs(em[1]);
    if (attrs.id) {
      result.endEvents[attrs.id] = {
        id: attrs.id,
        name: attrs.name || attrs.id,
        lane: result.nodeToLane[attrs.id] || null,
      };
    }
  }

  // 5. Gateways (exclusive / inclusive / parallel)
  const gwRe =
    /<(?:[a-zA-Z0-9_-]+:)?(exclusiveGateway|inclusiveGateway|parallelGateway)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?\1>)/g;
  let gm;
  while ((gm = gwRe.exec(xml)) !== null) {
    const attrs = parseAttrs(gm[2]);
    const body = gm[3] || '';
    const outgoing = [];
    const outRe = /<(?:[a-zA-Z0-9_-]+:)?outgoing>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?outgoing>/g;
    let om;
    while ((om = outRe.exec(body)) !== null) {
      outgoing.push(om[1].trim());
    }
    if (attrs.id) {
      result.gateways[attrs.id] = {
        id: attrs.id,
        type: stripNs(gm[1]),
        name: attrs.name || attrs.id,
        defaultFlow: attrs.default || null,
        outgoing,
      };
    }
  }

  // Extract choices from a gateway's outgoing conditionExpressions
  function extractGatewayChoices(gwId) {
    const gw = result.gateways[gwId];
    if (!gw) return [];
    const byField = new Map();
    for (const flowId of gw.outgoing) {
      if (flowId === gw.defaultFlow) continue;
      const flow = result.flows[flowId];
      if (!flow?.condition) continue;
      // Match decisionIs(environment.variables.data.FIELD, 'VALUE') or similar
      const m = flow.condition.match(
        /decisionIs\(\s*[^,]+?\.([a-zA-Z0-9_]+)\s*,\s*['"]([^'"]+)['"]\s*\)/
      );
      if (m) {
        const [, field, value] = m;
        if (!byField.has(field)) byField.set(field, []);
        if (!byField.get(field).includes(value)) byField.get(field).push(value);
      }
    }
    return Array.from(byField.entries()).map(([field, values]) => ({ field, values }));
  }

  // Pre-scan any resumeStage gateway choices if present
  const resumeChoices = result.gateways.Gateway_ResumeStage
    ? extractGatewayChoices('Gateway_ResumeStage')
    : [];
  const resumeValues = resumeChoices.find((c) => c.field === 'resumeStage')?.values || [];

  // 6. UserTasks + ioSpecification dataOutputs + linked gateway choices
  const utRe =
    /<(?:[a-zA-Z0-9_-]+:)?userTask\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?userTask>)/g;
  let um;
  while ((um = utRe.exec(xml)) !== null) {
    const attrs = parseAttrs(um[1]);
    const body = um[2] || '';
    if (!attrs.id) continue;

    const outputs = [];
    const outSpecRe = /<(?:[a-zA-Z0-9_-]+:)?dataOutput\b([^>]*?)\/?>/g;
    let dsm;
    while ((dsm = outSpecRe.exec(body)) !== null) {
      const dAttrs = parseAttrs(dsm[1]);
      if (dAttrs.id) {
        outputs.push({ id: dAttrs.id, name: dAttrs.name || dAttrs.id });
      }
    }

    const outgoing = [];
    const outRe = /<(?:[a-zA-Z0-9_-]+:)?outgoing>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?outgoing>/g;
    let om;
    while ((om = outRe.exec(body)) !== null) {
      outgoing.push(om[1].trim());
    }

    // Follow outgoing flow(s) to immediate ExclusiveGateway
    const choices = [];
    for (const flowId of outgoing) {
      const flow = result.flows[flowId];
      if (flow?.targetRef && result.gateways[flow.targetRef]) {
        choices.push(...extractGatewayChoices(flow.targetRef));
      }
    }

    // If task has a resumeStage output and we know resumeValues, attach them as choices
    if (
      resumeValues.length > 0 &&
      outputs.some((o) => o.name === 'resumeStage') &&
      !choices.some((c) => c.field === 'resumeStage')
    ) {
      choices.push({ field: 'resumeStage', values: resumeValues });
    }

    result.userTasks[attrs.id] = {
      id: attrs.id,
      name: attrs.name || attrs.id,
      lane: result.nodeToLane[attrs.id] || null,
      outputs,
      choices,
    };
  }

  // 7. ServiceTasks
  const svcSet = new Set();
  const stRe = /<(?:[a-zA-Z0-9_-]+:)?serviceTask\b([^>]*?)(?:\/>|>[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?serviceTask>)/g;
  let sm;
  while ((sm = stRe.exec(xml)) !== null) {
    const attrs = parseAttrs(sm[1]);
    const impl = attrs.implementation || '';
    const m = impl.match(/\$\{environment\.services\.([a-zA-Z0-9_]+)\}/);
    if (m) svcSet.add(m[1]);
  }
  result.services = Array.from(svcSet);

  // 8. Timer variables in <bpmn:timeDuration>
  const timerVarSet = new Set();
  const tdRe = /<(?:[a-zA-Z0-9_-]+:)?timeDuration\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?timeDuration>/g;
  let tm;
  while ((tm = tdRe.exec(xml)) !== null) {
    const m = tm[1].match(/\$\{environment\.variables\.([a-zA-Z0-9_]+)\}/);
    if (m) timerVarSet.add(m[1]);
  }
  result.timerVariables = Array.from(timerVarSet);

  // 9. Any other ${environment.variables.<name>} references
  const dataVarSet = new Set();
  const varRe = /\$\{environment\.variables\.([a-zA-Z0-9_]+)\}/g;
  let vm;
  while ((vm = varRe.exec(xml)) !== null) {
    if (!timerVarSet.has(vm[1])) dataVarSet.add(vm[1]);
  }
  result.dataVariables = Array.from(dataVarSet);

  return result;
}
