/** Palabras de un texto; un emoji o signo suelto viaja pegado a la palabra siguiente. */
export function splitWords(text) {
  const words = [];
  let held = '';
  for (const token of String(text || '').split(/\s+/).filter(Boolean)) {
    if (!/[\p{L}\p{N}]/u.test(token)) { held += `${token} `; continue; }
    words.push(held + token);
    held = '';
  }
  if (held) words.push(held.trim());
  return words;
}
