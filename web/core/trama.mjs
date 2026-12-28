// Núcleo del formato .trama y del JSON canónico de Trama.
// Sin dependencias: parser, validador, conversión y .trama <-> JSON.

import { architectureToTrama, parseArchitecture, validateArchitecture } from './arquitectura.mjs';

export const TYPES = {
  'conceptual-map': 'Mapa conceptual: jerarquía de 3 niveles con palabras de enlace.',
  'synoptic': 'Cuadro sinóptico: columnas por categoría y filas por subelemento.',
  'mind-map': 'Mapa mental radial: idea central y ramas con palabras clave.',
  'flow': 'Diagrama de flujo: nodos start/process/decision/end conectados.',
  'venn': 'Diagrama de Venn: 2 o 3 conjuntos con intersecciones.',
  'fishbone': 'Espina de pescado: problema, categorías y causas.',
  'timeline': 'Línea de tiempo: eventos ordenados con autor y obra opcional.',
  'comparison': 'Cuadro comparativo: columnas, criterios y celdas.',
  'architecture': 'Arquitectura: zonas, cajas con íconos y flechas de izquierda a derecha.'
};

const TIPO_TO_JSON = {
  'mapa-conceptual': 'conceptual-map',
  'mapa-mental': 'mind-map',
  'sinoptico': 'synoptic',
  'flujo': 'flow',
  'venn': 'venn',
  'espina': 'fishbone',
  'linea-de-tiempo': 'timeline',
  'comparativo': 'comparison',
  'arquitectura': 'architecture'
};

const JSON_TO_TIPO = {
  'conceptual-map': 'mapa-conceptual',
  'mind-map': 'mapa-mental',
  'synoptic': 'sinoptico',
  'flow': 'flujo',
  'venn': 'venn',
  'fishbone': 'espina',
  'timeline': 'linea-de-tiempo',
  'comparison': 'comparativo',
  'architecture': 'arquitectura'
};

const FLOW_KIND = { inicio: 'start', proceso: 'process', decision: 'decision', fin: 'end' };
const FLOW_CLASS = { start: 'inicio', process: 'proceso', decision: 'decision', end: 'fin' };
const CLASSES = {
  'conceptual-map': ['concepto', 'atributo'],
  'synoptic': ['concepto', 'atributo'],
  'flow': ['inicio', 'proceso', 'decision', 'fin']
};
const HEADER_KEYS = new Set(['id', 'tipo', 'estilo', 'titulo', 'subtitulo', 'fuente', 'url', 'idioma', 'rango', 'pie', 'footer']);
const STYLE_VALUES = ['compacta', 'normal', 'amplia'];
const DETAIL_KEYS = { def: 'definition', cita: 'citation', frase: 'quote' };
const ID_RE = /^[a-z0-9-]+$/;

export function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'mapa';
}

function uniqueId(base, used) {
  let id = base || 'nodo';
  let counter = 2;
  while (used.has(id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }
  used.add(id);
  return id;
}

function unescapeTrama(value) {
  const input = String(value ?? '');
  let out = '';
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '\\' && index + 1 < input.length) {
      out += input[index + 1];
      index += 1;
    } else {
      out += char;
    }
  }
  return out;
}

function escapeTrama(value, { arrow = false } = {}) {
  let out = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  out = out.replace(/\\/g, '\\\\').replace(/\*/g, '\\*').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
  if (arrow) out = out.replace(/->/g, '\\->');
  return out;
}

function lineError(filename, line, value, message, suggestion = '') {
  const shown = value === undefined || value === null || value === ''
    ? ''
    : ` -> "${String(value).replace(/"/g, '\\"')}"`;
  const hint = suggestion ? ` (¿"${suggestion}"?)` : '';
  return `${filename}:${line}${shown}: ${message}${hint}`;
}

function headerError(filename, key, message) {
  return `${filename}: cabecera -> "${key}": ${message}`;
}

function closestId(value, candidates) {
  const source = String(value || '');
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const target = String(candidate);
    const rows = target.length + 1;
    const cols = source.length + 1;
    const table = Array.from({ length: rows }, () => new Array(cols).fill(0));
    for (let row = 0; row < rows; row += 1) table[row][0] = row;
    for (let col = 0; col < cols; col += 1) table[0][col] = col;
    for (let row = 1; row < rows; row += 1) {
      for (let col = 1; col < cols; col += 1) {
        const cost = target[row - 1] === source[col - 1] ? 0 : 1;
        table[row][col] = Math.min(
          table[row - 1][col] + 1,
          table[row][col - 1] + 1,
          table[row - 1][col - 1] + cost
        );
      }
    }
    const distance = table[rows - 1][cols - 1];
    if (distance < bestDistance) {
      bestDistance = distance;
      best = target;
    }
  }
  return bestDistance <= 2 ? best : null;
}

function findLastUnescapedArrow(value) {
  const text = String(value);
  let index = -1;
  let cursor = 0;
  while (cursor < text.length) {
    const found = text.indexOf(' -> ', cursor);
    if (found === -1) break;
    let backslashes = 0;
    for (let back = found - 1; back >= 0 && text[back] === '\\'; back -= 1) backslashes += 1;
    if (backslashes % 2 === 0) index = found;
    cursor = found + 4;
  }
  return index;
}

function pushWarningText(warnings, where, label) {
  if (typeof label === 'string' && label.length > 60) {
    warnings.push(`${where}: etiqueta de ${label.length} caracteres (>60).`);
  }
}

export function parseOutline(text, type = 'conceptual-map', slug = '') {
  const errors = [];
  const warnings = [];
  const nodes = [];
  const edges = [];
  const used = new Set();
  const stack = [];
  let lastNode = null;
  let title = '';
  let subtitle = '';
  let citation = '';
  let roots = 0;
  const lines = String(text || '').split(/\r?\n/);

  lines.forEach((raw, index) => {
    const lineNumber = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '---') return;

    if (trimmed.startsWith('## ')) {
      subtitle = trimmed.slice(3).trim();
      return;
    }
    if (trimmed.startsWith('# ')) {
      title = trimmed.slice(2).trim();
      return;
    }
    if (trimmed.startsWith('> ')) {
      citation = trimmed.slice(2).trim();
      return;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const indent = raw.length - raw.trimStart().length;
      const level = Math.floor(indent / 2);
      if (level > 2) {
        errors.push(`Línea ${lineNumber}: nivel ${level}; el máximo es 2 (tres niveles).`);
        return;
      }
      const body = trimmed.replace(/^[-*]\s+/, '');
      let label = body;
      let relation = '';
      const separator = body.lastIndexOf('|');
      if (separator > 0) {
        label = body.slice(0, separator).trim();
        relation = body.slice(separator + 1).trim();
      }
      if (!label) {
        errors.push(`Línea ${lineNumber}: nodo sin etiqueta.`);
        return;
      }
      const id = uniqueId(slugify(label), used);
      const node = {
        id,
        label,
        level,
        kind: level === 0 ? 'root' : level === 1 ? 'concept' : 'attribute'
      };
      if (level === 0) {
        roots += 1;
        if (roots > 1) {
          errors.push(`Línea ${lineNumber}: hay más de una raíz.`);
        }
        stack.length = 0;
      } else {
        const parent = stack[level - 1];
        if (!parent) {
          errors.push(`Línea ${lineNumber}: «${label}» no tiene padre en el nivel ${level - 1}.`);
          return;
        }
        if (!relation) {
          warnings.push(`Línea ${lineNumber}: «${label}» no tiene relación después de "|".`);
        }
        edges.push({
          id: `e${edges.length + 1}`,
          from: parent.id,
          to: id,
          label: relation,
          relation: 'relates'
        });
      }
      stack[level] = node;
      lastNode = node;
      nodes.push(node);
      return;
    }
    if (/^[=@\"']/.test(trimmed)) {
      if (!lastNode) {
        errors.push(`Línea ${lineNumber}: detalle sin nodo anterior.`);
        return;
      }
      const symbol = trimmed[0];
      const value = trimmed.slice(1).trim();
      lastNode.details = lastNode.details || { definition: '', citation: '', quote: '' };
      if (symbol === '=') lastNode.details.definition = value;
      else if (symbol === '@') lastNode.details.citation = value;
      else lastNode.details.quote = value;
      return;
    }
    warnings.push(`Línea ${lineNumber}: no se reconoce «${trimmed.slice(0, 40)}».`);
  });

  if (!title) warnings.push('Falta el título ("# Título").');
  if (!citation) warnings.push('Falta la fuente ("> cita").');
  if (!roots) errors.push('Falta el nodo raíz (línea "- Label" sin sangría).');

  const data = {
    id: slug ? slugify(slug) : slugify(title || 'mapa'),
    type: type === 'synoptic' ? 'synoptic' : 'conceptual-map',
    title: title || 'Sin título',
    subtitle,
    lang: 'es',
    theme: 'editorial',
    canvas: { aspect: '16:9', margin: 96 },
    nodes,
    edges,
    source: { citation, url: '' }
  };
  if (!nodes.some((node) => node.level === 2) && type !== 'synoptic') {
    warnings.push('El esquema no tiene nodos de nivel 2.');
  }
  return { data, errors, warnings };
}

export function checkHierarchy(nodes, edges) {
  const errors = [];
  const byId = new Map();
  for (const node of nodes) {
    if (!node.id) continue;
    if (byId.has(node.id)) errors.push(`Id duplicado: ${node.id}.`);
    byId.set(node.id, node);
  }
  const incoming = new Map(nodes.map((node) => [node.id, []]));
  const outgoing = new Map(nodes.map((node) => [node.id, []]));
  for (const edge of edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) {
      errors.push(`Arista ${edge.id}: nodo inexistente (${edge.from} → ${edge.to}).`);
      continue;
    }
    incoming.get(edge.to).push(edge.from);
    outgoing.get(edge.from).push(edge.to);
  }
  const roots = nodes.filter((node) => incoming.get(node.id)?.length === 0);
  if (roots.length !== 1) {
    errors.push(`Se espera una raíz (level 0) y hay ${roots.length}.`);
  }
  for (const node of nodes) {
    const parents = incoming.get(node.id) || [];
    if (node.id !== roots[0]?.id && parents.length !== 1) {
      errors.push(`Nodo ${node.id} tiene ${parents.length} padres (debe tener 1).`);
    }
  }
  const levels = new Map();
  if (roots.length === 1) {
    levels.set(roots[0].id, 0);
    const queue = [roots[0].id];
    while (queue.length) {
      const id = queue.shift();
      for (const child of outgoing.get(id) || []) {
        if (levels.has(child)) continue;
        levels.set(child, levels.get(id) + 1);
        queue.push(child);
      }
    }
  }
  for (const node of nodes) {
    const expected = levels.get(node.id);
    if (expected === undefined) {
      errors.push(`Nodo ${node.id} inalcanzable.`);
      continue;
    }
    if (expected > 2) errors.push(`Nodo ${node.id}: nivel ${expected}; máximo 2.`);
    if (node.level !== undefined && node.level !== expected) {
      errors.push(`Nodo ${node.id}: level ${node.level}, se espera ${expected}.`);
    }
  }
  return { errors, levels };
}

function validateLabelWarnings(warnings, nodes, field = 'label') {
  for (const node of nodes) pushWarningText(warnings, `Nodo ${node.id || '?'}`, node[field]);
}

export function validateData(data) {
  const errors = [];
  const warnings = [];
  if (!data || typeof data !== 'object') {
    return { ok: false, errors: ['El JSON está vacío o no es un objeto.'], warnings };
  }
  const type = data.type;
  if (type === 'architecture') return validateArchitecture(data);
  if (!type) errors.push('Falta "type".');
  else if (!TYPES[type]) errors.push(`Tipo desconocido: ${type}.`);
  if (!data.title) errors.push('Falta "title".');
  if (Object.prototype.hasOwnProperty.call(data, 'style') && !STYLE_VALUES.includes(data.style)) {
    errors.push(`Estilo inválido: ${String(data.style)}; valores válidos: ${STYLE_VALUES.join(', ')}.`);
  }
  if (Object.prototype.hasOwnProperty.call(data, 'footer') && (typeof data.footer !== 'string' || !data.footer.trim())) {
    errors.push('footer inválido: debe ser texto no vacío.');
  }
  if (!data.source?.citation) warnings.push('Falta "source.citation".');

  if (type === 'conceptual-map' || type === 'synoptic') {
    const nodes = Array.isArray(data.nodes) ? data.nodes : [];
    const edges = Array.isArray(data.edges) ? data.edges : [];
    const ids = new Set();
    for (const node of nodes) {
      if (!node.id) errors.push('Nodo sin id.');
      else if (ids.has(node.id)) errors.push(`Id duplicado: ${node.id}.`);
      ids.add(node.id);
      if (!node.label) errors.push(`Nodo ${node.id} sin label.`);
      if (![0, 1, 2].includes(node.level)) errors.push(`Nodo ${node.id}: level ${node.level} fuera de 0..2.`);
      pushWarningText(warnings, `Nodo ${node.id}`, node.label);
    }
    const hierarchy = checkHierarchy(nodes, edges);
    errors.push(...hierarchy.errors);
    for (const edge of edges) {
      if (type === 'conceptual-map' && !edge.label) {
        errors.push(`Arista ${edge.id} sin palabra de enlace (obligatoria en mapa conceptual).`);
      }
    }
    const leaves = nodes.filter((node) => node.level === 2).length;
    if (leaves > 10) warnings.push(`${leaves} nodos hoja: en el mapa 2D pueden salir del lienzo.`);
    const withDetails = nodes.filter((node) => node.details).length;
    if (withDetails > 0) {
      for (const node of nodes) if (!node.details) warnings.push(`Nodo ${node.id} sin details (otros nodos del mapa sí tienen).`);
    }
  } else if (type === 'flow') {
    const nodes = Array.isArray(data.nodes) ? data.nodes : [];
    const edges = Array.isArray(data.edges) ? data.edges : [];
    const ids = new Set();
    const kinds = new Set(['start', 'process', 'decision', 'end']);
    for (const node of nodes) {
      if (!node.id) errors.push('Nodo sin id.');
      else if (ids.has(node.id)) errors.push(`Id duplicado: ${node.id}.`);
      ids.add(node.id);
      if (!node.label) errors.push(`Nodo ${node.id} sin label.`);
      if (!kinds.has(node.kind)) errors.push(`Nodo ${node.id}: kind inválido (${node.kind}).`);
      pushWarningText(warnings, `Nodo ${node.id}`, node.label);
    }
    const starts = nodes.filter((node) => node.kind === 'start');
    if (starts.length !== 1) errors.push(`El flujo necesita exactamente un inicio y tiene ${starts.length}.`);
    if (!nodes.some((node) => node.kind === 'end')) errors.push('El flujo necesita al menos un fin.');
    const outgoing = new Map(nodes.map((node) => [node.id, []]));
    for (const edge of edges) {
      if (!ids.has(edge.from) || !ids.has(edge.to)) {
        errors.push(`Arista ${edge.id}: nodo inexistente (${edge.from} → ${edge.to}).`);
        continue;
      }
      outgoing.get(edge.from).push(edge.to);
    }
    if (starts.length > 0) {
      const seen = new Set([starts[0].id]);
      const queue = [starts[0].id];
      while (queue.length) {
        const id = queue.shift();
        for (const target of outgoing.get(id) || []) {
          if (!seen.has(target)) {
            seen.add(target);
            queue.push(target);
          }
        }
      }
      for (const node of nodes) {
        if (!seen.has(node.id)) warnings.push(`Nodo ${node.id} inalcanzable desde el inicio.`);
      }
    }
    for (const node of nodes.filter((item) => item.kind === 'decision')) {
      const out = outgoing.get(node.id)?.length || 0;
      if (out < 2) warnings.push(`Decisión ${node.id} con ${out} salida(s); suele tener 2.`);
    }
  } else if (type === 'mind-map') {
    if (!data.root) errors.push('Falta "root".');
    const branches = Array.isArray(data.branches) ? data.branches : [];
    if (branches.length < 2) errors.push('El mapa mental necesita al menos 2 ramas.');
    if (branches.length > 6) warnings.push(`${branches.length} ramas: más de 6 pueden solaparse.`);
    for (const branch of branches) {
      if (!branch.label) errors.push('Rama sin label.');
      if (!Array.isArray(branch.children)) errors.push(`Rama ${branch.label} sin children.`);
      else {
        if (branch.children.length > 4) warnings.push(`Rama ${branch.label} con ${branch.children.length} hijos; más de 4 pueden cruzarse.`);
        for (const child of branch.children) pushWarningText(warnings, `Hoja ${branch.label}`, child);
      }
      pushWarningText(warnings, `Rama ${branch.label}`, branch.label);
    }
  } else if (type === 'venn') {
    const sets = Array.isArray(data.sets) ? data.sets : [];
    if (sets.length < 2 || sets.length > 3) errors.push(`Venn necesita 2 o 3 conjuntos y tiene ${sets.length}.`);
    const expected = ['a', 'b', 'c'].slice(0, sets.length);
    const setIds = new Set();
    sets.forEach((set, index) => {
      if (!set.label) errors.push('Conjunto sin label.');
      if (!set.id) errors.push('Conjunto sin id.');
      else if (setIds.has(set.id)) errors.push(`Id de conjunto duplicado: ${set.id}.`);
      setIds.add(set.id);
      if (expected[index] && set.id !== expected[index]) {
        errors.push(`Conjunto ${index + 1}: id "${set.id}" no permitido; se espera "${expected[index]}".`);
      }
      pushWarningText(warnings, `Conjunto ${set.id}`, set.label);
    });
    const regions = new Set();
    for (const intersection of data.intersections || []) {
      const region = String(intersection.region || '');
      if (!intersection.label) errors.push(`Región ${region || '?'} sin etiqueta.`);
      if (!/^[abc]+$/.test(region) || region.length < 2 || region.length > 3 || new Set(region).size !== region.length) {
        errors.push(`Región inválida: "${region}".`);
      } else {
        const ordered = sets.map((set) => set.id).filter((id) => region.includes(id)).join('');
        if (ordered !== region) errors.push(`Región "${region}" fuera de orden; se espera "${ordered}".`);
      }
      if (regions.has(region)) errors.push(`Región duplicada: "${region}".`);
      regions.add(region);
      pushWarningText(warnings, `Región ${region}`, intersection.label);
    }
    if ((data.intersections || []).length === 0) warnings.push('Venn sin cruces.');
  } else if (type === 'fishbone') {
    if (!data.problem) errors.push('Falta "problem".');
    const categories = Array.isArray(data.categories) ? data.categories : [];
    if (categories.length < 2) errors.push('La espina necesita al menos 2 categorías.');
    if (categories.length > 4) warnings.push(`${categories.length} categorías: más de 4 pueden apretarse.`);
    for (const category of categories) {
      if (!category.name) errors.push('Categoría sin name.');
      if (!Array.isArray(category.causes)) errors.push(`Categoría ${category.name} sin causes.`);
      else {
        if (category.causes.length > 3) warnings.push(`Categoría ${category.name} con ${category.causes.length} causas; más de 3 pueden cruzarse.`);
        for (const cause of category.causes) pushWarningText(warnings, `Causa ${category.name}`, cause);
      }
      pushWarningText(warnings, `Categoría ${category.name}`, category.name);
    }
  } else if (type === 'timeline') {
    const events = Array.isArray(data.events) ? data.events : [];
    if (events.length === 0) errors.push('La línea de tiempo necesita al menos un evento.');
    const validYear = (year) => Number.isInteger(year) && year >= 1000 && year <= 9999;
    let range = null;
    if (data.range !== undefined) {
      if (!data.range || typeof data.range !== 'object') {
        errors.push('El rango debe ser un objeto con start, end y step.');
      } else {
        const start = data.range.start;
        const end = data.range.end;
        const step = data.range.step === undefined ? 10 : data.range.step;
        if (!validYear(start) || !validYear(end)) {
          errors.push('El rango necesita años enteros de cuatro cifras en start y end.');
        } else if (start >= end) {
          errors.push('El inicio del rango debe ser menor que el fin.');
        } else {
          range = { start, end };
        }
        if (!Number.isInteger(step) || step <= 0) {
          errors.push('El paso del rango debe ser un entero positivo.');
        }
      }
    }
    for (const event of events) {
      if (!validYear(event.year)) errors.push(`Evento con año inválido: ${event.year}.`);
      if (!event.author) errors.push(`Evento ${event.year} sin author.`);
      if (event.work !== undefined && typeof event.work !== 'string') {
        errors.push(`Evento ${event.year}: work debe ser texto.`);
      }
      if (range && validYear(event.year) && (event.year < range.start || event.year > range.end)) {
        errors.push(`Evento ${event.year} fuera del rango ${range.start}-${range.end}.`);
      }
      pushWarningText(warnings, `Evento ${event.year}`, event.author);
    }
  } else if (type === 'comparison') {
    const columns = Array.isArray(data.columns) ? data.columns : [];
    const rows = Array.isArray(data.rows) ? data.rows : [];
    if (columns.length < 2) errors.push('El comparativo necesita al menos 2 columnas.');
    columns.forEach((column, index) => {
      if (typeof column !== 'string' || !column) errors.push(`Columna ${index + 1} sin etiqueta.`);
      pushWarningText(warnings, `Columna ${index + 1}`, column);
    });
    if (rows.length === 0) errors.push('El comparativo necesita al menos una fila.');
    rows.forEach((row, index) => {
      if (!row.criterion) errors.push(`Fila ${index + 1} sin criterion.`);
      if (!Array.isArray(row.cells)) {
        errors.push(`Fila ${index + 1} sin cells.`);
      } else if (row.cells.length !== columns.length) {
        errors.push(`Fila ${index + 1}: ${row.cells.length} celdas; se esperaban ${columns.length}.`);
      } else if (row.cells.some((cell) => typeof cell !== 'string' || !cell)) {
        errors.push(`Fila ${index + 1}: todas las celdas deben tener texto.`);
      }
      pushWarningText(warnings, `Criterio ${index + 1}`, row.criterion);
    });
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function parseTrama(text, options = {}) {
  const filename = options.filename || 'archivo.trama';
  const slugArg = options.slug || '';
  const errors = [];
  const warnings = [];
  let source = String(text ?? '');
  if (source.charCodeAt(0) === 0xFEFF) source = source.slice(1);
  if (/^tipo:\s*arquitectura\s*$/m.test(source)) {
    return parseArchitecture(source, { filename, slug: slugArg });
  }
  const lines = source.split(/\r?\n/);

  const header = {};
  let started = false;
  let inBody = false;
  let type = null;
  const state = {
    nodes: [],
    edges: [],
    root: null,
    branches: [],
    leaves: [],
    sets: [],
    intersections: [],
    problem: null,
    categories: [],
    events: [],
    elements: [],
    criteria: [],
    values: new Map()
  };
  const ids = new Set();
  const branchIds = new Map();
  const leafIds = new Set();
  const setIds = new Map();
  const categoryIds = new Map();
  const elementIds = new Map();
  const criterionIds = new Map();
  let last = null;
  let rawTipo = null;

  const fail = (line, value, message, suggestion = '') => {
    errors.push(lineError(filename, line, value, message, suggestion));
  };
  const isType = (...allowed) => !type || allowed.includes(type);

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) continue;

    if (!started) {
      if (trimmed === 'trama 1') {
        started = true;
        continue;
      }
      fail(line, trimmed, 'se espera "trama 1" como primera instrucción');
      started = true;
    }

    if (!inBody) {
      const headerMatch = trimmed.match(/^([a-z]+):\s*(.*)$/);
      if (headerMatch && HEADER_KEYS.has(headerMatch[1])) {
        const key = headerMatch[1];
        const value = unescapeTrama(headerMatch[2].trim());
        if (Object.prototype.hasOwnProperty.call(header, key)) {
          fail(line, key, 'cabecera duplicada');
          continue;
        }
        header[key] = value;
        if (key === 'tipo') {
          rawTipo = value;
          type = TIPO_TO_JSON[value] || null;
          if (!type) {
            fail(line, value, 'tipo desconocido', closestId(value, Object.keys(TIPO_TO_JSON)));
          }
        } else if (key === 'estilo' && !STYLE_VALUES.includes(value)) {
          fail(
            line,
            value,
            `estilo inválido; valores válidos: ${STYLE_VALUES.join(', ')}`,
            closestId(value, STYLE_VALUES)
          );
        }
        continue;
      }
      if (headerMatch) {
        fail(line, headerMatch[1], 'cabecera desconocida');
        continue;
      }
      inBody = true;
    }

    const detailMatch = trimmed.match(/^(def|cita|frase|nota|color|relacion|obra):\s*(.*)$/);
    if (detailMatch) {
      const key = detailMatch[1];
      const value = unescapeTrama(detailMatch[2].trim());
      if (key === 'obra') {
        if (!last || last.kind !== 'evento') {
          fail(line, value.slice(0, 30), 'obra fuera de contexto; se espera después de un evento');
          continue;
        }
        if (last.keys.has('obra')) {
          fail(line, 'obra', 'detalle duplicado');
          continue;
        }
        last.keys.add('obra');
        last.event.work = value;
        continue;
      }
      if (['def', 'cita', 'frase'].includes(key)) {
        if (!last || last.kind !== 'nodo') {
          fail(line, value.slice(0, 30), 'detalle fuera de contexto; se espera después de un nodo');
          continue;
        }
        if (last.keys.has(key)) {
          fail(line, key, 'detalle duplicado');
          continue;
        }
        last.keys.add(key);
        last.node._details = last.node._details || { definition: '', citation: '', quote: '' };
        last.node._details[DETAIL_KEYS[key]] = value;
        continue;
      }
      if (key === 'nota') {
        if (!last || last.kind !== 'conjunto') {
          fail(line, value.slice(0, 30), 'nota fuera de contexto; se espera después de un conjunto');
          continue;
        }
        if (last.keys.has('nota')) {
          fail(line, 'nota', 'detalle duplicado');
          continue;
        }
        last.keys.add('nota');
        last.set.note = value;
        continue;
      }
      if (key === 'color') {
        if (!last || last.kind !== 'rama') {
          fail(line, value, 'color fuera de contexto; se espera después de una rama');
          continue;
        }
        if (last.keys.has('color')) {
          fail(line, 'color', 'detalle duplicado');
          continue;
        }
        if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
          fail(line, value, 'color inválido; se espera #RRGGBB');
          continue;
        }
        last.keys.add('color');
        last.branch.color = value;
        continue;
      }
      if (key === 'relacion') {
        if (!last || last.kind !== 'edge') {
          fail(line, value, 'relación fuera de contexto; se espera después de una arista');
          continue;
        }
        if (last.keys.has('relacion')) {
          fail(line, 'relacion', 'detalle duplicado');
          continue;
        }
        if (!value) {
          fail(line, value, 'relación vacía');
          continue;
        }
        last.keys.add('relacion');
        last.edge.relation = value;
        continue;
      }
    }

    const edgeMatch = trimmed.match(/^([a-z0-9-]+)\s+->\s+([a-z0-9-]+)(?:\s*:\s*([\s\S]*))?$/);
    if (edgeMatch) {
      if (!isType('conceptual-map', 'synoptic', 'flow')) {
        fail(line, '->', 'arista no permitida para este tipo');
        continue;
      }
      const from = edgeMatch[1];
      const to = edgeMatch[2];
      const labelRaw = edgeMatch[3] === undefined ? null : unescapeTrama(edgeMatch[3].trim());
      const edge = {
        id: `e${state.edges.length + 1}`,
        from,
        to,
        label: labelRaw,
        relation: null
      };
      state.edges.push(edge);
      last = { kind: 'edge', edge, keys: new Set() };
      continue;
    }

    if (trimmed.startsWith('nodo') && (trimmed === 'nodo' || /^nodo\s/.test(trimmed))) {
      if (!isType('conceptual-map', 'synoptic', 'flow')) {
        fail(line, 'nodo', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^nodo\s+(\S+)(?:\s+([\s\S]*))?$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción nodo incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (ids.has(id)) {
        fail(line, id, 'id duplicado');
        continue;
      }
      let rest = (match[2] || '').trim();
      let cls = null;
      if (rest.startsWith('[')) {
        const close = rest.indexOf(']');
        if (close < 0) {
          fail(line, rest.slice(0, 20), 'clase sin cerrar');
          continue;
        }
        const token = rest.slice(1, close).trim();
        const allowed = type ? (CLASSES[type] || null) : null;
        if (!allowed) {
          fail(line, token, 'clase no permitida para este tipo');
          continue;
        }
        if (!allowed.includes(token)) {
          fail(line, token, 'clase desconocida', closestId(token, allowed));
          continue;
        }
        cls = token;
        rest = rest.slice(close + 1).trim();
      }
      if (!rest) {
        fail(line, id, 'nodo sin etiqueta');
        continue;
      }
      const label = unescapeTrama(rest);
      if (!label) {
        fail(line, id, 'nodo sin etiqueta');
        continue;
      }
      const node = { id, label, class: cls, _details: null };
      state.nodes.push(node);
      ids.add(id);
      last = { kind: 'nodo', node, keys: new Set() };
      continue;
    }

    if (trimmed === 'raiz' || /^raiz\s/.test(trimmed)) {
      if (!isType('mind-map')) {
        fail(line, 'raiz', 'palabra clave no permitida para este tipo');
        continue;
      }
      const value = trimmed.slice(4).trim();
      if (!value) {
        fail(line, 'raiz', 'raíz sin etiqueta');
        continue;
      }
      if (state.root !== null) {
        fail(line, 'raiz', 'raíz duplicada');
        continue;
      }
      state.root = unescapeTrama(value);
      last = { kind: 'raiz', keys: new Set() };
      continue;
    }

    if (trimmed === 'rama' || /^rama\s/.test(trimmed)) {
      if (!isType('mind-map')) {
        fail(line, 'rama', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^rama\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción rama incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (ids.has(id)) {
        fail(line, id, 'id duplicado');
        continue;
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, id, 'rama sin etiqueta');
        continue;
      }
      const branch = { id, label, children: [], color: null, _details: null, _keys: new Set() };
      state.branches.push(branch);
      branchIds.set(id, branch);
      ids.add(id);
      last = { kind: 'rama', branch, keys: branch._keys };
      continue;
    }

    if (trimmed === 'hoja' || /^hoja\s/.test(trimmed)) {
      if (!isType('mind-map')) {
        fail(line, 'hoja', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^hoja\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción hoja incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (leafIds.has(id) || ids.has(id)) {
        fail(line, id, 'id duplicado');
        continue;
      }
      const rest = match[2];
      const arrow = findLastUnescapedArrow(rest);
      if (arrow < 0) {
        fail(line, rest.slice(0, 30), 'hoja sin " -> rama"');
        continue;
      }
      const label = unescapeTrama(rest.slice(0, arrow).trim());
      const parentId = rest.slice(arrow + 4).trim();
      if (!label) {
        fail(line, id, 'hoja sin etiqueta');
        continue;
      }
      if (!branchIds.has(parentId)) {
        fail(line, parentId, 'rama inexistente', closestId(parentId, [...branchIds.keys()]));
        continue;
      }
      leafIds.add(id);
      const leaf = { id, label, parentId };
      state.leaves.push(leaf);
      branchIds.get(parentId).children.push(label);
      last = { kind: 'hoja', keys: new Set() };
      continue;
    }

    if (trimmed === 'conjunto' || /^conjunto\s/.test(trimmed)) {
      if (!isType('venn')) {
        fail(line, 'conjunto', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^conjunto\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción conjunto incompleta');
        continue;
      }
      const id = match[1];
      if (!/^[abc]$/.test(id)) {
        fail(line, id, 'id de conjunto inválido; usa a, b o c');
        continue;
      }
      if (setIds.has(id)) {
        fail(line, id, 'id de conjunto duplicado');
        continue;
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, id, 'conjunto sin etiqueta');
        continue;
      }
      const set = { id, label, note: null, _keys: new Set() };
      state.sets.push(set);
      setIds.set(id, set);
      last = { kind: 'conjunto', set, keys: set._keys };
      continue;
    }

    if (trimmed === 'cruce' || /^cruce\s/.test(trimmed)) {
      if (!isType('venn')) {
        fail(line, 'cruce', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^cruce\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción cruce incompleta');
        continue;
      }
      const parts = match[1].split(',');
      if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^[abc]$/.test(part))) {
        fail(line, match[1], 'cruce inválido; usa 2 o 3 ids separados por coma');
        continue;
      }
      const unique = new Set(parts);
      if (unique.size !== parts.length) {
        fail(line, match[1], 'ids repetidos en cruce');
        continue;
      }
      for (const part of parts) {
        if (!setIds.has(part)) {
          fail(line, part, 'conjunto inexistente', closestId(part, [...setIds.keys()]));
        }
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, match[1], 'cruce sin etiqueta');
        continue;
      }
      state.intersections.push({ ids: parts, label });
      last = { kind: 'cruce', keys: new Set() };
      continue;
    }

    if (trimmed === 'problema' || /^problema\s/.test(trimmed)) {
      if (!isType('fishbone')) {
        fail(line, 'problema', 'palabra clave no permitida para este tipo');
        continue;
      }
      const value = trimmed.slice(8).trim();
      if (!value) {
        fail(line, 'problema', 'problema sin etiqueta');
        continue;
      }
      if (state.problem !== null) {
        fail(line, 'problema', 'problema duplicado');
        continue;
      }
      state.problem = unescapeTrama(value);
      last = { kind: 'problema', keys: new Set() };
      continue;
    }

    if (trimmed === 'categoria' || /^categoria\s/.test(trimmed)) {
      if (!isType('fishbone')) {
        fail(line, 'categoria', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^categoria\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción categoria incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (categoryIds.has(id)) {
        fail(line, id, 'id de categoría duplicado');
        continue;
      }
      const name = unescapeTrama(match[2].trim());
      if (!name) {
        fail(line, id, 'categoría sin nombre');
        continue;
      }
      const category = { id, name, causes: [] };
      state.categories.push(category);
      categoryIds.set(id, category);
      last = { kind: 'categoria', keys: new Set() };
      continue;
    }

    if (trimmed === 'causa' || /^causa\s/.test(trimmed)) {
      if (!isType('fishbone')) {
        fail(line, 'causa', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^causa\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción causa incompleta');
        continue;
      }
      const categoryId = match[1];
      const category = categoryIds.get(categoryId);
      if (!category) {
        fail(line, categoryId, 'categoría inexistente', closestId(categoryId, [...categoryIds.keys()]));
        continue;
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, categoryId, 'causa sin etiqueta');
        continue;
      }
      category.causes.push(label);
      last = { kind: 'causa', keys: new Set() };
      continue;
    }

    if (trimmed === 'evento' || /^evento\s/.test(trimmed)) {
      if (!isType('timeline')) {
        fail(line, 'evento', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^evento\s+(\S+)(?:\s+([\s\S]+))?$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción evento incompleta');
        continue;
      }
      const yearText = match[1];
      if (!/^[0-9]{4}$/.test(yearText)) {
        fail(line, yearText, 'año inválido; usa un entero de cuatro cifras');
        continue;
      }
      const author = unescapeTrama((match[2] || '').trim());
      if (!author) {
        fail(line, yearText, 'evento sin autor');
        continue;
      }
      const event = { year: Number(yearText), author, work: '' };
      state.events.push(event);
      last = { kind: 'evento', event, keys: new Set() };
      continue;
    }

    if (trimmed === 'elemento' || /^elemento\s/.test(trimmed)) {
      if (!isType('comparison')) {
        fail(line, 'elemento', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^elemento\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción elemento incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (ids.has(id)) {
        fail(line, id, 'id duplicado');
        continue;
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, id, 'elemento sin etiqueta');
        continue;
      }
      const element = { id, label };
      state.elements.push(element);
      elementIds.set(id, element);
      ids.add(id);
      last = { kind: 'elemento', keys: new Set() };
      continue;
    }

    if (trimmed === 'criterio' || /^criterio\s/.test(trimmed)) {
      if (!isType('comparison')) {
        fail(line, 'criterio', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^criterio\s+(\S+)\s+([\s\S]+)$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción criterio incompleta');
        continue;
      }
      const id = match[1];
      if (!ID_RE.test(id)) {
        fail(line, id, 'id inválido; usa minúsculas, números y guiones');
        continue;
      }
      if (ids.has(id)) {
        fail(line, id, 'id duplicado');
        continue;
      }
      const label = unescapeTrama(match[2].trim());
      if (!label) {
        fail(line, id, 'criterio sin etiqueta');
        continue;
      }
      const criterion = { id, label };
      state.criteria.push(criterion);
      criterionIds.set(id, criterion);
      ids.add(id);
      last = { kind: 'criterio', keys: new Set() };
      continue;
    }

    if (trimmed === 'valor' || /^valor\s/.test(trimmed)) {
      if (!isType('comparison')) {
        fail(line, 'valor', 'palabra clave no permitida para este tipo');
        continue;
      }
      const match = trimmed.match(/^valor\s+(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/);
      if (!match) {
        fail(line, trimmed.slice(0, 30), 'instrucción valor incompleta');
        continue;
      }
      const elementId = match[1];
      const criterionId = match[2];
      const text = unescapeTrama((match[3] || '').trim());
      if (!elementIds.has(elementId)) {
        fail(line, elementId, 'elemento inexistente o todavía no declarado', closestId(elementId, [...elementIds.keys()]));
      }
      if (!criterionIds.has(criterionId)) {
        fail(line, criterionId, 'criterio inexistente o todavía no declarado', closestId(criterionId, [...criterionIds.keys()]));
      }
      if (!elementIds.has(elementId) || !criterionIds.has(criterionId)) continue;
      if (!text) {
        fail(line, `${elementId} ${criterionId}`, 'valor sin texto');
        continue;
      }
      const key = `${elementId}:${criterionId}`;
      if (state.values.has(key)) {
        fail(line, key, 'valor duplicado para el elemento y criterio');
        continue;
      }
      state.values.set(key, text);
      last = { kind: 'valor', keys: new Set() };
      continue;
    }

    fail(line, trimmed.slice(1, 31), 'palabra clave desconocida');
  }

  if (!started) errors.push(`${filename}: falta la línea "trama 1".`);
  if (!rawTipo) errors.push(headerError(filename, 'tipo', 'falta "tipo:".'));
  if (!header.titulo) errors.push(headerError(filename, 'titulo', 'falta "titulo:".'));
  if (header.id && !ID_RE.test(header.id)) errors.push(headerError(filename, 'id', 'id inválido; usa minúsculas, números y guiones'));

  if (!type) {
    return { ok: false, errors, warnings, data: null };
  }
  if (Object.prototype.hasOwnProperty.call(header, 'rango') && type !== 'timeline') {
    errors.push(headerError(filename, 'rango', 'cabecera solo permitida en línea de tiempo'));
  }

  const data = buildTramaData(state, type, header, slugArg, errors, warnings, filename);
  const validation = validateData(data);
  const allErrors = [...new Set([...errors, ...validation.errors])];
  const allWarnings = [...new Set([...warnings, ...validation.warnings])];
  return { ok: allErrors.length === 0, errors: allErrors, warnings: allWarnings, data };
}

function buildTramaData(state, type, header, slugArg, errors, warnings, filename) {
  const data = {
    id: header.id || slugArg || slugify(header.titulo || 'mapa'),
    type,
    title: header.titulo || '',
    subtitle: header.subtitulo || '',
    lang: header.idioma || 'es',
    theme: 'editorial',
    source: { citation: header.fuente || '', url: header.url || '' }
  };
  if (Object.prototype.hasOwnProperty.call(header, 'estilo')) data.style = header.estilo;
  const footer = header.pie ?? header.footer;
  if (footer !== undefined) {
    if (!String(footer).trim()) errors.push(headerError(filename, 'pie', 'pie vacío'));
    else data.footer = String(footer).trim();
  }

  if (type === 'conceptual-map' || type === 'synoptic') {
    const hierarchy = checkHierarchy(state.nodes, state.edges);
    errors.push(...hierarchy.errors);
    const nodes = state.nodes.map((node) => {
      const level = hierarchy.levels.get(node.id) ?? 0;
      let kind = level === 0 ? 'root' : level === 1 ? 'concept' : 'attribute';
      if (node.class) {
        if (level === 0) errors.push(`${filename}: nodo "${node.id}": la raíz no lleva clase.`);
        else kind = node.class === 'concepto' ? 'concept' : 'attribute';
      }
      const out = { id: node.id, label: node.label, level, kind };
      if (node._details) {
        out.details = {
          definition: node._details.definition || '',
          citation: node._details.citation || '',
          quote: node._details.quote || ''
        };
      }
      return out;
    });
    const edges = state.edges.map((edge) => {
      const out = { id: edge.id, from: edge.from, to: edge.to };
      if (edge.label !== null && edge.label !== undefined && edge.label !== '') out.label = edge.label;
      out.relation = edge.relation || 'relates';
      return out;
    });
    data.canvas = { aspect: '16:9', margin: 96 };
    data.nodes = nodes;
    data.edges = edges;
  } else if (type === 'flow') {
    data.nodes = state.nodes.map((node) => {
      const out = { id: node.id, label: node.label, kind: FLOW_KIND[node.class || 'proceso'] || 'process' };
      if (node._details) {
        out.details = {
          definition: node._details.definition || '',
          citation: node._details.citation || '',
          quote: node._details.quote || ''
        };
      }
      return out;
    });
    data.edges = state.edges.map((edge) => {
      const out = { id: edge.id, from: edge.from, to: edge.to };
      if (edge.label !== null && edge.label !== undefined && edge.label !== '') out.label = edge.label;
      if (edge.relation) out.relation = edge.relation;
      return out;
    });
  } else if (type === 'mind-map') {
    data.root = state.root || '';
    data.branches = state.branches.map((branch) => {
      const out = { label: branch.label, children: branch.children };
      if (branch.color) out.color = branch.color;
      return out;
    });
  } else if (type === 'venn') {
    const orderedIds = state.sets.map((set) => set.id);
    if (state.sets.length < 2 || state.sets.length > 3) {
      errors.push(`${filename}: Venn necesita 2 o 3 conjuntos y tiene ${state.sets.length}.`);
    }
    const expected = ['a', 'b', 'c'].slice(0, state.sets.length);
    state.sets.forEach((set, index) => {
      if (set.id !== expected[index]) {
        errors.push(`${filename}: conjunto ${index + 1} -> "${set.id}": se espera "${expected[index]}".`);
      }
    });
    const regions = new Set();
    data.sets = state.sets.map((set) => {
      const out = { id: set.id, label: set.label };
      if (set.note) out.note = set.note;
      return out;
    });
    data.intersections = state.intersections.map((intersection) => {
      const region = orderedIds.filter((id) => intersection.ids.includes(id)).join('');
      if (region.length !== intersection.ids.length) {
        errors.push(`${filename}: cruce "${intersection.ids.join(',')}": conjunto inexistente.`);
      }
      if (regions.has(region)) errors.push(`${filename}: región duplicada: "${region}".`);
      regions.add(region);
      return { region, label: intersection.label };
    });
  } else if (type === 'fishbone') {
    data.problem = state.problem || '';
    data.categories = state.categories.map((category) => ({
      name: category.name,
      causes: category.causes
    }));
  } else if (type === 'timeline') {
    data.events = state.events.map((event) => ({
      year: event.year,
      author: event.author,
      work: event.work
    }));
    if (Object.prototype.hasOwnProperty.call(header, 'rango')) {
      const match = header.rango.match(/^([0-9]{4})-([0-9]{4})$/);
      if (!match) {
        errors.push(headerError(filename, 'rango', 'rango inválido; usa AAAA-AAAA'));
      } else {
        data.range = { start: Number(match[1]), end: Number(match[2]), step: 10 };
      }
    }
  } else if (type === 'comparison') {
    data.columns = state.elements.map((element) => element.label);
    data.rows = state.criteria.map((criterion) => ({
      criterion: criterion.label,
      cells: state.elements.map((element) => {
        const key = `${element.id}:${criterion.id}`;
        if (!state.values.has(key)) {
          errors.push(`${filename}: falta valor para "${element.id} ${criterion.id}".`);
          return '';
        }
        return state.values.get(key);
      })
    }));
  }
  return data;
}

export function tramaFromJson(data, options = {}) {
  const validation = validateData(data);
  if (!validation.ok) return { ok: false, errors: validation.errors, warnings: validation.warnings };
  const tipo = JSON_TO_TIPO[data.type];
  if (!tipo) return { ok: false, errors: [`Tipo sin equivalente .trama: ${data.type}.`], warnings: [] };
  if (data.type === 'architecture') {
    return { ok: true, errors: [], warnings: validation.warnings, trama: architectureToTrama(data) };
  }
  const lines = ['trama 1'];
  const headerValue = (key, value) => lines.push(`${key}: ${escapeTrama(value)}`);
  if (data.id || options.slug) headerValue('id', data.id || options.slug);
  headerValue('tipo', tipo);
  if (Object.prototype.hasOwnProperty.call(data, 'style')) headerValue('estilo', data.style);
  headerValue('titulo', data.title || '');
  if (data.subtitle) headerValue('subtitulo', data.subtitle);
  if (data.source?.citation) headerValue('fuente', data.source.citation);
  if (data.source?.url) headerValue('url', data.source.url);
  if (data.lang && data.lang !== 'es') headerValue('idioma', data.lang);
  if (data.footer) headerValue('pie', data.footer);
  if (data.type === 'timeline' && data.range) {
    headerValue('rango', `${data.range.start}-${data.range.end}`);
  }
  lines.push('');

  if (data.type === 'conceptual-map' || data.type === 'synoptic') {
    for (const node of data.nodes || []) {
      let cls = '';
      if (node.level === 2 && node.kind === 'concept') cls = ' [concepto]';
      else if (node.level === 1 && node.kind === 'attribute') cls = ' [atributo]';
      lines.push(`nodo ${node.id}${cls} ${escapeTrama(node.label)}`);
      if (node.details) {
        const details = node.details;
        const hasAny = details.definition || details.citation || details.quote;
        if (hasAny) {
          if (details.definition) lines.push(`  def: ${escapeTrama(details.definition)}`);
          if (details.citation) lines.push(`  cita: ${escapeTrama(details.citation)}`);
          if (details.quote) lines.push(`  frase: ${escapeTrama(details.quote)}`);
        } else {
          lines.push('  def:');
        }
      }
    }
    lines.push('');
    for (const edge of data.edges || []) {
      let line = `${edge.from} -> ${edge.to}`;
      if (edge.label) line += ` : ${escapeTrama(edge.label)}`;
      lines.push(line);
      if (edge.relation) lines.push(`  relacion: ${escapeTrama(edge.relation)}`);
    }
  } else if (data.type === 'flow') {
    for (const node of data.nodes || []) {
      lines.push(`nodo ${node.id} [${FLOW_CLASS[node.kind] || 'proceso'}] ${escapeTrama(node.label)}`);
      if (node.details) {
        const details = node.details;
        if (details.definition || details.citation || details.quote) {
          if (details.definition) lines.push(`  def: ${escapeTrama(details.definition)}`);
          if (details.citation) lines.push(`  cita: ${escapeTrama(details.citation)}`);
          if (details.quote) lines.push(`  frase: ${escapeTrama(details.quote)}`);
        } else {
          lines.push('  def:');
        }
      }
    }
    lines.push('');
    for (const edge of data.edges || []) {
      let line = `${edge.from} -> ${edge.to}`;
      if (edge.label) line += ` : ${escapeTrama(edge.label)}`;
      lines.push(line);
      if (edge.relation) lines.push(`  relacion: ${escapeTrama(edge.relation)}`);
    }
  } else if (data.type === 'mind-map') {
    lines.push(`raiz ${escapeTrama(data.root || '')}`);
    const used = new Set();
    for (const branch of data.branches || []) {
      const id = uniqueId(slugify(branch.label), used);
      branch._id = id;
      lines.push(`rama ${id} ${escapeTrama(branch.label)}`);
      if (branch.color) lines.push(`  color: ${branch.color}`);
    }
    for (const branch of data.branches || []) {
      for (const child of branch.children || []) {
        const id = uniqueId(slugify(child), used);
        lines.push(`hoja ${id} ${escapeTrama(child, { arrow: true })} -> ${branch._id}`);
      }
    }
    for (const branch of data.branches || []) delete branch._id;
  } else if (data.type === 'venn') {
    for (const set of data.sets || []) {
      lines.push(`conjunto ${set.id} ${escapeTrama(set.label)}`);
      if (set.note) lines.push(`  nota: ${escapeTrama(set.note)}`);
    }
    lines.push('');
    for (const intersection of data.intersections || []) {
      lines.push(`cruce ${String(intersection.region).split('').join(',')} ${escapeTrama(intersection.label)}`);
    }
  } else if (data.type === 'fishbone') {
    lines.push(`problema ${escapeTrama(data.problem || '')}`);
    lines.push('');
    const used = new Set();
    for (const category of data.categories || []) {
      const id = uniqueId(slugify(category.name), used);
      lines.push(`categoria ${id} ${escapeTrama(category.name)}`);
      for (const cause of category.causes || []) lines.push(`causa ${id} ${escapeTrama(cause)}`);
      lines.push('');
    }
  } else if (data.type === 'timeline') {
    for (const event of data.events || []) {
      lines.push(`evento ${event.year} ${escapeTrama(event.author)}`);
      if (event.work) lines.push(`  obra: ${escapeTrama(event.work)}`);
    }
  } else if (data.type === 'comparison') {
    const used = new Set();
    const elementIds = (data.columns || []).map((label) => uniqueId(slugify(label), used));
    for (let index = 0; index < data.columns.length; index += 1) {
      lines.push(`elemento ${elementIds[index]} ${escapeTrama(data.columns[index])}`);
    }
    lines.push('');
    const criterionIds = (data.rows || []).map((row) => uniqueId(slugify(row.criterion), used));
    for (let index = 0; index < data.rows.length; index += 1) {
      lines.push(`criterio ${criterionIds[index]} ${escapeTrama(data.rows[index].criterion)}`);
    }
    lines.push('');
    for (let rowIndex = 0; rowIndex < data.rows.length; rowIndex += 1) {
      for (let columnIndex = 0; columnIndex < data.columns.length; columnIndex += 1) {
        lines.push(`valor ${elementIds[columnIndex]} ${criterionIds[rowIndex]} ${escapeTrama(data.rows[rowIndex].cells[columnIndex])}`);
      }
    }
  }
  return { ok: true, trama: `${lines.join('\n').replace(/\n+$/, '')}\n`, warnings: validation.warnings };
}

export function summarize(data) {
  const counts = [];
  if (data.type === 'mind-map') {
    const branches = data.branches?.length || 0;
    const children = (data.branches || []).reduce((sum, branch) => sum + (branch.children?.length || 0), 0);
    counts.push(`${branches} ramas`, `${children} hojas`);
  } else if (data.type === 'flow') {
    counts.push(`${data.nodes?.length || 0} nodos`, `${data.edges?.length || 0} aristas`);
  } else if (data.type === 'venn') {
    counts.push(`${data.sets?.length || 0} conjuntos`, `${data.intersections?.length || 0} cruces`);
  } else if (data.type === 'fishbone') {
    counts.push(`${data.categories?.length || 0} categorías`, `${(data.categories || []).reduce((sum, category) => sum + (category.causes?.length || 0), 0)} causas`);
  } else if (data.type === 'timeline') {
    counts.push(`${data.events?.length || 0} eventos`);
  } else if (data.type === 'architecture') {
    counts.push(`${data.zones?.length || 0} zonas`, `${data.nodes?.length || 0} nodos`, `${data.edges?.length || 0} flechas`);
  } else if (data.type === 'comparison') {
    counts.push(`${data.columns?.length || 0} columnas`, `${data.rows?.length || 0} filas`);
  } else {
    const defs = (data.nodes || []).filter((node) => node.details?.definition).length;
    counts.push(`${data.nodes?.length || 0} nodos`, `${defs} definiciones`);
  }
  return counts.join(' · ');
}
