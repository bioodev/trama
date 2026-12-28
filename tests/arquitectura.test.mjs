import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseTrama, validateData, tramaFromJson } from '../web/core/trama.mjs';

const EXAMPLE = fs.readFileSync(new URL('../docs/ejemplos-trama/arquitectura.trama', import.meta.url), 'utf8');
const load = () => JSON.parse(fs.readFileSync(new URL('../web/data/arquitectura.json', import.meta.url), 'utf8'));
const errorsWith = (change) => {
  const data = load();
  change(data);
  return validateData(data).errors.join(' | ');
};

test('el ejemplo se lee sin errores ni avisos', () => {
  const result = parseTrama(EXAMPLE);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.data.zones.length, 3);
  assert.equal(result.data.nodes.length, 8);
  assert.equal(result.data.edges.length, 7);
});

test('ida y vuelta JSON -> .trama -> JSON', () => {
  const original = load();
  const converted = tramaFromJson(original);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.deepEqual(parseTrama(converted.trama).data, original);
});

test('flecha a un nodo inexistente nombra el id', () => {
  assert.match(errorsWith((d) => { d.edges[0].to = 'nada'; }), /nada/);
});

test('flecha hacia atrás o en la misma columna', () => {
  assert.match(errorsWith((d) => { d.edges.push({ id: 'e8', from: 'visor', to: 'cli', route: 1 }); }), /hacia atrás/);
  assert.match(errorsWith((d) => { d.edges.push({ id: 'e8', from: 'cli', to: 'mcp', route: 1 }); }), /hacia atrás/);
});

test('nodo en una zona inexistente', () => {
  assert.match(errorsWith((d) => { d.nodes[0].zone = 'x'; }), /zona.*x/i);
});

test('ruta fuera de 1..3', () => {
  assert.match(errorsWith((d) => { d.edges[0].route = 4; }), /ruta/i);
});

test('una flecha sin ruta es compartida y sobrevive la ida y vuelta', () => {
  const last = load().edges.at(-1);
  assert.equal(Object.hasOwn(last, 'route'), false);
  assert.deepEqual(validateData(load()).errors, []);
});

test('el tema con poco contraste avisa sin fallar', () => {
  const data = load();
  data.theme = 'p4';
  const result = validateData(data);
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join(), /#aba29e/);
});

test('drácula no tiene avisos de contraste', () => {
  const data = load();
  data.theme = 'dracula';
  assert.deepEqual(validateData(data).warnings, []);
});

test('ícono desconocido avisa y no falla', () => {
  const data = load();
  data.nodes[0].icon = 'no-existe';
  const result = validateData(data);
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join(), /ícono desconocido/i);
});

test('una línea que no se entiende es un error con su número', () => {
  const result = parseTrama(`${EXAMPLE}\nesto no es nada\n`);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(), /:\d+/);
});
