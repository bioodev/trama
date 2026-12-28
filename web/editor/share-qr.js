// Código QR del enlace compartido. La librería vendorizada se carga con import() solo al compartir.
// El SVG se arma con createElementNS: el texto del enlace nunca pasa por innerHTML.
const SVG_NS = 'http://www.w3.org/2000/svg';
const ERROR_LEVEL = 'M';
// Margen en blanco alrededor del código, en módulos (la norma pide cuatro).
const QUIET_ZONE = 4;

// Devuelve un <svg> con el QR del texto, o null si el texto no cabe en un QR.
export async function buildQrSvg(text) {
  const { default: qrcode } = await import('../vendor/qrcode-generator.mjs');
  let qr;
  try {
    qr = qrcode(0, ERROR_LEVEL);
    qr.addData(text);
    qr.make();
  } catch (error) {
    // La librería lanza un error cuando el contenido supera la capacidad máxima.
    return null;
  }

  const count = qr.getModuleCount();
  const size = count + QUIET_ZONE * 2;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('xmlns', SVG_NS);
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Código QR del enlace del mapa');

  const background = document.createElementNS(SVG_NS, 'rect');
  background.setAttribute('width', String(size));
  background.setAttribute('height', String(size));
  background.setAttribute('fill', '#ffffff');

  // Un solo trazo con todos los módulos oscuros; es más liviano que un rectángulo por módulo.
  let path = '';
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (qr.isDark(row, column)) {
        path += `M${column + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
      }
    }
  }
  const modules = document.createElementNS(SVG_NS, 'path');
  modules.setAttribute('d', path);
  modules.setAttribute('fill', '#000000');

  svg.append(background, modules);
  return svg;
}
