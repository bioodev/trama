export const THEMES = {
  papel: {
    label: 'Papel',
    paper: '#F7F4EE',
    ink: '#1B1B1B',
    accent: '#B23A2E',
    grey: '#5C554B',
    line: '#8C8377',
    side: '#FBF8F2',
    routes: ['#B23A2E', '#5C554B', '#1B1B1B'],
    zones: ['#5C554B', '#B23A2E', '#1B1B1B']
  },
  archivo: {
    label: 'Archivo',
    paper: '#EFE7D8',
    ink: '#221E18',
    accent: '#3F6B4F',
    grey: '#5B5346',
    line: '#8E826D',
    side: '#F6EFE2',
    routes: ['#3F6B4F', '#5B5346', '#221E18'],
    zones: ['#5B5346', '#3F6B4F', '#221E18']
  },
  pizarra: {
    label: 'Pizarra',
    dark: true,
    paper: '#15171B',
    ink: '#F1EEE6',
    accent: '#D9A441',
    grey: '#B7B1A4',
    line: '#A7AEBD',
    side: '#1E2126',
    routes: ['#D9A441', '#B7B1A4', '#F1EEE6'],
    zones: ['#B7B1A4', '#D9A441', '#F1EEE6']
  },
  dracula: {
    label: 'Drácula',
    dark: true,
    paper: '#282A36',
    ink: '#F8F8F2',
    accent: '#FF79C6',
    grey: '#BDC0D4',
    line: '#6272A4',
    side: '#21222C',
    routes: ['#8BE9FD', '#FF79C6', '#50FA7B'],
    zones: ['#BDC0D4', '#FF79C6', '#BD93F9']
  },
  noche: {
    label: 'Noche',
    dark: true,
    paper: '#111827',
    ink: '#F3F4F6',
    accent: '#60A5FA',
    grey: '#A6ADBB',
    line: '#6B7280',
    side: '#1F2937',
    routes: ['#60A5FA', '#A6ADBB', '#F3F4F6'],
    zones: ['#A6ADBB', '#60A5FA', '#F3F4F6']
  },
  carbon: {
    label: 'Carbón',
    dark: true,
    paper: '#171717',
    ink: '#F2F2F2',
    accent: '#E8A87C',
    grey: '#B8B8B8',
    line: '#7A7A7A',
    side: '#222222',
    routes: ['#E8A87C', '#B8B8B8', '#F2F2F2'],
    zones: ['#B8B8B8', '#E8A87C', '#F2F2F2']
  },
  vino: {
    label: 'Vino',
    dark: true,
    paper: '#1A1014',
    ink: '#F4E9EC',
    accent: '#E08DAC',
    grey: '#C7B2B9',
    line: '#8A5B6D',
    side: '#24151B',
    routes: ['#E08DAC', '#C7B2B9', '#F4E9EC'],
    zones: ['#C7B2B9', '#E08DAC', '#F4E9EC']
  },
  plano: {
    label: 'Plano',
    paper: '#FCFCF9',
    ink: '#101010',
    accent: '#1F5AA6',
    grey: '#5A5A5A',
    line: '#8A8A8A',
    side: '#FAFAFA',
    routes: ['#1F5AA6', '#5A5A5A', '#101010'],
    zones: ['#5A5A5A', '#1F5AA6', '#101010']
  },
  terracota: {
    label: 'Terracota',
    paper: '#F6E7DA',
    ink: '#2A1C16',
    accent: '#A63D24',
    grey: '#6B4A3C',
    line: '#9A7460',
    side: '#FBEFE3',
    routes: ['#A63D24', '#6B4A3C', '#2A1C16'],
    zones: ['#6B4A3C', '#A63D24', '#2A1C16']
  },
  bosque: {
    label: 'Bosque',
    paper: '#E9EFE6',
    ink: '#16211A',
    accent: '#2F6B46',
    grey: '#4C5A4F',
    line: '#728777',
    side: '#F2F7EF',
    routes: ['#2F6B46', '#4C5A4F', '#16211A'],
    zones: ['#4C5A4F', '#2F6B46', '#16211A']
  },
  'dracula-claro': {
    label: 'Drácula claro', paper: '#f8f6f0', ink: '#22212c', accent: '#a3145a',
    grey: '#5d5a70', line: '#b4afc4', side: '#ffffff',
    routes: ['#036a96', '#a3145a', '#14710a'],
    zones: ['#5d5a70', '#a3145a', '#644ac9']
  },
  p1: {
    label: 'Azul', paper: '#fffefb', ink: '#152734', accent: '#4669eb',
    grey: '#152734', line: '#152734', side: '#fffefb', zoneStyle: 'header',
    routes: ['#a19aa0', '#4669eb', '#152734'],
    zones: ['#a19aa0', '#152734', '#4669eb']
  },
  p2: {
    label: 'Lavanda', paper: '#fffdfd', ink: '#373536', accent: '#6764ab',
    grey: '#373536', line: '#373536', side: '#fffdfd', zoneStyle: 'header',
    routes: ['#8ab2d6', '#6764ab', '#373536'],
    zones: ['#8ab2d6', '#373536', '#6764ab']
  },
  p3: {
    label: 'Naranja y verde', paper: '#fefffb', ink: '#374455', accent: '#de642b',
    grey: '#374455', line: '#374455', side: '#fefffb', zoneStyle: 'header',
    routes: ['#4fa29e', '#de642b', '#374455'],
    zones: ['#4fa29e', '#374455', '#de642b']
  },
  p4: {
    label: 'Rojo', paper: '#fbfffd', ink: '#4e3533', accent: '#e52634',
    grey: '#4e3533', line: '#4e3533', side: '#fbfffd', zoneStyle: 'header',
    routes: ['#aba29e', '#e52634', '#4e3533'],
    zones: ['#aba29e', '#4e3533', '#e52634']
  }
};

const HEX = /^#[0-9a-f]{6}$/i;
const CUSTOM_KEYS = ['label', 'dark', 'paper', 'ink', 'accent', 'grey', 'line', 'side', 'routes', 'zones', 'logo', 'mark'];
const IMAGE = /^data:image\/(svg\+xml|png);base64,[A-Za-z0-9+/=]+$/;

function picture(key, value) {
  const size = (n) => Number.isFinite(n) && n > 0;
  if (!value || !IMAGE.test(value.href) || !size(value.width) || !size(value.height)) {
    throw new Error(`Tema: ${key} debe ser una imagen SVG o PNG con tamaño.`);
  }
  return { href: value.href, width: value.width, height: value.height };
}

/** Tema propio desde un objeto: paper, ink y accent obligatorios; el resto se deriva. */
export function customTheme(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('El tema debe ser un objeto JSON.');
  const unknown = Object.keys(input).filter((key) => !CUSTOM_KEYS.includes(key));
  if (unknown.length) throw new Error(`Claves de tema desconocidas: ${unknown.join(', ')}.`);
  const color = (key, fallback) => {
    const value = input[key] ?? fallback;
    if (typeof value !== 'string' || !HEX.test(value)) throw new Error(`Tema: ${key} debe ser un color #RRGGBB.`);
    return value;
  };
  const three = (key, fallback) => {
    const value = input[key] ?? fallback;
    if (!Array.isArray(value) || value.length !== 3 || !value.every((item) => typeof item === 'string' && HEX.test(item))) {
      throw new Error(`Tema: ${key} debe tener tres colores #RRGGBB.`);
    }
    return [...value];
  };
  const paper = color('paper');
  const ink = color('ink');
  const accent = color('accent');
  const grey = color('grey', ink);
  return {
    label: typeof input.label === 'string' ? input.label.slice(0, 40) : 'Propio',
    dark: input.dark === true,
    paper,
    ink,
    accent,
    grey,
    line: color('line', grey),
    side: color('side', paper),
    routes: three('routes', [accent, grey, ink]),
    zones: three('zones', [grey, accent, ink]),
    ...(input.logo === undefined ? {} : { logo: picture('logo', input.logo) }),
    ...(input.mark === undefined ? {} : { mark: picture('mark', input.mark) })
  };
}

export function applyTheme(theme) {
  const root = document.documentElement;
  root.style.setProperty('--paper', theme.paper);
  root.style.setProperty('--ink', theme.ink);
  root.style.setProperty('--accent', theme.accent);
  root.style.setProperty('--grey', theme.grey);
  root.style.setProperty('--line', theme.line);
  root.style.setProperty('--side', theme.side);
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
}
