// Logik des Protokoll-Editors ohne UI: Blöcke, Fortschritt, gespiegelte Mängel, offene Punkte.

import { GRUPPEN, TOTAL_PUNKTE, WETTER } from './catalog';
import type { Baustein, BausteinTyp, BlockCfg, Kontrolle, Projekt, Settings, Zeichnung } from './model';
import { fmtDatum } from '../lib/format';

export type KernId = 'projekt' | 'zeit' | 'check' | 'bem' | 'erg';
export type BlockTyp = KernId | BausteinTyp;
export type BlockId = string;
export type BlockStand = 'voll' | 'teil' | 'leer';

export const BLOCKS: { id: KernId; titel: string; pflicht?: boolean }[] = [
  { id: 'projekt', titel: 'Projektdaten', pflicht: true },
  { id: 'zeit', titel: 'Datum / Zeit' },
  { id: 'check', titel: 'Checkliste Bewehrungskontrolle', pflicht: true },
  { id: 'bem', titel: 'Kontrollbemerkungen' },
  { id: 'erg', titel: 'Kontrollbeurteilung', pflicht: true },
];
const BY_ID: Record<string, (typeof BLOCKS)[number]> = Object.fromEntries(BLOCKS.map((b) => [b.id, b]));

/** Bausteine, die pro Protokoll eingefügt werden können */
export const BAUSTEINE: Record<BausteinTyp, { titel: string; beschreibung: string }> = {
  freitext: { titel: 'Freitext', beschreibung: 'Text- und Zeichenmodus' },
  skizze: { titel: 'Skizze', beschreibung: 'Zeichenfläche in voller Breite' },
  fotos: { titel: 'Fotos', beschreibung: 'Kamera oder Mediathek, nur wenn nötig' },
};

export interface EditorBlock {
  id: BlockId;
  typ: BlockTyp;
  titel: string;
  pflicht: boolean;
  hidden: boolean;
  baustein: boolean;
}

const standardTitel = (c: BlockCfg) => (c.typ ? BAUSTEINE[c.typ].titel : BY_ID[c.id].titel);

/** Blöcke in der Reihenfolge des Protokolls. Unbekannte IDs werden ignoriert, fehlende Kernblöcke hinten angehängt. */
export function bloeckeOf(k: Pick<Kontrolle, 'bloecke'>): EditorBlock[] {
  const cfg = (k.bloecke ?? []).filter((c) => (c.typ ? !!BAUSTEINE[c.typ] : !!BY_ID[c.id]));
  const seen = new Set(cfg.map((c) => c.id));
  const all: BlockCfg[] = [...cfg, ...BLOCKS.filter((b) => !seen.has(b.id)).map((b) => ({ id: b.id }))];
  return all.map((c) => {
    const pflicht = !c.typ && !!BY_ID[c.id].pflicht;
    return { id: c.id, typ: c.typ ?? (c.id as KernId), titel: c.titel?.trim() || standardTitel(c), pflicht, hidden: !pflicht && !!c.hidden, baustein: !!c.typ };
  });
}

export function toCfg(bl: EditorBlock[]): BlockCfg[] {
  return bl.map((b) => {
    const c: BlockCfg = { id: b.id };
    if (b.baustein) c.typ = b.typ as BausteinTyp;
    if (b.titel !== standardTitel(c)) c.titel = b.titel;
    if (b.hidden) c.hidden = true;
    return c;
  });
}

/** Baustein nach dem Block «nachId» einfügen. Liefert die neue Liste und die ID des Bausteins. */
export function bausteinEinfuegen(bl: EditorBlock[], nachId: string | null, typ: BausteinTyp, id: string): EditorBlock[] {
  const neu: EditorBlock = { id, typ, titel: BAUSTEINE[typ].titel, pflicht: false, hidden: false, baustein: true };
  const i = nachId ? bl.findIndex((b) => b.id === nachId) : -1;
  const a = [...bl];
  a.splice(i < 0 ? a.length : i + 1, 0, neu);
  return a;
}

/** Hat ein Baustein Inhalt? */
export function bausteinVoll(x?: Baustein): boolean {
  return !!(x?.text?.trim() || x?.zeichnung?.striche.some((s) => !s.radierer) || x?.fotos?.length);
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
export function gespiegelt(k: Pick<Kontrolle, 'punkte' | 'bemerkungen' | 'skizzen'>): { id: string; pos: string; text: string; zeichnung?: Zeichnung }[] {
  const out: { id: string; pos: string; text: string; zeichnung?: Zeichnung }[] = [];
  for (const g of GRUPPEN)
    for (const it of g.items)
      if (k.punkte[it.id] === 'm') {
        const z = k.skizzen?.[it.id];
        const mitSkizze = !!z?.striche.some((s) => !s.radierer);
        out.push({ id: it.id, pos: pruefpunktLabel(g.title, it.label), text: k.bemerkungen[it.id]?.trim() || (mitSkizze ? '' : 'Ohne Bemerkung'), ...(mitSkizze ? { zeichnung: z } : {}) });
      }
  return out;
}

/** Abgeschlossen oder durch eine Revision ersetzt: nur noch ansehen */
export const gesperrt = (k: Pick<Kontrolle, 'status'>) => k.status === 'abgeschlossen' || k.status === 'ersetzt';
export const unterschrieben = (k: Pick<Kontrolle, 'ing' | 'unt'>) => !!(k.ing || k.unt);

/** Name für «Kontrolle durch», z.B. «A. Muster i.V. von M. Steiner, Projektleiter» */
export function ingUnterzeichner(k: Pick<Kontrolle, 'kontrolleur' | 'ing'>): string {
  const name = k.kontrolleur ?? '';
  return k.ing?.vertreter ? k.ing.vertreter + (name ? ' i.V. von ' + name : '') : name;
}

export const hatMangel = (k: Pick<Kontrolle, 'punkte'>) => Object.values(k.punkte).includes('m');

export function blockStand(b: Pick<EditorBlock, 'id' | 'typ'>, k: Kontrolle, p?: Projekt): BlockStand | null {
  switch (b.typ) {
    case 'freitext':
    case 'skizze':
    case 'fotos':
      return bausteinVoll(k.bausteine?.[b.id]) ? 'voll' : 'leer';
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
      return gespiegelt(k).length || k.zeilen.some((z) => z.text.trim() || z.pos.trim() || z.zeichnung?.striche.length) ? 'voll' : 'leer';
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

export function bemSummary(k: Kontrolle): string {
  const n = gespiegelt(k).length + k.zeilen.filter((z) => z.pos.trim() || z.text.trim() || z.zeichnung?.striche.length).length;
  return n === 0 ? 'Keine Bemerkungen' : n === 1 ? '1 Bemerkung' : n + ' Bemerkungen';
}
