import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTrama, tramaFromJson } from '../web/core/trama.mjs';
import {
  TYPE_VIEW,
  lineOfError,
  toDiagnostics,
  readDraft,
  writeDraft
} from '../web/editor/logic.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'web', 'data');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    _map: map
  };
}

function throwingStorage() {
  const fail = () => { throw new Error('Storage bloqueado'); };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

test('TYPE_VIEW relaciona cada tipo de datos con su vista', () => {
  assert.deepEqual(TYPE_VIEW, {
    'conceptual-map': 'mapa',
    'mind-map': 'mental',
    synoptic: 'sinoptico',
    flow: 'flujo',
    venn: 'venn',
    fishbone: 'espina',
    architecture: 'arquitectura',
    timeline: 'tiempo',
    comparison: 'comparar'
  });
});

test('lineOfError lee el número de línea del mensaje', () => {
  assert.equal(lineOfError('Línea 4: nodo sin etiqueta.'), 4);
  assert.equal(lineOfError('Línea 120: nivel 3.'), 120);
});

test('lineOfError también lee el formato archivo:línea del parser', () => {
  assert.equal(lineOfError('editor.trama:85 -> "nodo": instrucción nodo incompleta'), 85);
  assert.equal(lineOfError('editor.trama:7: texto'), 7);
  assert.equal(lineOfError('editor.trama: cabecera -> "tipo": falta'), null);
});

test('lineOfError devuelve null sin número de línea', () => {
  assert.equal(lineOfError('Falta el campo titulo.'), null);
  assert.equal(lineOfError(''), null);
  assert.equal(lineOfError(null), null);
  assert.equal(lineOfError('Hay 2 errores en Línea 3 pero no al inicio'), null);
});

test('toDiagnostics marca la línea indicada con su rango exacto', () => {
  const texto = 'uno\ndos\ntres';
  const [diag] = toDiagnostics(texto, ['Línea 2: nodo sin etiqueta.']);
  assert.deepEqual(diag, {
    from: 4,
    to: 7,
    severity: 'error',
    message: 'Línea 2: nodo sin etiqueta.'
  });
  assert.equal(texto.slice(diag.from, diag.to), 'dos');
});

test('toDiagnostics usa la primera línea si el error no tiene línea', () => {
  const texto = 'uno\ndos';
  const [diag] = toDiagnostics(texto, ['Falta el campo titulo.']);
  assert.equal(texto.slice(diag.from, diag.to), 'uno');
  assert.equal(diag.severity, 'error');
});

test('toDiagnostics usa la última línea si el número está fuera de rango', () => {
  const texto = 'uno\ndos\ntres';
  const [diag] = toDiagnostics(texto, ['Línea 99: fuera de rango.']);
  assert.equal(texto.slice(diag.from, diag.to), 'tres');
  assert.ok(diag.to <= texto.length);
});

test('toDiagnostics usa la primera línea si el número es 0', () => {
  const texto = 'uno\ndos';
  const [diag] = toDiagnostics(texto, ['Línea 0: cero.']);
  assert.equal(texto.slice(diag.from, diag.to), 'uno');
});

test('toDiagnostics nunca sale del texto, incluso con texto vacío', () => {
  const [diag] = toDiagnostics('', ['Línea 5: vacío.', 'Sin línea.']);
  assert.equal(diag.from, 0);
  assert.equal(diag.to, 0);
  const diags = toDiagnostics('a\nb', ['Línea 3: x.', 'y', 'Línea 1: z.']);
  for (const d of diags) {
    assert.ok(d.from >= 0 && d.to <= 3 && d.from <= d.to, `rango fuera de texto: ${d.from}-${d.to}`);
  }
});

test('toDiagnostics devuelve una lista vacía sin errores', () => {
  assert.deepEqual(toDiagnostics('uno', []), []);
});

test('toDiagnostics acepta saltos de línea CRLF sin incluir el retorno de carro', () => {
  const texto = 'uno\r\ndos\r\ntres';
  const [diag] = toDiagnostics(texto, ['Línea 2: x.']);
  assert.equal(texto.slice(diag.from, diag.to), 'dos');
});

test('readDraft devuelve el borrador guardado', () => {
  const storage = memoryStorage();
  writeDraft(storage, 'trama 1\ntipo: venn');
  assert.equal(storage._map.get('trama-draft'), 'trama 1\ntipo: venn');
  assert.equal(readDraft(storage), 'trama 1\ntipo: venn');
});

test('readDraft devuelve null sin borrador', () => {
  assert.equal(readDraft(memoryStorage()), null);
});

test('readDraft ignora un borrador vacío', () => {
  const storage = memoryStorage();
  storage.setItem('trama-draft', '');
  assert.equal(readDraft(storage), null);
});

test('readDraft ignora un borrador de más de 100000 caracteres', () => {
  const storage = memoryStorage();
  storage.setItem('trama-draft', 'a'.repeat(100001));
  assert.equal(readDraft(storage), null);
  storage.setItem('trama-draft', 'a'.repeat(100000));
  assert.equal(readDraft(storage), 'a'.repeat(100000));
});

test('readDraft y writeDraft nunca lanzan si storage es null o lanza', () => {
  assert.equal(readDraft(null), null);
  assert.doesNotThrow(() => writeDraft(null, 'texto'));
  assert.equal(readDraft(throwingStorage()), null);
  assert.doesNotThrow(() => writeDraft(throwingStorage(), 'texto'));
});

test('writeDraft no lanza con texto no válido', () => {
  const storage = memoryStorage();
  assert.doesNotThrow(() => writeDraft(storage, undefined));
  assert.doesNotThrow(() => writeDraft(storage, null));
});

test('tramaFromJson y parseTrama funcionan para cada archivo de web/data', () => {
  const files = fs.readdirSync(DATA).filter((name) => name.endsWith('.json'));
  assert.ok(files.length >= 9, 'se esperan los ejemplos de web/data');
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
    const generated = tramaFromJson(data, { slug: file.replace(/\.json$/, '') });
    assert.equal(generated.ok, true, `${file}: ${generated.errors?.join(' | ')}`);
    const parsed = parseTrama(generated.trama, { filename: file });
    assert.equal(parsed.ok, true, `${file}: ${parsed.errors?.join(' | ')}`);
    assert.ok(TYPE_VIEW[parsed.data.type], `${file}: tipo sin vista ${parsed.data.type}`);
  }
});
