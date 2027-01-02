// Dibujo SVG del diagrama de arquitectura. Todos los colores salen del tema.

import { layout, splitTitle, sizeToFit, labelWidth } from '../core/arquitectura-layout.js';
import { ICONS } from '../core/icons.js';
import { SERIF, SANS } from '../core/fonts.js';


/**
 * Devuelve el SVG del diagrama.
 * `ctx` aporta `svgElement(tag, atributos, texto)`, `theme`, `WIDTH` y `HEIGHT`.
 */
export function renderArchitecture(data, ctx) {
  const { svgElement: el, theme } = ctx;
  // Con la fuente real: una monoespaciada de un tema propio es mucho más ancha que la de serie.
  const measure = ctx.measure || labelWidth;
  const geo = layout(data, { width: ctx.WIDTH, height: ctx.HEIGHT, measure });
  const header = theme.zoneStyle === 'header';
  const svg = el('svg', {
    xmlns: 'http://www.w3.org/2000/svg', width: geo.width, height: geo.height,
    viewBox: `0 0 ${geo.width} ${geo.height}`, 'data-export-view': 'arquitectura', role: 'img',
    'aria-labelledby': 'arquitectura-title arquitectura-description'
  });

  const add = (tag, attributes, content = null) => {
    const element = el(tag, attributes, content);
    svg.append(element);
    return element;
  };
  const rect = (x, y, width, height, rx, attributes) => add('rect', { x, y, width, height, rx, ...attributes });
  const text = (x, y, content, size, fill, { title = false, weight = 400, anchor = 'start' } = {}) =>
    add('text', {
      x, y, fill, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor,
      'font-family': title ? SERIF : SANS
    }, content);
  const icon = (name, x, y, size, color) => {
    if (!Object.hasOwn(ICONS, name)) return;
    const nested = add('svg', { x, y, width: size, height: size, viewBox: '0 0 24 24', fill: color });
    // El contenido viene de icons.js, incluido en el repositorio.
    nested.innerHTML = ICONS[name].body.replaceAll('currentColor', color);
  };
  /** Logo de marca sobre ficha blanca; ícono genérico con el color que le toque. */
  const mark = (name, x, y, size, color) => {
    const brand = Object.hasOwn(ICONS, name) && ICONS[name].brand;
    if (!brand) return icon(name, x, y, size, color);
    rect(x - 5, y - 5, size + 10, size + 10, 10, { fill: '#ffffff', stroke: theme.line });
    return icon(name, x, y, size, brand);
  };

  svg.append(
    el('title', { id: 'arquitectura-title' }, data.title),
    el('desc', { id: 'arquitectura-description' }, data.subtitle || 'Diagrama de arquitectura por zonas.')
  );
  rect(0, 0, geo.width, geo.height, 0, { fill: theme.paper });

  drawHeader();
  data.zones.forEach(drawZone);
  drawEdges();
  geo.nodes.forEach(drawNode);
  if (geo.footer) drawFooter();
  return svg;

  function drawHeader() {
    const { iconBox, titleX, title, subtitle, badges } = geo.header;
    const brand = theme.mark || theme.logo;
    if (iconBox && brand) {
      add('image', {
        href: brand.href, x: iconBox.x, y: iconBox.y, width: iconBox.s, height: iconBox.s,
        preserveAspectRatio: 'xMidYMid meet'
      });
    } else if (iconBox) {
      rect(iconBox.x, iconBox.y, iconBox.s, iconBox.s, 24, header
        ? { fill: theme.ink }
        : { fill: theme.accent, 'fill-opacity': 0.14, stroke: theme.accent, 'stroke-opacity': 0.65 });
      icon(data.icon, iconBox.x + 22, iconBox.y + 22, iconBox.s - 44, header ? theme.paper : theme.accent);
    }
    const line = title.lines[0] || '';
    const heading = text(titleX, 94, header ? '' : line, title.size, theme.accent, { title: true });
    if (header) {
      // Dos tonos, como el logotipo de las paletas, sin partir palabras.
      const [first, second] = splitTitle(line);
      heading.append(el('tspan', {}, first));
      if (second) heading.append(el('tspan', { fill: theme.routes[0] }, second));
    }
    text(titleX, 134, subtitle.lines[0] || '', subtitle.size, theme.grey);
    const colors = [theme.accent, theme.routes[0], theme.routes[2]];
    badges.forEach((badge, i) => {
      const color = colors[i % colors.length];
      rect(badge.x, badge.y, badge.w, badge.h, badge.h / 2, { fill: theme.side, stroke: color, 'stroke-opacity': 0.7 });
      if (badge.icon) mark(badge.icon, badge.x + 18, badge.y + 11, 18, color);
      text(badge.x + (badge.icon ? 46 : 18), badge.y + 25, badge.label, 15, theme.ink);
    });
  }

  function drawZone(zone) {
    const box = geo.zones.find((item) => item.id === zone.id);
    const color = theme.zones[zone.color - 1];
    const dash = zone.border === 'punteado' ? { 'stroke-dasharray': '9 8' } : {};
    if (header) {
      rect(box.x, box.y, box.w, box.h, 26, { fill: color });
      rect(box.x + 3, box.y + 64, box.w - 6, box.h - 67, 23, { fill: theme.paper });
    } else {
      rect(box.x, box.y, box.w, box.h, 26, {
        fill: color, 'fill-opacity': 0.07, stroke: color, 'stroke-opacity': 0.65, 'stroke-width': 1.5, ...dash
      });
    }
    const titleColor = header ? theme.paper : color;
    if (zone.icon) icon(zone.icon, box.x + 22, box.y + 20, 30, titleColor);
    text(box.x + (zone.icon ? 62 : 24), box.y + 41, zone.label, sizeToFit(zone.label, box.w - 80, 20, 17, true), titleColor, { weight: 700 });
  }

  function drawEdges() {
    const defs = add('defs', {});
    // La última punta es la de las flechas compartidas, sin ruta propia.
    [...theme.routes, theme.zones[2]].forEach((color, i) => {
      const marker = el('marker', {
        id: `ruta-${i + 1}`, viewBox: '0 0 10 10', refX: 8, refY: 5,
        markerWidth: 6, markerHeight: 6, orient: 'auto'
      });
      marker.append(el('path', { d: 'M0 0 L10 5 L0 10 z', fill: color }));
      defs.append(marker);
    });
    for (const [index, edge] of data.edges.entries()) {
      const { points, stepAt } = geo.edges[index];
      const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
      const route = edge.route || theme.routes.length + 1;
      const color = theme.routes[route - 1] || theme.zones[2];
      // Borde del color del fondo para que la línea se lea sobre los bloques sólidos.
      if (header) add('path', { d, fill: 'none', stroke: theme.paper, 'stroke-width': 10, 'stroke-linejoin': 'round' });
      add('path', {
        d, fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-linejoin': 'round',
        'marker-end': `url(#ruta-${route})`
      });
      if (stepAt) {
        add('circle', { cx: stepAt[0], cy: stepAt[1], r: 18, fill: theme.paper, stroke: color, 'stroke-width': 2 });
        text(stepAt[0], stepAt[1] + 6, edge.step, 16, color, { weight: 700, anchor: 'middle' });
      }
    }
  }

  /** Color de la barra: el de su recorrido, o el tercero de zona si pasan varios. */
  function nodeColor(id) {
    const routes = new Set(data.edges.filter((e) => e.from === id || e.to === id).map((e) => e.route));
    const [only] = routes;
    return routes.size === 1 && only ? theme.routes[only - 1] : theme.zones[2];
  }

  function drawNode(box) {
    const node = data.nodes.find((item) => item.id === box.id);
    const color = nodeColor(node.id);
    rect(box.x, box.y, box.w, box.h, 16, { fill: theme.side, stroke: theme.line, 'stroke-width': 1.5 });
    rect(box.x, box.y + 22, 6, box.h - 44, 3, { fill: color });
    if (node.icon) mark(node.icon, box.x + 28, box.y + box.h / 2 - 20, 40, color);
    const x = box.x + (node.icon ? 82 : 28);
    const titleStep = box.title.size + 5;
    const detailStep = box.detail.size + 6;
    const total = box.title.lines.length * titleStep + box.detail.lines.length * detailStep + 6;
    let y = box.y + (box.h - total) / 2 + box.title.size;
    for (const line of box.title.lines) {
      text(x, y, line, box.title.size, theme.ink, { weight: 700 });
      y += titleStep;
    }
    y += 6;
    for (const line of box.detail.lines) {
      text(x, y, line, box.detail.size, theme.grey);
      y += detailStep;
    }
  }

  function drawFooter() {
    const { top, legendX, figuresX, limitsX, right } = geo.footer;
    add('path', { d: `M${legendX} ${top}H${right}`, stroke: theme.line, 'stroke-opacity': 0.5 });
    const heading = (x, label, name) => {
      icon(name, x, top + 17, 20, theme.grey);
      text(x + 30, top + 33, label, 15, theme.grey, { weight: 700 });
    };
    if (data.legend) {
      heading(legendX, 'CÓMO LEERLO', 'map-legend');
      data.legend.forEach((item, i) => {
        const y = top + 62 + i * 26;
        add('path', { d: `M${legendX} ${y}h38`, stroke: theme.routes[item.route - 1], 'stroke-width': 4 });
        text(legendX + 52, y + 6, item.label, sizeToFit(item.label, 440, 18, 16), theme.ink);
      });
    }
    if (data.figures) {
      heading(figuresX, 'EN CIFRAS', 'chart-box-outline');
      data.figures.forEach((item, i) => {
        const x = figuresX + i * 195;
        if (item.icon) icon(item.icon, x, top + 58, 28, theme.zones[2]);
        text(x + 40, top + 80, item.value, 24, theme.zones[2], { weight: 700 });
        text(x + 40, top + 104, item.label, sizeToFit(item.label, 150, 18, 15), theme.grey);
      });
    }
    if (data.limits) {
      heading(limitsX, 'LÍMITES CONOCIDOS', 'alert-circle-outline');
      data.limits.forEach((item, i) => {
        const y = top + 62 + i * 26;
        if (item.icon) icon(item.icon, limitsX, y - 14, 18, theme.accent);
        text(limitsX + 30, y, item.label, sizeToFit(item.label, geo.footer.right - 1240, 18, 16), theme.ink);
      });
    }
    const signature = [['github', data.author && `@${data.author}`], ['calendar-month-outline', data.date]]
      .filter(([, value]) => value);
    let x = right;
    for (const [name, value] of signature.reverse()) {
      text(x, top + 154, value, 14, theme.grey, { anchor: 'end' });
      x -= measure(value, 14) + 28;
      icon(name, x + 2, top + 139, 19, theme.grey);
      x -= 36;
    }
  }
}
