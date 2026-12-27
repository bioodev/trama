// Tipo `arquitectura`: lectura, validación y escritura en formato .trama.

import { layout } from '../poc/arquitectura-layout.js';
import { ICONS } from '../poc/icons.js';
import { THEMES } from '../poc/themes.js';

const ID_RE = /^[a-z0-9-]+$/;
const ROUTES = [1, 2, 3];
// Cabeceras de una sola línea: clave en .trama -> camino en el JSON.
const HEADERS = {
  id: 'id', titulo: 'title', subtitulo: 'subtitle', idioma: 'lang', tema: 'theme',
  icono: 'icon', autor: 'author', fecha: 'date'
};
// Líneas repetibles con campos separados por «|».
const LISTS = {
  insignia: { key: 'badges', fields: ['label', 'icon'] },
  leyenda: { key: 'legend', fields: ['route', 'label'] },
  cifra: { key: 'figures', fields: ['value', 'label', 'icon'] },
  limite: { key: 'limits', fields: ['label', 'icon'] }
};
// Propiedades indentadas de cada bloque: clave en .trama -> campo en el JSON.
const PROPS = {
  zone: { icono: 'icon', color: 'color', borde: 'border' },
  node: { detalle: 'detail', icono: 'icon', columna: 'column' },
  edge: { ruta: 'route', paso: 'step' }
};
const NUMERIC = new Set(['color', 'column', 'route']);

/**
 * Lee un documento .trama de tipo arquitectura.
 * Devuelve la misma forma que `parseTrama`: `{ ok, errors, warnings, data }`.
 */
export function parseArchitecture(text, { filename = 'archivo.trama', slug = '' } = {}) {
  const errors = [];
  const data = { id: slug, type: 'architecture', title: '', lang: 'es', zones: [], nodes: [], edges: [] };
  let block = null;

  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line === 'trama 1') return;
    const fail = (message) => errors.push(`${filename}:${index + 1}: ${message}: «${line}»`);

    if (/^\s/.test(raw)) {
      const prop = line.match(/^([a-z]+):\s*(.*)$/);
      const field = prop && block ? PROPS[block.kind][prop[1]] : null;
      if (!field) return fail('propiedad no reconocida');
      block.target[field] = NUMERIC.has(field) ? Number(prop[2]) : prop[2];
      return;
    }
    block = null;

    let match = line.match(/^zona\s+([a-z0-9-]+)\s*:\s*(.+)$/);
    if (match) {
      const zone = { id: match[1], label: match[2], color: 1 };
      data.zones.push(zone);
      block = { kind: 'zone', target: zone };
      return;
    }
    match = line.match(/^nodo\s+([a-z0-9-]+)\s+\[([a-z0-9-]+)\]\s+(.+)$/);
    if (match) {
      const node = { id: match[1], zone: match[2], label: match[3] };
      data.nodes.push(node);
      block = { kind: 'node', target: node };
      return;
    }
    match = line.match(/^([a-z0-9-]+)\s*->\s*([a-z0-9-]+)(?:\s*:\s*(.+))?$/);
    if (match) {
      const edge = { id: `e${data.edges.length + 1}`, from: match[1], to: match[2] };
      if (match[3]) edge.step = match[3];
      data.edges.push(edge);
      block = { kind: 'edge', target: edge };
      return;
    }
    match = line.match(/^([a-z]+):\s*(.*)$/);
    if (!match) return fail('línea no reconocida');
    const [, key, value] = match;
    if (key === 'tipo') return;
    if (key === 'fuente') data.source = { ...data.source, citation: value };
    else if (key === 'url') data.source = { ...data.source, url: value };
    else if (HEADERS[key]) data[HEADERS[key]] = value;
    else if (LISTS[key]) {
      const { key: list, fields } = LISTS[key];
      const values = value.split('|').map((part) => part.trim());
      const item = {};
      fields.forEach((field, i) => {
        if (values[i]) item[field] = field === 'route' ? Number(values[i]) : values[i];
      });
      (data[list] ||= []).push(item);
    } else fail('cabecera no reconocida');
  });

  // Los valores por defecto no se guardan, para que la ida y vuelta sea estable.
  for (const node of data.nodes) if (node.column === 1) delete node.column;

  const validation = validateArchitecture(data);
  errors.push(...validation.errors);
  return { ok: errors.length === 0, errors, warnings: validation.warnings, data };
}

function contrast(a, b) {
  const luminance = (hex) => [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Avisa de los colores que no llegan a 4,5:1 sobre el fondo. No los cambia. */
export function contrastWarnings(theme) {
  return [...new Set([theme.ink, theme.accent, ...theme.routes])]
    .filter((color) => contrast(color, theme.paper) < 4.5)
    .map((color) => `Poco contraste: ${color.toLowerCase()} sobre ${theme.paper.toLowerCase()} (${contrast(color, theme.paper).toFixed(1)}:1).`);
}

/** Comprueba referencias, sentido de las flechas, rutas e íconos. */
export function validateArchitecture(data) {
  const errors = [];
  const warnings = [];
  const zones = Array.isArray(data.zones) ? data.zones : [];
  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  const edges = Array.isArray(data.edges) ? data.edges : [];
  if (!data.title) errors.push('Falta "title".');
  if (!zones.length) errors.push('Falta al menos una zona.');
  if (!nodes.length) errors.push('Falta al menos un nodo.');
  if (!data.source?.citation) warnings.push('Falta "source.citation".');

  const checkIds = (items, what) => {
    const seen = new Set();
    for (const item of items) {
      if (!ID_RE.test(item.id || '')) errors.push(`${what}: id inválido «${item.id}».`);
      else if (seen.has(item.id)) errors.push(`${what}: id duplicado «${item.id}».`);
      if (!item.label) errors.push(`${what} ${item.id}: falta el texto.`);
      seen.add(item.id);
    }
  };
  checkIds(zones, 'Zona');
  checkIds(nodes, 'Nodo');

  // Posición de cada nodo en el orden de lectura: primero la zona, después la columna.
  const zoneIndex = new Map(zones.map((zone, i) => [zone.id, i]));
  const position = new Map();
  for (const node of nodes) {
    const column = node.column ?? 1;
    if (!zoneIndex.has(node.zone)) errors.push(`Nodo ${node.id}: la zona «${node.zone}» no existe.`);
    else if (!Number.isInteger(column) || column < 1 || column > 9) {
      errors.push(`Nodo ${node.id}: columna inválida.`);
    } else position.set(node.id, zoneIndex.get(node.zone) * 10 + column);
  }
  for (const zone of zones) {
    if (!ROUTES.includes(zone.color)) errors.push(`Zona ${zone.id}: color debe ser 1, 2 o 3.`);
  }
  const ids = new Set(nodes.map((node) => node.id));
  for (const edge of edges) {
    const name = `${edge.from} -> ${edge.to}`;
    for (const end of [edge.from, edge.to]) {
      if (!ids.has(end)) errors.push(`Flecha ${name}: el nodo «${end}» no existe.`);
    }
    if (edge.route !== undefined && !ROUTES.includes(edge.route)) errors.push(`Flecha ${name}: ruta debe ser 1, 2 o 3.`);
    if (position.has(edge.from) && position.has(edge.to) && position.get(edge.to) <= position.get(edge.from)) {
      errors.push(`Flecha ${name}: va hacia atrás o dentro de la misma columna.`);
    }
  }
  const iconed = [data, ...zones, ...nodes, ...(data.badges || []), ...(data.figures || []), ...(data.limits || [])];
  for (const { icon } of iconed) {
    if (icon && !Object.hasOwn(ICONS, icon)) warnings.push(`Ícono desconocido: ${icon}.`);
  }
  if (data.theme) {
    if (THEMES[data.theme]) warnings.push(...contrastWarnings(THEMES[data.theme]));
    else warnings.push(`Tema desconocido: ${data.theme}.`);
  }
  // La geometría solo se puede comprobar con referencias correctas.
  if (!errors.length) {
    try {
      layout(data);
    } catch (error) {
      errors.push(error.message);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Escribe el JSON canónico como .trama. Supone que ya fue validado. */
export function architectureToTrama(data) {
  const lines = ['trama 1'];
  const put = (key, value) => {
    if (value !== undefined && value !== '') lines.push(`${key}: ${value}`);
  };
  put('id', data.id);
  put('tipo', 'arquitectura');
  for (const [key, field] of Object.entries(HEADERS)) {
    if (key !== 'id' && !(field === 'lang' && data.lang === 'es')) put(key, data[field]);
  }
  put('fuente', data.source?.citation);
  put('url', data.source?.url);
  for (const [key, { key: list, fields }] of Object.entries(LISTS)) {
    for (const item of data[list] || []) {
      put(key, fields.map((field) => item[field] ?? '').join(' | ').replace(/(\s\|\s*)+$/, ''));
    }
  }
  const putProps = (item, kind) => {
    for (const [key, field] of Object.entries(PROPS[kind])) {
      if (item[field] !== undefined) lines.push(`  ${key}: ${item[field]}`);
    }
  };
  lines.push('');
  for (const zone of data.zones) {
    lines.push(`zona ${zone.id} : ${zone.label}`);
    putProps(zone, 'zone');
  }
  for (const node of data.nodes) {
    lines.push(`nodo ${node.id} [${node.zone}] ${node.label}`);
    putProps(node, 'node');
  }
  for (const edge of data.edges) {
    lines.push(`${edge.from} -> ${edge.to}${edge.step ? ` : ${edge.step}` : ''}`);
    putProps({ route: edge.route }, 'edge');
  }
  return `${lines.join('\n')}\n`;
}
