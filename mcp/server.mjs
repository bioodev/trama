#!/usr/bin/env node
// Servidor MCP de Trama: capa .trama + JSON, validación y guardado.
// Transporte stdio, JSON-RPC 2.0, sin dependencias.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  TYPES,
  parseOutline,
  parseTrama,
  validateData,
  tramaFromJson,
  summarize,
  slugify
} from '../web/core/trama.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'web', 'data');
const SERVER_VERSION = '0.3.0';

const MINIMAL_EXAMPLES = {
  'mapa-conceptual': 'trama 1\ntipo: mapa-conceptual\ntitulo: Título\n\nnodo raiz Título\nnodo hijo [concepto] Hijo\nraiz -> hijo : incluye',
  'sinoptico': 'trama 1\ntipo: sinoptico\ntitulo: Título\n\nnodo raiz Título\nnodo hijo Hijo\nraiz -> hijo',
  'mapa-mental': 'trama 1\ntipo: mapa-mental\ntitulo: Título\n\nraiz Título\nrama rama1 Rama\nrama rama2 Rama 2\nhoja hoja1 Hoja -> rama1',
  'flujo': 'trama 1\ntipo: flujo\ntitulo: Proceso\n\nnodo inicio [inicio] Inicio\nnodo paso [proceso] Paso\nnodo fin [fin] Fin\ninicio -> paso\npaso -> fin',
  'venn': 'trama 1\ntipo: venn\ntitulo: Conjuntos\n\nconjunto a A\nconjunto b B\ncruce a,b Ambos',
  'espina': 'trama 1\ntipo: espina\ntitulo: Causas\n\nproblema Problema\ncategoria c1 Categoría\ncausa c1 Causa\ncategoria c2 Categoría 2',
  'linea-de-tiempo': 'trama 1\ntipo: linea-de-tiempo\ntitulo: Historia\nrango: 1950-2020\n\nevento 1961 Autor\n  obra: Obra',
  'comparativo': 'trama 1\ntipo: comparativo\ntitulo: Comparación\n\nelemento a A\nelemento b B\ncriterio c Criterio\nvalor a c Texto A\nvalor b c Texto B'
};

const TOOLS = [
  {
    name: 'trama_to_json',
    description: 'Convierte un documento .trama (formato v1) a JSON validado, sin guardarlo.',
    inputSchema: {
      type: 'object',
      properties: {
        trama: { type: 'string', description: 'Contenido completo de un archivo .trama.' },
        filename: { type: 'string', description: 'Nombre para los mensajes de error.' },
        slug: { type: 'string', description: 'Slug de respaldo si el .trama no trae id:.' }
      },
      required: ['trama']
    }
  },
  {
    name: 'trama_from_json',
    description: 'Convierte un JSON de Trama existente a .trama editable, sin guardarlo.',
    inputSchema: {
      type: 'object',
      properties: {
        data: { type: 'object', description: 'JSON completo.' },
        slug: { type: 'string', description: 'Nombre de archivo sin .json en web/data.' }
      }
    }
  },
  {
    name: 'trama_outline_to_json',
    description: 'Legado: convierte el esquema Markdown con sangría a JSON de mapa conceptual o sinóptico.',
    inputSchema: {
      type: 'object',
      properties: {
        outline: { type: 'string', description: 'Esquema: "# Título", "## Subtítulo", "> Fuente", nodos "- Label | relación", detalles "= definición", "@ cita", "\\" frase".' },
        type: { type: 'string', enum: ['conceptual-map', 'synoptic'], description: 'Tipo de organizador.' },
        slug: { type: 'string', description: 'Identificador opcional.' }
      },
      required: ['outline']
    }
  },
  {
    name: 'trama_validate',
    description: 'Valida un JSON de Trama (o un archivo por slug) y devuelve errores y advertencias.',
    inputSchema: {
      type: 'object',
      properties: {
        data: { type: 'object', description: 'Objeto JSON completo a validar.' },
        slug: { type: 'string', description: 'Nombre de archivo sin .json en web/data.' }
      }
    }
  },
  {
    name: 'trama_save',
    description: 'Convierte .trama (o outline/JSON legacy), valida y guarda en web/data/<slug>.json.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Nombre de archivo (minúsculas, números y guiones).' },
        trama: { type: 'string', description: 'Contenido .trama v1.' },
        outline: { type: 'string', description: 'Legado: esquema Markdown con sangría.' },
        data: { type: 'object', description: 'JSON completo.' },
        type: { type: 'string', description: 'Tipo si se usa outline.' },
        overwrite: { type: 'boolean', description: 'Sobrescribir si ya existe.' }
      },
      required: ['slug']
    }
  },
  {
    name: 'trama_list',
    description: 'Lista los organizadores guardados en web/data con su título, tipo y número de nodos.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'trama_get',
    description: 'Devuelve el JSON guardado de un organizador por slug.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string' } },
      required: ['slug']
    }
  },
  {
    name: 'trama_types',
    description: 'Lista los tipos de organizador y devuelve la especificación con ejemplos mínimos de .trama.',
    inputSchema: { type: 'object', properties: {} }
  }
];

function readSlug(slug) {
  const clean = slugify(slug);
  const file = path.join(DATA_DIR, `${clean}.json`);
  if (!fs.existsSync(file)) throw new Error(`No existe ${path.basename(file)}.`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function countNodes(data) {
  if (Array.isArray(data.nodes)) return data.nodes.length;
  if (Array.isArray(data.branches)) {
    return 1 + data.branches.reduce((sum, branch) => sum + 1 + (branch.children?.length || 0), 0);
  }
  if (Array.isArray(data.sets)) return data.sets.length;
  if (Array.isArray(data.categories)) {
    return data.categories.length + data.categories.reduce((sum, category) => sum + (category.causes?.length || 0), 0);
  }
  if (Array.isArray(data.events)) return data.events.length;
  if (Array.isArray(data.rows)) return data.rows.length;
  return 0;
}

function listMaps() {
  if (!fs.existsSync(DATA_DIR)) return [];
  return fs.readdirSync(DATA_DIR)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
        return {
          slug: name.replace(/\.json$/, ''),
          title: data.title || '',
          type: data.type || 'conceptual-map',
          nodes: data.nodes?.length ?? data.sets?.length ?? data.categories?.length ?? data.events?.length ?? data.rows?.length ?? 0
        };
      } catch (error) {
        return { slug: name.replace(/\.json$/, ''), error: error.message };
      }
    });
}

function toolResult(value) {
  return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] };
}

function toolError(message) {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function callTool(name, args) {
  args = args || {};
  if (name === 'trama_to_json') {
    if (typeof args.trama !== 'string') return toolError('Falta "trama".');
    return toolResult(parseTrama(args.trama, {
      filename: args.filename || 'archivo.trama',
      slug: args.slug || ''
    }));
  }
  if (name === 'trama_from_json') {
    let data = args.data;
    if (!data && args.slug) data = readSlug(args.slug);
    if (!data) return toolError('Entrega "data" o "slug".');
    return toolResult(tramaFromJson(data, { slug: args.slug }));
  }
  if (name === 'trama_outline_to_json') {
    const parsed = parseOutline(args.outline, args.type, args.slug);
    return toolResult({ ok: parsed.errors.length === 0, errors: parsed.errors, warnings: parsed.warnings, data: parsed.data });
  }
  if (name === 'trama_validate') {
    let data = args.data;
    if (!data && args.slug) data = readSlug(args.slug);
    if (!data) return toolError('Entrega "data" o "slug".');
    return toolResult(validateData(data));
  }
  if (name === 'trama_save') {
    const slug = slugify(args.slug || '');
    if (!slug) return toolError('Falta "slug".');
    const file = path.join(DATA_DIR, `${slug}.json`);
    if (fs.existsSync(file) && !args.overwrite) {
      return toolError(`Ya existe ${slug}.json; usa overwrite: true para reemplazarlo.`);
    }
    let data = null;
    let warnings = [];
    if (typeof args.trama === 'string') {
      const parsed = parseTrama(args.trama, { filename: `${slug}.trama`, slug });
      if (parsed.errors.length) return toolResult({ ok: false, errors: parsed.errors, warnings: parsed.warnings });
      data = parsed.data;
      warnings = parsed.warnings;
    } else if (args.outline) {
      const parsed = parseOutline(args.outline, args.type, slug);
      if (parsed.errors.length) return toolResult({ ok: false, errors: parsed.errors, warnings: parsed.warnings });
      data = parsed.data;
      warnings = parsed.warnings;
    } else if (args.data) {
      data = args.data;
    }
    if (!data) return toolError('Entrega "trama", "outline" o "data".');
    data.id = data.id || slug;
    const validation = validateData(data);
    const allWarnings = [...new Set([...warnings, ...validation.warnings])];
    if (!validation.ok) return toolResult({ ok: false, errors: validation.errors, warnings: allWarnings });
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    return toolResult({
      ok: true,
      path: file,
      slug,
      title: data.title,
      type: data.type || 'conceptual-map',
      nodes: countNodes(data),
      summary: `${summarize(data)} · ${allWarnings.length} advertencias`,
      warnings: allWarnings
    });
  }
  if (name === 'trama_list') return toolResult(listMaps());
  if (name === 'trama_get') {
    if (!args.slug) return toolError('Falta "slug".');
    return toolResult(readSlug(args.slug));
  }
  if (name === 'trama_types') {
    return toolResult({
      types: TYPES,
      format: 'trama 1 | cabecera (id, tipo, estilo, titulo, subtitulo, fuente, pie/footer, url, idioma, rango) | estilo: compacta, normal o amplia (opcional; normal por defecto) | cuerpo con palabras clave en español | sangría ignorada | sin multilínea.',
      examples: MINIMAL_EXAMPLES
    });
  }
  return toolError(`Herramienta desconocida: ${name}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch (error) {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } })}\n`);
      return;
    }
    if (message.id === undefined || message.id === null) return;
    const respond = (result) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, result })}\n`);
    const fail = (code, text) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, error: { code, message: text } })}\n`);

    if (message.method === 'initialize') {
      respond({
        protocolVersion: message.params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'trama', version: SERVER_VERSION }
      });
      return;
    }
    if (message.method === 'ping') {
      respond({});
      return;
    }
    if (message.method === 'tools/list') {
      respond({ tools: TOOLS });
      return;
    }
    if (message.method === 'tools/call') {
      try {
        respond(callTool(message.params?.name, message.params?.arguments));
      } catch (error) {
        respond(toolError(error.message));
      }
      return;
    }
    fail(-32601, `Método no implementado: ${message.method}`);
  });
}
