import { THEMES, applyTheme, customTheme } from './core/themes.js';
import { STYLES, resolveStyle } from './core/styles.js';
import { TYPE, SQUARE_TYPE } from './core/type.js';
import { splitWords } from './core/words.js';
import { SERIF, SANS, fontCss, loadFonts, useFonts } from './core/fonts.js';
import { DETAIL_OVERLAYS } from './views/details.js';
import { encodeSharePayload, decodeSharePayload } from './editor/share.js';
import { buildQrSvg } from './editor/share-qr.js';
import { renderSynoptic, renderFlow, renderVenn, renderFishbone, renderMindMap } from './views/types.js';
import { renderArchitecture } from './views/arquitectura.js';

let WIDTH = 1920;
let HEIGHT = 1080;
const MARGIN = 96;
const SVG_NS = 'http://www.w3.org/2000/svg';
const COLORS = {
  paper: '#F7F4EE',
  ink: '#1B1B1B',
  accent: '#B23A2E',
  grey: '#5C554B',
  line: '#8C8377'
};
const TITLE_FONT = SERIF;
const BODY_FONT = SANS;
const ROUTES = new Set(['mapa', 'mental', 'tiempo', 'comparar', 'tresd', 'sinoptico', 'flujo', 'venn', 'espina', 'arquitectura']);
const EXPORT_ASPECTS = {
  '16:9': { width: 1920, height: 1080 },
  '4:3': { width: 1440, height: 1080 },
  '3:2': { width: 1620, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 }
};
const EXPORT_FORMATS = {
  png: { label: 'PNG', mime: 'image/png' },
  svg: { label: 'SVG', mime: 'image/svg+xml' },
  webp: { label: 'WebP', mime: 'image/webp', quality: 0.92 },
  html: { label: 'HTML', mime: 'text/html;charset=utf-8' }
};
const DATA_FILES = {
  mapa: 'colonialidad.json',
  mental: 'mental.json',
  tiempo: 'tiempo.json',
  comparar: 'comparativo.json',
  tresd: 'colonialidad.json',
  sinoptico: 'sinoptico.json',
  flujo: 'flujo.json',
  venn: 'venn.json',
  espina: 'espina.json',
  arquitectura: 'arquitectura.json'
};

const stage = document.querySelector('#stage');
const stageFrame = document.querySelector('#stage-frame');
const viewport = document.querySelector('#stage-viewport');
const status = document.querySelector('#status');
const exportButton = document.querySelector('#export-button');
const exportAspect = document.querySelector('#export-aspect');
const exportFormat = document.querySelector('#export-format');
const exportFormatLabel = document.querySelector('#export-format-label');
const shareButton = document.querySelector('#share-button');
const shareModal = document.querySelector('#share-modal');
const shareLink = document.querySelector('#share-link');
const shareCopy = document.querySelector('#share-copy');
const shareCopyLabel = document.querySelector('#share-copy-label');
const shareQr = document.querySelector('#share-qr');
const shareNote = document.querySelector('#share-note');
const viewSelect = document.querySelector('#view-select');
const editorButton = document.querySelector('#editor-button');
const editorPanel = document.querySelector('#editor-panel');
const canvasTools = document.querySelector('#canvas-tools');
const canvasHint = document.querySelector('#canvas-hint');
const zoomOut = document.querySelector('#zoom-out');
const zoomReset = document.querySelector('#zoom-reset');
const zoomIn = document.querySelector('#zoom-in');
const themeButton = document.querySelector('#theme-button');
const themeMenu = document.querySelector('#theme-menu');
const themeLabel = document.querySelector('#theme-label');
const themeDots = document.querySelector('#theme-dots');
const themeControl = document.querySelector('#theme-control');
const themeScrim = document.querySelector('#theme-scrim');
const detailModal = document.querySelector('#detail-modal');
const detailModalKicker = document.querySelector('#detail-modal-kicker');
const detailModalTitle = document.querySelector('#detail-modal-title');
const detailModalDefinition = document.querySelector('#detail-modal-definition');
const detailModalQuote = document.querySelector('#detail-modal-quote');
const detailModalCitation = document.querySelector('#detail-modal-citation');
const measurementContext = document.createElement('canvas').getContext('2d');

let activeView = 'mapa';
let activeThree = null;
let disposeActiveView = null;
let renderSequence = 0;
let themeName = 'p3';
let activeStyle = resolveStyle();
let activeStyleName = 'normal';
let currentData = null;
// Editor en vivo: mientras está abierto, su diagrama reemplaza al del archivo o enlace.
let editorOverride = null;
let editorSession = null;
let editorLoading = null;
const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;
let canvasZoom = 1;
let zoomView = null;
let hintTimer = null;
let panState = null;
const detailRegistry = new Map();
// Fuentes del tema propio que deja el exportador; van antes de cargar y medir.
try {
  const faces = localStorage.getItem('trama-theme-fonts');
  if (faces) useFonts(JSON.parse(faces));
} catch (error) { /* sin almacenamiento o fuentes inválidas */ }
const fontsReady = loadFonts();

function makeDetail(title, details, data) {
  const safeTitle = String(title || data?.title || 'Detalle');
  const overlay = DETAIL_OVERLAYS[activeView]?.[safeTitle];
  const definition = details?.definition || overlay?.definition || '';
  const citation = details?.citation || overlay?.citation || data?.source?.citation || '';
  const quote = details?.quote || overlay?.quote || '';
  const hasDetails = Boolean(definition || citation || quote);
  return {
    title: safeTitle,
    kicker: hasDetails ? 'Definición' : 'Referencia',
    definition,
    citation,
    quote
  };
}

function detailAttrs(key, title, details, data) {
  const detail = makeDetail(title, details, data);
  detailRegistry.set(key, detail);
  return {
    'data-detail': key,
    role: 'button',
    tabindex: 0,
    'aria-label': `Ver detalle: ${detail.title}`,
    'aria-haspopup': 'dialog'
  };
}

function openDetailKey(key) {
  const detail = detailRegistry.get(key);
  if (!detail) return;
  detailModalKicker.textContent = detail.kicker;
  detailModalTitle.textContent = detail.title;
  detailModalDefinition.textContent = detail.definition;
  detailModalDefinition.hidden = !detail.definition;
  detailModalCitation.textContent = detail.citation;
  detailModalCitation.hidden = !detail.citation;
  detailModalQuote.textContent = detail.quote ? `“${detail.quote}”` : '';
  detailModalQuote.hidden = !detail.quote;
  if (!detailModal.open) detailModal.showModal();
}

function paintDots(target, theme) {
  target.replaceChildren();
  for (const color of [theme.paper, theme.ink, theme.accent]) {
    const dot = document.createElement('i');
    dot.style.background = color;
    target.append(dot);
  }
}

function buildThemeMenu() {
  themeMenu.replaceChildren();
  for (const [key, theme] of Object.entries(THEMES)) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'theme-option';
    option.dataset.theme = key;
    option.setAttribute('role', 'option');
    const dots = document.createElement('span');
    dots.className = 'theme-dots';
    paintDots(dots, theme);
    const label = document.createElement('span');
    label.textContent = theme.label;
    option.append(dots, label);
    option.addEventListener('click', () => {
      changeTheme(key);
      closeThemeMenu();
    });
    themeMenu.append(option);
  }
}

function openThemeMenu() {
  themeMenu.hidden = false;
  themeScrim.hidden = false;
  themeButton.setAttribute('aria-expanded', 'true');
}

function closeThemeMenu() {
  themeMenu.hidden = true;
  themeScrim.hidden = true;
  themeButton.setAttribute('aria-expanded', 'false');
}

function setThemeState(name) {
  const key = name in THEMES ? name : 'p3';
  const theme = THEMES[key];
  themeName = key;
  applyTheme(theme);
  Object.assign(COLORS, {
    paper: theme.paper,
    ink: theme.ink,
    accent: theme.accent,
    grey: theme.grey,
    line: theme.line
  });
  paintDots(themeDots, theme);
  themeLabel.textContent = theme.label;
  themeButton.setAttribute('aria-label', `Tema: ${theme.label}`);
  for (const option of themeMenu.querySelectorAll('.theme-option')) {
    option.setAttribute('aria-selected', String(option.dataset.theme === key));
  }
  return key;
}

function changeTheme(name) {
  const key = setThemeState(name);
  try { localStorage.setItem('trama-theme', key); } catch (error) { /* sin almacenamiento */ }
  renderRoute();
}

const dataPromises = new Map();

function loadData(file) {
  if (!dataPromises.has(file)) {
    dataPromises.set(file, fetch(`./data/${file}`).then((response) => {
      if (!response.ok) throw new Error(`No se pudo cargar ${file} (${response.status}).`);
      return response.json();
    }));
  }
  return dataPromises.get(file);
}

function fs(n) {
  return activeStyle.font === 1 ? n : Math.round(n * activeStyle.font);
}

function sp(n) {
  return activeStyle.space === 1 ? n : Math.round(n * activeStyle.space);
}

function sw(n) {
  return activeStyle.line === 1 ? n : Number((n * activeStyle.line).toFixed(2));
}

function renderContext() {
  return {
    svgElement,
    createBaseSvg,
    addText,
    addLines,
    splitText,
    measure,
    fs,
    sp,
    sw,
    detailAttrs,
    activeStyle,
    COLORS,
    routes: THEMES[themeName]?.routes,
    brand: themeName === 'custom',
    WIDTH,
    HEIGHT,
    MARGIN,
    BODY_FONT,
    TITLE_FONT
  };
}

function svgElement(tag, attributes = {}, text = null) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  if (text !== null) element.textContent = text;
  return element;
}

function setFont(size, weight = 400, style = 'normal') {
  measurementContext.font = `${style} ${weight} ${size}px ${BODY_FONT}`;
}

function measure(text, size, weight = 400, style = 'normal') {
  setFont(size, weight, style);
  return measurementContext.measureText(text).width;
}

function splitText(text, size, maxWidth = 300, weight = 400, style = 'normal') {
  if (measure(text, size, weight, style) <= maxWidth) return [text];
  const words = splitWords(text);
  if (words.length < 2) return [text];

  let best = null;
  for (let index = 1; index < words.length; index += 1) {
    const lines = [words.slice(0, index).join(' '), words.slice(index).join(' ')];
    const widths = lines.map((line) => measure(line, size, weight, style));
    const score = Math.max(...widths) * 10 + Math.abs(widths[0] - widths[1]);
    if (!best || score < best.score) best = { lines, score };
  }
  return best.lines;
}

function linesWidth(lines, size, weight = 400, style = 'normal') {
  return Math.max(...lines.map((line) => measure(line, size, weight, style)));
}

function splitTextMore(text, size, maxWidth = 300, weight = 400, style = 'normal') {
  const words = splitWords(text);
  if (!words.length) return [''];
  const lines = [];
  let current = '';
  for (const word of words) {
    let pending = word;
    while (pending) {
      const test = current ? `${current} ${pending}` : pending;
      if (measure(test, size, weight, style) <= maxWidth) {
        current = test;
        pending = '';
      } else if (!current) {
        const breakIdx = Math.max(pending.lastIndexOf("-"), pending.lastIndexOf("/"));
        if (breakIdx > 0) {
          const prefix = pending.slice(0, breakIdx + 1);
          if (measure(prefix, size, weight, style) <= maxWidth) {
            lines.push(prefix);
            pending = pending.slice(breakIdx + 1);
            continue;
          }
        }
        let cut = pending.length;
        while (cut > 1 && measure(pending.slice(0, cut), size, weight, style) > maxWidth) cut -= 1;
        lines.push(pending.slice(0, cut));
        pending = pending.slice(cut);
      } else {
        lines.push(current);
        current = '';
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function addText(parent, text, attributes = {}) {
  const element = svgElement('text', {
    'font-family': BODY_FONT,
    'font-size': fs(TYPE.node),
    fill: COLORS.ink,
    ...attributes
  }, text);
  parent.append(element);
  return element;
}

function addLines(parent, lines, attributes = {}, lineHeight = fs(40)) {
  lines.forEach((line, index) => {
    addText(parent, line, {
      ...attributes,
      y: Number(attributes.y) + index * lineHeight
    });
  });
}

function createBaseSvg(view, title, subtitle, description, data, margin = sp(MARGIN)) {
  const svg = svgElement('svg', {
    xmlns: SVG_NS,
    width: WIDTH,
    height: HEIGHT,
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    'data-export-view': view,
    role: 'img',
    'aria-labelledby': `${view}-title ${view}-description`
  });
  svg.append(
    svgElement('title', { id: `${view}-title` }, title),
    svgElement('desc', { id: `${view}-description` }, description),
    svgElement('rect', { width: WIDTH, height: HEIGHT, fill: COLORS.paper }),
    svgElement('text', {
      x: margin,
      y: sp(152),
      'font-family': TITLE_FONT,
      'font-size': fs(TYPE.title),
      'font-weight': 400,
      fill: COLORS.ink
    }, title)
  );

  if (subtitle) {
    svg.append(svgElement('text', {
      x: margin,
      y: sp(204),
      'font-family': BODY_FONT,
      'font-size': fs(TYPE.node),
      fill: COLORS.grey
    }, subtitle));
  }

  addText(svg, data.source.citation, {
    x: margin,
    y: HEIGHT - sp(40),
    'font-size': fs(TYPE.source),
    fill: COLORS.grey
  });
  const logo = brandLogo(data);
  if (logo) {
    addLogo(svg, logo, WIDTH - margin, HEIGHT - sp(40) + sp(10));
  } else {
    addText(svg, footerText(data), {
      x: WIDTH - margin,
      y: HEIGHT - sp(40),
      'font-size': fs(TYPE.source),
      'text-anchor': 'end',
      fill: COLORS.accent
    });
  }
  // Zona libre entre el encabezado y la cita, para vistas que ajustan su dibujo.
  svg.contentTop = (subtitle ? sp(204) : sp(152)) + sp(80);
  svg.contentBottom = HEIGHT - sp(40) - Math.max(fs(TYPE.source), logo ? logo.height - sp(10) : 0) - sp(24);
  return svg;
}

function footerText(data) {
  return String(data?.footer || 'Trama').trim() || 'Trama';
}

/** Logo del tema propio para la esquina de la firma; un pie escrito en el archivo manda. */
function brandLogo(data) {
  const image = THEMES[themeName]?.logo || THEMES[themeName]?.mark;
  if (!image || data?.footer) return null;
  const scale = Math.min(sp(48) / image.height, sp(240) / image.width);
  return { href: image.href, width: image.width * scale, height: image.height * scale };
}

function addLogo(svg, logo, right, bottom) {
  svg.append(svgElement('image', {
    href: logo.href, x: right - logo.width, y: bottom - logo.height, width: logo.width, height: logo.height
  }));
}

const SQUARE_WIDTH = 1080;
const SQUARE_HEIGHT = 1080;

function createSquareBaseSvg(view, title, subtitle, description, data, margin = sp(MARGIN)) {
  const width = SQUARE_WIDTH;
  const height = SQUARE_HEIGHT;
  const svg = svgElement('svg', {
    xmlns: SVG_NS,
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    'data-export-view': view,
    role: 'img',
    'aria-labelledby': `${view}-title ${view}-description`
  });
  svg.append(
    svgElement('title', { id: `${view}-title` }, title),
    svgElement('desc', { id: `${view}-description` }, description),
    svgElement('rect', { width, height, fill: COLORS.paper })
  );
  const titleSize = fs(SQUARE_TYPE.title);
  const titleLineHeight = fs(54);
  const titleLines = splitText(title, titleSize, width - 2 * margin, 400);
  const titleY = sp(112);
  addLines(svg, titleLines, {
    x: margin, y: titleY, 'font-family': TITLE_FONT,
    'font-size': titleSize, 'font-weight': 400, fill: COLORS.ink
  }, titleLineHeight);
  let nextY = titleY + (titleLines.length - 1) * titleLineHeight;
  if (subtitle) {
    const subtitleSize = fs(SQUARE_TYPE.node);
    const subtitleLineHeight = fs(34);
    const subtitleLines = splitText(subtitle, subtitleSize, width - 2 * margin, 400);
    const subtitleY = nextY + sp(46);
    addLines(svg, subtitleLines, {
      x: margin, y: subtitleY, 'font-family': BODY_FONT,
      'font-size': subtitleSize, fill: COLORS.grey
    }, subtitleLineHeight);
    nextY = subtitleY + (subtitleLines.length - 1) * subtitleLineHeight;
  }
  const citeSize = fs(SQUARE_TYPE.source);
  const brandSize = fs(SQUARE_TYPE.source);
  const brand = footerText(data);
  const logo = brandLogo(data);
  const brandWidth = logo ? logo.width : measure(brand, brandSize, 500);
  const footerMax = width - 2 * margin - brandWidth - sp(28);
  const citationLines = splitTextMore(data.source.citation, citeSize, footerMax, 400);
  const footerBase = height - sp(40);
  addLines(svg, citationLines, {
    x: margin, y: footerBase - (citationLines.length - 1) * fs(24),
    'font-size': citeSize, fill: COLORS.grey
  }, fs(24));
  if (logo) addLogo(svg, logo, width - margin, footerBase + sp(10));
  else {
    addText(svg, brand, {
      x: width - margin, y: footerBase,
      'font-size': brandSize, 'text-anchor': 'end', fill: COLORS.accent
    });
  }
  svg.contentTop = nextY + sp(72);
  svg.contentBottom = Math.min(footerBase - (citationLines.length - 1) * fs(24) - citeSize,
    logo ? footerBase + sp(10) - logo.height : Infinity) - sp(24);
  return svg;
}

function renderSquareFlow(data) {
  const ctx = {
    ...renderContext(),
    WIDTH: SQUARE_WIDTH,
    HEIGHT: SQUARE_HEIGHT,
    createBaseSvg: createSquareBaseSvg,
    square: true
  };
  return renderFlow(data, ctx);
}

function renderSquareMap(data) {
  const previousWidth = WIDTH;
  const previousHeight = HEIGHT;
  WIDTH = SQUARE_WIDTH;
  HEIGHT = SQUARE_HEIGHT;
  try {
    const margin = sp(64);
    const layout = {
      levelX: [margin, sp(410), sp(760)],
      rootTextWidth: sp(150),
      branchTextWidth: sp(200),
      leafTextWidth: sp(236),
      rootSize: 27,
      branchSize: 24,
      leafSize: 22,
      leafTop: sp(250),
      leafBottom: sp(HEIGHT - 120),
      leafGap: sp(24)
    };
    const svg = createSquareBaseSvg(
      'mapa', data.title, data.subtitle,
      'Mapa conceptual de izquierda a derecha.', data, margin
    );
    const { nodes, byId } = prepareMapNodes(data, margin, layout);
    const edgeLabels = drawMapEdges(svg, data, byId, margin, { square: true });
    drawMapNodes(svg, nodes, data);
    svg.append(edgeLabels);
    return svg;
  } finally {
    WIDTH = previousWidth;
    HEIGHT = previousHeight;
  }
}

function renderSquareView(view, data) {
  if (view === 'mapa') return renderSquareMap(data);
  if (view === 'flujo') return renderSquareFlow(data);
  const previousWidth = WIDTH;
  const previousHeight = HEIGHT;
  WIDTH = SQUARE_WIDTH;
  HEIGHT = SQUARE_HEIGHT;
  try {
    const ctx = {
      ...renderContext(),
      WIDTH,
      HEIGHT,
      createBaseSvg: createSquareBaseSvg,
      square: true
    };
    switch (view) {
      case 'sinoptico': return renderSynoptic(data, ctx);
      case 'mental': return renderMindMap(data, ctx);
      case 'venn': return renderVenn(data, ctx);
      case 'espina': return renderFishbone(data, ctx);
      case 'tiempo': return renderTimeline(data, { square: true });
      case 'comparar': return renderComparison(data, { square: true });
      default: throw new Error(`Vista sin layout 1:1: ${view}`);
    }
  } finally {
    WIDTH = previousWidth;
    HEIGHT = previousHeight;
  }
}

function prepareMapNodes(data, margin, layout = null) {
  const levelX = layout?.levelX || [
    margin,
    margin + (WIDTH - 2 * margin) * (131 / 432),
    margin + (WIDTH - 2 * margin) * (17 / 24)
  ];
  const nodes = data.nodes.map((node) => {
    const level = node.level === 2 ? 'detail' : node.level === 0 ? 'lead' : 'node';
    const size = fs((layout ? SQUARE_TYPE : TYPE)[level]);
    const weight = node.level < 2 ? 600 : 400;
    const textMax = layout
      ? (node.level === 2 ? layout.leafTextWidth : node.level === 0 ? layout.rootTextWidth : layout.branchTextWidth)
      : sp(300);
    const lines = splitText(node.label, size, textMax, weight);
    const textWidth = linesWidth(lines, size, weight);
    const boxed = node.level < 2;
    const height = node.level === 0
      ? Math.max(sp(88), lines.length * fs(44) + sp(36))
      : boxed
        ? Math.max(sp(78), lines.length * fs(40) + sp(32))
        : Math.max(sp(layout ? 34 : 46), lines.length * fs(layout ? 30 : 34) + sp(layout ? 8 : 12));
    return {
      ...node,
      size,
      weight,
      lines,
      textWidth,
      width: boxed ? textWidth + (layout ? sp(40) : sp(56)) : textWidth,
      height,
      x: levelX[node.level],
      y: 0
    };
  });
  const byId = new Map(nodes.map((node) => [node.id, node]));

  const leafNodes = nodes.filter((node) => node.level === 2);
  const leafTop = layout?.leafTop ?? sp(300);
  let leafGap = layout?.leafGap ?? sp(20);
  if (layout && leafNodes.length > 1) {
    const totalHeight = leafNodes.reduce((sum, leaf) => sum + leaf.height, 0);
    const available = (layout.leafBottom ?? HEIGHT - sp(120)) - leafTop;
    const fitGap = (available - totalHeight) / (leafNodes.length - 1);
    if (totalHeight + leafGap * (leafNodes.length - 1) > available) {
      leafGap = Math.max(2, fitGap);
    }
  }
  let leafCursor = leafTop;
  for (const leaf of leafNodes) {
    leaf.y = leafCursor + leaf.height / 2;
    leafCursor += leaf.height + leafGap;
  }

  const levelOneNodes = nodes.filter((node) => node.level === 1);
  const unplaced = [];
  for (const node of levelOneNodes) {
    const children = data.edges
      .filter((edge) => edge.from === node.id)
      .map((edge) => byId.get(edge.to))
      .filter((child) => child?.level === 2);
    if (children.length) {
      node.y = children.reduce((sum, child) => sum + child.y, 0) / children.length;
    } else {
      node.y = null;
      unplaced.push(node);
    }
  }
  if (unplaced.length) {
    const firstLeaf = leafNodes[0];
    const lastLeaf = leafNodes[leafNodes.length - 1];
    const fallbackBottom = layout?.leafBottom ?? HEIGHT - sp(120);
    const minY = firstLeaf ? firstLeaf.y : (leafTop + fallbackBottom) / 2;
    const maxY = lastLeaf ? lastLeaf.y : minY;
    unplaced.forEach((node, index) => {
      node.y = unplaced.length === 1 ? minY : minY + (maxY - minY) * index / (unplaced.length - 1);
    });
  }

  if (layout && levelOneNodes.length > 1) {
    const branchGap = sp(18);
    const topLimit = sp(230) + levelOneNodes[0].height / 2;
    const bottomLimit = (layout.leafBottom ?? HEIGHT - sp(120));
    const sorted = levelOneNodes.slice().sort((a, b) => a.y - b.y);
    if (sorted[0].y < topLimit) sorted[0].y = topLimit;
    for (let i = 1; i < sorted.length; i += 1) {
      const previous = sorted[i - 1];
      const minY = previous.y + previous.height / 2 + branchGap + sorted[i].height / 2;
      if (sorted[i].y < minY) sorted[i].y = minY;
    }
    const last = sorted[sorted.length - 1];
    if (last.y + last.height / 2 > bottomLimit) {
      last.y = bottomLimit - last.height / 2;
      for (let i = sorted.length - 2; i >= 0; i -= 1) {
        const next = sorted[i + 1];
        const maxY = next.y - next.height / 2 - branchGap - sorted[i].height / 2;
        if (sorted[i].y > maxY) sorted[i].y = maxY;
      }
    }
  }

  const rootData = data.nodes.find((node) => node.level === 0);
  const root = byId.get(rootData.id);
  root.y = levelOneNodes.length
    ? levelOneNodes.reduce((sum, node) => sum + node.y, 0) / levelOneNodes.length
    : (leafTop + (layout?.leafBottom ?? HEIGHT - sp(120))) / 2;
  return { nodes, byId };
}

function edgeGeometry(edge, byId, margin) {
  const from = byId.get(edge.from);
  const to = byId.get(edge.to);
  const sameDepth = from.level === 2 && to.level === 2;
  const start = {
    x: sameDepth ? from.x + sp(20) + from.width : from.x + from.width,
    y: from.y
  };
  const end = {
    x: sameDepth ? to.x + sp(20) + to.width : to.level === 2 ? to.x - sp(10) : to.x,
    y: to.y
  };

  let controlOne;
  let controlTwo;
  if (sameDepth) {
    controlOne = { x: WIDTH - margin - sp(84), y: start.y };
    controlTwo = { x: WIDTH - margin - sp(84), y: end.y };
  } else {
    const distance = Math.max(sp(90), (end.x - start.x) * 0.46);
    controlOne = { x: start.x + distance, y: start.y };
    controlTwo = { x: end.x - distance, y: end.y };
  }
  const labelPoint = {
    x: (start.x + 3 * controlOne.x + 3 * controlTwo.x + end.x) / 8,
    y: (start.y + 3 * controlOne.y + 3 * controlTwo.y + end.y) / 8
  };
  const path = `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}`;
  return { path, labelPoint, gapWidth: end.x - start.x };
}

function drawMapEdges(svg, data, byId, margin, options = {}) {
  const layer = svgElement('g', { 'aria-hidden': 'true' });
  const labelLayer = svgElement('g', { 'aria-hidden': 'true' });
  for (const edge of data.edges) {
    const { path, labelPoint, gapWidth } = edgeGeometry(edge, byId, margin);
    layer.append(svgElement('path', {
      d: path,
      fill: 'none',
      stroke: COLORS.line,
      'stroke-width': sw(1.8),
      'data-edge': edge.id
    }));

    if (edge.label) {
      if (options.square) {
        const size = fs(SQUARE_TYPE.source);
        const maxWidth = Math.max(sp(30), gapWidth - sp(22));
        const lines = splitTextMore(edge.label, size, maxWidth, 500);
        const labelLineH = fs(20);
        const width = Math.max(...lines.map((line) => measure(line, size, 500))) + sp(8);
        const labelHeight = lines.length * labelLineH + sp(6);
        const x = labelPoint.x;
        const y = labelPoint.y;
        labelLayer.append(
          svgElement('rect', {
            x: x - width / 2, y: y - labelHeight / 2,
            width, height: labelHeight, rx: sp(3),
            fill: COLORS.paper
          })
        );
        lines.forEach((line, index) => {
          labelLayer.append(svgElement('text', {
            x,
            y: y - ((lines.length - 1) * labelLineH) / 2 + index * labelLineH + size * 0.34,
            'font-family': BODY_FONT,
            'font-size': size,
            'font-weight': 500,
            'text-anchor': 'middle',
            fill: COLORS.ink
          }, line));
        });
      } else {
        const size = fs(TYPE.source);
        const width = measure(edge.label, size) + sp(22);
        const labelHeight = sp(36);
        labelLayer.append(
          svgElement('rect', {
            x: labelPoint.x - width / 2,
            y: labelPoint.y - labelHeight / 2,
            width,
            height: labelHeight,
            fill: COLORS.paper
          }),
          svgElement('text', {
            x: labelPoint.x,
            y: labelPoint.y + sp(8),
            'font-family': BODY_FONT,
            'font-size': size,
            'font-weight': 500,
            'text-anchor': 'middle',
            fill: COLORS.ink
          }, edge.label)
        );
      }
    }
  }
  svg.append(layer);
  return labelLayer;
}

function drawMapNodes(svg, nodes, data) {
  const layer = svgElement('g');
  for (const node of nodes) {
    const group = svgElement('g', {
      'data-node': node.id,
      'data-level': node.level,
      ...detailAttrs(`mapa-${node.id}`, node.label, node.details, data)
    });
    if (node.level < 2) {
      group.append(svgElement('rect', {
        x: node.x,
        y: node.y - node.height / 2,
        width: node.width,
        height: node.height,
        fill: node.level === 0 ? COLORS.ink : COLORS.paper,
        stroke: node.level === 0 ? 'none' : COLORS.ink,
        'stroke-width': node.level === 0 ? 0 : sw(2)
      }));
      addLines(group, node.lines, {
        x: node.x + node.width / 2,
        y: node.y - ((node.lines.length - 1) * fs(40)) / 2 + node.size * 0.34,
        'font-size': node.size,
        'font-weight': node.weight,
        'text-anchor': 'middle',
        fill: node.level === 0 ? COLORS.paper : COLORS.ink
      }, fs(40));
    } else {
      group.append(svgElement('circle', {
        cx: node.x,
        cy: node.y,
        r: 4,
        fill: COLORS.accent
      }));
      addLines(group, node.lines, {
        x: node.x + sp(20),
        y: node.y - ((node.lines.length - 1) * fs(36)) / 2 + fs(10),
        'font-size': node.size,
        'font-weight': node.weight
      }, fs(36));
    }
    layer.append(group);
  }
  svg.append(layer);
}

function renderMap(data) {
  const margin = sp(MARGIN);
  const svg = createBaseSvg(
    'mapa',
    data.title,
    data.subtitle,
    'Mapa conceptual de izquierda a derecha.',
    data,
    margin
  );
  const { nodes, byId } = prepareMapNodes(data, margin);
  const labelLayer = drawMapEdges(svg, data, byId, margin);
  drawMapNodes(svg, nodes, data);
  svg.append(labelLayer);
  return svg;
}

function timelineX(year, range, margin) {
  return margin + ((year - range.start) / (range.end - range.start)) * (WIDTH - 2 * margin);
}

function deriveTimelineRange(events) {
  const years = events.map((event) => event.year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  const start = Math.floor(first / 10) * 10;
  const end = Math.max(start + 10, Math.ceil(last / 10) * 10);
  return { start, end, step: 10 };
}

function prepareTimelineLabels(events, range, margin, square = false) {
  const lanes = { above: [], below: [] };
  const yearLanes = [];
  return events.map((event, index) => {
    const authorSize = fs(square ? SQUARE_TYPE.node : TYPE.node);
    const workSize = fs(square ? SQUARE_TYPE.detail : TYPE.detail);
    const workLineHeight = fs(square ? 28 : 32);
    const workLines = event.work
      ? (square ? splitTextMore : splitText)(event.work, workSize, sp(square ? 210 : 280), 400, 'italic')
      : [];
    const contentWidth = Math.max(
      measure(event.author, authorSize, 600),
      workLines.length ? linesWidth(workLines, workSize, 400, 'italic') : 0
    );
    const width = contentWidth + sp(36);
    const pointX = timelineX(event.year, range, margin);
    const center = Math.max(
      margin + width / 2,
      Math.min(WIDTH - margin - width / 2, pointX)
    );
    const side = index % 2 === 0 ? 'above' : 'below';
    const workHeight = workLines.length
      ? sp(38) + (workLines.length - 1) * workLineHeight + sp(14)
      : sp(14);
    const cardHeight = authorSize + workHeight + sp(20);
    const laneStep = cardHeight + sp(44);
    let lane = 0;
    const overlaps = (other) => (
      Math.abs(center - other.center) < (width + other.width) / 2 + sp(28)
    );
    while (lanes[side][lane]?.some(overlaps)) lane += 1;

    const yearSize = fs(TYPE.detail);
    const yearWidth = measure(String(event.year), yearSize, 600);
    let yearLane = 0;
    const yearOverlaps = (other) => (
      Math.abs(pointX - other.x) < (yearWidth + other.width) / 2 + sp(14)
    );
    while (yearLanes[yearLane]?.some(yearOverlaps)) yearLane += 1;
    (yearLanes[yearLane] ||= []).push({ x: pointX, width: yearWidth });

    const prepared = {
      ...event,
      authorSize,
      workSize,
      workLineHeight,
      workLines,
      workHeight,
      laneStep,
      width,
      center,
      side,
      lane,
      yearLane
    };
    (lanes[side][lane] ||= []).push(prepared);
    return prepared;
  });
}

function drawTimelineAxis(svg, range, margin) {
  const axisY = 540;
  svg.append(svgElement('line', {
    x1: margin,
    y1: axisY,
    x2: WIDTH - margin,
    y2: axisY,
    stroke: COLORS.ink,
    'stroke-width': sw(2)
  }));

  for (let year = range.start; year < range.end; year += range.step) {
    const x = timelineX(year, range, margin);
    svg.append(svgElement('line', {
      x1: x,
      y1: axisY - sp(9),
      x2: x,
      y2: axisY + sp(9),
      stroke: COLORS.ink,
      'stroke-width': sw(1.5)
    }));
  }
}

// Se dibujan después de los hitos para que las líneas no atraviesen los años.
function drawTimelineYears(svg, range, margin, eventYears) {
  const size = fs(TYPE.source);
  for (let year = range.start; year < range.end; year += range.step) {
    if (eventYears.has(year)) continue;
    const x = timelineX(year, range, margin);
    const label = String(year);
    const width = measure(label, size, 400);
    const anchor = year === range.start ? 'start' : 'middle';
    const left = anchor === 'start' ? x - sp(4) : x - width / 2;
    svg.append(svgElement('rect', {
      x: left - sp(6),
      y: 540 + sp(118),
      width: width + sp(12),
      height: sp(26),
      fill: COLORS.paper
    }));
    addText(svg, label, {
      x,
      y: 540 + sp(136),
      'font-size': size,
      'text-anchor': anchor,
      fill: COLORS.grey
    });
  }
  if (eventYears.has(range.end)) return;
  const finalYear = String(range.end);
  const width = measure(finalYear, size, 400);
  svg.append(svgElement('rect', {
    x: WIDTH - margin - width - sp(6),
    y: 540 + sp(118),
    width: width + sp(12),
    height: sp(26),
    fill: COLORS.paper
  }));
  addText(svg, finalYear, {
    x: WIDTH - margin,
    y: 540 + sp(136),
    'font-size': size,
    'text-anchor': 'end',
    fill: COLORS.grey
  });
}

function drawTimelineEvent(svg, event, range, margin, data, index, options = {}) {
  const square = Boolean(options.square);
  const axisY = 540;
  const pointX = timelineX(event.year, range, margin);
  const desiredLabelY = event.side === 'above'
    ? axisY - sp(square ? 130 : 150) - event.lane * event.laneStep
    : axisY + sp(square ? 190 : 208) + event.lane * event.laneStep;
  // Las bandas de cabecera y pie quedan reservadas incluso cuando hay varios carriles.
  const labelY = event.side === 'above'
    ? Math.max(sp(square ? 225 : 250), desiredLabelY)
    : Math.min(HEIGHT - sp(square ? 200 : 120), desiredLabelY);
  const cardTop = labelY - event.authorSize - sp(12);
  const cardBottom = labelY + (event.workLines.length
    ? sp(38) + (event.workLines.length - 1) * event.workLineHeight + sp(10)
    : sp(24));
  const connectorY = event.side === 'above' ? cardBottom : cardTop;
  const cardHeight = cardBottom - cardTop;
  const details = event.details || null;
  const group = svgElement('g', detailAttrs(
    `tiempo-${index}`,
    `${event.author} (${event.year})`,
    details,
    data
  ));

  const startY = axisY + (event.side === 'above' ? -sp(8) : sp(8));
  const midY = (startY + connectorY) / 2;
  group.append(
    svgElement('path', {
      d: `M ${pointX} ${startY} C ${pointX} ${midY}, ${event.center} ${midY}, ${event.center} ${connectorY}`,
      fill: 'none',
      stroke: COLORS.line,
      'stroke-width': sw(1.4)
    }),
    svgElement('circle', {
      cx: pointX,
      cy: axisY,
      r: 7,
      fill: COLORS.accent,
      'data-year': event.year
    }),
    svgElement('rect', {
      x: event.center - event.width / 2,
      y: cardTop,
      width: event.width,
      height: cardHeight,
      rx: sp(4),
      fill: COLORS.paper,
      stroke: COLORS.ink,
      'stroke-width': sw(1.2)
    })
  );
  const eventYearSize = fs(TYPE.detail);
  const eventYearWidth = measure(String(event.year), eventYearSize, 600);
  const eventYearY = axisY + sp(44) + event.yearLane * sp(38);
  group.append(svgElement('rect', {
    x: pointX - eventYearWidth / 2 - sp(8),
    y: eventYearY - sp(22),
    width: eventYearWidth + sp(16),
    height: sp(30),
    fill: COLORS.paper
  }));
  addText(group, String(event.year), {
    x: pointX,
    y: eventYearY,
    'font-size': eventYearSize,
    'font-weight': 600,
    'text-anchor': 'middle'
  });
  addText(group, event.author, {
    x: event.center,
    y: labelY,
    'font-size': event.authorSize,
    'font-weight': 600,
    'text-anchor': 'middle',
    'data-label-year': event.year
  });
  addLines(group, event.workLines, {
    x: event.center,
    y: labelY + sp(38),
    'font-size': event.workSize,
    'font-style': 'italic',
    'text-anchor': 'middle',
    fill: COLORS.grey
  }, event.workLineHeight);
  svg.append(group);
}

function renderTimeline(data, options = {}) {
  const square = Boolean(options.square);
  const margin = sp(MARGIN);
  const events = data.events || [];
  const range = data.range
    ? { ...data.range, step: data.range.step || 10 }
    : deriveTimelineRange(events);
  const years = events.map((event) => event.year);
  const svg = (square ? createSquareBaseSvg : createBaseSvg)(
    'tiempo',
    data.title,
    data.subtitle,
    `Línea de tiempo de ${events.length} hitos entre ${Math.min(...years)} y ${Math.max(...years)}.`,
    data,
    margin
  );
  drawTimelineAxis(svg, range, margin);
  const labelsLayer = svgElement('g');
  prepareTimelineLabels(events, range, margin, square).forEach((event, index) => {
    drawTimelineEvent(labelsLayer, event, range, margin, data, index, { square });
  });
  svg.append(labelsLayer);
  drawTimelineYears(svg, range, margin, new Set(years));
  return svg;
}

function renderComparison(data, options = {}) {
  const square = Boolean(options.square);
  const margin = sp(MARGIN);
  const svg = (square ? createSquareBaseSvg : createBaseSvg)(
    'comparar',
    data.title,
    data.subtitle,
    `Cuadro comparativo de ${data.columns.join(', ')} según ${data.rows.length} criterios.`,
    data,
    margin
  );
  const tableX = margin;
  const tableWidth = WIDTH - 2 * margin;
  const firstColumn = sp(square ? 250 : 360);
  const authorColumn = (tableWidth - firstColumn) / data.columns.length;
  const columns = [
    tableX,
    ...data.columns.map((_, index) => tableX + firstColumn + index * authorColumn)
  ];
  const tableTop = sp(square ? 280 : 300);
  const headerBottom = sp(square ? 392 : 390);
  const footerTop = HEIGHT - sp(square ? 140 : 80);
  const rowHeight = Math.min(sp(square ? 120 : 130), (footerTop - headerBottom) / data.rows.length);
  const headingSize = fs(square ? SQUARE_TYPE.node : TYPE.node);
  const cellSize = fs(square ? SQUARE_TYPE.detail : TYPE.node);
  const cellLineH = fs(square ? 28 : 38);
  const cellPad = sp(square ? 16 : 24);

  svg.append(svgElement('line', {
    x1: tableX,
    y1: tableTop,
    x2: WIDTH - margin,
    y2: tableTop,
    stroke: COLORS.ink,
    'stroke-width': sw(3)
  }));

  ['Criterio', ...data.columns].forEach((heading, index) => {
    const headingX = columns[index] + (index === 0 ? 0 : sp(square ? 14 : 24));
    if (square) {
      const maxWidth = (index === 0 ? firstColumn : authorColumn) - sp(index === 0 ? 8 : 18);
      const headingLines = splitTextMore(heading, headingSize, maxWidth, 600);
      const lineHeight = Math.round(headingSize * 1.15);
      const blockHeight = headingLines.length * lineHeight;
      addLines(svg, headingLines, {
        x: headingX,
        y: tableTop + (headerBottom - tableTop - blockHeight) / 2 + headingSize * 0.8,
        'font-size': headingSize,
        'font-weight': 600,
        role: 'columnheader'
      }, lineHeight);
    } else {
      addText(svg, heading, {
        x: headingX,
        y: tableTop + sp(54),
        'font-size': headingSize,
        'font-weight': 600,
        role: 'columnheader'
      });
    }
  });
  svg.append(svgElement('line', {
    x1: tableX,
    y1: headerBottom,
    x2: WIDTH - margin,
    y2: headerBottom,
    stroke: COLORS.line,
    'stroke-width': sw(1)
  }));

  data.rows.forEach(({ criterion, cells }, rowIndex) => {
    const rowTop = headerBottom + rowIndex * rowHeight;
    const wrapped = [criterion, ...cells].map((value, columnIndex) => {
      const weight = columnIndex === 0 ? 600 : 400;
      const maxWidth = columnIndex === 0 ? firstColumn - sp(square ? 16 : 24) : authorColumn - sp(square ? 28 : 48);
      return (square ? splitTextMore : splitText)(value, cellSize, maxWidth, weight);
    });
    const firstLine = rowTop + (rowHeight - (Math.max(...wrapped.map((l) => l.length)) - 1) * cellLineH) / 2 + cellSize * 0.3;
    [criterion, ...cells].forEach((value, columnIndex) => {
      const size = cellSize;
      const weight = columnIndex === 0 ? 600 : 400;
      const lines = wrapped[columnIndex];
      const title = columnIndex === 0
        ? criterion
        : `${data.columns[columnIndex - 1]} · ${criterion}`;
      const cell = svgElement('g', detailAttrs(
        `comparar-${rowIndex}-${columnIndex}`,
        title,
        { definition: value },
        data
      ));
      cell.append(svgElement('rect', {
        x: columns[columnIndex],
        y: rowTop,
        width: columnIndex === 0 ? firstColumn : authorColumn,
        height: rowHeight,
        fill: 'transparent'
      }));
      addLines(cell, lines, {
        x: columns[columnIndex] + (columnIndex === 0 ? 0 : cellPad),
        y: firstLine,
        'font-size': size,
        'font-weight': weight,
      }, cellLineH);
      svg.append(cell);
    });
    svg.append(svgElement('line', {
      x1: tableX,
      y1: rowTop + rowHeight,
      x2: WIDTH - margin,
      y2: rowTop + rowHeight,
      stroke: COLORS.line,
      'stroke-width': sw(1)
    }));
  });
  return svg;
}

function hashState() {
  const raw = location.hash.slice(1);
  const [routePart, queryPart = ''] = raw.split('?');
  return {
    route: ROUTES.has(routePart) ? routePart : 'mapa',
    params: new URLSearchParams(queryPart)
  };
}

function currentRoute() {
  return hashState().route;
}

function shareParams() {
  const hashParams = hashState().params;
  const searchParams = new URLSearchParams(location.search);
  return {
    encoded: hashParams.get('d') || searchParams.get('d'),
    style: hashParams.get('estilo') || searchParams.get('estilo'),
    slug: hashParams.get('slug') || searchParams.get('slug')
  };
}

async function loadRouteData(view) {
  const { encoded, slug } = shareParams();
  if (encoded) return decodeSharePayload(encoded);
  if (slug) {
    const clean = String(slug).trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(clean)) throw new Error('Slug de mapa inválido.');
    return loadData(`${clean}.json`);
  }
  return loadData(DATA_FILES[view] || 'colonialidad.json');
}

function updateActiveButton(view) {
  viewSelect.value = view;
}

function showMessage(title, detail) {
  const margin = sp(MARGIN);
  const svg = svgElement('svg', {
    xmlns: SVG_NS,
    width: WIDTH,
    height: HEIGHT,
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    role: 'alert'
  });
  svg.append(svgElement('rect', { width: WIDTH, height: HEIGHT, fill: COLORS.paper }));
  addText(svg, title, {
    x: margin,
    y: sp(180),
    'font-family': TITLE_FONT,
    'font-size': fs(TYPE.title)
  });
  addText(svg, detail, {
    x: margin,
    y: sp(244),
    'font-size': fs(TYPE.node),
    fill: COLORS.grey
  });
  stage.replaceChildren(svg);
}

async function renderRoute() {
  const sequence = ++renderSequence;
  const view = currentRoute();
  const changedView = zoomView !== view;
  activeView = view;
  if (changedView) {
    zoomView = view;
    canvasZoom = 1;
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
  }
  stage.style.setProperty('--canvas-zoom', String(canvasZoom));
  stage.classList.toggle('is-zoomed', view !== 'tresd' && canvasZoom > 1);
  canvasTools.hidden = view === 'tresd';
  if (view === 'tresd') hideCanvasHint();
  updateZoomUI();
  updateExportFormatUI();
  stage.dataset.view = view;
  updateActiveButton(view);
  disposeActiveView?.();
  disposeActiveView = null;
  activeThree = null;
  stage.setAttribute('aria-busy', 'true');

  try {
    const data = editorOverride ? editorOverride.data : await loadRouteData(view);
    await fontsReady;
    if (sequence !== renderSequence) return;
    currentData = data;
    detailRegistry.clear();

    // Sin un tema elegido a mano, arquitectura usa el del archivo o P3; el resto, papel.
    let chosen = null;
    try { chosen = localStorage.getItem('trama-theme'); } catch (error) { /* sin almacenamiento */ }
    if (!chosen) setThemeState(view === 'arquitectura' && data.theme ? data.theme : 'p3');

    if (view !== 'tresd') {
      const { style } = shareParams();
      const wanted = STYLES[style] ? style : data.style;
      activeStyleName = STYLES[wanted] ? wanted : 'normal';
      activeStyle = resolveStyle(activeStyleName);
    }

    if (view === 'mapa') {
      stage.replaceChildren(renderMap(data));
    } else if (view === 'tiempo') {
      stage.replaceChildren(renderTimeline(data));
    } else if (view === 'comparar') {
      stage.replaceChildren(renderComparison(data));
    } else if (view === 'sinoptico') {
      stage.replaceChildren(renderSynoptic(data, renderContext()));
    } else if (view === 'flujo') {
      stage.replaceChildren(renderFlow(data, renderContext()));
    } else if (view === 'venn') {
      stage.replaceChildren(renderVenn(data, renderContext()));
    } else if (view === 'espina') {
      stage.replaceChildren(renderFishbone(data, renderContext()));
    } else if (view === 'arquitectura') {
      stage.replaceChildren(renderArchitecture(data, { ...renderContext(), theme: THEMES[themeName] }));
    } else if (view === 'mental') {
      stage.replaceChildren(renderMindMap(data, renderContext()));
    } else {
      const { createDepthView, setDepthTheme } = await import('./views/depth-view.js');
      if (sequence !== renderSequence) return;
      setDepthTheme(THEMES[themeName]);
      activeThree = createDepthView(stage, data);
      disposeActiveView = () => activeThree?.dispose();
    }
    const avisos = stage.querySelector(':scope > svg')?.getAttribute('data-avisos');
    editorSession?.setRenderWarnings(avisos ? JSON.parse(avisos) : []);
    if (changedView && view !== 'tresd') requestAnimationFrame(showCanvasHint);
    status.textContent = `Vista ${view === 'tresd' ? 'Mapa 3D' : view} cargada.`;
  } catch (error) {
    if (sequence !== renderSequence) return;
    const detail = view === 'tresd'
      ? 'No se pudo iniciar WebGL o cargar el módulo local de Three.js.'
      : error.message || 'Revisa que la aplicación se sirva mediante un servidor HTTP local.';
    showMessage('No se pudo cargar la vista', detail);
    status.textContent = view === 'tresd' ? `${detail} ${error.message}` : detail;
  } finally {
    if (sequence === renderSequence) stage.setAttribute('aria-busy', 'false');
  }
}

function updateZoomUI() {
  const percent = Math.round(canvasZoom * 100);
  zoomReset.textContent = `${percent}%`;
  zoomReset.setAttribute('aria-label', `Ajustar zoom al 100% (actual ${percent}%)`);
  zoomReset.disabled = canvasZoom <= ZOOM_MIN;
  zoomOut.disabled = canvasZoom <= ZOOM_MIN;
  zoomIn.disabled = canvasZoom >= ZOOM_MAX;
}

function applyCanvasZoom(value) {
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));
  if (next === canvasZoom) {
    updateZoomUI();
    return;
  }
  const ratioX = stage.scrollWidth ? (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth : 0;
  const ratioY = stage.scrollHeight ? (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight : 0;
  canvasZoom = next;
  stage.style.setProperty('--canvas-zoom', String(canvasZoom));
  stage.classList.toggle('is-zoomed', activeView !== 'tresd' && canvasZoom > 1);
  updateZoomUI();
  requestAnimationFrame(() => {
    stage.scrollLeft = Math.max(0, ratioX * stage.scrollWidth - stage.clientWidth / 2);
    stage.scrollTop = Math.max(0, ratioY * stage.scrollHeight - stage.clientHeight / 2);
  });
}

function resetCanvasZoom() {
  canvasZoom = 1;
  stage.style.setProperty('--canvas-zoom', '1');
  stage.classList.remove('is-zoomed');
  stage.scrollTo(0, 0);
  updateZoomUI();
  hideCanvasHint();
}

function hideCanvasHint() {
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = null;
  canvasHint.hidden = true;
}

function showCanvasHint() {
  if (activeView === 'tresd' || !window.matchMedia('(max-width: 760px)').matches) return;
  canvasHint.hidden = false;
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { canvasHint.hidden = true; hintTimer = null; }, 3500);
}

function endCanvasPan(event) {
  if (!panState || (event && event.pointerId !== panState.pointerId)) return;
  if (stage.hasPointerCapture?.(panState.pointerId)) stage.releasePointerCapture(panState.pointerId);
  panState = null;
  stage.classList.remove('is-panning');
}

function fitStage() {
  // El escenario ya es responsivo por CSS; la vista 3D ajusta su canvas con ResizeObserver.
}

function downloadURL(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function loadSvgImage(svg) {
  return new Promise((resolve, reject) => {
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('width', String(Number(svg.getAttribute('width')) || WIDTH));
    clone.setAttribute('height', String(Number(svg.getAttribute('height')) || HEIGHT));
    const source = new XMLSerializer().serializeToString(clone);
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo rasterizar el SVG.'));
    };
    image.src = url;
  });
}

function canvasBlob(canvas, mime = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen.'));
        return;
      }
      if (mime === 'image/webp' && blob.type !== 'image/webp') {
        reject(new Error('Este navegador no permite exportar WebP.'));
        return;
      }
      resolve(blob);
    }, mime, quality);
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  downloadURL(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createExportCanvas(source, aspect) {
  const { width: destW, height: destH } = EXPORT_ASPECTS[aspect];
  const canvas = document.createElement('canvas');
  canvas.width = destW;
  canvas.height = destH;
  const context = canvas.getContext('2d');
  context.fillStyle = COLORS.paper;
  context.fillRect(0, 0, destW, destH);

  const sourceW = source.width || source.naturalWidth || WIDTH;
  const sourceH = source.height || source.naturalHeight || HEIGHT;
  const scale = Math.min(destW / sourceW, destH / sourceH);
  const drawWidth = sourceW * scale;
  const drawHeight = sourceH * scale;
  const offsetX = (destW - drawWidth) / 2;
  const offsetY = (destH - drawHeight) / 2;
  context.drawImage(source, offsetX, offsetY, drawWidth, drawHeight);
  return canvas;
}

function createAspectSvg(svg, aspect) {
  const { width: destW, height: destH } = EXPORT_ASPECTS[aspect];
  const sourceWidth = Number(svg.getAttribute('width')) || WIDTH;
  const sourceHeight = Number(svg.getAttribute('height')) || HEIGHT;
  const sourceViewBox = svg.getAttribute('viewBox') || `0 0 ${sourceWidth} ${sourceHeight}`;
  const scale = Math.min(destW / sourceWidth, destH / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const offsetX = (destW - drawWidth) / 2;
  const offsetY = (destH - drawHeight) / 2;
  const wrapper = document.createElementNS(SVG_NS, 'svg');
  wrapper.setAttribute('xmlns', SVG_NS);
  wrapper.setAttribute('width', String(destW));
  wrapper.setAttribute('height', String(destH));
  wrapper.setAttribute('viewBox', `0 0 ${destW} ${destH}`);
  wrapper.append(svgElement('rect', { width: destW, height: destH, fill: COLORS.paper }));
  const inner = svg.cloneNode(true);
  inner.setAttribute('x', String(offsetX));
  inner.setAttribute('y', String(offsetY));
  inner.setAttribute('width', String(drawWidth));
  inner.setAttribute('height', String(drawHeight));
  inner.setAttribute('viewBox', sourceViewBox);
  wrapper.append(inner);
  return wrapper;
}

// El lienzo 3D solo tiene las cajas: título y cita se escriben encima al exportar.
function drawExportCredits(canvas, data) {
  const context = canvas.getContext('2d');
  const margin = Math.round(canvas.width * 0.05);
  context.textBaseline = 'alphabetic';
  context.fillStyle = COLORS.ink;
  context.font = `400 ${TYPE.title}px ${SERIF}`;
  context.fillText(String(data?.title || ''), margin, margin + TYPE.title * 0.6, canvas.width - 2 * margin);
  context.fillStyle = COLORS.grey;
  context.font = `400 ${TYPE.source}px ${SANS}`;
  context.fillText(String(data?.source?.citation || ''), margin, canvas.height - Math.round(margin * 0.4), canvas.width - 2 * margin);
}

function exportFileView(view) {
  return view === 'tresd' ? 'mapa-3d' : view;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function exportVector(svg, view, aspect) {
  const wrapper = createAspectSvg(svg, aspect);
  const source = new XMLSerializer().serializeToString(wrapper);
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, `trama-${exportFileView(view)}-${aspect.replace(':', 'x')}.svg`);
}

function htmlDocument(content, title) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
html, body { margin: 0; min-height: 100%; background: ${COLORS.paper}; }
body { display: grid; place-items: center; min-height: 100vh; padding: 0; }
svg, img { display: block; width: 100%; height: auto; max-height: 100vh; }
</style>
</head>
<body>
${content}
</body>
</html>`;
}

function exportHtml(svg, view, aspect) {
  const wrapper = createAspectSvg(svg, aspect);
  const markup = new XMLSerializer().serializeToString(wrapper);
  const title = escapeHtml(currentData?.title || 'Trama');
  const html = htmlDocument(markup, title);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `trama-${exportFileView(view)}-${aspect.replace(':', 'x')}.html`);
}

function exportHtmlRaster(dataUrl, view, aspect) {
  const title = escapeHtml(currentData?.title || 'Trama');
  const { width, height } = EXPORT_ASPECTS[aspect];
  const markup = `<img src="${dataUrl}" alt="${title}" width="${width}" height="${height}">`;
  const html = htmlDocument(markup, title);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `trama-${exportFileView(view)}-${aspect.replace(':', 'x')}.html`);
}

async function exportRaster(svg, view, aspect, format) {
  const image = await loadSvgImage(svg);
  const canvas = createExportCanvas(image, aspect);
  const spec = EXPORT_FORMATS[format];
  const blob = await canvasBlob(canvas, spec.mime, spec.quality);
  downloadBlob(blob, `trama-${exportFileView(view)}-${aspect.replace(':', 'x')}.${format}`);
}

function updateExportFormatUI() {
  const svgOption = exportFormat.querySelector('option[value="svg"]');
  if (svgOption) svgOption.disabled = activeView === 'tresd';
  if (activeView === 'tresd' && exportFormat.value === 'svg') exportFormat.value = 'png';
  const format = EXPORT_FORMATS[exportFormat.value] ? exportFormat.value : 'png';
  exportFormatLabel.textContent = EXPORT_FORMATS[format].label;
}

async function exportCurrentView() {
  exportButton.disabled = true;
  status.textContent = 'Generando archivo…';
  const aspect = EXPORT_ASPECTS[exportAspect.value] ? exportAspect.value : '16:9';
  const format = EXPORT_FORMATS[exportFormat.value] ? exportFormat.value : 'png';
  const filename = `trama-${exportFileView(activeView)}-${aspect.replace(':', 'x')}.${format}`;
  try {
    if (activeView === 'tresd') {
      if (format === 'svg') throw new Error('SVG no está disponible para la vista 3D; usa PNG, WebP o HTML.');
      if (!activeThree) throw new Error('La vista 3D no está disponible.');
      const out = createExportCanvas(activeThree.canvas, aspect);
      drawExportCredits(out, currentData);
      if (format === 'html') {
        exportHtmlRaster(out.toDataURL('image/png'), activeView, aspect);
      } else {
        const spec = EXPORT_FORMATS[format];
        const blob = await canvasBlob(out, spec.mime, spec.quality);
        downloadBlob(blob, filename);
      }
    } else {
      const squareLayout = aspect === '1:1';
      const svg = squareLayout
        ? renderSquareView(activeView, currentData)
        : stage.querySelector(`svg[data-export-view="${activeView}"]`);
      if (!svg) throw new Error('La vista actual todavía no está disponible.');
      window.__tramaLastExport = { view: activeView, aspect, svg: svg.outerHTML };
      // Las fuentes van dentro del archivo: sin esto cada equipo usaría las suyas.
      const embedded = svg.cloneNode(true);
      embedded.prepend(svgElement('style', {}, await fontCss(svg.outerHTML)));
      if (format === 'svg') exportVector(embedded, activeView, aspect);
      else if (format === 'html') exportHtml(embedded, activeView, aspect);
      else await exportRaster(embedded, activeView, aspect, format);
    }
    status.textContent = `Descarga ${filename} iniciada.`;
  } catch (error) {
    status.textContent = `No se pudo exportar: ${error.message}`;
  } finally {
    exportButton.disabled = false;
  }
}

async function shareCurrentView() {
  if (!currentData) {
    status.textContent = 'Todavía no hay un mapa cargado para compartir.';
    return;
  }
  shareButton.disabled = true;
  try {
    const baseStyle = currentData.style || 'normal';
    const styleOverride = activeStyleName !== baseStyle ? activeStyleName : undefined;
    const encoded = encodeSharePayload(currentData, { style: styleOverride });
    const url = `${location.origin}${location.pathname}#${activeView}?d=${encoded}`;
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch (error) {
        copied = false;
      }
    }
    // Si el portapapeles no está disponible, el campo del diálogo sirve para copiar a mano.
    status.textContent = copied
      ? `Enlace copiado (${url.length} caracteres).`
      : 'Enlace listo para copiar.';
    await openShareDialog(url);
  } catch (error) {
    status.textContent = `No se pudo compartir: ${error.message}`;
  } finally {
    shareButton.disabled = false;
  }
}

// Muestra el enlace, su código QR y un botón para copiarlo. Escape y el botón lo cierran.
async function openShareDialog(url) {
  shareLink.value = url;
  shareNote.hidden = true;
  shareQr.hidden = false;
  shareQr.textContent = 'Generando código QR…';
  shareCopyLabel.textContent = 'Copiar';
  if (!shareModal.open) shareModal.showModal();

  try {
    const qr = await buildQrSvg(url);
    // Si mientras tanto se compartió otro mapa, este código ya no corresponde al diálogo.
    if (shareLink.value !== url) return;
    if (qr) {
      shareQr.replaceChildren(qr);
    } else {
      shareQr.hidden = true;
      shareQr.replaceChildren();
      shareNote.textContent = 'Este mapa es demasiado grande para un código QR. Copia el enlace directamente.';
      shareNote.hidden = false;
    }
  } catch (error) {
    shareQr.hidden = true;
    shareQr.replaceChildren();
    shareNote.textContent = 'No se pudo cargar el código QR. El enlace sigue disponible para copiar.';
    shareNote.hidden = false;
  }
}

async function copyShareLink() {
  try {
    await navigator.clipboard.writeText(shareLink.value);
    shareCopyLabel.textContent = 'Copiado';
  } catch (error) {
    shareLink.select();
    shareNote.textContent = 'Selecciona el enlace y cópialo con Ctrl+C.';
    shareNote.hidden = false;
  }
}

// Abre o cierra el editor. Se carga solo la primera vez.
async function openEditorPanel() {
  // La promesa se guarda para que dos clics seguidos no creen dos editores.
  editorLoading ??= import('./editor/editor.js').then(({ createEditor }) => createEditor({
    panel: editorPanel,
    onDiagram: applyEditorDiagram,
    onClose: () => closeEditorPanel(),
    onStatus: (message) => { status.textContent = message; }
  }));
  editorSession = await editorLoading;
  editorButton.setAttribute('aria-expanded', 'true');
  editorSession.open();
}

// Diagrama válido del editor: se muestra en su vista; si la vista cambia, se navega a ella.
function applyEditorDiagram(data, view) {
  editorOverride = { data, view };
  if (currentRoute() === view) renderRoute();
  else location.hash = view;
}

function closeEditorPanel({ render = true } = {}) {
  if (!editorSession?.isOpen()) return;
  editorSession.close();
  editorOverride = null;
  editorButton.setAttribute('aria-expanded', 'false');
  if (render) renderRoute();
}

// Un cambio de vista desde el menú o la barra del navegador cierra el editor.
function onHashChange() {
  if (editorOverride && currentRoute() !== editorOverride.view) closeEditorPanel({ render: false });
  renderRoute();
}

editorButton.addEventListener('click', () => {
  if (editorSession?.isOpen()) closeEditorPanel();
  else openEditorPanel();
});

viewSelect.addEventListener('change', () => {
  const route = viewSelect.value;
  closeEditorPanel();
  if (currentRoute() === route) {
    updateActiveButton(route);
  } else {
    location.hash = route;
  }
});

zoomOut.addEventListener('click', () => { applyCanvasZoom(canvasZoom - ZOOM_STEP); hideCanvasHint(); });
zoomIn.addEventListener('click', () => { applyCanvasZoom(canvasZoom + ZOOM_STEP); hideCanvasHint(); });
zoomReset.addEventListener('click', resetCanvasZoom);
stage.addEventListener('scroll', hideCanvasHint, { passive: true });
stage.addEventListener('pointerdown', (event) => {
  if (activeView === 'tresd' || canvasZoom <= 1 || event.pointerType === 'touch' || event.button !== 0) return;
  panState = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    left: stage.scrollLeft,
    top: stage.scrollTop
  };
  stage.setPointerCapture?.(event.pointerId);
  stage.classList.add('is-panning');
});
stage.addEventListener('pointermove', (event) => {
  if (!panState || event.pointerId !== panState.pointerId) return;
  stage.scrollLeft = panState.left - (event.clientX - panState.x);
  stage.scrollTop = panState.top - (event.clientY - panState.y);
});
stage.addEventListener('pointerup', endCanvasPan);
stage.addEventListener('pointercancel', endCanvasPan);
stage.addEventListener('click', (event) => {
  const item = event.target.closest?.('[data-detail]');
  if (item && stage.contains(item)) openDetailKey(item.dataset.detail);
});
stage.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const item = event.target.closest?.('[data-detail]');
  if (!item || !stage.contains(item)) return;
  event.preventDefault();
  openDetailKey(item.dataset.detail);
});
detailModal.addEventListener('click', (event) => {
  if (event.target !== detailModal) return;
  const rect = detailModal.getBoundingClientRect();
  const inside = event.clientX >= rect.left && event.clientX <= rect.right
    && event.clientY >= rect.top && event.clientY <= rect.bottom;
  if (!inside) detailModal.close();
});
exportButton.addEventListener('click', exportCurrentView);

// En pantallas angostas, Editor y Compartir pasan al menú.
const menuPanel = document.querySelector('#menu-panel');
const headerSecondary = document.querySelector('#header-secondary');
const narrowScreen = window.matchMedia('(max-width: 760px)');
function placeSecondaryActions() {
  if (narrowScreen.matches) document.querySelector('#menu-slot').append(headerSecondary);
  else document.querySelector('.header-actions').prepend(headerSecondary);
}
narrowScreen.addEventListener('change', placeSecondaryActions);
placeSecondaryActions();

const closePanel = (panel) => { if (panel.matches(':popover-open')) panel.hidePopover(); };
headerSecondary.addEventListener('click', () => closePanel(menuPanel));
exportButton.addEventListener('click', () => closePanel(document.querySelector('#export-panel')));
exportFormat.addEventListener('change', updateExportFormatUI);
shareButton.addEventListener('click', shareCurrentView);
shareCopy.addEventListener('click', copyShareLink);
themeButton.addEventListener('click', () => {
  if (themeMenu.hidden) openThemeMenu();
  else closeThemeMenu();
});
document.addEventListener('click', (event) => {
  if (!themeControl.contains(event.target)) closeThemeMenu();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeThemeMenu();
});
themeScrim.addEventListener('click', closeThemeMenu);
window.addEventListener('hashchange', onHashChange);
window.addEventListener('resize', fitStage);
new ResizeObserver(fitStage).observe(viewport);

if (!ROUTES.has(location.hash.slice(1).split('?')[0])) {
  history.replaceState(null, '', '#mapa');
}
// Tema propio que deja el exportador (--theme-file) antes de recargar la página.
try {
  const custom = localStorage.getItem('trama-theme-custom');
  if (custom) THEMES.custom = customTheme(JSON.parse(custom));
} catch (error) { /* sin almacenamiento o tema inválido */ }
buildThemeMenu();
let storedTheme = 'p3';
try { storedTheme = localStorage.getItem('trama-theme') || 'p3'; } catch (error) { storedTheme = 'p3'; }
setThemeState(storedTheme);
updateExportFormatUI();
fitStage();
renderRoute();
