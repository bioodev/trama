// Fuentes incluidas en el repo: el mismo dibujo en cualquier equipo y dentro de cada exportación.

export const SERIF = "'Trama Serif', Georgia, serif";
export const SANS = "'Trama Sans', system-ui, sans-serif";
export const MONO = "'Trama Mono', monospace";

export const FACES = [
  { family: 'Trama Serif', style: 'normal', file: 'source-serif-4-latin-wght-normal.woff2' },
  { family: 'Trama Sans', style: 'normal', file: 'source-sans-3-latin-wght-normal.woff2' },
  { family: 'Trama Sans', style: 'italic', file: 'source-sans-3-latin-wght-italic.woff2' },
  { family: 'Trama Mono', style: 'normal', file: 'jetbrains-mono-latin-wght-normal.woff2' }
];

const rule = ({ family, style, weight = '200 800' }, url) =>
  `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};src:url(${url}) format('woff2')}`;

const THEME_FILE = /^\/theme-fonts\/\d+\.woff2$/;

/** Sustituye familias por las de un tema propio (--theme-file). Llamar antes de loadFonts. */
export function useFonts(faces) {
  const families = new Set(FACES.map((face) => face.family));
  for (const { family, style, weight, file } of faces) {
    if (!families.has(family) || !['normal', 'italic'].includes(style)
      || !/^\d{3}( \d{3})?$/.test(weight) || !THEME_FILE.test(file)) throw new Error('Fuente de tema inválida.');
  }
  const replaced = new Set(faces.map((face) => face.family));
  FACES.splice(0, FACES.length, ...FACES.filter((face) => !replaced.has(face.family)),
    ...faces.map(({ family, style, weight, file }) => ({ family, style, weight, file })));
  if (typeof document === 'undefined') return;
  // Las reglas de styles.css se quitan para que no compitan con las del tema.
  for (const sheet of document.styleSheets) {
    for (let i = sheet.cssRules.length - 1; i >= 0; i -= 1) {
      const css = sheet.cssRules[i];
      if (css instanceof CSSFontFaceRule && replaced.has(css.style.fontFamily.replace(/["']/g, ''))) sheet.deleteRule(i);
    }
  }
  const style = document.createElement('style');
  style.textContent = faces.map((face) => rule(face, face.file)).join('');
  document.head.append(style);
}

/** Caras que un SVG ya serializado necesita llevar dentro. */
export function facesFor(markup) {
  return FACES.filter((face) => markup.includes(face.family)
    && (face.style === 'normal' || /font-style="italic"/.test(markup)));
}

const cache = new Map();

function dataUrl(file) {
  if (!cache.has(file)) {
    cache.set(file, fetch(new URL(file.startsWith('/') ? file : `../vendor/fonts/${file}`, import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error(`No se pudo leer la fuente ${file}.`);
        return response.blob();
      })
      .then((blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      })));
  }
  return cache.get(file);
}

/** Reglas @font-face con las fuentes embebidas. */
export async function fontCss(markup) {
  const rules = await Promise.all(facesFor(markup).map(async (face) => rule(face, await dataUrl(face.file))));
  return rules.join('');
}

/** Carga las fuentes antes de medir texto. Si alguna falla, se dibuja con la de respaldo. */
export function loadFonts() {
  return Promise.allSettled(FACES.map(({ family, style, weight }) =>
    document.fonts.load(`${style} ${weight ? weight.split(' ')[0] : ''} 16px '${family}'`)));
}
