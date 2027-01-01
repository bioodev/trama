// Geometría del diagrama de flujo: función pura, sin DOM.
// A diferencia de arquitectura, nunca falla por falta de espacio: devuelve avisos.

/** Ancho aproximado de un texto, para cuando no hay DOM que lo mida. */
export function estimate(text, size) {
  return String(text).length * size * 0.57;
}

/** Marca los retornos y anota qué nodos se alcanzan desde el inicio. */
function findBackEdges(nodes, edges) {
  const start = nodes.find((n) => n.kind === 'start') || nodes[0];
  const state = new Map();
  const back = new Set();
  const visit = (id) => {
    state.set(id, 'open');
    for (const edge of edges) {
      if (edge.from !== id) continue;
      if (state.get(edge.to) === 'open') back.add(edge);
      else if (!state.has(edge.to)) visit(edge.to);
    }
    state.set(id, 'done');
  };
  if (start) visit(start.id);
  const reached = new Set(state.keys());
  for (const node of nodes) if (!state.has(node.id)) visit(node.id);
  // Lo suelto va debajo: si apunta hacia lo alcanzado, la flecha sube.
  for (const edge of edges) if (!reached.has(edge.from) && reached.has(edge.to)) back.add(edge);
  return { back, reached };
}

/** Nivel de cada nodo según el camino más largo. */
function rank(nodes, edges, back, reached) {
  const levels = new Map(nodes.map((n) => [n.id, 0]));
  const forward = edges.filter((e) => !back.has(e));
  const assign = (group, floor) => {
    const pending = new Map(group.map((n) => [n.id, 0]));
    for (const edge of forward) {
      if (pending.has(edge.from) && pending.has(edge.to)) pending.set(edge.to, pending.get(edge.to) + 1);
    }
    const queue = group.filter((n) => pending.get(n.id) === 0).map((n) => n.id);
    for (const id of queue) levels.set(id, floor);
    while (queue.length) {
      const id = queue.shift();
      for (const edge of forward) {
        if (edge.from !== id || !pending.has(edge.to)) continue;
        levels.set(edge.to, Math.max(levels.get(edge.to), levels.get(id) + 1));
        pending.set(edge.to, pending.get(edge.to) - 1);
        if (pending.get(edge.to) === 0) queue.push(edge.to);
      }
    }
  };
  const main = nodes.filter((n) => reached.has(n.id));
  assign(main, 0);
  const floor = Math.max(-1, ...main.map((n) => levels.get(n.id))) + 1;
  assign(nodes.filter((n) => !reached.has(n.id)), floor);
  return levels;
}

export function layoutFlow(data, options = {}) {
  const nodes = data.nodes || [];
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (data.edges || []).filter((e) => ids.has(e.from) && ids.has(e.to));
  const { back, reached } = findBackEdges(nodes, edges);
  const levels = rank(nodes, edges, back, reached);
  return {
    nodes: nodes.map((n) => ({ id: n.id, kind: n.kind, x: 0, y: levels.get(n.id) * 150 })),
    edges: edges.map((e) => ({ id: e.id, from: e.from, to: e.to, back: back.has(e) })),
    warnings: []
  };
}
