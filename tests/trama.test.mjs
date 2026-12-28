import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseTrama,
  parseOutline,
  validateData,
  tramaFromJson,
  summarize
} from '../web/core/trama.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'web', 'data');
const EXAMPLES = path.join(ROOT, 'docs', 'ejemplos-trama');

const PAIRS = [
  ['conceptual', 'colonialidad'],
  ['sinoptico', 'sinoptico'],
  ['mental', 'mental'],
  ['flujo', 'flujo'],
  ['venn', 'venn'],
  ['espina', 'espina'],
  ['tiempo', 'tiempo'],
  ['comparativo', 'comparativo'],
  ['arquitectura', 'arquitectura']
];

function example(name) {
  return fs.readFileSync(path.join(EXAMPLES, `${name}.trama`), 'utf8');
}

function loadJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8'));
}

function badDoc(body, header = 'tipo: mapa-conceptual\ntitulo: T\n\n') {
  return `trama 1\n${header}${body}`;
}

function hasError(result, fragment) {
  assert.equal(result.ok, false, `se esperaba error con «${fragment}»`);
  assert.ok(result.errors.some((error) => error.includes(fragment)), `errores: ${result.errors.join(' | ')}`);
}

for (const [exampleName, jsonName] of PAIRS) {
  test(`${exampleName}: .trama de ejemplo equivale a ${jsonName}.json`, () => {
    const result = parseTrama(example(exampleName), { filename: `${exampleName}.trama` });
    assert.deepEqual(result.errors, []);
    assert.equal(result.warnings.length, 0, result.warnings.join(' | '));
    assert.deepEqual(result.data, loadJson(jsonName));
  });

  test(`${exampleName}: ida y vuelta JSON -> .trama -> JSON`, () => {
    const original = loadJson(jsonName);
    const converted = tramaFromJson(original, { slug: jsonName });
    assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
    const back = parseTrama(converted.trama, { filename: `${jsonName}.trama` });
    assert.deepEqual(back.errors, []);
    assert.deepEqual(back.data, original);
  });
}

test('mapa conceptual: detalles canónicos con claves vacías', () => {
  const result = parseTrama(badDoc('nodo raiz Raíz\n  cita: Autor 2020, p. 1\n'));
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.deepEqual(result.data.nodes[0].details, { definition: '', citation: 'Autor 2020, p. 1', quote: '' });
});

test('escape de clase, flecha y asteriscos', () => {
  const result = parseTrama(badDoc(
    'nodo raiz Raíz\n' +
    'nodo hijo [concepto] \\[concepto\\] literal \\*no negrita\\*\n' +
    'raiz -> hijo : \\-> literal\n'
  ));
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.equal(result.data.nodes[1].label, '[concepto] literal *no negrita*');
  assert.equal(result.data.edges[0].label, '-> literal');
});

test('BOM, CRLF y comentarios', () => {
  const source = `\uFEFFtrama 1\r\n# comentario\r\nid: demo\r\ntipo: mapa-conceptual\r\ntitulo: T\r\n\r\nnodo raiz R\r\n`;
  const result = parseTrama(source, { filename: 'demo.trama' });
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.equal(result.data.id, 'demo');
  assert.equal(result.data.nodes.length, 1);
});

test('error: versión desconocida', () => {
  hasError(parseTrama('trama 2\ntipo: mapa-conceptual\ntitulo: T\n'), 'se espera "trama 1"');
});

test('error: falta tipo', () => {
  hasError(parseTrama('trama 1\ntitulo: T\n\nnodo raiz R\n'), 'falta "tipo:"');
});

test('error: id duplicado', () => {
  hasError(parseTrama(badDoc('nodo a A\nnodo a B\n')), 'id duplicado');
});

test('error: id inválido', () => {
  hasError(parseTrama(badDoc('nodo A A\n')), 'id inválido');
});

test('error: arista a nodo inexistente', () => {
  hasError(parseTrama(badDoc('nodo raiz R\nraiz -> huerfano\n')), 'nodo inexistente');
});

test('error: dos raíces', () => {
  hasError(parseTrama(badDoc('nodo a A\nnodo b B\n')), 'Se espera una raíz');
});

test('error: padre múltiple', () => {
  hasError(parseTrama(badDoc('nodo a A\nnodo b B\nnodo c C\na -> b : x\na -> c : x\nb -> c : x\n')), '2 padres');
});

test('error: arista de mapa conceptual sin enlace', () => {
  hasError(parseTrama(badDoc('nodo raiz R\nnodo hijo H\nraiz -> hijo\n')), 'sin palabra de enlace');
});

test('error: hoja sin rama', () => {
  const doc = badDoc('raiz R\nrama r Rama\nhoja h Hoja -> nope\n', 'tipo: mapa-mental\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'rama inexistente');
});

test('error: Venn con id fuera de a/b/c', () => {
  const doc = badDoc('conjunto d D\nconjunto a A\n', 'tipo: venn\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'id de conjunto inválido');
});

test('error: Venn con cruce inválido', () => {
  const doc = badDoc('conjunto a A\nconjunto b B\ncruce a,d Ambos\n', 'tipo: venn\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'cruce inválido');
});

test('error: Venn con región duplicada', () => {
  const doc = badDoc('conjunto a A\nconjunto b B\ncruce a,b X\ncruce a,b Y\n', 'tipo: venn\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'región duplicada');
});

test('error: causa antes de categoría', () => {
  const doc = badDoc('problema P\ncausa c X\n', 'tipo: espina\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'categoría inexistente');
});

test('error: detalle duplicado', () => {
  hasError(parseTrama(badDoc('nodo raiz R\n  def: a\n  def: b\n')), 'detalle duplicado');
});

test('error: detalle fuera de contexto', () => {
  hasError(parseTrama(badDoc('nodo raiz R\nraiz -> raiz\ndef: x\n')), 'detalle fuera de contexto');
});

test('error: palabra clave desconocida', () => {
  hasError(parseTrama(badDoc('nodo raiz R\nfoo bar\n')), 'palabra clave desconocida');
});

test('error: color inválido', () => {
  const doc = badDoc('raiz R\nrama r Rama\n  color: rojo\n', 'tipo: mapa-mental\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'color inválido');
});

test('error: flujo con dos inicios', () => {
  const doc = badDoc(
    'nodo a [inicio] A\nnodo b [inicio] B\nnodo fin [fin] Fin\na -> fin\nb -> fin\n',
    'tipo: flujo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'exactamente un inicio');
});

test('error: flujo sin fin', () => {
  const doc = badDoc('nodo a [inicio] A\nnodo b [proceso] B\na -> b\n', 'tipo: flujo\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'al menos un fin');
});

test('advertencia: nodo inalcanzable en flujo', () => {
  const doc = badDoc(
    'nodo a [inicio] A\nnodo b [proceso] B\nnodo fin [fin] Fin\na -> fin\n',
    'tipo: flujo\ntitulo: T\n\n'
  );
  const result = parseTrama(doc);
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.ok(result.warnings.some((warning) => warning.includes('inalcanzable')));
});

test('advertencia: más de 10 hojas en mapa 2D', () => {
  const clean = `nodo raiz R\nnodo nivel1 Nivel 1\nraiz -> nivel1 : incluye\n${Array.from({ length: 11 }, (_, index) => `nodo h${index} Hijo ${index}\nnivel1 -> h${index} : contiene\n`).join('')}`;
  const result = parseTrama(badDoc(clean));
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.ok(result.warnings.some((warning) => warning.includes('nodos hoja')));
});

test('advertencia: etiqueta de más de 60 caracteres', () => {
  const long = 'Una etiqueta larguísima que supera con creces el límite de sesenta caracteres del formato';
  const result = parseTrama(badDoc(`nodo raiz ${long}\n`));
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.ok(result.warnings.some((warning) => warning.includes('>60')));
});

test('error: rango con formato inválido', () => {
  const doc = badDoc('evento 1961 Autor\n', 'tipo: linea-de-tiempo\ntitulo: T\nrango: 1950/2020\n\n');
  hasError(parseTrama(doc), 'rango inválido');
});

test('error: rango con inicio posterior o igual al fin', () => {
  const doc = badDoc('evento 1961 Autor\n', 'tipo: linea-de-tiempo\ntitulo: T\nrango: 2020-1950\n\n');
  hasError(parseTrama(doc), 'inicio del rango debe ser menor');
});

test('error: evento con año que no tiene cuatro cifras', () => {
  const doc = badDoc('evento 61 Autor\n', 'tipo: linea-de-tiempo\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'año inválido');
});

test('error: evento fuera del rango', () => {
  const doc = badDoc('evento 1949 Autor\n', 'tipo: linea-de-tiempo\ntitulo: T\nrango: 1950-2020\n\n');
  hasError(parseTrama(doc), 'fuera del rango');
});

test('error: línea de tiempo sin eventos', () => {
  const doc = badDoc('', 'tipo: linea-de-tiempo\ntitulo: T\nrango: 1950-2020\n\n');
  hasError(parseTrama(doc), 'al menos un evento');
});

test('error: obra duplicada en un evento', () => {
  const doc = badDoc('evento 1961 Autor\nobra: Una\nobra: Otra\n', 'tipo: linea-de-tiempo\ntitulo: T\n\n');
  hasError(parseTrama(doc), 'detalle duplicado');
});

test('error: elemento con id duplicado', () => {
  const doc = badDoc(
    'elemento a A\nelemento a A repetido\nelemento b B\ncriterio c Criterio\nvalor a c A\nvalor b c B\n',
    'tipo: comparativo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'id duplicado');
});

test('error: criterio con id duplicado', () => {
  const doc = badDoc(
    'elemento a A\nelemento b B\ncriterio c Criterio\ncriterio c Repetido\nvalor a c A\nvalor b c B\n',
    'tipo: comparativo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'id duplicado');
});

test('error: valor con elemento inexistente', () => {
  const doc = badDoc(
    'elemento a A\nelemento b B\ncriterio c Criterio\nvalor noexiste c A\nvalor b c B\n',
    'tipo: comparativo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'elemento inexistente');
});

test('error: valor con criterio todavía no declarado', () => {
  const doc = badDoc(
    'elemento a A\nelemento b B\nvalor a c A\ncriterio c Criterio\nvalor b c B\n',
    'tipo: comparativo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'criterio inexistente o todavía no declarado');
});

test('error: comparativo con celda faltante', () => {
  const doc = badDoc(
    'elemento a A\nelemento b B\ncriterio c Criterio\nvalor a c A\n',
    'tipo: comparativo\ntitulo: T\n\n'
  );
  hasError(parseTrama(doc), 'falta valor');
});

test('error: comparativo JSON con número de celdas incompleto', () => {
  const data = loadJson('comparativo');
  data.rows[0].cells.pop();
  const result = validateData(data);
  hasError(result, 'celdas; se esperaban');
});

test('error: comparativo JSON con una celda vacía', () => {
  const data = loadJson('comparativo');
  data.rows[0].cells[0] = '';
  hasError(validateData(data), 'todas las celdas deben tener texto');
});

test('error: comparativo con menos de dos columnas', () => {
  const data = loadJson('comparativo');
  data.columns = ['Quijano'];
  data.rows = data.rows.map((row) => ({ ...row, cells: [row.cells[0]] }));
  hasError(validateData(data), 'al menos 2 columnas');
});

test('línea de tiempo: rango opcional y obra vacía se conservan', () => {
  const doc = badDoc('evento 2001 Autor\n', 'tipo: linea-de-tiempo\ntitulo: T\n\n');
  const parsed = parseTrama(doc);
  assert.equal(parsed.ok, true, parsed.errors.join(' | '));
  assert.equal(parsed.data.range, undefined);
  assert.equal(parsed.data.events[0].work, '');
  const converted = tramaFromJson(parsed.data);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.equal(converted.trama.includes('rango:'), false);
  assert.equal(converted.trama.includes('obra:'), false);
  assert.deepEqual(parseTrama(converted.trama).data, parsed.data);
});

test('resúmenes de línea de tiempo y comparativo', () => {
  assert.equal(summarize(loadJson('tiempo')), '5 eventos');
  assert.equal(summarize(loadJson('comparativo')), '3 columnas · 4 filas');
});

test('legado: parseOutline sigue produciendo mapa conceptual válido', () => {
  const outline = '# Título\n## Autor\n> Fuente\n\n- Raíz\n  - Hijo | incluye\n';
  const parsed = parseOutline(outline, 'conceptual-map', 'demo');
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.data.type, 'conceptual-map');
  const validation = validateData(parsed.data);
  assert.equal(validation.ok, true, validation.errors.join(' | '));
});

test('estilo: la cabecera acepta los tres presets y conserva el valor', () => {
  for (const style of ['compacta', 'normal', 'amplia']) {
    const doc = badDoc('nodo raiz R\n', `tipo: mapa-conceptual\nestilo: ${style}\ntitulo: T\n\n`);
    const result = parseTrama(doc);
    assert.equal(result.ok, true, result.errors.join(' | '));
    assert.equal(result.data.style, style);
  }
});

test('estilo: la ausencia no materializa style en el JSON', () => {
  const result = parseTrama(badDoc('nodo raiz R\n'));
  assert.equal(result.ok, true, result.errors.join(' | '));
  assert.equal(Object.hasOwn(result.data, 'style'), false);
  const converted = tramaFromJson(result.data);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.equal(converted.trama.includes('estilo:'), false);
  assert.equal(Object.hasOwn(parseTrama(converted.trama).data, 'style'), false);
});

test('estilo: tramaFromJson escribe amplia después de tipo', () => {
  const data = { ...loadJson('colonialidad'), style: 'amplia' };
  const converted = tramaFromJson(data);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.match(converted.trama, /tipo: mapa-conceptual\nestilo: amplia\ntitulo:/);
  assert.equal(parseTrama(converted.trama).data.style, 'amplia');
});

test('estilo: normal explícito se conserva en JSON y .trama', () => {
  const data = { ...loadJson('colonialidad'), style: 'normal' };
  assert.equal(validateData(data).ok, true);
  const converted = tramaFromJson(data);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.match(converted.trama, /\nestilo: normal\n/);
  const back = parseTrama(converted.trama);
  assert.equal(back.data.style, 'normal');
  assert.deepEqual(back.data, data);
});

test('estilo: ida y vuelta canónica y posición estable en la cabecera', () => {
  const original = 'trama 1\nid: canonico\ntipo: mapa-conceptual\nestilo: compacta\ntitulo: Canónico\n\nnodo raiz Raíz\n';
  const parsed = parseTrama(original, { filename: 'canonico.trama' });
  assert.equal(parsed.ok, true, parsed.errors.join(' | '));
  const converted = tramaFromJson(parsed.data);
  assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
  assert.equal(converted.trama, original);
  assert.deepEqual(parseTrama(converted.trama).data, parsed.data);
});

test('estilo: los ocho JSON existentes no ganan una cabecera estilo', () => {
  for (const [, jsonName] of PAIRS) {
    const original = loadJson(jsonName);
    assert.equal(Object.hasOwn(original, 'style'), false);
    const converted = tramaFromJson(original);
    assert.equal(converted.ok, true, (converted.errors || []).join(' | '));
    assert.equal(converted.trama.includes('estilo:'), false);
    assert.deepEqual(parseTrama(converted.trama).data, original);
  }
});

test('error: estilo desconocido lista siempre los valores válidos', () => {
  const result = parseTrama(badDoc('nodo raiz R\n', 'tipo: mapa-conceptual\nestilo: enorme\ntitulo: T\n\n'));
  hasError(result, 'estilo inválido');
  const error = result.errors.find((item) => item.includes('estilo inválido'));
  assert.ok(error.includes('compacta, normal, amplia'), error);
});

test('error: estilo vacío', () => {
  const result = parseTrama(badDoc('nodo raiz R\n', 'tipo: mapa-conceptual\nestilo:\ntitulo: T\n\n'));
  hasError(result, 'estilo inválido');
  assert.ok(result.errors.some((error) => error.includes('compacta, normal, amplia')));
});

test('error: estilo repetido', () => {
  const result = parseTrama(badDoc(
    'nodo raiz R\n',
    'tipo: mapa-conceptual\nestilo: compacta\nestilo: amplia\ntitulo: T\n\n'
  ));
  hasError(result, 'cabecera duplicada');
});

test('error: estilo no se permite fuera de la cabecera', () => {
  hasError(parseTrama(badDoc('nodo raiz R\nestilo: compacta\n')), 'palabra clave desconocida');
});

for (const [label, value] of [['vacío', ''], ['null', null], ['numérico', 1], ['desconocido', 'enorme']]) {
  test(`error: validateData rechaza style ${label}`, () => {
    const result = validateData({ ...loadJson('colonialidad'), style: value });
    hasError(result, 'Estilo inválido');
    assert.ok(result.errors.some((error) => error.includes('compacta, normal, amplia')));
  });
}

test('error: tramaFromJson rechaza valores style inválidos sin serializar', () => {
  for (const style of ['', null, 1, 'enorme']) {
    const converted = tramaFromJson({ ...loadJson('colonialidad'), style });
    assert.equal(converted.ok, false);
    assert.equal(converted.trama, undefined);
    assert.ok(converted.errors.some((error) => error.includes('valores válidos')));
  }
});
