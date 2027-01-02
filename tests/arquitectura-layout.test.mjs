import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layout, estimate, splitTitle } from '../web/core/arquitectura-layout.js';
import { validateData } from '../web/core/trama.mjs';

const load = () => JSON.parse(fs.readFileSync(new URL('../web/data/arquitectura.json', import.meta.url), 'utf8'));
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const errors = (change) => {
  const data = load();
  change(data);
  return validateData(data).errors.join(' | ');
};

test('cajas dentro de su zona y sin superponerse', () => {
  const data = load();
  const out = layout(data);
  for (const node of out.nodes) {
    const zone = out.zones.find((z) => z.id === data.nodes.find((n) => n.id === node.id).zone);
    assert.ok(node.x >= zone.x && node.x + node.w <= zone.x + zone.w, `${node.id} fuera a lo ancho`);
    assert.ok(node.y >= zone.y && node.y + node.h <= zone.y + zone.h, `${node.id} fuera a lo alto`);
    for (const other of out.nodes) if (other !== node) assert.ok(!overlap(node, other), `${node.id}/${other.id}`);
  }
});

test('flechas solo horizontales y verticales, con llegadas separadas', () => {
  const out = layout(load());
  for (const edge of out.edges) {
    edge.points.slice(1).forEach(([x, y], i) => {
      const [px, py] = edge.points[i];
      assert.ok(x === px || y === py, `${edge.id} en diagonal`);
    });
  }
  const arrivals = out.edges.filter((e) => ['e4', 'e5', 'e6'].includes(e.id)).map((e) => e.points.at(-1)[1]);
  assert.equal(new Set(arrivals).size, 3);
});

test('un texto largo no sale de su caja', () => {
  const data = load();
  data.nodes[0].label = 'Persona que abre diagramas desde una terminal muy antigua y con poco ancho';
  data.nodes[1].detail = 'x'.repeat(120);
  for (const node of layout(data).nodes) {
    for (const line of node.title.lines) assert.ok(estimate(line, node.title.size) <= node.w - 90, line);
    for (const line of node.detail.lines) assert.ok(estimate(line, node.detail.size, true) <= node.w - 90, line);
  }
});

test('sin pie, las zonas usan el alto libre', () => {
  const data = load();
  const withFooter = layout(data);
  for (const key of ['legend', 'figures', 'limits', 'author', 'date']) delete data[key];
  const without = layout(data);
  assert.equal(without.footer, null);
  assert.ok(without.zones[0].h > withFooter.zones[0].h);
});

test('seis cajas en una columna es error', () => {
  assert.match(errors((d) => {
    for (const id of ['a', 'b', 'c']) d.nodes.push({ id, zone: 'clientes', label: id });
  }), /máximo 5/);
});

test('una flecha que atraviesa otra caja es error', () => {
  assert.match(errors((d) => { d.edges.push({ id: 'e8', from: 'persona', to: 'modelo', route: 1 }); }), /atraviesa/);
});

test('el pie admite como máximo 4 límites', () => {
  assert.match(errors((d) => { d.limits.push({ label: 'a' }, { label: 'b' }); }), /máximo 4/);
});

test('los textos fuera de las cajas tampoco pueden salirse', () => {
  const long = 'palabra '.repeat(30).trim();
  assert.match(errors((d) => { d.zones[2].label = long; }), /demasiado largo/);
  assert.match(errors((d) => { d.limits[0].label = long; }), /demasiado largo/);
  assert.match(errors((d) => { d.legend[0].label = long; }), /demasiado largo/);
  assert.match(errors((d) => { d.figures[0].label = long; }), /demasiado largo/);
  assert.match(errors((d) => { d.edges[0].step = 'primero'; }), /demasiado largo/);
  assert.match(errors((d) => { d.badges[0].label = long; }), /demasiado largo/);
});

test('las flechas sin id conservan cada una su recorrido', () => {
  const data = load();
  for (const edge of data.edges) delete edge.id;
  assert.equal(new Set(layout(data).edges.map((e) => JSON.stringify(e.points))).size, data.edges.length);
});

test('un ícono llamado como una propiedad de objeto es desconocido', () => {
  const data = load();
  data.nodes[0].icon = 'constructor';
  assert.match(validateData(data).warnings.join(), /ícono desconocido/i);
});

test('el título va en dos tonos solo si tiene una separación visible', () => {
  assert.deepEqual(splitTitle('mermaid-pele'), ['mermaid-', 'pele']);
  assert.deepEqual(splitTitle('One Drop'), ['One ', 'Drop']);
  assert.deepEqual(splitTitle('OneDrop'), ['One', 'Drop']);
  assert.deepEqual(splitTitle('Mapa de ideas'), ['Mapa ', 'de ideas']);
  for (const title of ['Trama', 'onedrop', 'iOS', 'Plan B', '']) assert.deepEqual(splitTitle(title), [title]);
});

test('las insignias usan la medida real del texto cuando se la dan', () => {
  const data = load();
  data.badges = [{ label: 'hecho en Go', icon: 'go' }];
  const wide = layout(data, { measure: (text, size) => text.length * size * 0.6 });
  const [badge] = wide.header.badges;
  assert.equal(badge.w, Math.ceil('hecho en Go'.length * 15 * 0.6) + 60);
});
