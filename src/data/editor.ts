// Logik des Protokoll-Editors ohne UI: Blöcke, Fortschritt, gespiegelte Mängel, offene Punkte.

import { GRUPPEN, TOTAL_PUNKTE, WETTER } from './catalog';
import type { BlockCfg, Kontrolle, Projekt, Settings } from './model';
import { fmtDatum } from '../lib/format';

export type BlockId = 'projekt' | 'zeit' | 'check' | 'bem' | 'erg';
export type BlockStand = 'voll' | 'teil' | 'leer';

export const BLOCKS: { id: BlockId; titel: string; pflicht?: boolean }[] = [
  { id: 'projekt', titel: 'Projektdaten', pflicht: true },
  { id: 'zeit', titel: 'Datum / Zeit' },
  { id: 'check', titel: 'Checkliste Bewehrungskontrolle', pflicht: true },
  { id: 'bem', titel: 'Kontrollbemerkungen' },
  { id: 'erg', titel: 'Kontrollbeurteilung', pflicht: true },
];
const BY_ID = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));

export interface EditorBlock {
  id: BlockId;
  titel: string;
  pflicht: boolean;
  hidden: boolean;
}

/** Blöcke in der Reihenfolge des Protokolls. Unbekannte IDs werden ignoriert, fehlende hinten angehängt. */
export function bloeckeOf(k: Pick<Kontrolle, 'bloecke'>): EditorBlock[] {
  const cfg = (k.bloecke ?? []).filter((c) => BY_ID[c.id]);
  const seen = new Set(cfg.map((c) => c.id));
  const all: BlockCfg[] = [...cfg, ...BLOCKS.filter((b) => !seen.has(b.id)).map((b) => ({ id: b.id }))];
  return all.map((c) => {
    const def = BY_ID[c.id];
    return { id: def.id, titel: c.titel?.trim() || def.titel, pflicht: !!def.pflicht, hidden: !def.pflicht && !!c.hidden };
  });
}

export function toCfg(bl: EditorBlock[]): BlockCfg[] {
  return bl.map((b) => {
    const c: BlockCfg = { id: b.id };
    if (b.titel !== BY_ID[b.id].titel) c.titel = b.titel;
    if (b.hidden) c.hidden = true;
    return c;
  });
}

/** Block um eine Position verschieben (dir −1 = nach oben) */
export function moveBlock(bl: EditorBlock[], id: string, dir: -1 | 1): EditorBlock[] {
  const i = bl.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= bl.length) return bl;
  const a = [...bl];
  [a[i], a[j]] = [a[j], a[i]];
  return a;
}

export const geprueft = (k: Pick<Kontrolle, 'punkte'>) => Object.values(k.punkte).filter(Boolean).length;

export function pruefpunktLabel(gruppeTitel: string, label: string): string {
  return gruppeTitel === label ? label : gruppeTitel + ' · ' + label;
}

/** Mängel aus der Checkliste, die in die Kontrollbemerkungen gespiegelt werden */
export function gespiegelt(k: Pick<Kontrolle, 'punkte' | 'bemerkungen'>): { id: string; pos: string; text: string }[] {
  const out: { id: string; pos: string; text: string }[] = [];
  for (const g of GRUPPEN)
    for (const it of g.items)
      if (k.punkte[it.id] === 'm') out.push({ id: it.id, pos: pruefpunktLabel(g.title, it.label), text: k.bemerkungen[it.id]?.trim() || 'Ohne Bemerkung' });
  return out;
}

export const hatMangel = (k: Pick<Kontrolle, 'punkte'>) => Object.values(k.punkte).includes('m');

export function blockStand(id: BlockId, k: Kontrolle, p?: Projekt): BlockStand | null {
  switch (id) {
    case 'projekt': {
      const need = [k.bauteil, k.kontrolleur, ...(p?.objOn ? [k.objekt] : [])];
      const n = need.filter((x) => x?.trim()).length;
      return n === need.length ? 'voll' : n ? 'teil' : 'leer';
    }
    case 'zeit':
      return k.wetter && k.temp != null ? 'voll' : 'teil';
    case 'check': {
      const n = geprueft(k);
      return n === TOTAL_PUNKTE ? 'voll' : n ? 'teil' : 'leer';
    }
    case 'bem':
      return gespiegelt(k).length || k.zeilen.some((z) => z.text.trim() || z.pos.trim()) ? 'voll' : 'leer';
    case 'erg':
      return k.ergebnis ? 'voll' : 'leer';
  }
}

export const STAND_SYM: Record<BlockStand, [string, string, string]> = {
  voll: ['●', 'vollständig', 'var(--ok-ink)'],
  teil: ['◐', 'teilweise', 'var(--warn-ink)'],
  leer: ['○', 'leer', 'var(--muted)'],
};

/** Offene Punkte vor dem Abschliessen. Unterschriften folgen mit dem Unterschriften-Schritt. */
export function offenePunkte(k: Kontrolle, p?: Projekt): { text: string; block: BlockId }[] {
  const out: { text: string; block: BlockId }[] = [];
  if (p?.objOn && !k.objekt) out.push({ text: 'Objekt ist nicht gewählt', block: 'projekt' });
  if (!k.bauteil.trim()) out.push({ text: 'Pflichtfeld «Bauteil» ist leer', block: 'projekt' });
  const offen = TOTAL_PUNKTE - geprueft(k);
  if (offen) out.push({ text: offen === 1 ? '1 Prüfpunkt nicht geprüft' : offen + ' Prüfpunkte nicht geprüft', block: 'check' });
  if (!k.ergebnis) out.push({ text: 'Ergebnis nicht gewählt', block: 'erg' });
  else if (k.ergebnis === 'orange' && !k.massnahme) out.push({ text: 'Massnahme nicht gewählt', block: 'erg' });
  return out;
}

// --- Datum ---

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Nächster Arbeitstag (Fr → Mo, Sa → Mo) */
export function naechsterArbeitstag(datum: string): string {
  const d = parse(datum);
  const wd = d.getDay();
  d.setDate(d.getDate() + (wd === 5 ? 3 : wd === 6 ? 2 : 1));
  return iso(d);
}

/** Betonierdatum, wie es im Protokoll erscheint */
export function betonDatumOf(k: Pick<Kontrolle, 'betonDatum' | 'datum'>): string | undefined {
  return k.betonDatum ?? (k.datum ? naechsterArbeitstag(k.datum) : undefined);
}

/** Ist Datum oder Zeit gegenüber dem Start von Hand geändert? Dann gilt die Kontrolle als nachgetragen. */
export function nachgetragen(k: Pick<Kontrolle, 'datum' | 'von' | 'datumAuto' | 'vonAuto'>): boolean {
  return (!!k.datumAuto && k.datum !== k.datumAuto) || (!!k.vonAuto && k.von !== k.vonAuto);
}

// --- Vorgaben und Zusammenfassungen ---

export const kontrolleurDefault = (s: Settings) => [s.name, s.funktion].filter(Boolean).join(', ');
export const poliereOf = (p?: Projekt) => [...new Set((p?.objekte ?? []).map((o) => o.polier).filter(Boolean))];

/** Alle noch offenen Prüfpunkte auf «i.O.» setzen */
export function alleOk(k: Kontrolle): Partial<Kontrolle> {
  const punkte = { ...k.punkte };
  for (const g of GRUPPEN) for (const it of g.items) if (!punkte[it.id]) punkte[it.id] = 'ok';
  return { punkte };
}

export function projektSummary(k: Kontrolle, p?: Projekt) {
  return [p?.objOn ? k.objekt || 'Objekt fehlt' : '', k.bauteil || 'Bauteil fehlt', p?.planOn && k.plan ? 'Plan ' + k.plan + (k.planIndex ? ' / ' + k.planIndex : '') : '', k.kontrolleur]
    .filter(Boolean)
    .join(' · ');
}

export function zeitSummary(k: Kontrolle) {
  const wx = WETTER.find(([id]) => id === k.wetter)?.[1];
  const beton = betonDatumOf(k);
  return [fmtDatum(k.datum) + ' · ' + (k.von ?? '') + ' Uhr', [wx, k.temp != null ? k.temp + ' °C' : ''].filter(Boolean).join(', '), beton ? 'Betonieren ' + fmtDatum(beton) : '']
    .filter(Boolean)
    .join(' · ');
}

// --- Protokoll und Unterschriften ---

/** Dateiname des Protokolls, z.B. 20261008_Linden_Haus8_Decke1OG.pdf */
export function dateiName(k: Kontrolle, p?: Projekt): string {
  const teil = (x?: string) => (x ?? '').trim().replace(/[.\\/:*?"<>|\-\s]/g, '');
  return (
    [(k.datum ?? '').replace(/-/g, ''), teil(p?.kurz) || teil(p?.name) || 'Projekt', p?.objOn ? teil(k.objekt) : '', teil(k.bauteil) || 'Bauteil'].filter(Boolean).join('_') +
    '.pdf'
  );
}

/** Beide Visa vorhanden? Der Unternehmer zählt auch als «nicht anwesend» oder «verweigert». */
export const visaAnzahl = (k: Pick<Kontrolle, 'ing' | 'unt'>) => (k.ing?.status === 'signed' ? 1 : 0) + (k.unt?.status ? 1 : 0);

/** Name des Unterzeichners für den Unternehmer, z.B. «Max Muster i.V. von Gertrud» */
export function untUnterzeichner(k: Pick<Kontrolle, 'polier' | 'unt'>): string {
  const name = k.unt?.name ?? k.polier ?? '';
  return k.unt?.vertreter ? k.unt.vertreter + (name ? ' i.V. von ' + name : '') : name;
}
