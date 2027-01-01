import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layoutFlow, estimate } from '../web/core/flujo-layout.js';

const AREA = { width: 1728, height: 710 };
const ejemplo = () => JSON.parse(fs.readFileSync(new URL('../web/data/flujo.json', import.meta.url), 'utf8'));

// nodes: 'id:kind:texto'; edges: 'a>b:etiqueta'
const flow = (nodes, edges) => ({
  type: 'flow',
  nodes: nodes.map((n) => { const [id, kind, label] = n.split(':'); return { id, kind, label: label || id }; }),
  edges: edges.map((e, i) => {
    const [pair, label] = e.split(':');
    const [from, to] = pair.split('>');
    return { id: `e${i + 1}`, from, to, ...(label ? { label } : {}) };
  })
});

const pedido = () => flow([
  'a:start:Recibir pedido', 'b:process:Revisar datos del cliente',
  'c:decision:¿Datos completos y verificados correctamente?', 'd:process:Pedir corrección',
  'e:decision:¿Hay stock?', 'f:process:Reponer inventario desde la bodega central',
  'g:process:Cobrar', 'h:process:Despachar', 'i:end:Entregado', 'j:end:Cancelado'
], ['a>b', 'b>c', 'c>d:no', 'c>e:sí', 'd>b:reintentar', 'd>j:abandona', 'e>f:no', 'e>g:sí',
  'f>g', 'g>h', 'h>i', 'a>h:urgente']);

const cadena = (n) => flow(
  Array.from({ length: n }, (_, i) => `n${i}:${i === 0 ? 'start' : i === n - 1 ? 'end' : 'process'}:Paso ${i}`),
  Array.from({ length: n - 1 }, (_, i) => `n${i}>n${i + 1}`));

const byId = (out) => new Map(out.nodes.map((n) => [n.id, n]));

test('cada flecha de avance baja de nivel', () => {
  for (const data of [ejemplo(), pedido(), cadena(10)]) {
    const out = layoutFlow(data, AREA);
    const nodes = byId(out);
    for (const edge of out.edges.filter((e) => !e.back)) {
      assert.ok(nodes.get(edge.to).y > nodes.get(edge.from).y, `${edge.from}>${edge.to}`);
    }
  }
});

test('un atajo no adelanta el destino y el reintento es un retorno', () => {
  const out = layoutFlow(pedido(), AREA);
  const nodes = byId(out);
  assert.ok(nodes.get('h').y > nodes.get('g').y);
  assert.deepEqual(out.edges.filter((e) => e.back).map((e) => `${e.from}>${e.to}`), ['d>b']);
});

const usable = (node, i) => {
  if (node.kind !== 'decision') return node.w - (node.kind === 'process' ? 44 : 48);
  const dy = (i - (node.lines.length - 1) / 2) * node.lineH;
  return node.w * (1 - (Math.abs(dy) + node.size / 2) / (node.h / 2));
};

test('el texto cabe en su forma, también en un área angosta', () => {
  const data = pedido();
  data.nodes[1].label = `Revisar ${'x'.repeat(90)}`;
  for (const area of [AREA, { width: 888, height: 630 }]) {
    for (const node of layoutFlow(data, area).nodes) {
      node.lines.forEach((line, i) => assert.ok(estimate(line, node.size) <= usable(node, i) + 0.5, line));
      assert.ok(node.lines.length * node.lineH <= node.h, node.id);
    }
  }
});

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('los nodos no se superponen y dejan hueco para la flecha', () => {
  for (const data of [ejemplo(), pedido(), cadena(14)]) {
    const out = layoutFlow(data, AREA);
    for (const a of out.nodes) for (const b of out.nodes) {
      if (a === b) continue;
      assert.ok(!overlap(a, b), `${a.id}/${b.id}`);
      if (b.y >= a.y + a.h) assert.ok(b.y - (a.y + a.h) >= 40, `hueco ${a.id}/${b.id}`);
    }
  }
});

const crosses = ([x1, y1], [x2, y2], box) => Math.min(x1, x2) < box.x + box.w && Math.max(x1, x2) > box.x
  && Math.min(y1, y2) < box.y + box.h && Math.max(y1, y2) > box.y;

test('flechas en ángulo recto que no cruzan cajas ajenas', () => {
  for (const data of [ejemplo(), pedido(), cadena(14)]) {
    const out = layoutFlow(data, AREA);
    assert.equal(out.edges.length, data.edges.length);
    for (const edge of out.edges) {
      edge.points.slice(1).forEach((point, i) => {
        const prev = edge.points[i];
        assert.ok(point[0] === prev[0] || point[1] === prev[1], `${edge.id} en diagonal`);
        for (const node of out.nodes) {
          if (node.id === edge.from || node.id === edge.to) continue;
          assert.ok(!crosses(prev, point, node), `${edge.from}>${edge.to} cruza ${node.id}`);
        }
      });
    }
  }
});

test('las salidas de una decisión no comparten el mismo trazado', () => {
  const out = layoutFlow(pedido(), AREA);
  const paths = out.edges.filter((e) => e.from === 'c').map((e) => JSON.stringify(e.points));
  assert.equal(new Set(paths).size, paths.length);
});

test('cada etiqueta queda a la vista', () => {
  const out = layoutFlow(pedido(), AREA);
  const labels = out.edges.filter((e) => e.label).map((e) => e.label);
  assert.equal(labels.length, 7);
  for (const label of labels) {
    for (const node of out.nodes) assert.ok(!overlap(label, node), `${label.text} tapada por ${node.id}`);
    for (const other of labels) if (other !== label) assert.ok(!overlap(label, other), `${label.text}/${other.text}`);
  }
});

const inside = (out, area) => {
  const points = [
    ...out.nodes.flatMap((n) => [[n.x, n.y], [n.x + n.w, n.y + n.h]]),
    ...out.edges.flatMap((e) => e.points),
    ...out.edges.filter((e) => e.label).flatMap(({ label: l }) => [[l.x, l.y], [l.x + l.w, l.y + l.h]])
  ];
  for (const [x, y] of points) {
    const px = out.offsetX + x * out.scale;
    const py = out.offsetY + y * out.scale;
    assert.ok(px >= -0.5 && px <= area.width + 0.5 && py >= -0.5 && py <= area.height + 0.5, `${px},${py}`);
  }
};

test('todo queda dentro del área, sin agrandar', () => {
  for (const area of [AREA, { width: 888, height: 630 }]) {
    for (const data of [ejemplo(), pedido(), cadena(14)]) {
      const out = layoutFlow(data, area);
      assert.ok(out.scale <= 1);
      inside(out, area);
    }
  }
});

test('avisa solo cuando la letra queda pequeña', () => {
  assert.deepEqual(layoutFlow(cadena(5), AREA).warnings, []);
  assert.match(layoutFlow(cadena(14), AREA).warnings.join(' '), /muy largo/);
});

test('dibuja igual flujos raros', () => {
  const data = flow(['a:start', 'b:process', 'suelto:process', 'z:end'], ['a>b', 'b>b', 'b>z', 'b>nada']);
  const out = layoutFlow(data, AREA);
  assert.equal(out.nodes.length, 4);
  assert.equal(out.edges.length, 3);
});

test('un atajo largo baja recto, sin compartir tramos con otra flecha', () => {
  const out = layoutFlow(pedido(), AREA);
  const vertical = (e) => e.points.slice(1).flatMap(([x, y], i) => {
    const [px, py] = e.points[i];
    return x === px ? [[x, Math.min(y, py), Math.max(y, py)]] : [];
  });
  const urgent = out.edges.find((e) => e.from === 'a' && e.to === 'h');
  assert.ok(urgent.points.length <= 6, `${urgent.points.length} puntos`);
  for (const other of out.edges) {
    if (other === urgent || other.to === 'h' || other.from === 'a') continue;
    for (const [x, top, bottom] of vertical(urgent)) {
      for (const [ox, oTop, oBottom] of vertical(other)) {
        assert.ok(Math.abs(x - ox) > 1 || Math.min(bottom, oBottom) <= Math.max(top, oTop), `${other.from}>${other.to}`);
      }
    }
  }
});

test('sin quiebres mínimos entre un nodo y su único antecesor', () => {
  for (const data of [ejemplo(), pedido()]) {
    for (const edge of layoutFlow(data, AREA).edges) {
      edge.points.slice(1).forEach(([x, y], i) => {
        const [px, py] = edge.points[i];
        if (y === py) assert.ok(Math.abs(x - px) >= 16, `${edge.from}>${edge.to} quiebre de ${Math.abs(x - px)}`);
      });
    }
  }
});
