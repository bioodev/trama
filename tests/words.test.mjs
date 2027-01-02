import test from 'node:test';
import assert from 'node:assert/strict';
import { splitWords } from '../web/core/words.js';

test('un emoji no queda solo en una línea', () => {
  assert.deepEqual(splitWords('📚 Conocimiento'), ['📚 Conocimiento']);
  assert.deepEqual(splitWords('❓ ¿La independencia?'), ['❓ ¿La', 'independencia?']);
  assert.deepEqual(splitWords('Raza y trabajo'), ['Raza', 'y', 'trabajo']);
  assert.deepEqual(splitWords('Fin ✅'), ['Fin', '✅']);
  assert.deepEqual(splitWords(''), []);
});
