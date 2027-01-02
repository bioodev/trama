// Geometría del diagrama de arquitectura: función pura, sin DOM.

export const MAX_PER_COLUMN = 5;
const LIMITS = { badges: 4, legend: 4, figures: 3, limits: 4 };
const MARGIN = 48;
const HEADER_BOTTOM = 172;
const FOOTER_HEIGHT = 196;
const ZONE_PAD = 28;
const ZONE_TITLE = 68;
const ZONE_GAP = 110;
const COLUMN_GAP = 100;
const CARD = { maxW: 360, minW: 200, h: 132 };

/** Ancho aproximado de un texto: no hay DOM para medirlo. */
export function estimate(text, size, mono = false) {
  return text.length * size * (mono ? 0.61 : 0.57);
}

/** Ancho de una etiqueta corta en la fuente de texto, que es más estrecha que `estimate`. */
export function labelWidth(text, size) {
  return [...text].reduce((sum, char) => sum + (/[A-ZÁÉÍÓÚÑmw]/.test(char) ? 0.68 : 0.5), 0) * size;
}

/** Parte en hasta `maxLines`; reduce la letra y, como último recurso, recorta con «…». */
function fit(text, width, size, minSize, mono = false, maxLines = 2) {
  if (!text) return { lines: [], size };
  for (let current = size; ; current -= 1) {
    const perLine = Math.max(1, Math.floor(width / (current * (mono ? 0.61 : 0.57))));
    const lines = [''];
    const words = String(text).split(/\s+/).flatMap((w) => w.match(new RegExp(`.{1,${perLine}}`, 'g')) || []);
    for (const word of words) {
      const last = lines[lines.length - 1];
      const joined = last ? `${last} ${word}` : word;
      if (joined.length <= perLine) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    if (lines.length <= maxLines) return { lines, size: current };
    if (current <= minSize) {
      const kept = lines.slice(0, maxLines);
      kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, perLine - 1)}…`;
      return { lines: kept, size: current };
    }
  }
}

/**
 * Dos partes para el título en dos tonos, cortando solo en un espacio, guion o mayúscula interna
 * (la separación más cercana al centro). Sin separación, una sola parte.
 */
export function splitTitle(title) {
  const cuts = [...title.matchAll(/[\s_-]+|(?<=\p{Ll})(?=\p{Lu})/gu)]
    .map((match) => match.index + match[0].length)
    .filter((cut) => cut >= 2 && title.length - cut >= 2);
  if (!cuts.length) return [title];
  const cut = cuts.reduce((a, b) => (Math.abs(b - title.length / 2) < Math.abs(a - title.length / 2) ? b : a));
  return [title.slice(0, cut), title.slice(cut)];
}

/** El tamaño grande si el texto cabe en una línea; si no, el de siempre. */
export function sizeToFit(text, room, big, small, mono = false) {
  return estimate(String(text), big, mono) <= room ? big : small;
}

function crosses([x1, y1], [x2, y2], box) {
  return Math.min(x1, x2) < box.x + box.w && Math.max(x1, x2) > box.x
    && Math.min(y1, y2) < box.y + box.h && Math.max(y1, y2) > box.y;
}

/** Reparte `count` puntos alrededor del centro de un borde. */
function spread(index, count, height) {
  return (index - (count - 1) / 2) * Math.min(30, height / (count + 1));
}

/** Los textos de una sola línea fuera de las cajas no se recortan: se avisa. */
function assertFits(text, room, size, mono, what) {
  if (text && estimate(String(text), size, mono) > room) {
    throw new Error(`${what} demasiado largo: «${String(text).slice(0, 40)}».`);
  }
}

function checkLabels(data, zones, right) {
  for (const zone of data.zones) {
    const box = zones.find((z) => z.id === zone.id);
    assertFits(zone.label, box.w - 80, 17, true, `Título de la zona ${zone.id}`);
  }
  for (const item of data.legend || []) assertFits(item.label, 440, 16, false, 'Texto de leyenda');
  for (const item of data.figures || []) {
    assertFits(item.label, 150, 15, false, 'Texto de cifra');
    assertFits(item.value, 150, 24, true, 'Valor de cifra');
  }
  for (const item of data.limits || []) assertFits(item.label, right - 1240, 16, false, 'Límite');
  for (const edge of data.edges) assertFits(edge.step, 24, 16, true, 'Paso de flecha');
}

function placeZones(data, width, bottom) {
  const columns = data.zones.map((zone) => Math.max(1,
    ...data.nodes.filter((n) => n.zone === zone.id).map((n) => n.column || 1)));
  const total = columns.reduce((a, b) => a + b, 0);
  const fixed = data.zones.length * 2 * ZONE_PAD + (data.zones.length - 1) * ZONE_GAP
    + (total - data.zones.length) * COLUMN_GAP;
  const free = width - 2 * MARGIN - fixed;
  const cardW = Math.min(CARD.maxW, Math.floor(free / total));
  if (cardW < CARD.minW) throw new Error(`Demasiadas columnas (${total}) para el ancho del diagrama.`);
  // Si las cajas llegan a su ancho máximo, el sobrante separa las zonas.
  const extra = data.zones.length > 1 ? Math.floor((free - cardW * total) / (data.zones.length - 1)) : 0;
  let x = MARGIN + (data.zones.length > 1 ? 0 : Math.floor((free - cardW * total) / 2));
  const zones = data.zones.map((zone, i) => {
    const w = columns[i] * cardW + (columns[i] - 1) * COLUMN_GAP + 2 * ZONE_PAD;
    const placed = { id: zone.id, x, y: HEADER_BOTTOM, w, h: bottom - HEADER_BOTTOM };
    x += w + ZONE_GAP + extra;
    return placed;
  });
  return { zones, cardW };
}

function placeNodes(data, zones, cardW) {
  const nodes = [];
  for (const zone of zones) {
    const inZone = data.nodes.filter((n) => n.zone === zone.id);
    for (const column of new Set(inZone.map((n) => n.column || 1))) {
      const stack = inZone.filter((n) => (n.column || 1) === column);
      if (stack.length > MAX_PER_COLUMN) {
        throw new Error(`Zona ${zone.id}, columna ${column}: ${stack.length} cajas, máximo ${MAX_PER_COLUMN}.`);
      }
      const top = zone.y + ZONE_TITLE;
      const slot = (zone.y + zone.h - 12 - top) / stack.length;
      const h = Math.min(CARD.h, Math.floor(slot - 12));
      stack.forEach((node, i) => {
        const textW = cardW - (node.icon ? 90 : 40);
        nodes.push({
          id: node.id,
          x: zone.x + ZONE_PAD + (column - 1) * (cardW + COLUMN_GAP),
          y: Math.round(top + slot * i + (slot - h) / 2),
          w: cardW,
          h,
          title: fit(node.label, textW, 24, 17),
          detail: fit(node.detail, textW, sizeToFit(node.detail || '', textW, 18, 16, true), 12, true)
        });
      });
    }
  }
  return nodes;
}

function placeEdges(data, nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const centerY = (n) => n.y + n.h / 2;
  const ports = (edge, side, other) => data.edges
    .filter((e) => e[side] === edge[side])
    .sort((a, b) => centerY(byId.get(a[other])) - centerY(byId.get(b[other])));
  return data.edges.map((edge) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    const out = ports(edge, 'from', 'to');
    const into = ports(edge, 'to', 'from');
    const y1 = Math.round(centerY(from) + spread(out.indexOf(edge), out.length, from.h));
    const y2 = Math.round(centerY(to) + spread(into.indexOf(edge), into.length, to.h));
    const x1 = from.x + from.w;
    const x2 = to.x - 6;
    const mid = Math.round((x1 + x2) / 2);
    const points = y1 === y2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [mid, y1], [mid, y2], [x2, y2]];
    for (const box of nodes) {
      if (box === from || box === to) continue;
      if (points.slice(1).some((p, i) => crosses(points[i], p, box))) {
        throw new Error(`Flecha ${edge.from} -> ${edge.to}: atraviesa la caja «${box.id}».`);
      }
    }
    const firstEnd = points[1][0];
    return { id: edge.id, points, stepAt: edge.step ? [Math.round((x1 + firstEnd) / 2), y1] : null };
  });
}

function placeHeader(data, width, measure) {
  const titleX = data.icon ? MARGIN + 124 : MARGIN;
  let right = width - MARGIN;
  const badges = [...(data.badges || [])].reverse().map((badge) => {
    const w = Math.ceil(measure(badge.label, 15)) + (badge.icon ? 60 : 36);
    right -= w;
    const placed = { ...badge, x: right, y: 78, w, h: 40 };
    right -= 14;
    return placed;
  }).reverse();
  const room = right - titleX - 10;
  if (room < 400) throw new Error('Texto de insignias demasiado largo.');
  return {
    iconBox: data.icon ? { x: MARGIN, y: 40, s: 104 } : null,
    titleX,
    title: fit(data.title, room, 54, 30, true, 1),
    subtitle: fit(data.subtitle, room, 24, 16, false, 1),
    badges
  };
}

/**
 * Calcula todas las posiciones del diagrama.
 * Lanza un error si algo no cabe o si una flecha atravesaría una caja.
 */
export function layout(data, { width = 1920, height = 1080, measure = labelWidth } = {}) {
  for (const [key, max] of Object.entries(LIMITS)) {
    if ((data[key]?.length || 0) > max) throw new Error(`«${key}»: máximo ${max} elementos.`);
  }
  const hasFooter = ['legend', 'figures', 'limits'].some((k) => data[k]?.length) || data.author || data.date;
  const bottom = height - (hasFooter ? FOOTER_HEIGHT : MARGIN);
  const { zones, cardW } = placeZones(data, width, bottom);
  checkLabels(data, zones, width - MARGIN);
  const nodes = placeNodes(data, zones, cardW);
  return {
    width,
    height,
    header: placeHeader(data, width, measure),
    zones,
    nodes,
    edges: placeEdges(data, nodes),
    footer: hasFooter ? { top: bottom + 24, legendX: MARGIN, figuresX: 560, limitsX: 1210, right: width - MARGIN } : null
  };
}
