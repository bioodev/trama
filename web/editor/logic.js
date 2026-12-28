// Lógica del editor en vivo, sin DOM: probada en tests/editor.test.mjs.
// TYPE_VIEW también lo usa cli/trama-render.mjs.

export const DRAFT_KEY = 'trama-draft';
export const DRAFT_MAX_LENGTH = 100000;

// Tipo del .trama (data.type) -> vista del visor.
export const TYPE_VIEW = {
  'conceptual-map': 'mapa',
  'mind-map': 'mental',
  synoptic: 'sinoptico',
  flow: 'flujo',
  venn: 'venn',
  fishbone: 'espina',
  architecture: 'arquitectura',
  timeline: 'tiempo',
  comparison: 'comparar'
};

// Formatos del parser: "Línea N: ..." y "archivo.trama:N -> ..." o "archivo.trama:N: ...".
const LINE_RE = /^(?:Línea (\d+):|[^:\s]+:(\d+)(?=\s|:))/;

// Devuelve el número de línea que indica un mensaje ("Línea N: ..."), o null.
export function lineOfError(message) {
  if (typeof message !== 'string') return null;
  const match = LINE_RE.exec(message);
  if (!match) return null;
  return Number(match[1] ?? match[2]);
}

// Convierte los mensajes de error del parser en diagnósticos para CodeMirror.
// Sin línea (o con 0) se marca la primera línea; fuera de rango, la última.
export function toDiagnostics(texto, errores = []) {
  const text = String(texto ?? '');
  const lines = text.split('\n');
  const starts = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }

  return errores.map((message) => {
    const n = lineOfError(message);
    let index = 0;
    if (n === null || n < 1) index = 0;
    else if (n > lines.length) index = lines.length - 1;
    else index = n - 1;

    const line = lines[index].replace(/\r$/, '');
    const from = starts[index];
    const to = Math.min(from + line.length, text.length);
    return { from, to, severity: 'error', message };
  });
}

// Lee el borrador guardado. Nunca lanza; un borrador vacío o demasiado largo se ignora.
export function readDraft(storage) {
  try {
    if (!storage) return null;
    const value = storage.getItem(DRAFT_KEY);
    if (typeof value !== 'string') return null;
    if (value.trim() === '' || value.length > DRAFT_MAX_LENGTH) return null;
    return value;
  } catch (error) {
    return null;
  }
}

// Guarda el borrador. Nunca lanza (storage nulo, bloqueado o lleno).
export function writeDraft(storage, texto) {
  try {
    if (!storage || typeof texto !== 'string') return;
    storage.setItem(DRAFT_KEY, texto);
  } catch (error) {
    // Sin almacenamiento disponible: el editor sigue funcionando sin borrador.
  }
}
