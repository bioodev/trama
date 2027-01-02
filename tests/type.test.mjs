import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Todo tamaño de letra de las vistas sale de la escala, no de un número suelto.
test('las vistas no usan tamaños de letra fuera de la escala', () => {
  for (const file of ['../web/app.js', '../web/views/types.js']) {
    const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    const loose = [...source.matchAll(/[sS]ize = fs\((?:square \? )?\d+|(?:[sS]ize = .*|)fitWordSize\([^;]*\bfs\(\d+|'font-size': (?:fs\()?\d+/g)].map((m) => m[0]);
    assert.deepEqual(loose, [], file);
  }
});
