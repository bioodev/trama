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

const rule = ({ family, style }, url) =>
  `@font-face{font-family:'${family}';font-style:${style};font-weight:200 800;src:url(${url}) format('woff2')}`;

/** Caras que un SVG ya serializado necesita llevar dentro. */
export function facesFor(markup) {
  return FACES.filter((face) => markup.includes(face.family)
    && (face.style === 'normal' || /font-style="italic"/.test(markup)));
}

const cache = new Map();

function dataUrl(file) {
  if (!cache.has(file)) {
    cache.set(file, fetch(new URL(`../vendor/fonts/${file}`, import.meta.url))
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
  return Promise.allSettled(FACES.map(({ family, style }) => document.fonts.load(`${style} 16px '${family}'`)));
}
