import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseTrama } from '../web/core/trama.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MCP = path.resolve(HERE, '..', 'mcp');
const DATA = path.resolve(MCP, '..', 'web', 'data');

function rpc(messages) {
  const result = spawnSync('node', ['server.mjs'], {
    cwd: MCP,
    input: `${messages.map((message) => JSON.stringify(message)).join('\n')}\n`,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split('\n').map((line) => JSON.parse(line));
}

test('MCP: initialize, 8 tools y examples válidos', () => {
  const responses = rpc([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'trama_types', arguments: {} } }
  ]);
  const init = responses.find((response) => response.id === 1);
  assert.equal(init.result.serverInfo.name, 'trama');

  const list = responses.find((response) => response.id === 2);
  assert.equal(list.result.tools.length, 8);
  const names = list.result.tools.map((tool) => tool.name);
  for (const expected of ['trama_to_json', 'trama_from_json', 'trama_save', 'trama_types']) {
    assert.ok(names.includes(expected), `falta ${expected}`);
  }

  const types = responses.find((response) => response.id === 3);
  const payload = JSON.parse(types.result.content[0].text);
  assert.ok(payload.format.includes('estilo'));
  assert.ok(payload.format.includes('compacta, normal o amplia'));
  for (const [type, example] of Object.entries(payload.examples)) {
    const parsed = parseTrama(example, { filename: `${type}.trama` });
    assert.equal(parsed.ok, true, `${type}: ${(parsed.errors || []).join(' | ')}`);
  }
});

test('MCP: trama_save y trama_from_json con un slug temporal', () => {
  const slug = `test-mcp-${process.pid}`;
  const trama = fs.readFileSync(path.resolve(MCP, '..', 'docs', 'ejemplos-trama', 'conceptual.trama'), 'utf8');
  try {
    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'trama_save', arguments: { slug, trama, overwrite: true } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'trama_from_json', arguments: { slug } } }
    ]);
    const saved = JSON.parse(responses.find((response) => response.id === 1).result.content[0].text);
    assert.equal(saved.ok, true, (saved.errors || []).join(' | '));
    assert.ok(saved.summary.includes('14 nodos'), saved.summary);
    assert.equal(saved.type, 'conceptual-map');

    const converted = JSON.parse(responses.find((response) => response.id === 2).result.content[0].text);
    assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
    assert.ok(converted.trama.startsWith('trama 1'));
  } finally {
    fs.rmSync(path.join(DATA, `${slug}.json`), { force: true });
  }
});

test('MCP: save/get/from_json conservan style desde .trama y data', () => {
  const tramaSlug = `test-style-trama-${process.pid}`;
  const dataSlug = `test-style-data-${process.pid}`;
  const trama = 'trama 1\ntipo: mapa-conceptual\nestilo: compacta\ntitulo: Estilo MCP\n\nnodo raiz Raíz\n';
  const data = parseTrama(trama.replace('compacta', 'amplia')).data;
  const calls = [
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'trama_save', arguments: { slug: tramaSlug, trama, overwrite: true } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'trama_get', arguments: { slug: tramaSlug } } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'trama_from_json', arguments: { slug: tramaSlug } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'trama_save', arguments: { slug: dataSlug, data, overwrite: true } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'trama_get', arguments: { slug: dataSlug } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'trama_from_json', arguments: { slug: dataSlug } } }
  ];
  try {
    const responses = rpc(calls);
    const payload = (id) => JSON.parse(responses.find((response) => response.id === id).result.content[0].text);
    assert.equal(payload(1).ok, true, (payload(1).errors || []).join(' | '));
    assert.equal(payload(2).style, 'compacta');
    assert.match(payload(3).trama, /\nestilo: compacta\n/);
    assert.equal(payload(4).ok, true, (payload(4).errors || []).join(' | '));
    assert.equal(payload(5).style, 'amplia');
    assert.match(payload(6).trama, /\nestilo: amplia\n/);
  } finally {
    fs.rmSync(path.join(DATA, `${tramaSlug}.json`), { force: true });
    fs.rmSync(path.join(DATA, `${dataSlug}.json`), { force: true });
  }
});

test('MCP: trama_save rechaza estilo inválido en .trama y data', () => {
  const tramaSlug = `test-invalid-style-trama-${process.pid}`;
  const dataSlug = `test-invalid-style-data-${process.pid}`;
  const valid = 'trama 1\ntipo: mapa-conceptual\nestilo: compacta\ntitulo: Estilo MCP\n\nnodo raiz Raíz\n';
  const data = { ...parseTrama(valid).data, style: 'enorme' };
  try {
    const responses = rpc([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'trama_save', arguments: { slug: tramaSlug, trama: valid.replace('compacta', 'enorme'), overwrite: true } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'trama_save', arguments: { slug: dataSlug, data, overwrite: true } } }
    ]);
    for (const response of responses) {
      const payload = JSON.parse(response.result.content[0].text);
      assert.equal(payload.ok, false);
      assert.ok(payload.errors.some((error) => error.includes('compacta, normal, amplia')));
    }
    assert.equal(fs.existsSync(path.join(DATA, `${tramaSlug}.json`)), false);
    assert.equal(fs.existsSync(path.join(DATA, `${dataSlug}.json`)), false);
  } finally {
    fs.rmSync(path.join(DATA, `${tramaSlug}.json`), { force: true });
    fs.rmSync(path.join(DATA, `${dataSlug}.json`), { force: true });
  }
});
