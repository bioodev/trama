#!/usr/bin/env node
// trama-render: capa de render/QA local usando Chromium ya instalado (CDP, sin Playwright).
// Uso: node cli/trama-render.mjs --slug colonialidad --view mapa --format png --aspect 16:9
// Requiere Node >=22 (WebSocket global) y un Chromium/Chrome existente; no instala dependencias.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseTrama } from '../web/core/trama.mjs';
import { TYPE_VIEW } from '../web/editor/logic.js';
import { loadThemeFile } from './theme-file.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const DATA_DIR = path.join(WEB, 'data');
const ASPECTS = {
  '16:9': { width: 1920, height: 1080 },
  '4:3': { width: 1440, height: 1080 },
  '3:2': { width: 1620, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 }
};
const ROUTE_SLUG = {
  mapa: 'colonialidad', mental: 'mental', tiempo: 'tiempo', comparar: 'comparativo',
  tresd: 'colonialidad', sinoptico: 'sinoptico', flujo: 'flujo', venn: 'venn', espina: 'espina',
  arquitectura: 'arquitectura'
};
const ROUTES = new Set(Object.keys(ROUTE_SLUG));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webp': 'image/webp', '.license': 'text/plain; charset=utf-8'
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) {
      out[arg.slice(2, eq)] = arg.slice(eq + 1);
      continue;
    }
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { out[key] = next; i += 1; }
    else out[key] = true;
  }
  return out;
}

function usage() {
  return `Uso: node cli/trama-render.mjs [opciones]

Opciones:
  --slug <slug>       Mapa en web/data/<slug>.json (por defecto: según la vista)
  --trama <ruta>      Fuente editable .trama; se parsea con parseTrama y no toca web/data
  --json <ruta>       JSON canónico alternativo a --slug/--trama
  --name <prefijo>    Nombre base de salida: <prefijo>-<aspecto>.<ext>
  --view <vista>      mapa|mental|tiempo|comparar|tresd|sinoptico|flujo|venn|espina|arquitectura
  --format <formato>  png|svg|webp|html (por defecto png)
  --aspect <aspecto>  16:9|4:3|3:2|1:1|9:16 (por defecto 16:9)
  --theme <tema>      papel|archivo|pizarra|dracula|noche|carbon|vino|plano|terracota|bosque|dracula-claro|p1|p2|p3|p4
  --theme-file <json> Tema propio: paper, ink y accent (#RRGGBB); opcionales grey, line, side,
                      routes[3], zones[3], dark, label, fonts {title, body, mono} (woff2),
                      logo y mark (SVG o PNG). No se combina con --theme
  --style <estilo>    compacta|normal|amplia (por defecto normal)
  --out <dir>         Directorio de salida (por defecto ./renders)
  --chromium <ruta>   Binario Chromium/Chrome; si falta, busca TRAMA_CHROMIUM y el sistema
  --timeout <ms>      Tiempo máximo por espera (por defecto 30000)
  --help              Muestra esta ayuda

Salida: archivo + <archivo>.manifest.json, y el manifiesto JSON por stdout.`;
}

function sha256(buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function findChromium(explicit) {
  const candidates = [
    explicit, process.env.TRAMA_CHROMIUM, process.env.CHROMIUM_BIN, process.env.CHROME_BIN,
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable', '/usr/local/bin/chromium'
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const result = spawnSync('which', [name], { encoding: 'utf8' });
    if (result.status === 0 && result.stdout.trim()) return result.stdout.trim();
  }
  throw new Error('No encontré Chromium/Chrome. Instalá o pasá --chromium /ruta (o TRAMA_CHROMIUM).');
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function startStaticServer(overrides = new Map(), fonts = new Map()) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(url.pathname);
        if (rel === '/' || rel === '') rel = '/index.html';
        if (fonts.has(rel)) {
          res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'no-store' });
          res.end(fonts.get(rel));
          return;
        }
        const overrideMatch = rel.match(/^\/data\/([a-z0-9-]+)\.json$/);
        if (overrideMatch && overrides.has(`${overrideMatch[1]}.json`)) {
          res.writeHead(200, {
            'Content-Type': MIME['.json'],
            'Cache-Control': 'no-store'
          });
          res.end(overrides.get(`${overrideMatch[1]}.json`));
          return;
        }
        const file = path.resolve(WEB, `.${rel}`);
        if (file !== WEB && !file.startsWith(WEB + path.sep)) {
          res.writeHead(403); res.end('Forbidden'); return;
        }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.writeHead(404); res.end('Not found'); return;
        }
        const ext = path.extname(file).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        res.end(fs.readFileSync(file));
      } catch (error) {
        res.writeHead(500); res.end(error.message);
      }
    });
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.id) {
        const pending = this.pending.get(msg.id);
        if (!pending) return;
        this.pending.delete(msg.id);
        if (msg.error) pending.reject(new Error(`${msg.error.message || 'CDP error'} (${msg.error.code || ''})`));
        else pending.resolve(msg.result || {});
        return;
      }
      for (const handler of this.handlers.get(msg.method) || []) handler(msg.params || {});
    });
  }
  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, handler) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(handler);
  }
}

async function waitForPageTarget(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
      if (page) return page;
    } catch (error) { lastError = error; }
    await sleep(150);
  }
  throw new Error(`Chromium no abrió CDP: ${lastError?.message || 'timeout'}`);
}

function imageDimensions(buffer, format) {
  try {
    if (format === 'png' && buffer.length > 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (format === 'webp' && buffer.length > 30 && buffer.toString('ascii', 0, 4) === 'RIFF') {
      const chunk = buffer.toString('ascii', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
      if (chunk === 'VP8 ') return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
      if (chunk === 'VP8L') {
        const bits = buffer.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
    }
  } catch { /* dimensiones no críticas */ }
  return null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { console.log(usage()); return; }
  const { THEMES } = await import(pathToFileURL(path.join(WEB, 'core/themes.js')).href);
  const { STYLES } = await import(pathToFileURL(path.join(WEB, 'core/styles.js')).href);

  const view = opts.view || null;
  if (view && !ROUTES.has(view)) throw new Error(`Vista desconocida: ${view}. Válidas: ${[...ROUTES].join(', ')}.`);
  let slug = String(opts.slug || (view ? ROUTE_SLUG[view] : 'colonialidad'));
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Slug inválido (usa minúsculas, números y guiones).');
  let dataPath;
  let dataBuffer;
  let data;
  let sourceKind;
  if (opts.trama) {
    dataPath = path.resolve(String(opts.trama));
    if (!fs.existsSync(dataPath)) throw new Error(`No existe ${dataPath}.`);
    dataBuffer = fs.readFileSync(dataPath);
    const parsed = parseTrama(dataBuffer.toString('utf8'), { filename: path.basename(dataPath), slug: opts.slug || '' });
    if (!parsed.ok) throw new Error(`.trama inválido: ${(parsed.errors || []).slice(0, 5).join(' | ')}`);
    data = parsed.data;
    sourceKind = 'trama';
    if (!opts.slug) slug = 'render';
  } else if (opts.json) {
    dataPath = path.resolve(String(opts.json));
    if (!fs.existsSync(dataPath)) throw new Error(`No existe ${dataPath}.`);
    dataBuffer = fs.readFileSync(dataPath);
    data = JSON.parse(dataBuffer.toString('utf8'));
    sourceKind = 'json';
    if (!opts.slug) slug = 'render';
  } else {
    dataPath = path.join(DATA_DIR, `${slug}.json`);
    if (!fs.existsSync(dataPath)) throw new Error(`No existe ${path.relative(ROOT, dataPath)}.`);
    dataBuffer = fs.readFileSync(dataPath);
    data = JSON.parse(dataBuffer.toString('utf8'));
    sourceKind = 'slug';
  }
  if (!data || !data.type) throw new Error('La fuente no tiene un JSON de Trama válido (falta type).');
  const baseName = opts.name ? String(opts.name) : null;
  if (baseName && !/^[a-z0-9][a-z0-9-]*$/.test(baseName)) throw new Error('Nombre inválido (usa minúsculas, números y guiones).');
  const actualView = view || TYPE_VIEW[data.type] || 'mapa';
  if (actualView === 'tresd' && data.type !== 'conceptual-map') {
    throw new Error('Mapa 3D solo admite un mapa conceptual (data.type conceptual-map).');
  }
  const format = String(opts.format || 'png').toLowerCase();
  if (!['png', 'svg', 'webp', 'html'].includes(format)) throw new Error(`Formato desconocido: ${format}.`);
  if (actualView === 'tresd' && format === 'svg') throw new Error('SVG no está disponible en Mapa 3D; usa png, webp o html.');
  const aspect = opts.aspect || '16:9';
  if (!ASPECTS[aspect]) throw new Error(`Aspecto inválido: ${aspect}.`);
  // Los diagramas de arquitectura usan P3 si ni la orden ni el archivo piden otro.
  let custom = null;
  let customFaces = [];
  let customFiles = new Map();
  if (opts['theme-file']) {
    if (opts.theme) throw new Error('Usa --theme o --theme-file, no ambos.');
    const loaded = loadThemeFile(String(opts['theme-file']));
    custom = loaded.theme;
    customFaces = loaded.faces;
    customFiles = loaded.files;
    THEMES.custom = custom;
  }
  const theme = custom ? 'custom' : opts.theme || (data.type === 'architecture' ? data.theme || 'p3' : 'papel');
  if (!THEMES[theme]) throw new Error(`Tema desconocido: ${theme}.`);
  const style = opts.style || 'normal';
  if (!STYLES[style]) throw new Error(`Estilo desconocido: ${style}.`);
  const timeoutMs = Number(opts.timeout || 30000);
  const outDir = path.resolve(opts.out || path.join(process.cwd(), 'renders'));
  fs.mkdirSync(outDir, { recursive: true });
  const chromium = findChromium(opts.chromium);
  const versionResult = spawnSync(chromium, ['--version'], { encoding: 'utf8' });
  const chromiumVersion = (versionResult.stdout || versionResult.stderr || '').trim();

  let server;
  let chrome;
  let profileDir;
  let cdp;
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  try {
    const overrides = new Map();
    if (sourceKind !== 'slug') overrides.set(`${slug}.json`, Buffer.from(JSON.stringify(data)));
    const staticServer = await startStaticServer(overrides, customFiles);
    server = staticServer.server;
    const httpPort = staticServer.port;
    profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-render-'));
    const devPort = await freePort();
    const args = [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
      '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-first-run',
      '--no-default-browser-check', '--disable-background-networking', '--disable-extensions',
      '--mute-audio', `--remote-debugging-port=${devPort}`, `--remote-debugging-address=127.0.0.1`,
      `--user-data-dir=${profileDir}`, '--window-size=1400,900', 'about:blank'
    ];
    let chromeStderr = '';
    chrome = spawn(chromium, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    chrome.stderr.on('data', (chunk) => { chromeStderr = (chromeStderr + chunk.toString()).slice(-4000); });
    const target = await waitForPageTarget(devPort, timeoutMs);
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('No se pudo conectar a CDP.')), { once: true });
    });
    cdp = new CDP(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        consoleErrors.push((params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (params) => {
      const details = params.exceptionDetails || {};
      pageErrors.push(details.exception?.description || details.text || 'excepción');
    });
    cdp.on('Network.responseReceived', (params) => {
      if (params.response?.status >= 400) failedRequests.push({ url: params.response.url, status: params.response.status });
    });
    cdp.on('Network.loadingFailed', (params) => {
      if (params.errorText && !String(params.errorText).includes('ERR_ABORTED')) {
        failedRequests.push({ url: params.requestId, error: params.errorText });
      }
    });

    const evaluate = async (expression, awaitPromise = false) => {
      const result = await cdp.send('Runtime.evaluate', {
        expression, awaitPromise, returnByValue: true, userGesture: true
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'Error de evaluación');
      }
      return result.result?.value;
    };
    const waitUntil = async (check, label) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          const value = await check();
          if (value) return value;
        } catch { /* contexto navegando */ }
        await sleep(150);
      }
      throw new Error(`Timeout esperando ${label}.`);
    };

    const baseUrl = `http://127.0.0.1:${httpPort}/index.html`;
    const query = new URLSearchParams({ slug, estilo: style }).toString();
    const finalUrl = `${baseUrl}?${query}#${actualView}`;
    await cdp.send('Page.navigate', { url: finalUrl });
    await waitUntil(async () => evaluate("location.origin === 'http://127.0.0.1:" + httpPort + "' && typeof localStorage !== 'undefined'"), 'origen');
    if (custom) await evaluate(`localStorage.setItem('trama-theme-custom', ${JSON.stringify(JSON.stringify(custom))})`);
    if (customFaces.length) await evaluate(`localStorage.setItem('trama-theme-fonts', ${JSON.stringify(JSON.stringify(customFaces))})`);
    await evaluate(`localStorage.setItem('trama-theme', ${JSON.stringify(theme)})`);
    consoleErrors.length = 0; pageErrors.length = 0; failedRequests.length = 0;
    await cdp.send('Page.reload', { ignoreCache: true });
    const expectedSelector = actualView === 'tresd'
      ? '#stage canvas'
      : `#stage svg[data-export-view="${actualView}"]`;
    await waitUntil(async () => evaluate(`(() => {
      const stage = document.querySelector('#stage');
      if (!stage || stage.getAttribute('aria-busy') !== 'false') return null;
      const alert = stage.querySelector('svg[role="alert"]');
      if (alert) return { error: stage.textContent.slice(0, 500) };
      return document.querySelector(${JSON.stringify(expectedSelector)}) ? { ready: true } : null;
    })()`).then((value) => {
      if (value?.error) throw new Error(`La vista no se pudo renderizar: ${value.error}`);
      return value?.ready;
    }), 'la vista');

    const items = await evaluate("document.querySelectorAll('#stage [data-detail]').length");
    const exportInfo = await evaluate(`(async () => {
      window.__tramaDownload = null;
      const formatSelect = document.querySelector('#export-format');
      const aspectSelect = document.querySelector('#export-aspect');
      formatSelect.value = ${JSON.stringify(format)};
      formatSelect.dispatchEvent(new Event('change', { bubbles: true }));
      aspectSelect.value = ${JSON.stringify(aspect)};
      aspectSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const originalClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        window.__tramaDownload = { href: this.href, filename: this.download };
      };
      document.querySelector('#export-button').click();
      const start = Date.now();
      while (!window.__tramaDownload && Date.now() - start < ${Math.max(10000, timeoutMs - 5000)}) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      HTMLAnchorElement.prototype.click = originalClick;
      if (!window.__tramaDownload) {
        return { error: document.querySelector('#status')?.textContent || 'No se generó la descarga' };
      }
      const download = window.__tramaDownload;
      const response = await fetch(download.href);
      const blob = await response.blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return { filename: download.filename, type: blob.type, size: bytes.length, base64: btoa(binary) };
    })()`, true);
    if (exportInfo?.error) throw new Error(`Exportación falló: ${exportInfo.error}`);
    await sleep(250);
    const statusText = await evaluate("document.querySelector('#status')?.textContent || ''");
    const bbox = await evaluate(`(() => {
      const raw = window.__tramaLastExport && window.__tramaLastExport.svg;
      if (!raw) return null;
      const host = document.createElement('div');
      host.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden';
      host.innerHTML = raw;
      document.body.appendChild(host);
      const svg = host.querySelector('svg');
      const items = [...host.querySelectorAll('[data-detail]')];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, count = 0;
      for (const el of items) {
        try {
          const b = el.getBBox();
          if (!(b.width > 0 || b.height > 0)) continue;
          minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.width); maxY = Math.max(maxY, b.y + b.height);
          count += 1;
        } catch { /* item sin bbox */ }
      }
      const vb = svg ? String(svg.getAttribute('viewBox') || '').split(/\\s+/).map(Number) : [];
      host.remove();
      if (!count || !vb.length) return null;
      return {
        x: Math.round(minX), y: Math.round(minY),
        width: Math.round(maxX - minX), height: Math.round(maxY - minY),
        maxX: Math.round(maxX), maxY: Math.round(maxY),
        count, viewBox: vb,
        inside: minX >= -1 && minY >= -1 && maxX <= vb[2] + 1 && maxY <= vb[3] + 1
      };
    })()`);

    // Del SVG exportado, no del visor: en 1:1 el diagrama se calcula de nuevo.
    const warnings = JSON.parse(await evaluate(`(() => {
      const raw = window.__tramaLastExport && window.__tramaLastExport.svg;
      const exported = raw && new DOMParser().parseFromString(raw, 'image/svg+xml').querySelector('[data-avisos]');
      const svg = exported || document.querySelector('#stage > svg');
      return svg?.getAttribute('data-avisos') || '[]';
    })()`));
    const buffer = Buffer.from(exportInfo.base64, 'base64');
    const viewSlug = actualView === 'tresd' ? 'mapa-3d' : actualView;
    const aspectSlug = aspect.replace(':', 'x');
    const filename = baseName
      ? `${baseName}-${aspectSlug}.${format}`
      : `trama-${slug}-${viewSlug}-${aspectSlug}.${format}`;
    const outFile = path.join(outDir, filename);
    fs.writeFileSync(outFile, buffer);
    const dims = imageDimensions(buffer, format);
    const aborted = consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0;
    const manifest = {
      tool: 'trama-render',
      version: '0.2.0',
      generatedAt: new Date().toISOString(),
      date: new Date().toISOString().slice(0, 10),
      ok: !aborted,
      command: process.argv.map((arg) => (/\\s/.test(arg) ? JSON.stringify(arg) : arg)).join(' '),
      source: path.relative(ROOT, dataPath),
      source_abs: dataPath,
      source_sha256: sha256(dataBuffer),
      source_kind: sourceKind,
      slug: baseName || slug,
      view: actualView,
      type: data.type,
      theme,
      style,
      aspect,
      format,
      file: outFile,
      filename,
      bytes: buffer.length,
      items: items,
      sha256: sha256(buffer),
      dimensions: dims || ASPECTS[aspect],
      input: { file: path.relative(ROOT, dataPath), sha256: sha256(dataBuffer), type: data.type },
      browser: { executable: chromium, version: chromiumVersion },
      checks: {
        items,
        bbox,
        consoleErrors,
        pageErrors,
        failedRequests,
        status: statusText,
        warnings,
        appFilename: exportInfo.filename
      }
    };
    const manifestFile = path.join(outDir, `${filename}.manifest.json`);
    fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    if (baseName) {
      if (sourceKind === 'trama') {
        const jsonFile = path.join(outDir, `${baseName}.json`);
        const jsonText = `${JSON.stringify(data, null, 2)}\n`;
        if (!fs.existsSync(jsonFile) || fs.readFileSync(jsonFile, 'utf8') !== jsonText) {
          fs.writeFileSync(jsonFile, jsonText, 'utf8');
        }
      }
      const rollupFile = path.join(outDir, `${baseName}.manifest.json`);
      let rollup = {};
      if (fs.existsSync(rollupFile)) { try { rollup = JSON.parse(fs.readFileSync(rollupFile, 'utf8')); } catch { rollup = {}; } }
      const outputs = Array.isArray(rollup.outputs) ? rollup.outputs.slice() : [];
      const entry = { format, aspect, file: filename, bytes: buffer.length, sha256: manifest.sha256, manifest: manifestFile, ok: manifest.ok, bbox };
      const previous = outputs.findIndex((item) => item.format === format && item.aspect === aspect);
      if (previous >= 0) outputs[previous] = entry; else outputs.push(entry);
      const latest = manifest;
      const summary = {
        tool: 'trama-render',
        version: '0.2.0',
        date: latest.date,
        generatedAt: latest.generatedAt,
        ok: outputs.every((item) => item.ok),
        source: latest.source,
        source_abs: latest.source_abs,
        source_sha256: latest.source_sha256,
        slug: baseName,
        view: latest.view,
        type: latest.type,
        items: latest.items,
        outputs: outputs.sort((a, b) => `${a.format}-${a.aspect}`.localeCompare(`${b.format}-${b.aspect}`))
      };
      fs.writeFileSync(rollupFile, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    }
    console.log(JSON.stringify({ ...manifest, manifestFile }, null, 2));
  } finally {
    if (cdp) { try { cdp.ws.close(); } catch { /* nada */ } }
    if (chrome) {
      try { chrome.kill('SIGTERM'); } catch { /* nada */ }
      await Promise.race([new Promise((resolve) => chrome.once('exit', resolve)), sleep(1500)]);
      try { chrome.kill('SIGKILL'); } catch { /* nada */ }
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    if (profileDir) { try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 2 }); } catch { /* nada */ } }
  }
}

main().catch((error) => {
  console.error(`trama-render: ${error.message}`);
  process.exitCode = 1;
});
