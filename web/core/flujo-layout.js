// Geometría del diagrama de flujo: función pura, sin DOM.
// A diferencia de arquitectura, nunca falla por falta de espacio: devuelve avisos.

/** Ancho aproximado de un texto, para cuando no hay DOM que lo mida. */
export function estimate(text, size) {
  return String(text).length * size * 0.57;
}

const SIZES = { start: 28, process: 28, decision: 24, end: 24 };
const WRAP = { decision: 300, other: 440 };

/** Parte el texto en líneas de hasta `max` px; una palabra más ancha se corta. */
function wrap(text, max, width) {
  const lines = [];
  let current = '';
  for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
    const joined = current ? `${current} ${word}` : word;
    if (width(joined) <= max) { current = joined; continue; }
    if (current) lines.push(current);
    let rest = [...word];
    while (rest.length > 1 && width(rest.join('')) > max) {
      let cut = rest.length - 1;
      while (cut > 1 && width(rest.slice(0, cut).join('')) > max) cut -= 1;
      lines.push(rest.slice(0, cut).join(''));
      rest = rest.slice(cut);
    }
    current = rest.join('');
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/** Tamaño de cada forma para que su texto quede dentro. */
function shape(node, measure, style) {
  const size = Math.round((SIZES[node.kind] || 28) * style.font);
  const lineH = size + 6;
  const width = (line) => measure(line, size, 600);
  const decision = node.kind === 'decision';
  const lines = wrap(node.label, decision ? WRAP.decision : WRAP.other, width);
  let w;
  let h;
  if (decision) {
    // Alto suficiente para que el rombo aún tenga ancho en la primera y la última línea.
    h = Math.max(120, Math.ceil(lines.length * lineH * 1.8) + 30);
    w = Math.max(280, ...lines.map((line, i) => {
      const dy = (i - (lines.length - 1) / 2) * lineH;
      return Math.ceil(width(line) / (1 - (Math.abs(dy) + size / 2) / (h / 2))) + 8;
    }));
  } else {
    const pad = node.kind === 'process' ? 44 : 48;
    w = Math.max(280, Math.ceil(Math.max(...lines.map(width))) + pad + 8);
    h = Math.max(62, lines.length * lineH + 26);
  }
  return { id: node.id, kind: node.kind, w, h, lines, size, lineH };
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
  const { measure = estimate } = options;
  const style = { font: 1, space: 1, ...options.style };
  const nodes = data.nodes || [];
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (data.edges || []).filter((e) => ids.has(e.from) && ids.has(e.to));
  const { back, reached } = findBackEdges(nodes, edges);
  const levels = rank(nodes, edges, back, reached);
  return {
    nodes: nodes.map((n) => ({ ...shape(n, measure, style), x: 0, y: levels.get(n.id) * 150 })),
    edges: edges.map((e) => ({ id: e.id, from: e.from, to: e.to, back: back.has(e) })),
    warnings: []
  };
}
