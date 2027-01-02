// Geometría del diagrama de flujo: función pura, sin DOM.
// A diferencia de arquitectura, nunca falla por falta de espacio: devuelve avisos.
import { splitWords } from './words.js';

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
  for (const word of splitWords(text)) {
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

const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;

/** Reparte nodos por nivel; las flechas largas reservan un carril en cada nivel que saltan. */
function buildLayers(shapes, edges, back, levels) {
  const layers = [];
  const add = (level, item) => {
    (layers[level] ||= []).push(item);
    return item;
  };
  const items = new Map(shapes.map((s) => [s.id, add(levels.get(s.id), { ...s, up: [], down: [] })]));
  const lanes = new Map();
  for (const edge of edges) {
    if (back.has(edge)) continue;
    const lane = [];
    let prev = items.get(edge.from);
    for (let level = levels.get(edge.from) + 1; level <= levels.get(edge.to); level += 1) {
      const last = level === levels.get(edge.to);
      const next = last ? items.get(edge.to) : add(level, { dummy: true, w: 24, h: 0, up: [], down: [] });
      if (!last) lane.push(next);
      prev.down.push(next);
      next.up.push(prev);
      prev = next;
    }
    lanes.set(edge, lane);
  }
  return { layers: Array.from(layers, (layer) => layer || []), items, lanes };
}

/** Reduce cruces ordenando cada nivel por el baricentro de sus vecinos. */
function orderLayers(layers) {
  const place = (layer) => layer.forEach((item, i) => { item.pos = i - (layer.length - 1) / 2; });
  layers.forEach(place);
  for (let pass = 0; pass < 4; pass += 1) {
    const side = pass % 2 ? 'down' : 'up';
    for (const layer of pass % 2 ? [...layers].reverse() : layers) {
      const key = new Map(layer.map((item) => [item, item[side].length ? mean(item[side].map((n) => n.pos)) : item.pos]));
      layer.sort((a, b) => key.get(a) - key.get(b));
      place(layer);
    }
  }
}

/** Centra cada nivel y acerca cada nodo a sus vecinos sin solapar. */
function placeX(layers, space) {
  const gap = (a, b) => (a.dummy || b.dummy ? 36 : 72) * space;
  for (const layer of layers) {
    let x = 0;
    layer.forEach((item, i) => {
      if (i) x += gap(layer[i - 1], item);
      item.x = x;
      x += item.w;
    });
    for (const item of layer) item.x -= x / 2;
  }
  const center = (item) => item.x + item.w / 2;
  for (const side of ['up', 'down', 'up']) {
    for (const layer of side === 'down' ? [...layers].reverse() : layers) {
      const wanted = layer.map((item) => (item[side].length ? mean(item[side].map(center)) : center(item)));
      layer.forEach((item, i) => {
        const min = i ? layer[i - 1].x + layer[i - 1].w + gap(layer[i - 1], item) : -Infinity;
        item.x = Math.max(min, wanted[i] - item.w / 2);
      });
      const drift = mean(layer.map((item, i) => wanted[i] - center(item)));
      for (const item of layer) item.x += drift;
    }
  }
}

/** Endereza las flechas largas y los quiebres de pocos píxeles. */
function straighten(layers, items, lanes, levels) {
  const center = (item) => item.x + item.w / 2;
  const free = (item, layer, x) => layer.every((other) => other === item
    || other.x + other.w + 12 <= x - item.w / 2 || other.x >= x + item.w / 2 + 12);
  for (const [edge, lane] of lanes) {
    if (!lane.length) continue;
    const layerOf = (i) => layers[levels.get(edge.from) + 1 + i];
    // Primero la columna del destino; si no, la libre más cercana, junto a cualquier obstáculo.
    const near = mean(lane.map(center));
    const sides = lane.flatMap((_, i) => layerOf(i).filter((o) => !lane.includes(o))
      .flatMap((o) => [o.x - 24, o.x + o.w + 24]));
    const goals = [center(items.get(edge.to)), ...[...lane.map(center), ...sides]
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))];
    const x = goals.find((goal) => lane.every((item, i) => free(item, layerOf(i), goal)));
    if (x !== undefined) for (const item of lane) item.x = x - item.w / 2;
  }
  layers.forEach((layer) => {
    for (const item of layer) {
      if (item.up.length !== 1) continue;
      const x = center(item.up[0]);
      if (Math.abs(x - center(item)) < 16 && free(item, layer, x)) item.x = x - item.w / 2;
    }
  });
}

/** Cada nivel es una banda del alto de su nodo mayor; `gaps[i + 1]` es el hueco bajo el nivel i. */
function placeY(layers, gaps) {
  const bands = [];
  let y = gaps[0];
  layers.forEach((layer, i) => {
    const h = Math.max(0, ...layer.map((item) => item.h));
    for (const item of layer) item.y = item.dummy ? y : y + (h - item.h) / 2;
    bands.push({ top: y, bottom: y + h });
    y += h + gaps[i + 1];
  });
  return bands;
}

/** Salidas laterales de las decisiones, solo si el camino hasta la columna destino está libre. */
function sideExits(edges, back, items, lanes, layers, levels) {
  const exits = new Map();
  const center = (item) => item.x + item.w / 2;
  for (const [id, from] of items) {
    if (from.kind !== 'decision') continue;
    const out = edges.filter((e) => e.from === id && !back.has(e));
    const target = (e) => center(lanes.get(e)[0] || items.get(e.to));
    // La salida más recta baja por el vértice inferior; las demás buscan un costado.
    out.sort((a, b) => Math.abs(target(a) - center(from)) - Math.abs(target(b) - center(from)));
    const taken = new Set();
    for (const edge of out.slice(1)) {
      const x = target(edge);
      const side = x < from.x ? 'left' : x > from.x + from.w ? 'right' : null;
      if (!side || taken.has(side)) continue;
      const vertex = side === 'left' ? from.x : from.x + from.w;
      const clear = layers[levels.get(id)].every((other) => other === from
        || other.x > Math.max(vertex, x) || other.x + other.w < Math.min(vertex, x));
      if (!clear) continue;
      taken.add(side);
      exits.set(edge, vertex);
    }
  }
  return exits;
}

/**
 * Plan de cada flecha: x de salida, columnas por las que pasa y huecos donde cambia de columna.
 * El hueco -1 está sobre el primer nivel; el hueco i, bajo el nivel i.
 */
function plan(edges, back, items, lanes, layers, levels) {
  const exits = sideExits(edges, back, items, lanes, layers, levels);
  const right = Math.max(0, ...[...items.values()].map((n) => n.x + n.w));
  let returns = 0;
  return edges.map((edge) => {
    const from = items.get(edge.from);
    const to = items.get(edge.to);
    const center = from.x + from.w / 2;
    if (back.has(edge)) {
      const channel = right + 40 + 28 * returns;
      returns += 1;
      const startX = from.kind === 'decision' ? center : center + from.w / 4;
      return {
        edge,
        startX,
        moves: [
          { gap: levels.get(edge.from), x: channel },
          { gap: levels.get(edge.to) - 1, x: to.x + to.w * 0.75 }
        ]
      };
    }
    const columns = [...lanes.get(edge), to].map((item) => item.x + item.w / 2);
    const side = exits.get(edge);
    let x = side === undefined ? center : columns[0];
    const moves = [];
    columns.forEach((column, i) => {
      if (Math.abs(column - x) < 0.5) return;
      moves.push({ gap: levels.get(edge.from) + i, x: column });
      x = column;
    });
    return { edge, startX: center, side, sideX: columns[0], moves };
  });
}

/** Da una pista a cada tramo horizontal y devuelve el alto de cada hueco. */
function assignTracks(plans, count, space) {
  const used = Array(count + 1).fill(0);
  for (const item of plans) {
    for (const move of item.moves) {
      move.track = used[move.gap + 1];
      used[move.gap + 1] += 1;
    }
  }
  const gaps = used.map((tracks, i) => (i === 0 && !tracks ? 0 : (56 + 18 * tracks) * space));
  return { gaps, used };
}

/** Convierte cada plan en puntos, ya con las alturas definitivas. */
function route(plans, items, bands, gaps, used) {
  const trackY = ({ gap, track }) => {
    const top = gap < 0 ? 0 : bands[gap].bottom;
    return top + (gaps[gap + 1] * (track + 1)) / (used[gap + 1] + 1);
  };
  return plans.map(({ edge, startX, side, sideX, moves }) => {
    const from = items.get(edge.from);
    const to = items.get(edge.to);
    const middle = from.y + from.h / 2;
    let points;
    let x = startX;
    if (side !== undefined) {
      points = [[side, middle], [sideX, middle]];
      x = sideX;
    } else {
      points = [[startX, from.y + from.h]];
    }
    for (const move of moves) {
      const y = trackY(move);
      points.push([x, y], [move.x, y]);
      x = move.x;
    }
    // En un rombo, llegar fuera del centro es llegar a su lado inclinado.
    const slope = to.kind === 'decision' ? (to.h * Math.abs(x - (to.x + to.w / 2))) / to.w : 0;
    points.push([x, to.y + slope]);
    return points;
  });
}

const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Dos tramos en la misma recta que se pisan. */
function shares([a, b], [c, d]) {
  return [0, 1].some((axis) => {
    const other = 1 - axis;
    return a[axis] === b[axis] && c[axis] === d[axis] && Math.abs(a[axis] - c[axis]) < 0.5
      && Math.min(a[other], b[other]) < Math.max(c[other], d[other])
      && Math.min(c[other], d[other]) < Math.max(a[other], b[other]);
  });
}

const segments = (points) => points.slice(1).map((point, i) => [points[i], point]);

/** Pone cada etiqueta sobre un tramo propio, lo más cerca posible del origen. */
function placeLabels(edges, paths, nodes, measure, style) {
  const size = Math.round(20 * style.font);
  const placed = [];
  let blocked = 0;
  const labels = edges.map((edge, i) => {
    if (!edge.label) return null;
    const w = measure(edge.label, size, 600) + 10;
    const h = size + 6;
    const own = segments(paths[i]);
    const others = paths.flatMap((path, j) => (j === i ? [] : segments(path)));
    const shared = (seg) => others.some((other) => shares(seg, other));
    // Primero los tramos que ninguna otra flecha usa: ahí la etiqueta no se confunde.
    const ordered = [...own.filter((seg) => !shared(seg)), ...own.filter(shared)];
    let box = null;
    let last = null;
    for (const [[x1, y1], [x2, y2]] of ordered) {
      for (const t of [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t;
        // En un tramo horizontal corto la etiqueta taparía la esquina.
        const spots = x1 === x2 ? [x + 6, x - w - 6] : Math.abs(x2 - x1) >= w + 12 ? [x - w / 2] : [];
        for (const left of spots) {
          last = { text: edge.label, x: left, y: y - h / 2, w, h, size };
          if (![...nodes, ...placed].some((other) => hits(last, other))) { box = last; break; }
        }
        if (box) break;
      }
      if (box) break;
    }
    if (!box) {
      blocked += 1;
      const [x, y] = paths[i][0];
      last ||= { text: edge.label, x: x + 6, y, w, h, size };
    }
    placed.push(box || last);
    return box || last;
  });
  return { labels, blocked };
}

/** Lleva el dibujo al origen y lo reduce (nunca lo agranda) para que quepa en el área. */
function fitArea(nodes, edges, { width = 1728, height = 710 }) {
  const labels = edges.map((e) => e.label).filter(Boolean);
  const boxes = [...nodes, ...labels];
  const points = edges.flatMap((e) => e.points);
  const minX = Math.min(...boxes.map((b) => b.x), ...points.map((p) => p[0]));
  const minY = Math.min(...boxes.map((b) => b.y), ...points.map((p) => p[1]));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w), ...points.map((p) => p[0]));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h), ...points.map((p) => p[1]));
  for (const box of boxes) { box.x -= minX; box.y -= minY; }
  for (const point of points) { point[0] -= minX; point[1] -= minY; }
  const natural = { width: maxX - minX, height: maxY - minY };
  const scale = Math.min(1, width / natural.width, height / natural.height);
  return { natural, scale, offsetX: (width - natural.width * scale) / 2, offsetY: 0 };
}

export function layoutFlow(data, options = {}) {
  const { measure = estimate } = options;
  const style = { font: 1, space: 1, ...options.style };
  const nodes = data.nodes || [];
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (data.edges || []).filter((e) => ids.has(e.from) && ids.has(e.to));
  const { back, reached } = findBackEdges(nodes, edges);
  const levels = rank(nodes, edges, back, reached);
  const shapes = nodes.map((n) => shape(n, measure, style));
  const { layers, items, lanes } = buildLayers(shapes, edges, back, levels);
  orderLayers(layers);
  placeX(layers, style.space);
  straighten(layers, items, lanes, levels);
  const plans = plan(edges, back, items, lanes, layers, levels);
  const { gaps, used } = assignTracks(plans, layers.length, style.space);
  const paths = route(plans, items, placeY(layers, gaps), gaps, used);
  const boxes = nodes.map((n) => { const { up, down, pos, ...box } = items.get(n.id); return box; });
  const { labels, blocked } = placeLabels(edges, paths, boxes, measure, style);
  const warnings = [];
  if (blocked) warnings.push('Hay etiquetas que se superponen; acorta sus textos.');
  const drawn = edges.map((e, i) => ({ id: e.id, from: e.from, to: e.to, back: back.has(e), points: paths[i], label: labels[i] }));
  if (!boxes.length) return { natural: { width: 0, height: 0 }, scale: 1, offsetX: 0, offsetY: 0, nodes: [], edges: [], warnings };
  const fit = fitArea(boxes, drawn, options);
  if (Math.min(...boxes.map((b) => b.size)) * fit.scale < 16) {
    warnings.push('Flujo muy largo: la letra queda pequeña; considera dividirlo.');
  }
  return { ...fit, nodes: boxes, edges: drawn, warnings };
}
