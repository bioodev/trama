export const STYLES = {
  normal:   { label: 'Normal',   font: 1,    space: 1,    line: 1 },
  compacta: { label: 'Compacta', font: 0.92, space: 0.85, line: 0.9 },
  amplia:   { label: 'Amplia',   font: 1.05, space: 1.12, line: 1.15 }
};

export const DEFAULT_STYLE = 'normal';

export function resolveStyle(name) {
  return STYLES[name] ? STYLES[name] : STYLES[DEFAULT_STYLE];
}
