// Editor en vivo del formato .trama. Se carga con import() solo al abrirlo.
// El texto del usuario nunca se inserta como HTML: todo se escribe con textContent.

import { parseTrama, tramaFromJson } from '../core/trama.mjs';
import { ICONS } from '../core/icons.js';
import { TYPE_VIEW, toDiagnostics, readDraft, writeDraft } from './logic.js';

const DEBOUNCE_MS = 400;
const DEFAULT_EXAMPLE = 'colonialidad';

// Un ejemplo por tipo. Los textos se generan desde web/data, no se duplican aquí.
const EXAMPLES = [
  { file: 'colonialidad', label: 'Mapa conceptual' },
  { file: 'mental', label: 'Mapa mental' },
  { file: 'sinoptico', label: 'Sinóptico' },
  { file: 'flujo', label: 'Flujo' },
  { file: 'venn', label: 'Venn' },
  { file: 'espina', label: 'Espina' },
  { file: 'tiempo', label: 'Tiempo' },
  { file: 'comparativo', label: 'Comparar' },
  { file: 'arquitectura', label: 'Arquitectura' }
];

const EMOJIS = [
  { emoji: '🎯', name: 'objetivo' },
  { emoji: '💡', name: 'idea' },
  { emoji: '📌', name: 'importante' },
  { emoji: '✅', name: 'hecho' },
  { emoji: '⚠️', name: 'advertencia' },
  { emoji: '🔍', name: 'análisis' },
  { emoji: '📈', name: 'crecimiento' },
  { emoji: '📉', name: 'caída' },
  { emoji: '🧭', name: 'rumbo' },
  { emoji: '🔗', name: 'relación' },
  { emoji: '🧩', name: 'pieza' },
  { emoji: '🌱', name: 'inicio' },
  { emoji: '⏳', name: 'proceso' },
  { emoji: '📚', name: 'fuente' },
  { emoji: '🤝', name: 'acuerdo' },
  { emoji: '❓', name: 'pregunta' }
];

function storageOrNull() {
  try {
    return window.localStorage;
  } catch (error) {
    return null;
  }
}

// Crea el editor dentro de `panel` (una sección vacía de index.html).
// onDiagram(data, vista) se llama con cada diagrama válido; onClose() cuando se pulsa Cerrar.
export function createEditor({ panel, onDiagram, onClose = () => {}, onStatus = () => {} }) {
  let cm = null;            // módulo de CodeMirror, cargado al abrir
  let editorView = null;    // instancia de EditorView
  let built = false;
  let open = false;
  let timer = null;
  let currentType = null;
  let previousExample = DEFAULT_EXAMPLE;
  const examples = new Map();
  const storage = storageOrNull();

  let exampleSelect;
  let statusLine;
  let iconField;
  let iconSelect;
  let bodyBox;
  let messages;

  function buildPanel() {
    const head = document.createElement('div');
    head.className = 'editor-head';

    const exampleLabel = document.createElement('label');
    exampleLabel.className = 'editor-example';
    const exampleText = document.createElement('span');
    exampleText.textContent = 'Ejemplo';
    exampleSelect = document.createElement('select');
    exampleSelect.id = 'editor-example';
    exampleSelect.setAttribute('aria-label', 'Cargar un ejemplo');
    const ownText = document.createElement('option');
    ownText.value = '';
    ownText.textContent = 'Texto propio';
    exampleSelect.append(ownText);
    for (const { file, label } of EXAMPLES) {
      const option = document.createElement('option');
      option.value = file;
      option.textContent = label;
      exampleSelect.append(option);
    }
    exampleLabel.append(exampleText, exampleSelect);

    statusLine = document.createElement('span');
    statusLine.className = 'editor-status';
    statusLine.setAttribute('role', 'status');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'editor-close';
    close.setAttribute('aria-label', 'Cerrar editor');
    close.textContent = '×';
    close.addEventListener('click', () => onClose());

    head.append(exampleLabel, statusLine, close);

    const tools = document.createElement('div');
    tools.className = 'editor-tools';
    tools.setAttribute('role', 'toolbar');
    tools.setAttribute('aria-label', 'Insertar emoji');
    for (const { emoji, name } of EMOJIS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'editor-emoji';
      button.textContent = emoji;
      button.title = `Insertar ${name}`;
      button.setAttribute('aria-label', `Insertar ${name} ${emoji}`);
      button.addEventListener('click', () => insertAtCursor(emoji));
      tools.append(button);
    }

    iconField = document.createElement('label');
    iconField.className = 'editor-icon-field';
    iconField.hidden = true;
    const iconText = document.createElement('span');
    iconText.textContent = 'Ícono';
    iconSelect = document.createElement('select');
    iconSelect.id = 'editor-icon';
    iconSelect.setAttribute('aria-label', 'Insertar un ícono');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Elegir…';
    iconSelect.append(placeholder);
    for (const name of Object.keys(ICONS).sort()) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      iconSelect.append(option);
    }
    iconSelect.addEventListener('change', () => {
      if (iconSelect.value) insertAtCursor(iconSelect.value);
      iconSelect.value = '';
    });
    iconField.append(iconText, iconSelect);
    tools.append(iconField);

    bodyBox = document.createElement('div');
    bodyBox.className = 'editor-body';

    messages = document.createElement('ul');
    messages.className = 'editor-messages';
    messages.setAttribute('aria-live', 'polite');

    panel.replaceChildren(head, tools, bodyBox, messages);
    exampleSelect.addEventListener('change', () => loadExample(exampleSelect.value));
  }

  function insertAtCursor(text) {
    if (!editorView) return;
    const { from, to } = editorView.state.selection.main;
    editorView.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length }
    });
    editorView.focus();
    scheduleUpdate();
  }

  function currentText() {
    return editorView ? editorView.state.doc.toString() : '';
  }

  function replaceText(text) {
    if (!editorView) return;
    editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: text }
    });
  }

  // Un ejemplo sin cambios se reemplaza sin preguntar; un texto propio pide confirmación.
  function isUntouchedExample(text) {
    for (const value of examples.values()) {
      if (value === text) return true;
    }
    return false;
  }

  function loadExample(file) {
    const text = examples.get(file);
    if (text === undefined) {
      exampleSelect.value = previousExample;
      return;
    }
    if (!isUntouchedExample(currentText()) && currentText().trim() !== ''
      && !window.confirm('Ya hay un texto escrito. ¿Reemplazarlo por el ejemplo?')) {
      exampleSelect.value = previousExample;
      return;
    }
    previousExample = file;
    exampleSelect.value = file;
    replaceText(text);
    runUpdate();
  }

  // Avisos del texto; null mientras hay errores y el diagrama es el último válido.
  let parserWarnings = null;

  function statusFor(count) {
    return count
      ? `Diagrama actualizado con ${count} ${count === 1 ? 'aviso' : 'avisos'}.`
      : 'Diagrama actualizado.';
  }

  function setRenderWarnings(list) {
    if (!open || !parserWarnings) return;
    const all = [...parserWarnings, ...list];
    renderMessages([], all);
    statusLine.textContent = statusFor(all.length);
  }

  function renderMessages(errors, warnings) {
    messages.replaceChildren();
    for (const error of errors) {
      const item = document.createElement('li');
      item.className = 'is-error';
      item.textContent = error;
      messages.append(item);
    }
    for (const warning of warnings) {
      const item = document.createElement('li');
      item.className = 'is-warning';
      item.textContent = warning;
      messages.append(item);
    }
  }

  function setDiagnostics(list) {
    if (!cm || !editorView) return;
    editorView.dispatch(cm.setDiagnostics(editorView.state, list));
  }

  function scheduleUpdate() {
    clearTimeout(timer);
    timer = setTimeout(runUpdate, DEBOUNCE_MS);
  }

  function runUpdate() {
    clearTimeout(timer);
    timer = null;
    const text = currentText();
    writeDraft(storage, text);
    // Cerrado mientras cargaba: no se toca el diagrama del visor.
    if (!open) return;

    let result;
    try {
      result = parseTrama(text, { filename: 'editor.trama' });
    } catch (error) {
      result = { ok: false, errors: ['No se pudo interpretar el texto.'], warnings: [] };
    }
    const errors = result.errors || [];
    const warnings = result.warnings || [];
    syncExampleSelect(text);

    if (result.ok && result.data) {
      setDiagnostics([]);
      renderMessages([], warnings);
      currentType = result.data.type;
      iconField.hidden = currentType !== 'architecture';
      parserWarnings = warnings;
      statusLine.textContent = statusFor(warnings.length);
      onDiagram(result.data, TYPE_VIEW[result.data.type] || 'mapa');
      return;
    }

    parserWarnings = null;
    // Con errores: se marcan las líneas y se conserva el último diagrama válido.
    setDiagnostics(toDiagnostics(text, errors));
    renderMessages(errors, warnings);
    statusLine.textContent = `${errors.length} ${errors.length === 1 ? 'error' : 'errores'}; se conserva el último diagrama válido.`;
  }

  // El selector muestra el ejemplo cargado; si el texto ya no coincide, muestra "Texto propio".
  function syncExampleSelect(text) {
    let match = '';
    for (const [file, value] of examples) {
      if (value === text) match = file;
    }
    if (exampleSelect.value !== match) exampleSelect.value = match;
    if (match) previousExample = match;
  }

  async function loadExamples() {
    const entries = await Promise.all(EXAMPLES.map(async ({ file }) => {
      const response = await fetch(new URL(`../data/${file}.json`, import.meta.url));
      if (!response.ok) throw new Error(`No se pudo cargar el ejemplo ${file} (${response.status}).`);
      const data = await response.json();
      const generated = tramaFromJson(data, { slug: file });
      if (!generated.ok) throw new Error(`El ejemplo ${file} no se pudo convertir.`);
      return [file, generated.trama];
    }));
    for (const [file, text] of entries) examples.set(file, text);
  }

  async function mount() {
    const [module] = await Promise.all([
      import('../vendor/codemirror.js'),
      loadExamples()
    ]);
    cm = module;
    buildPanel();

    const updateListener = cm.EditorView.updateListener.of((update) => {
      if (update.docChanged) scheduleUpdate();
    });
    const flushKeys = cm.keymap.of([{
      key: 'Mod-Enter',
      run: () => {
        runUpdate();
        return true;
      }
    }]);

    const draft = readDraft(storage);
    const initial = draft ?? examples.get(DEFAULT_EXAMPLE) ?? '';
    editorView = new cm.EditorView({
      doc: initial,
      parent: bodyBox,
      extensions: [cm.basicSetup, cm.lintGutter(), flushKeys, updateListener, cm.EditorView.lineWrapping]
    });
    built = true;
    runUpdate();
  }

  return {
    async open() {
      if (open) return;
      open = true;
      panel.hidden = false;
      try {
        if (!built) {
          onStatus('Cargando editor…');
          await mount();
        } else {
          runUpdate();
        }
        editorView?.focus();
      } catch (error) {
        open = false;
        if (statusLine) statusLine.textContent = `No se pudo abrir el editor: ${error.message}`;
        onStatus(`No se pudo abrir el editor: ${error.message}`);
      }
    },
    close() {
      if (!open) return;
      open = false;
      clearTimeout(timer);
      timer = null;
      panel.hidden = true;
    },
    setRenderWarnings,
    isOpen() {
      return open;
    }
  };
}
