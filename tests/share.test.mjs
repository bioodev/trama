import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeSharePayload, decodeSharePayload } from '../web/editor/share.js';
import { deflateRaw } from '../web/vendor/pako.esm.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'web', 'data');
const loadData = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

// Genera texto sin patrones repetidos para que la compresión no lo reduzca.
function noisyText(length) {
  let seed = 1234567;
  let out = '';
  while (out.length < length) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    out += seed.toString(36);
  }
  return out.slice(0, length);
}

const WEB_DATA_FILES = fs.readdirSync(DATA).filter((name) => name.endsWith('.json')).sort();

test('web/data tiene los nueve archivos de ejemplo, incluido arquitectura', () => {
  assert.equal(WEB_DATA_FILES.length, 9);
  assert.ok(WEB_DATA_FILES.includes('arquitectura.json'));
});

for (const file of WEB_DATA_FILES) {
  test(`ida y vuelta encode/decode conserva ${file}`, () => {
    const data = loadData(file);
    const encoded = encodeSharePayload(data);
    assert.match(encoded, /^v1\./);
    assert.deepEqual(decodeSharePayload(encoded), data);
  });
}

test('ida y vuelta conserva el estilo elegido distinto del original', () => {
  const data = loadData('mental.json');
  const encoded = encodeSharePayload(data, { style: 'compacta' });
  assert.equal(decodeSharePayload(encoded).style, 'compacta');
});

test('enlace sin el prefijo de versión se rechaza', () => {
  assert.throws(() => decodeSharePayload('v2.abc'), /formato esperado/);
  assert.throws(() => decodeSharePayload('basura'), /formato esperado/);
  assert.throws(() => decodeSharePayload(undefined), /formato esperado/);
});

test('enlace con caracteres fuera de base64url se rechaza', () => {
  assert.throws(() => decodeSharePayload('v1.ab+/cd'), /datos válidos/);
  assert.throws(() => decodeSharePayload('v1.ab cd'), /datos válidos/);
});

test('enlace que no descomprime se rechaza con mensaje claro', () => {
  assert.throws(() => decodeSharePayload('v1.AAAA'), /No se pudo descomprimir/);
});

test('enlace que descomprime a algo que no es JSON se rechaza', () => {
  const bytes = deflateRaw(new TextEncoder().encode('esto no es json'));
  const encoded = 'v1.' + Buffer.from(bytes).toString('base64url');
  assert.throws(() => decodeSharePayload(encoded), /JSON válido/);
});

test('enlace cuyo JSON no es un mapa se rechaza', () => {
  const bytes = deflateRaw(new TextEncoder().encode(JSON.stringify(['no', 'es', 'un', 'mapa'])));
  const encoded = 'v1.' + Buffer.from(bytes).toString('base64url');
  assert.throws(() => decodeSharePayload(encoded), /mapa válido/);
});

test('enlace de tipo desconocido se rechaza', () => {
  const encoded = encodeSharePayload({ type: 'inventado', title: 'Prueba' });
  assert.throws(() => decodeSharePayload(encoded), /tipo de organizador desconocido/);
});

test('arquitectura mal formada se rechaza con el error de validateData', () => {
  const data = loadData('arquitectura.json');
  data.nodes[0].zone = 'zona-que-no-existe';
  const encoded = encodeSharePayload(data);
  assert.throws(() => decodeSharePayload(encoded), /no válido.*zona-que-no-existe/s);
});

test('arquitectura sin zonas se rechaza', () => {
  const data = loadData('arquitectura.json');
  delete data.zones;
  const encoded = encodeSharePayload(data);
  assert.throws(() => decodeSharePayload(encoded), /no válido/);
});

test('enlace demasiado grande se rechaza antes de descomprimir', () => {
  assert.throws(() => decodeSharePayload('v1.' + 'A'.repeat(50000)), /demasiado grande/);
});

test('mapa que al descomprimir supera el límite de JSON se rechaza', () => {
  // El texto repetido se comprime mucho: el enlace cabe, pero el JSON supera el límite.
  const data = { type: 'mind-map', title: 'Grande', nodes: [{ id: 'a', label: 'a'.repeat(400000) }] };
  const encoded = encodeSharePayload(data);
  assert.ok(encoded.length < 50000);
  assert.throws(() => decodeSharePayload(encoded), /El mapa del enlace es demasiado grande/);
});

test('un mapa con mucho texto aleatorio supera el límite del enlace', () => {
  const data = { type: 'mind-map', title: 'Enorme', nodes: [{ id: 'a', label: noisyText(80000) }] };
  const encoded = encodeSharePayload(data);
  assert.ok(encoded.length > 50000);
  assert.throws(() => decodeSharePayload(encoded), /demasiado grande/);
});
