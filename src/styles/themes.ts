import type { Mode } from '../data/model';

// Farbmodi aus dem Design: Dunkel (Standard) und Hell (hoher Kontrast, auch in der Sonne lesbar)

const BASE: Record<string, string> = {
  '--color-bg': '#14151f',
  '--color-surface': '#272a3a',
  '--color-text': '#f3f5fe',
  '--color-divider': 'color-mix(in srgb, #f3f5fe 30%, transparent)',
  // Umriss von Bedienelementen (Knöpfe, Felder, Auswahl): mindestens 3:1 zum Grund, kräftiger als Trennlinien
  '--ctl-border': 'color-mix(in srgb, #f3f5fe 42%, transparent)',
  '--color-accent': '#b5abfc',
  '--muted': '#cfd3e5',
  '--bw': '1px',
  '--card-bw': '0px',
  '--field-bg': '#1c1e2b',
  '--field-bw': '1.5px',
  '--badge-bg': '#3f424d',
  '--badge-fg': '#f3f5fe',
  '--sel-bg': '#363058',
  '--on-fill': '#292b31',
  '--ok': 'oklch(0.74 0.13 155)',
  '--ok-bar': 'oklch(0.74 0.13 155)', // Fortschrittsbalken: mindestens 3:1 zur Fläche
  '--ok-bg': 'oklch(0.31 0.05 155)',
  '--ok-ink': 'oklch(0.86 0.09 155)',
  '--warn': 'oklch(0.81 0.13 78)',
  '--warn-bg': 'oklch(0.32 0.05 78)',
  '--warn-ink': 'oklch(0.88 0.09 82)',
  '--bad': 'oklch(0.70 0.16 25)',
  '--bad-bg': 'oklch(0.31 0.07 25)',
  '--bad-ink': 'oklch(0.85 0.09 25)',
  '--offline-bg': 'oklch(0.86 0.14 95)',
  '--track': '#3f424d',
};

const LIGHT: Record<string, string> = {
  ...BASE,
  // Helle Töne liegen draussen schwer unterscheidbar beieinander: weisse Karten, kräftige Umrisse, fast schwarze Schrift
  '--field-bw': '2px',
  '--card-bw': '2px',
  '--color-bg': '#eef0f7',
  '--color-surface': '#ffffff',
  '--color-text': '#16171c',
  '--color-divider': 'color-mix(in srgb, #16171c 45%, transparent)',
  '--ctl-border': '#292b31',
  '--color-accent': '#4b3f8c',
  '--muted': '#3a3d49',
  '--field-bg': '#ffffff',
  '--badge-bg': '#dde0ec',
  '--badge-fg': '#292b31',
  '--sel-bg': '#e7e5fe',
  '--ok': 'oklch(0.72 0.14 155)',
  '--ok-bar': 'oklch(0.52 0.13 155)',
  '--ok-bg': 'oklch(0.92 0.05 155)',
  '--ok-ink': 'oklch(0.32 0.09 155)',
  '--warn': 'oklch(0.58 0.13 65)',
  '--warn-bg': 'oklch(0.93 0.06 80)',
  '--warn-ink': 'oklch(0.36 0.09 60)',
  '--bad': 'oklch(0.66 0.18 25)',
  '--bad-bg': 'oklch(0.92 0.04 25)',
  '--bad-ink': 'oklch(0.40 0.15 25)',
  '--track': '#cfd3e5',
  '--shadow-md': '0 3px 10px rgba(41, 43, 49, 0.18)',
  '--shadow-lg': '0 12px 32px rgba(41, 43, 49, 0.25)',
};

export const THEMES: Record<Mode, Record<string, string>> = { dunkel: BASE, hell: LIGHT };

export function applyTheme(mode: Mode) {
  const vars = THEMES[mode] ?? BASE;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.colorScheme = mode === 'dunkel' ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--color-bg']);
}
