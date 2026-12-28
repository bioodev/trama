// Vistas 2D extra de Trama: sinóptico, flujo, Venn y espina de pescado.
// Cada función recibe (data, ctx) donde ctx trae los helpers y colores de app.js.

function wrapLines(ctx, text, size, maxWidth, weight = 400) {
  return ctx.splitText(String(text || ''), size, maxWidth, weight);
}

// Baja el tamaño justo para que la palabra más larga quepa sin partirla.
function fitWordSize(ctx, text, size, maxWidth, weight = 400, minSize = 12) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return size;
  let current = size;
  while (current > minSize && Math.max(...words.map((word) => ctx.measure(word, current, weight))) > maxWidth) {
    current -= 1;
  }
  return current;
}

// Reparte en tantas líneas haga falta para layouts 1:1 con columnas angostas.
function wrapMore(ctx, text, size, maxWidth, weight = 400) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let current = '';
  for (const word of words) {
    let pending = word;
    while (pending) {
      const test = current ? `${current} ${pending}` : pending;
      if (ctx.measure(test, size, weight) <= maxWidth) {
        current = test;
        pending = '';
      } else if (!current) {
        const breakIdx = Math.max(pending.lastIndexOf("-"), pending.lastIndexOf("/"));
        if (breakIdx > 0) {
          const prefix = pending.slice(0, breakIdx + 1);
          if (ctx.measure(prefix, size, weight) <= maxWidth) {
            lines.push(prefix);
            pending = pending.slice(breakIdx + 1);
            continue;
          }
        }
        let cut = pending.length;
        while (cut > 1 && ctx.measure(pending.slice(0, cut), size, weight) > maxWidth) cut -= 1;
        lines.push(pending.slice(0, cut));
        pending = pending.slice(cut);
      } else {
        lines.push(current);
        current = '';
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function renderSynoptic(data, ctx) {
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const square = Boolean(ctx.square);
  const svg = createBaseSvg('sinoptico', data.title, data.subtitle, 'Cuadro sinóptico en columnas con categorías y subelementos.', data, margin);
  const root = data.nodes.find((node) => node.level === 0);
  const levelOne = data.nodes.filter((node) => node.level === 1);
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const childrenOf = (id) => data.edges
    .filter((edge) => edge.from === id)
    .map((edge) => byId.get(edge.to))
    .filter((node) => node?.level === 2);

  const gap = sp(square ? 14 : 20);
  const available = WIDTH - 2 * margin;
  const colWidth = Math.min(sp(square ? 320 : 420), (available - gap * (levelOne.length - 1)) / levelOne.length);
  const totalWidth = colWidth * levelOne.length + gap * (levelOne.length - 1);
  const startX = (WIDTH - totalWidth) / 2;
  const top = sp(square ? 288 : 336);
  const headerHeight = sp(square ? 76 : 88);
  const rootSize = fs(square ? 30 : 38);
  const rootTop = square ? sp(232) : sp(286);
  const headerLineH = fs(square ? 28 : 34);
  const childLineH = fs(square ? 30 : 34);

  if (root) {
    const group = svgElement('g', ctx.detailAttrs('sinoptico-root', root.label, root.details, data));
    addLines(group, (square ? wrapMore : wrapLines)(ctx, root.label, rootSize, sp(square ? 760 : 900), 700), {
      x: WIDTH / 2,
      y: rootTop,
      'font-size': rootSize,
      'font-weight': 700,
      'text-anchor': 'middle',
      fill: COLORS.ink
    }, fs(square ? 34 : 42));
    svg.append(group);
  }

  const columns = levelOne.map((node, index) => {
    const xs = startX + index * (colWidth + gap);
    const children = childrenOf(node.id);
    const childSize = fs(square ? 24 : 28);
    const wrappedChildren = children.map((child) => ({
      child,
      lines: (square ? wrapMore : wrapLines)(ctx, child.label, childSize, colWidth - sp(square ? 28 : 44), 400),
      size: childSize
    }));
    const maxLines = Math.max(1, ...wrappedChildren.map((item) => item.lines.length));
    return { node, xs, children, wrappedChildren, maxLines };
  });

  const maxLines = Math.max(1, ...columns.map((column) => column.maxLines));
  const rowHeight = Math.max(sp(square ? 68 : 88), maxLines * childLineH + sp(square ? 20 : 28));

  if (root) {
    const firstCenter = columns[0].xs + colWidth / 2;
    const lastCenter = columns[columns.length - 1].xs + colWidth / 2;
    svg.append(svgElement('line', {
      x1: firstCenter, y1: top - sp(26), x2: lastCenter, y2: top - sp(26),
      stroke: COLORS.ink, 'stroke-width': sw(2)
    }));
    for (const column of columns) {
      svg.append(svgElement('line', {
        x1: column.xs + colWidth / 2, y1: top - sp(26),
        x2: column.xs + colWidth / 2, y2: top,
        stroke: COLORS.ink, 'stroke-width': sw(2)
      }));
    }
  }

  for (const column of columns) {
    const { xs, node, children } = column;
    const headerSize = fs(square ? 26 : 30);
    const headerLines = (square ? wrapMore : wrapLines)(ctx, node.label, headerSize, colWidth - sp(square ? 20 : 32), 700);
    const header = svgElement('g', ctx.detailAttrs(
      `sinoptico-${node.id}`,
      node.label,
      node.details,
      data
    ));
    header.append(svgElement('rect', {
      x: xs, y: top, width: colWidth, height: headerHeight,
      fill: COLORS.paper, stroke: COLORS.ink, 'stroke-width': sw(2)
    }));
    addLines(header, headerLines, {
      x: xs + colWidth / 2,
      y: top + headerHeight / 2 - ((headerLines.length - 1) * headerLineH) / 2 + sp(square ? 9 : 11),
      'font-size': headerSize,
      'font-weight': 700,
      'text-anchor': 'middle',
      fill: COLORS.ink
    }, headerLineH);
    svg.append(header);

    const bodyHeight = Math.max(1, children.length) * rowHeight;
    svg.append(svgElement('rect', {
      x: xs, y: top + headerHeight, width: colWidth, height: bodyHeight,
      fill: 'none', stroke: COLORS.ink, 'stroke-width': sw(1.5)
    }));

    if (!children.length) {
      addLines(svg, ['—'], {
        x: xs + sp(18),
        y: top + headerHeight + rowHeight / 2 + sp(9),
        'font-size': fs(square ? 24 : 28),
        fill: COLORS.grey
      }, childLineH);
      continue;
    }

    column.wrappedChildren.forEach((item, rowIndex) => {
      const rowTop = top + headerHeight + rowIndex * rowHeight;
      if (rowIndex > 0) {
        svg.append(svgElement('line', {
          x1: xs, y1: rowTop, x2: xs + colWidth, y2: rowTop,
          stroke: COLORS.line, 'stroke-width': sw(1)
        }));
      }
      const row = svgElement('g', ctx.detailAttrs(
        `sinoptico-${item.child.id}`,
        item.child.label,
        item.child.details,
        data
      ));
      row.append(svgElement('rect', {
        x: xs, y: rowTop, width: colWidth, height: rowHeight, fill: 'transparent'
      }));
      addLines(row, item.lines, {
        x: xs + sp(square ? 14 : 18),
        y: rowTop + rowHeight / 2 - ((item.lines.length - 1) * childLineH) / 2 + sp(square ? 8 : 10),
        'font-size': item.size,
        'font-weight': 400,
        fill: COLORS.ink
      }, childLineH);
      svg.append(row);
    });
  }
  return svg;
}

export function renderFlow(data, ctx) {
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, HEIGHT, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const square = Boolean(ctx.square);
  const svg = createBaseSvg('flujo', data.title, data.subtitle, 'Diagrama de flujo de arriba hacia abajo con decisiones y recorridos.', data, margin);
  const nodes = data.nodes || [];
  const edges = data.edges || [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const start = nodes.find((node) => node.kind === 'start') || nodes[0];
  const out = new Map(nodes.map((node) => [node.id, []]));
  for (const edge of edges) out.get(edge.from)?.push(edge.to);

  const levels = new Map();
  if (start) levels.set(start.id, 0);
  let frontier = start ? [start.id] : [];
  while (frontier.length) {
    const next = [];
    for (const id of frontier) {
      for (const target of out.get(id) || []) {
        if (!levels.has(target)) {
          levels.set(target, levels.get(id) + 1);
          next.push(target);
        }
      }
    }
    frontier = next;
  }
  let maxLevel = Math.max(0, ...levels.values());
  for (const node of nodes) {
    if (!levels.has(node.id)) {
      maxLevel += 1;
      levels.set(node.id, maxLevel);
    }
  }

  const levelsCount = maxLevel + 1;
  const top = ctx.flowTop ?? sp(250);
  const bottom = ctx.flowBottom ?? HEIGHT - sp(120);
  const step = levelsCount > 1 ? (bottom - top) / (levelsCount - 1) : 0;

  const gap = sp(square ? 36 : 72);
  const levelCounts = new Map();
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    levelCounts.set(level, (levelCounts.get(level) || 0) + 1);
  }
  const geometry = new Map();
  for (const node of nodes) {
    const isDecision = node.kind === 'decision';
    const level = levels.get(node.id) ?? 0;
    const count = levelCounts.get(level) || 1;
    const available = (WIDTH - 2 * margin - gap * (count - 1)) / count;
    const fontSize = fs(square ? (isDecision || node.kind === 'end' ? 22 : 24) : (isDecision || node.kind === 'end' ? 24 : 28));
    const maxWidth = square
      ? Math.max(sp(150), Math.min(sp(isDecision ? 560 : 420), available - sp(12)))
      : (isDecision ? sp(300) : sp(560));
    const lines = wrapLines(ctx, node.label, fontSize, maxWidth, 600);
    const textWidth = Math.max(...lines.map((line) => ctx.measure(line, fontSize, 600)));
    const width = square
      ? Math.min(available, Math.max(sp(170), textWidth + sp(isDecision ? 64 : 44)))
      : (isDecision ? sp(760) : Math.max(sp(300), Math.min(sp(640), textWidth + sp(72))));
    const lineH = fs(square ? 28 : (isDecision ? 30 : 32));
    const height = isDecision
      ? Math.max(sp(square ? 116 : 140), lines.length * lineH + sp(square ? 50 : 60))
      : Math.max(sp(square ? 56 : 64), lines.length * lineH + sp(square ? 22 : 26));
    geometry.set(node.id, { node, lines, fontSize, width, height, lineH });
  }

  const groups = new Map();
  for (const node of nodes) {
    const level = levels.get(node.id) ?? 0;
    if (!groups.has(level)) groups.set(level, []);
    groups.get(level).push(geometry.get(node.id));
  }
  for (const [level, group] of groups) {
    const total = group.reduce((sum, item) => sum + item.width, 0) + gap * (group.length - 1);
    let cursor = (WIDTH - total) / 2;
    for (const item of group) {
      item.cx = cursor + item.width / 2;
      item.cy = top + level * step;
      cursor += item.width + gap;
    }
  }

  const definitions = svgElement('defs');
  const marker = svgElement('marker', {
    id: 'flow-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse'
  });
  marker.append(svgElement('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: COLORS.line }));
  definitions.append(marker);
  svg.append(definitions);

  const edgeLayer = svgElement('g');
  const labelLayer = svgElement('g');
  for (const edge of edges) {
    const from = geometry.get(edge.from);
    const to = geometry.get(edge.to);
    if (!from || !to) continue;
    const startX = from.cx;
    const startY = from.cy + from.height / 2;
    const endX = to.cx;
    const endY = to.cy - to.height / 2;
    const midY = (startY + endY) / 2;
    let d;
    if (Math.abs(startX - endX) < 2) {
      d = `M ${startX} ${startY} L ${endX} ${endY}`;
    } else {
      d = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
    }
    edgeLayer.append(svgElement('path', {
      d, fill: 'none', stroke: COLORS.line, 'stroke-width': sw(2.4),
      'marker-end': 'url(#flow-arrow)'
    }));
    if (edge.label) {
      const labelX = Math.abs(startX - endX) < 2 ? startX : (startX + endX) / 2;
      const labelY = midY + sp(8);
      labelLayer.append(svgElement('text', {
        x: labelX, y: labelY,
        'font-family': ctx.BODY_FONT, 'font-size': fs(21), 'font-weight': 600,
        'text-anchor': 'middle', fill: COLORS.ink,
        stroke: COLORS.paper, 'stroke-width': sw(8), 'paint-order': 'stroke'
      }, edge.label));
    }
  }
  svg.append(edgeLayer);

  const nodeLayer = svgElement('g');
  for (const item of geometry.values()) {
    const { node, lines, fontSize, width, height, cx, cy, lineH } = item;
    const left = cx - width / 2;
    const topY = cy - height / 2;
    const group = svgElement('g', ctx.detailAttrs(`flujo-${node.id}`, node.label, node.details, data));
    if (node.kind === 'decision') {
      group.append(svgElement('polygon', {
        points: `${cx},${topY} ${cx + width / 2},${cy} ${cx},${topY + height} ${cx - width / 2},${cy}`,
        fill: COLORS.paper, stroke: COLORS.ink, 'stroke-width': sw(2.4)
      }));
    } else {
      group.append(svgElement('rect', {
        x: left, y: topY, width, height,
        rx: node.kind === 'start' || node.kind === 'end' ? height / 2 : 0,
        fill: COLORS.paper, stroke: COLORS.ink, 'stroke-width': sw(2.4)
      }));
    }
    addLines(group, lines, {
      x: cx,
      y: cy - ((lines.length - 1) * lineH) / 2 + sp(10),
      'font-size': fontSize,
      'font-weight': 600,
      'text-anchor': 'middle',
      fill: COLORS.ink
    }, lineH);
    nodeLayer.append(group);
  }
  svg.append(labelLayer, nodeLayer);
  return svg;
}

export function renderVenn(data, ctx) {
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const square = Boolean(ctx.square);
  const svg = createBaseSvg('venn', data.title, data.subtitle, 'Diagrama de Venn con círculos superpuestos para semejanzas y diferencias.', data, margin);
  const sets = data.sets || [];
  const intersections = data.intersections || [];
  const three = sets.length >= 3;
  const radius = square ? (three ? 250 : 260) : (three ? 320 : 350);
  const circles = square
    ? (three
      ? [
          { cx: 380, cy: 450, r: radius },
          { cx: 700, cy: 450, r: radius },
          { cx: 540, cy: 600, r: radius }
        ]
      : [
          { cx: 360, cy: 520, r: radius },
          { cx: 720, cy: 520, r: radius }
        ])
    : (three
      ? [
          { cx: 670, cy: 490, r: radius },
          { cx: 1250, cy: 490, r: radius },
          { cx: 960, cy: 680, r: radius }
        ]
      : [
          { cx: 670, cy: 560, r: radius },
          { cx: 1250, cy: 560, r: radius }
        ]);

  // Un color por conjunto, tomado del tema activo (routes); el relleno es translúcido
  // para que las intersecciones se distingan.
  const palette = Array.isArray(ctx.routes) && ctx.routes.length >= 2
    ? ctx.routes
    : [COLORS.accent, COLORS.grey, COLORS.ink];
  const fills = ['0.2', '0.2', '0.2'];
  const setLabelPositions = square
    ? (three ? [[300, 300], [780, 300], [540, 800]] : [[300, 320], [780, 320]])
    : (three ? [[670, 265], [1250, 265], [960, 882]] : [[670, 300], [1250, 300]]);
  sets.slice(0, circles.length).forEach((set, index) => {
    const circle = circles[index];
    const group = svgElement('g', ctx.detailAttrs(
      `venn-set-${set.id || index}`,
      set.label,
      set.details,
      data
    ));
    const color = palette[index % palette.length];
    group.append(svgElement('circle', {
      cx: circle.cx, cy: circle.cy, r: circle.r,
      fill: color, 'fill-opacity': fills[index],
      stroke: color, 'stroke-width': sw(2)
    }));
    const [x, y] = setLabelPositions[index];
    const size = fs(30);
    const lineHeight = fs(34);
    const lines = (square ? wrapMore : wrapLines)(ctx, set.label, size, sp(square ? 170 : 240), 700);
    const noteSize = fs(22);
    const cardTextWidth = Math.max(
      ...lines.map((line) => ctx.measure(line, size, 700)),
      set.note ? ctx.measure(set.note, noteSize, 400) : 0
    );
    const cardWidth = cardTextWidth + sp(28);
    const cardHeight = lines.length * lineHeight + (set.note ? noteSize + sp(8) : 0) + sp(18);
    group.append(svgElement('rect', {
      x: x - cardWidth / 2, y: y - size - sp(8),
      width: cardWidth, height: cardHeight, rx: sp(4),
      fill: COLORS.paper, stroke: color, 'stroke-width': sw(1.4)
    }));
    // El rótulo va sobre la tarjeta clara: si el color del conjunto no contrasta, usa COLORS.ink.
    const labelFill = contrastRatio(color, COLORS.paper) >= 3 ? color : COLORS.ink;
    addLines(group, lines, {
      x, y,
      'font-size': size, 'font-weight': 700, 'text-anchor': 'middle', fill: labelFill
    }, lineHeight);
    if (set.note) {
      const noteY = y + lines.length * lineHeight + sp(4);
      group.append(svgElement('text', {
        x, y: noteY,
        'font-family': ctx.BODY_FONT, 'font-size': noteSize,
        'text-anchor': 'middle', fill: COLORS.grey
      }, set.note));
    }
    svg.append(group);
  });

  const anchors = square
    ? (three
      ? { ab: [540, 300], ac: [400, 600], bc: [680, 600], abc: [540, 480] }
      : { ab: [540, 520] })
    : (three
      ? { ab: [960, 440], ac: [850, 665], bc: [1070, 665], abc: [960, 560] }
      : { ab: [960, 560] });
  for (const intersection of intersections) {
    const anchor = anchors[intersection.region];
    if (!anchor) continue;
    const size = fs(23);
    const lineHeight = fs(29);
    const lines = (square ? wrapMore : wrapLines)(ctx, intersection.label, size, sp(square ? 120 : 150), 500);
    const textWidth = Math.max(...lines.map((line) => ctx.measure(line, size, 500)));
    const chipWidth = textWidth + sp(24);
    const chipHeight = lines.length * lineHeight + sp(16);
    const group = svgElement('g', ctx.detailAttrs(
      `venn-intersection-${intersection.region}`,
      intersection.label,
      intersection.details,
      data
    ));
    group.append(
      svgElement('rect', {
        x: anchor[0] - chipWidth / 2,
        y: anchor[1] - chipHeight / 2,
        width: chipWidth, height: chipHeight, rx: sp(4),
        fill: COLORS.paper, stroke: COLORS.line, 'stroke-width': sw(1)
      }),
      ...lines.map((line, index) => svgElement('text', {
        x: anchor[0],
        y: anchor[1] - ((lines.length - 1) * lineHeight) / 2 + index * lineHeight + sp(8),
        'font-family': ctx.BODY_FONT,
        'font-size': size,
        'font-weight': 500,
        'text-anchor': 'middle',
        fill: COLORS.ink
      }, line))
    );
    svg.append(group);
  }
  return svg;
}

export function renderFishbone(data, ctx) {
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const square = Boolean(ctx.square);
  const svg = createBaseSvg('espina', data.title, data.subtitle, 'Diagrama de espina de pescado con causas agrupadas por categoría.', data, margin);
  const categories = data.categories || [];
  const spineY = square ? 560 : 548;
  const spineStart = square ? sp(120) : 190;
  const headX = square ? sp(800) : 1430;

  svg.append(svgElement('line', {
    x1: spineStart, y1: spineY, x2: headX, y2: spineY,
    stroke: COLORS.ink, 'stroke-width': sw(3)
  }));
  svg.append(svgElement('line', {
    x1: spineStart, y1: spineY - sp(26), x2: spineStart, y2: spineY + sp(26),
    stroke: COLORS.ink, 'stroke-width': sw(3)
  }));

  const headWidth = sp(square ? 230 : 394);
  const headSize = fitWordSize(ctx, data.problem || '', fs(square ? 23 : 28), headWidth - sp(square ? 40 : 64), 700);
  const headLineH = fs(square ? 30 : 38);
  const headLines = (square ? wrapMore : wrapLines)(ctx, data.problem || '', headSize, headWidth - sp(square ? 40 : 64), 700);
  const headHeight = Math.max(sp(square ? 100 : 130), headLines.length * headLineH + sp(square ? 36 : 44));
  const head = svgElement('g', ctx.detailAttrs(
    'espina-problema',
    data.problem,
    data.problemDetails || data.details,
    data
  ));
  head.append(svgElement('rect', {
    x: headX, y: spineY - headHeight / 2, width: headWidth, height: headHeight,
    fill: COLORS.paper, stroke: COLORS.ink, 'stroke-width': sw(2.4)
  }));
  addLines(head, headLines, {
    x: headX + headWidth / 2,
    y: spineY - ((headLines.length - 1) * headLineH) / 2 + sp(square ? 8 : 11),
    'font-size': headSize, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.ink
  }, headLineH);
  svg.append(head);

  if (square) {
    const count = categories.length;
    if (!count) return svg;
    const regionStart = margin;
    const regionEnd = headX - sp(30);
    const band = Math.min(sp(230), (regionEnd - regionStart) / count);
    const totalWidth = band * count;
    const start = regionStart + (regionEnd - regionStart - totalWidth) / 2;
    categories.forEach((category, index) => {
      const cxBand = start + band * (index + 0.5);
      const above = index % 2 === 0;
      const labelSize = fitWordSize(ctx, category.name, fs(22), band - sp(24), 700);
      const labelLineH = Math.max(fs(20), Math.round(labelSize * 1.2));
      const labelLines = wrapMore(ctx, category.name, labelSize, band - sp(24), 700);
      const labelWidth = Math.max(...labelLines.map((line) => ctx.measure(line, labelSize, 700))) + sp(20);
      const labelHeight = labelLines.length * labelLineH + sp(14);
      const catY = above ? sp(300) : sp(820);
      const catEdgeY = above ? catY + labelHeight / 2 : catY - labelHeight / 2;
      const spineX = cxBand - sp(24);

      const group = svgElement('g', ctx.detailAttrs(
        `espina-categoria-${index}`, category.name, category.details, data
      ));
      group.append(svgElement('path', {
        d: `M ${spineX} ${spineY} Q ${spineX} ${(spineY + catEdgeY) / 2}, ${cxBand} ${catEdgeY}`,
        fill: 'none', stroke: COLORS.line, 'stroke-width': sw(2.2)
      }));
      group.append(svgElement('rect', {
        x: cxBand - labelWidth / 2, y: catY - labelHeight / 2, width: labelWidth, height: labelHeight,
        rx: sp(4), fill: COLORS.paper, stroke: COLORS.accent, 'stroke-width': sw(1.6)
      }));
      addLines(group, labelLines, {
        x: cxBand,
        y: catY - ((labelLines.length - 1) * labelLineH) / 2 + labelSize * 0.34,
        'font-size': labelSize, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.accent
      }, labelLineH);
      svg.append(group);

      const causes = category.causes || [];
      if (!causes.length) return;
      const buildBoxes = (baseSize, lineHBase, maxWidth) => causes.map((cause) => {
        const causeLabel = typeof cause === 'string' ? cause : cause.label;
        const causeDetails = typeof cause === 'string' ? null : cause.details;
        const fittedSize = fitWordSize(ctx, causeLabel, baseSize, maxWidth, 400);
        const lines = wrapMore(ctx, causeLabel, fittedSize, maxWidth, 400);
        const width = Math.max(...lines.map((line) => ctx.measure(line, fittedSize, 400))) + sp(16);
        const height = lines.length * lineHBase + sp(8);
        return { causeLabel, causeDetails, lines, width, height, fontSize: fittedSize, lineH: lineHBase };
      });
      let fontSize = fs(18);
      let lineH = fs(22);
      const maxWidth = band - sp(26);
      let causeBoxes = buildBoxes(fontSize, lineH, maxWidth);
      let gap = sp(10);
      const available = above
        ? spineY - sp(26) - (catY + labelHeight / 2 + sp(16))
        : (catY - labelHeight / 2 - sp(16)) - (spineY + sp(26));
      let total = causeBoxes.reduce((sum, b) => sum + b.height, 0) + gap * Math.max(0, causeBoxes.length - 1);
      if (total > available) {
        fontSize = fs(16);
        lineH = fs(20);
        causeBoxes = buildBoxes(fontSize, lineH, maxWidth);
        total = causeBoxes.reduce((sum, b) => sum + b.height, 0) + gap * Math.max(0, causeBoxes.length - 1);
        if (total > available && causeBoxes.length > 1) {
          const heights = causeBoxes.reduce((sum, b) => sum + b.height, 0);
          gap = Math.max(sp(3), (available - heights) / (causeBoxes.length - 1));
        }
      }
      let cursor = above ? catY + labelHeight / 2 + sp(16) : catY - labelHeight / 2 - sp(16);
      causeBoxes.forEach((box, causeIndex) => {
        const cy = above ? cursor + box.height / 2 : cursor - box.height / 2;
        cursor = above ? cy + box.height / 2 + gap : cy - box.height / 2 - gap;
        const causeGroup = svgElement('g', ctx.detailAttrs(
          `espina-causa-${index}-${causeIndex}`, box.causeLabel, box.causeDetails, data
        ));
        causeGroup.append(svgElement('rect', {
          x: cxBand - box.width / 2, y: cy - box.height / 2, width: box.width, height: box.height,
          rx: sp(4), fill: COLORS.paper, stroke: COLORS.line, 'stroke-width': sw(1)
        }));
        addLines(causeGroup, box.lines, {
          x: cxBand,
          y: cy - ((box.lines.length - 1) * box.lineH) / 2 + box.fontSize * 0.34,
          'font-size': box.fontSize, 'text-anchor': 'middle', fill: COLORS.ink
        }, box.lineH);
        svg.append(causeGroup);
      });
    });
    return svg;
  }

  const count = categories.length;
  const spacing = square ? sp(Math.min(250, 600 / Math.max(1, count - 0.4))) : sp(280);
  const firstX = square ? sp(170) : 360;
  categories.forEach((category, index) => {
    const x = firstX + index * spacing;
    const above = index % 2 === 0;
    const endY = square ? (above ? 330 : 770) : (above ? 356 : 740);
    const startX = x + sp(square ? 110 : 150);
    const dy = endY - spineY;
    const controlX = startX + (x - startX) * 0.55;
    const controlY = spineY + dy * 0.5;
    const branchPoint = (t) => {
      const u = 1 - t;
      return {
        x: u * u * startX + 2 * u * t * controlX + t * t * x,
        y: u * u * spineY + 2 * u * t * controlY + t * t * endY
      };
    };
    svg.append(svgElement('path', {
      d: `M ${startX} ${spineY} Q ${controlX} ${controlY} ${x} ${endY}`,
      fill: 'none', stroke: COLORS.line, 'stroke-width': sw(2.2)
    }));

    const labelSize = fs(square ? 22 : 27);
    const labelLineH = fs(square ? 26 : 30);
    const labelLines = (square ? wrapMore : wrapLines)(ctx, category.name, labelSize, sp(square ? 150 : 230), 700);
    const labelWidth = Math.max(...labelLines.map((line) => ctx.measure(line, labelSize, 700))) + sp(square ? 22 : 30);
    const labelHeight = labelLines.length * labelLineH + sp(square ? 12 : 16);
    const labelBaseline = above ? endY - sp(square ? 14 : 20) : endY + sp(square ? 30 : 34);
    const labelTop = labelBaseline - labelSize - sp(square ? 12 : 14);
    const label = svgElement('g', ctx.detailAttrs(
      `espina-categoria-${index}`,
      category.name,
      category.details,
      data
    ));
    label.append(svgElement('rect', {
      x: x - labelWidth / 2, y: labelTop, width: labelWidth, height: labelHeight,
      rx: sp(4), fill: COLORS.paper, stroke: COLORS.accent, 'stroke-width': sw(1.6)
    }));
    addLines(label, labelLines, {
      x,
      y: labelTop + sp(square ? 8 : 10) + labelSize * 0.8,
      'font-size': labelSize, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.accent
    }, labelLineH);
    svg.append(label);

    const causes = category.causes || [];
    causes.forEach((cause, causeIndex) => {
      const t = (causeIndex + 1) / (causes.length + 1);
      const point = branchPoint(t);
      const px = point.x;
      const py = point.y;
      const causeLabel = typeof cause === 'string' ? cause : cause.label;
      const causeDetails = typeof cause === 'string' ? null : cause.details;
      const causeSize = fs(square ? 18 : 22);
      const causeLineH = fs(square ? 24 : 26);
      const causeLines = square
        ? wrapMore(ctx, causeLabel, causeSize, sp(130), 400)
        : [causeLabel];
      const causeTextWidth = Math.max(...causeLines.map((line) => ctx.measure(line, causeSize, 400)));
      const boxWidth = causeTextWidth + sp(22);
      const boxHeight = square ? causeLines.length * causeLineH + sp(8) : sp(34);
      let boxRight = px - sp(square ? 60 : 144);
      if (square && boxRight - boxWidth < sp(22)) boxRight = sp(22) + boxWidth;
      const boxLeft = boxRight - boxWidth;
      const group = svgElement('g', ctx.detailAttrs(
        `espina-causa-${index}-${causeIndex}`,
        causeLabel,
        causeDetails,
        data
      ));
      group.append(svgElement('path', {
        d: `M ${px} ${py} Q ${px - sp(square ? 30 : 70)} ${py - sp(10)}, ${boxRight} ${py}`,
        fill: 'none', stroke: COLORS.line, 'stroke-width': sw(1.6)
      }));
      group.append(svgElement('rect', {
        x: boxLeft, y: py - boxHeight / 2, width: boxWidth, height: boxHeight,
        rx: sp(4), fill: COLORS.paper, stroke: COLORS.line, 'stroke-width': sw(1)
      }));
      addLines(group, causeLines, {
        x: boxRight - sp(square ? 8 : 10),
        y: py - ((causeLines.length - 1) * causeLineH) / 2 + (square ? causeSize * 0.3 : sp(7)),
        'font-size': causeSize, 'text-anchor': 'end', fill: COLORS.ink
      }, causeLineH);
      svg.append(group);
    });
  });
  return svg;
}


// Razón de contraste WCAG entre dos colores #rgb o #rrggbb (1 a 21).
function contrastRatio(first, second) {
  const luminance = (hex) => {
    let value = String(hex).replace('#', '');
    if (value.length === 3) value = value.split('').map((c) => c + c).join('');
    const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
    const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function mixHex(first, second, amount) {
  const parse = (hex) => {
    const value = hex.replace('#', '');
    return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
  };
  const a = parse(first);
  const b = parse(second);
  return `#${a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, '0')).join('')}`;
}

function separateMindBoxes(boxes, bounds) {
  for (let iteration = 0; iteration < 600; iteration += 1) {
    let moved = false;
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = (a.width + b.width) / 2 + 10 - Math.abs(dx);
        const overlapY = (a.height + b.height) / 2 + 10 - Math.abs(dy);
        if (overlapX <= 0 || overlapY <= 0) continue;
        if (a.fixed && b.fixed) continue;
        moved = true;
        if (overlapX < overlapY) {
          const shift = overlapX * (dx < 0 ? -1 : 1);
          if (a.fixed) b.x += shift;
          else if (b.fixed) a.x -= shift;
          else { a.x -= shift / 2; b.x += shift / 2; }
        } else {
          const shift = overlapY * (dy < 0 ? -1 : 1);
          if (a.fixed) b.y += shift;
          else if (b.fixed) a.y -= shift;
          else { a.y -= shift / 2; b.y += shift / 2; }
        }
      }
    }
    for (const box of boxes) {
      if (box.fixed) continue;
      box.x = Math.max(bounds.minX + box.width / 2, Math.min(bounds.maxX - box.width / 2, box.x));
      box.y = Math.max(bounds.minY + box.height / 2, Math.min(bounds.maxY - box.height / 2, box.y));
    }
    if (!moved) break;
  }
}

function renderSquareMindMap(data, ctx) {
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const svg = createBaseSvg('mental', data.title, data.subtitle, 'Mapa mental radial con idea central y ramas asociativas.', data, margin);
  const branches = data.branches || [];
  const count = Math.max(1, branches.length);
  const cx = WIDTH / 2;
  const cy = sp(610);
  const palette = [
    COLORS.accent, COLORS.ink, COLORS.grey,
    mixHex(COLORS.accent, COLORS.ink, 0.55),
    mixHex(COLORS.accent, COLORS.grey, 0.55)
  ];

  const rootLines = wrapMore(ctx, data.root || '', fitWordSize(ctx, data.root || '', fs(24), sp(190), 700), sp(190), 700);
  const rootSize = fitWordSize(ctx, data.root || '', fs(24), sp(190), 700);
  const rootLineHeight = Math.max(fs(24), Math.round(rootSize * 1.25));
  const rootTextWidth = Math.max(...rootLines.map((line) => ctx.measure(line, rootSize, 700)));
  const rootRx = Math.min(sp(190), Math.max(sp(120), rootTextWidth / 2 + sp(44)));
  const rootTextHeight = (rootLines.length - 1) * rootLineHeight + rootSize;
  const rootRy = Math.max(sp(54), Math.min(sp(96), rootTextHeight / 2 + sp(26)));
  const rootBox = {
    x: cx, y: cy, width: rootRx * 2, height: rootRy * 2, fixed: true, kind: 'root',
    lines: rootLines, size: rootSize, lineHeight: rootLineHeight, rx: rootRx, ry: rootRy
  };

  const branchRx = sp(300);
  const branchRy = sp(245);
  const childRx = sp(390);
  const childRy = sp(325);
  const branchBoxes = [];
  const childBoxes = [];
  branches.forEach((branch, index) => {
    const angle = -Math.PI / 2 + Math.PI / count + index * (2 * Math.PI / count);
    const color = branch.color || palette[index % palette.length];
    const size = fitWordSize(ctx, branch.label, fs(21), sp(150), 700);
    const lineHeight = Math.max(fs(21), Math.round(size * 1.24));
    const lines = wrapMore(ctx, branch.label, size, sp(150), 700);
    const textWidth = Math.max(...lines.map((line) => ctx.measure(line, size, 700)));
    const width = Math.max(sp(140), textWidth + sp(32));
    const height = Math.max(sp(50), lines.length * lineHeight + sp(22));
    const box = {
      kind: 'branch', branchIndex: index, color, x: cx + Math.cos(angle) * branchRx,
      y: cy + Math.sin(angle) * branchRy, angle, width, height, lines, size, lineHeight,
      label: branch.label, details: branch.details
    };
    branchBoxes.push(box);
    const children = branch.children || [];
    const total = children.length;
    const spread = Math.min(0.68, 0.18 * Math.max(1, total));
    children.forEach((child, childIndex) => {
      const offset = total > 1 ? spread * (childIndex - (total - 1) / 2) / ((total - 1) / 2) : 0;
      const childAngle = angle + offset;
      const childLabel = typeof child === 'string' ? child : child.label;
      const childDetails = typeof child === 'string' ? null : child.details;
      const childSize = fitWordSize(ctx, childLabel, fs(18), sp(150), 500);
      const childLineHeight = Math.max(fs(18), Math.round(childSize * 1.24));
      const childLines = wrapMore(ctx, childLabel, childSize, sp(150), 500);
      const cText = Math.max(...childLines.map((line) => ctx.measure(line, childSize, 500)));
      const cWidth = Math.max(sp(100), cText + sp(24));
      const cHeight = Math.max(sp(38), childLines.length * childLineHeight + sp(14));
      childBoxes.push({
        kind: 'child', branchIndex: index, color, parent: box,
        x: cx + Math.cos(childAngle) * childRx,
        y: cy + Math.sin(childAngle) * childRy,
        width: cWidth, height: cHeight, lines: childLines, size: childSize,
        lineHeight: childLineHeight, label: childLabel, details: childDetails, childIndex
      });
    });
  });

  // Resolver colisiones entre cajas (el óvalo raíz queda fijo en el centro).
  separateMindBoxes([rootBox, ...branchBoxes, ...childBoxes], {
    minX: sp(64), maxX: WIDTH - sp(64), minY: sp(225), maxY: ctx.HEIGHT - sp(150)
  });

  const curvedPath = (x1, y1, x2, y2, bend = 0.08) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1;
    const midX = (x1 + x2) / 2 - (dy / length) * length * bend;
    const midY = (y1 + y2) / 2 + (dx / length) * length * bend;
    return `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`;
  };
  const edgeLayer = svgElement('g', { 'aria-hidden': 'true' });
  for (const box of branchBoxes) {
    edgeLayer.append(svgElement('path', {
      d: curvedPath(rootBox.x, rootBox.y, box.x, box.y, 0.06),
      fill: 'none', stroke: box.color, 'stroke-width': sw(2.6), 'stroke-opacity': 0.9
    }));
  }
  for (const child of childBoxes) {
    edgeLayer.append(svgElement('path', {
      d: curvedPath(child.parent.x, child.parent.y, child.x, child.y, 0.08),
      fill: 'none', stroke: child.color, 'stroke-width': sw(2.2), 'stroke-opacity': 0.75
    }));
  }
  svg.append(edgeLayer);

  for (const box of branchBoxes) {
    const group = svgElement('g', ctx.detailAttrs(`mental-rama-${box.branchIndex}`, box.label, box.details, data));
    group.append(svgElement('rect', {
      x: box.x - box.width / 2, y: box.y - box.height / 2, width: box.width, height: box.height,
      rx: sp(4), fill: COLORS.paper, stroke: box.color, 'stroke-width': sw(3)
    }));
    addLines(group, box.lines, {
      x: box.x,
      y: box.y - ((box.lines.length - 1) * box.lineHeight) / 2 + box.size * 0.34,
      'font-size': box.size, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.ink
    }, box.lineHeight);
    svg.append(group);
  }
  for (const child of childBoxes) {
    const group = svgElement('g', ctx.detailAttrs(`mental-hijo-${child.branchIndex}-${child.childIndex}`, child.label, child.details, data));
    group.append(svgElement('rect', {
      x: child.x - child.width / 2, y: child.y - child.height / 2, width: child.width, height: child.height,
      rx: sp(4), fill: COLORS.paper, stroke: child.color, 'stroke-width': sw(1.6)
    }));
    addLines(group, child.lines, {
      x: child.x,
      y: child.y - ((child.lines.length - 1) * child.lineHeight) / 2 + child.size * 0.34,
      'font-size': child.size, 'font-weight': 500, 'text-anchor': 'middle', fill: COLORS.ink
    }, child.lineHeight);
    svg.append(group);
  }
  const root = svgElement('g', ctx.detailAttrs('mental-raiz', data.root || '', data.rootDetails || data.details, data));
  root.append(svgElement('ellipse', {
    cx: rootBox.x, cy: rootBox.y, rx: rootBox.rx, ry: rootBox.ry,
    fill: COLORS.ink, stroke: COLORS.ink, 'stroke-width': sw(2)
  }));
  addLines(root, rootBox.lines, {
    x: rootBox.x,
    y: rootBox.y - ((rootBox.lines.length - 1) * rootBox.lineHeight) / 2 + rootBox.size * 0.34,
    'font-size': rootBox.size, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.paper
  }, rootBox.lineHeight);
  svg.append(root);
  return svg;
}

export function renderMindMap(data, ctx) {
  if (ctx.square) return renderSquareMindMap(data, ctx);
  const { svgElement, createBaseSvg, addLines, COLORS, WIDTH, MARGIN, fs, sp, sw } = ctx;
  const margin = sp(MARGIN);
  const square = Boolean(ctx.square);
  const svg = createBaseSvg('mental', data.title, data.subtitle, 'Mapa mental radial con idea central y ramas asociativas.', data, margin);
  const cx = WIDTH / 2;
  const cy = square ? 625 : 632;
  const branchRx = square ? 235 : 330;
  const branchRy = square ? 200 : 205;
  const childRx = square ? 400 : 650;
  const childRy = square ? 290 : 340;
  const branches = data.branches || [];
  const count = Math.max(1, branches.length);
  const palette = [
    COLORS.accent,
    COLORS.ink,
    COLORS.grey,
    mixHex(COLORS.accent, COLORS.ink, 0.55),
    mixHex(COLORS.accent, COLORS.grey, 0.55)
  ];

  const items = branches.map((branch, index) => {
    const angle = -Math.PI / 2 + Math.PI / count + index * (2 * Math.PI / count);
    const color = branch.color || palette[index % palette.length];
    const bx = cx + Math.cos(angle) * branchRx;
    const by = cy + Math.sin(angle) * branchRy;
    const children = branch.children || [];
    const total = children.length;
    const spread = Math.min(0.72, 0.18 * Math.max(1, total));
    const childItems = children.map((child, childIndex) => {
      const offset = total > 1 ? spread * (childIndex - (total - 1) / 2) / ((total - 1) / 2) : 0;
      const childAngle = angle + offset;
      return {
        label: typeof child === 'string' ? child : child.label,
        details: typeof child === 'string' ? null : child.details,
        x: cx + Math.cos(childAngle) * childRx,
        y: cy + Math.sin(childAngle) * childRy
      };
    });
    return { branch, color, bx, by, angle, childItems };
  });

  const curvedPath = (x1, y1, x2, y2, bend = 0.08) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1;
    const midX = (x1 + x2) / 2 - (dy / length) * length * bend;
    const midY = (y1 + y2) / 2 + (dx / length) * length * bend;
    return `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`;
  };
  const edgeLayer = svgElement('g', { 'aria-hidden': 'true' });
  for (const item of items) {
    edgeLayer.append(svgElement('path', {
      d: curvedPath(cx, cy, item.bx, item.by, 0.07),
      fill: 'none', stroke: item.color, 'stroke-width': sw(3), 'stroke-opacity': 0.9
    }));
    for (const child of item.childItems) {
      edgeLayer.append(svgElement('path', {
        d: curvedPath(item.bx, item.by, child.x, child.y, 0.1),
        fill: 'none', stroke: item.color, 'stroke-width': sw(2.2), 'stroke-opacity': 0.75
      }));
    }
  }
  svg.append(edgeLayer);

  for (const item of items) {
    const size = fs(square ? 22 : 26);
    const lineHeight = fs(square ? 28 : 32);
    const lines = (square ? wrapMore : wrapLines)(ctx, item.branch.label, size, sp(square ? 150 : 200), 700);
    const textWidth = Math.max(...lines.map((line) => ctx.measure(line, size, 700)));
    const width = Math.max(sp(square ? 150 : 200), textWidth + sp(square ? 32 : 44));
    const height = Math.max(sp(square ? 56 : 68), lines.length * lineHeight + sp(square ? 22 : 28));
    const branch = svgElement('g', ctx.detailAttrs(
      `mental-rama-${items.indexOf(item)}`,
      item.branch.label,
      item.branch.details,
      data
    ));
    branch.append(svgElement('rect', {
      x: item.bx - width / 2, y: item.by - height / 2,
      width, height, rx: sp(4),
      fill: COLORS.paper, stroke: item.color, 'stroke-width': sw(3)
    }));
    addLines(branch, lines, {
      x: item.bx,
      y: item.by - ((lines.length - 1) * lineHeight) / 2 + sp(9),
      'font-size': size, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.ink
    }, lineHeight);
    svg.append(branch);

    item.childItems.forEach((child, childIndex) => {
      const childSize = fs(square ? 20 : 24);
      const childLineHeight = fs(square ? 26 : 30);
      const childLines = (square ? wrapMore : wrapLines)(ctx, child.label, childSize, sp(square ? 150 : 210), 500);
      const group = svgElement('g', ctx.detailAttrs(
        `mental-hijo-${items.indexOf(item)}-${childIndex}`,
        child.label,
        child.details,
        data
      ));
      const childWidth = Math.max(sp(square ? 90 : 120), Math.max(...childLines.map((line) => ctx.measure(line, childSize, 500))) + sp(square ? 24 : 30));
      const childHeight = Math.max(sp(square ? 38 : 46), childLines.length * childLineHeight + sp(square ? 14 : 18));
      group.append(svgElement('rect', {
        x: child.x - childWidth / 2, y: child.y - childHeight / 2,
        width: childWidth, height: childHeight, rx: sp(4),
        fill: COLORS.paper, stroke: item.color, 'stroke-width': sw(1.6)
      }));
      addLines(group, childLines, {
        x: child.x,
        y: child.y - ((childLines.length - 1) * childLineHeight) / 2 + childSize * 0.34,
        'font-size': childSize, 'font-weight': 500, 'text-anchor': 'middle', fill: COLORS.ink
      }, childLineHeight);
      svg.append(group);
    });
  }

  if (data.root) {
    const rootSize = fs(square ? 32 : 40);
    const rootLineHeight = fs(square ? 38 : 44);
    const rootLines = (square ? wrapMore : wrapLines)(ctx, data.root, rootSize, sp(square ? 230 : 300), 700);
    const rootWidth = Math.max(...rootLines.map((line) => ctx.measure(line, rootSize, 700)));
    const rx = Math.min(sp(square ? 190 : 260), Math.max(sp(square ? 140 : 180), rootWidth / 2 + sp(square ? 50 : 64)));
    const root = svgElement('g', ctx.detailAttrs(
      'mental-raiz',
      data.root,
      data.rootDetails || data.details,
      data
    ));
    root.append(svgElement('ellipse', {
      cx, cy, rx, ry: sp(square ? 66 : 82), fill: COLORS.ink, stroke: COLORS.ink, 'stroke-width': sw(2)
    }));
    addLines(root, rootLines, {
      x: cx,
      y: cy - ((rootLines.length - 1) * rootLineHeight) / 2 + sp(square ? 11 : 14),
      'font-size': rootSize, 'font-weight': 700, 'text-anchor': 'middle', fill: COLORS.paper
    }, rootLineHeight);
    svg.append(root);
  }
  return svg;
}
