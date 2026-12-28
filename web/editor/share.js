// Enlaces compartibles: el mapa viaja comprimido en el hash de la URL (#vista?d=v1.<...>).
// Pako va vendorizado en ../vendor/pako.esm.mjs; no hay red ni servidor.
import { deflateRaw, inflateRaw } from '../vendor/pako.esm.mjs';
import { STYLES } from '../core/styles.js';
import { validateData } from '../core/trama.mjs';

const SHARE_VERSION = 'v1';
const MAX_ENCODED_LENGTH = 50000;
const MAX_JSON_LENGTH = 300000;
const TYPES = new Set([
  'conceptual-map',
  'synoptic',
  'mind-map',
  'flow',
  'venn',
  'fishbone',
  'timeline',
  'comparison',
  'architecture'
]);

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('El enlace no contiene datos válidos.');
  }
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function assertShareData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('El enlace no contiene un mapa válido.');
  }
  if (!TYPES.has(data.type)) {
    throw new Error('El enlace contiene un tipo de organizador desconocido.');
  }
  if (typeof data.title !== 'string' || !data.title.trim()) {
    throw new Error('El enlace contiene un mapa sin título.');
  }
  if (data.style !== undefined && !STYLES[data.style]) {
    throw new Error('El enlace contiene un estilo desconocido.');
  }
  // Los diagramas de arquitectura se dibujan desde el enlace: se validan antes, porque el enlace no es confiable.
  if (data.type === 'architecture') {
    const { errors } = validateData(data);
    if (errors.length) {
      throw new Error(`El enlace contiene un diagrama de arquitectura no válido: ${errors.join(' ')}`);
    }
  }
  return data;
}

export function encodeSharePayload(data, { style } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('No hay un mapa para compartir.');
  }
  const payload = style && style !== (data.style || 'normal') ? { ...data, style } : data;
  const json = JSON.stringify(payload);
  const compressed = deflateRaw(new TextEncoder().encode(json), { level: 9 });
  return `${SHARE_VERSION}.${bytesToBase64Url(compressed)}`;
}

export function decodeSharePayload(encoded) {
  if (typeof encoded !== 'string' || !encoded.startsWith(`${SHARE_VERSION}.`)) {
    throw new Error('El enlace compartido no tiene el formato esperado.');
  }
  if (encoded.length > MAX_ENCODED_LENGTH) {
    throw new Error('El enlace compartido es demasiado grande.');
  }
  const compressed = base64UrlToBytes(encoded.slice(SHARE_VERSION.length + 1));
  let bytes;
  try {
    bytes = inflateRaw(compressed);
  } catch (error) {
    throw new Error('No se pudo descomprimir el mapa del enlace.');
  }
  // Pako puede devolver undefined con datos corruptos en lugar de lanzar error.
  if (!(bytes instanceof Uint8Array)) {
    throw new Error('No se pudo descomprimir el mapa del enlace.');
  }
  if (bytes.length > MAX_JSON_LENGTH) {
    throw new Error('El mapa del enlace es demasiado grande.');
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new Error('El enlace no contiene un JSON válido.');
  }
  return assertShareData(data);
}
