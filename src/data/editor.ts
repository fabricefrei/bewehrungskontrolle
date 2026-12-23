// Logik des Protokoll-Editors ohne UI: Blöcke, Fortschritt, gespiegelte Mängel, offene Punkte.

import { GRUPPEN, TOTAL_PUNKTE, WETTER } from './catalog';
import type { AnmerkungsZeile, Baustein, BausteinTyp, BlockCfg, Kontrolle, Projekt, ProjektStand, Settings, Zeichnung } from './model';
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

/** Bausteine, die pro Protokoll unten angefügt werden können (Teil des Protokolls) */
export const BAUSTEINE: Record<BausteinTyp, { titel: string; icon: string }> = {
  freitext: { titel: 'Freitext', icon: 'ph-text-t' },
  skizze: { titel: 'Skizze', icon: 'ph-scribble' },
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

/** Blöcke in der Reihenfolge des Protokolls: die festen Blöcke, danach die angefügten Bausteine. Unbekannte Einträge werden ignoriert. */
export function bloeckeOf(k: Pick<Kontrolle, 'bloecke'>): EditorBlock[] {
  const cfg = k.bloecke ?? [];
  const kern = BLOCKS.map((b) => cfg.find((c) => !c.typ && c.id === b.id) ?? { id: b.id });
  const bausteine = cfg.filter((c) => c.typ && !!BAUSTEINE[c.typ]);
  return [...kern, ...bausteine].map((c) => {
    const pflicht = !c.typ && !!BY_ID[c.id].pflicht;
    // Ausblenden gibt es nur für angefügte Bausteine: die festen Blöcke sind immer sichtbar
    return { id: c.id, typ: c.typ ?? (c.id as KernId), titel: c.titel?.trim() || standardTitel(c), pflicht, hidden: !!c.typ && !!c.hidden, baustein: !!c.typ };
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

const hatStriche = (z?: Zeichnung) => !!z?.striche.some((s) => !s.radierer);

/** Hat ein Baustein Inhalt? */
export function bausteinVoll(x?: Baustein): boolean {
  return !!(x?.text?.trim() || hatStriche(x?.zeichnung));
}

export const geprueft = (k: Pick<Kontrolle, 'punkte'>) => Object.values(k.punkte).filter(Boolean).length;

export function pruefpunktLabel(gruppeTitel: string, label: string): string {
  return gruppeTitel === label ? label : gruppeTitel + ' · ' + label;
}

type MitAnmerkungen = Pick<Kontrolle, 'anmerkungen' | 'bemerkungen' | 'skizzen'>;

/** Anmerkungen zu einem Prüfpunkt. Ältere Daten (eine Anmerkung pro Prüfpunkt) ergeben eine Zeile mit der Prüfpunkt-ID. */
export function anmerkungenOf(k: MitAnmerkungen, punkt: string): AnmerkungsZeile[] {
  const liste = k.anmerkungen?.[punkt];
  if (liste) return liste;
  const text = k.bemerkungen?.[punkt] ?? '';
  const z = k.skizzen?.[punkt];
  return text || z ? [{ id: punkt, text, ...(z ? { zeichnung: z } : {}) }] : [];
}

/** Zeile mit Inhalt (Text oder Skizze)? */
export const zeileVoll = (z: { text: string; zeichnung?: Zeichnung }) => !!z.text.trim() || hatStriche(z.zeichnung);

/** Mängel aus der Checkliste, die in die Kontrollbemerkungen gespiegelt werden: pro Prüfpunkt die Anmerkungen mit Inhalt */
export function gespiegelt(k: Pick<Kontrolle, 'punkte'> & MitAnmerkungen): { id: string; pos: string; zeilen: AnmerkungsZeile[] }[] {
  const out: { id: string; pos: string; zeilen: AnmerkungsZeile[] }[] = [];
  for (const g of GRUPPEN)
    for (const it of g.items)
      if (k.punkte[it.id] === 'm')
        out.push({
          id: it.id,
          pos: pruefpunktLabel(g.title, it.label),
          zeilen: anmerkungenOf(k, it.id)
            .filter(zeileVoll)
            .map((z) => ({ id: z.id, text: z.text.trim(), ...(hatStriche(z.zeichnung) ? { zeichnung: z.zeichnung } : {}) })),
        });
  return out;
}

/**
 * Inhalt der Bemerkungszelle im Protokoll: mehrere Anmerkungen mit Punkt untereinander, eine ohne Punkt.
 * Ohne Inhalt: «Ohne Bemerkung».
 */
export function bemerkungsTeile(zeilen: { id: string; text: string; zeichnung?: Zeichnung }[]): { id: string; text: string; punkt: boolean; zeichnung?: Zeichnung }[] {
  if (!zeilen.length) return [{ id: '', text: 'Ohne Bemerkung', punkt: false }];
  return zeilen.map((z) => ({ id: z.id, text: z.text, punkt: zeilen.length > 1, ...(z.zeichnung ? { zeichnung: z.zeichnung } : {}) }));
}

/** Revisionsnummer aus der Protokollnummer, z.B. «P1002-BK-014 Rev. 2» → 2 */
export const revOf = (bk: string) => Number(/ Rev\. (\d+)$/.exec(bk)?.[1] ?? 0);
export const bkBasis = (bk: string) => bk.replace(/ Rev\. \d+$/, '');

/** Steht unter «Zu senden»: abgeschlossen und noch nie übergeben oder auf «Später senden» gelegt */
export const zuSenden = (k: Pick<Kontrolle, 'status' | 'sentAt' | 'spaeter'>) => k.status === 'abgeschlossen' && (!k.sentAt || !!k.spaeter);

/** Abgeschlossen oder durch eine Revision ersetzt: nur noch ansehen */
export const gesperrt = (k: Pick<Kontrolle, 'status'>) => k.status === 'abgeschlossen' || k.status === 'ersetzt';
export const unterschrieben = (k: Pick<Kontrolle, 'ing' | 'unt'>) => !!(k.ing || k.unt);
/** Hat der Polier (oder seine Vertretung) unterschrieben? Erst dann ist der Entwurf gesperrt und wird nur noch als Revision geändert. */
export const polierUnterschrieben = (k: Pick<Kontrolle, 'unt'>) => k.unt?.status === 'signed';

/** Projektangaben fürs Festhalten im Protokoll */
export const projektStand = (p: Projekt): ProjektStand => ({ name: p.name, nr: p.nr, kurz: p.kurz, unt: p.unt, planOn: p.planOn, objOn: p.objOn });

/** Projekt, wie es im Protokoll steht: ab der Unterschrift des Poliers mit den festgehaltenen Angaben, vorher mit den aktuellen */
export function projektFuer(k: Pick<Kontrolle, 'abschluss'>, p?: Projekt): Projekt | undefined {
  const stand = k.abschluss?.projekt;
  return p && stand ? { ...p, ...stand } : p;
}

/** Kennzeichen neben der Protokollnummer: «ENTWURF», bei einer ersetzten Fassung «ERSETZT DURCH REV. n», sonst keines */
export function kennzeichen(k: Pick<Kontrolle, 'status' | 'ersetztDurch'>): string {
  if (k.status === 'abgeschlossen') return '';
  if (k.status !== 'ersetzt') return 'ENTWURF';
  const n = revOf(k.ersetztDurch ?? '');
  return n ? 'ERSETZT DURCH REV. ' + n : 'ERSETZT';
}

/**
 * Darf die hinterlegte Unterschrift eingesetzt werden? Nur, wenn unter «Kontrolliert durch» der eigene Name steht (oder noch keiner):
 * sonst stünde die eigene Unterschrift neben einem fremden Namen.
 */
export function eigeneKontrolle(k: Pick<Kontrolle, 'kontrolleur'>, s: Pick<Settings, 'name'>): boolean {
  const norm = (x: string) => x.trim().replace(/\s+/g, ' ').toLowerCase();
  const wer = norm(k.kontrolleur ?? '');
  const ich = norm(s.name);
  return !wer || (!!ich && (wer === ich || wer.startsWith(ich + ',')));
}

/** Liegt das Ende vor dem Beginn? (Nur eine Warnung: eine Kontrolle kann über Mitternacht dauern) */
export const endeVorBeginn = (von?: string, bis?: string) => !!von && !!bis && bis < von;

/**
 * Polier der Kontrolle: massgebend ist das Projekt (mit Objekten: der Polier des gewählten Objekts, sonst der erste erfasste Polier).
 * So wirkt eine Änderung im Projekt oder ein Objektwechsel auch auf Entwürfe. Ohne Projekt bzw. bei unbekanntem Objekt gilt der Stand der Kontrolle.
 */
export function polierOf(k: Pick<Kontrolle, 'objekt' | 'polier'>, p?: Projekt): string {
  if (!p) return k.polier ?? '';
  if (!p.objOn) return p.objekte.find((o) => o.polier)?.polier ?? k.polier ?? '';
  const o = p.objekte.find((x) => x.name && x.name === k.objekt);
  return o ? o.polier : (k.polier ?? '');
}

/**
 * Vorschlag für die Kontrollbeurteilung aus der Checkliste: mit Anmerkung «mit Mängeln», alles geprüft ohne Anmerkung «i.O.», sonst keiner.
 * Die Massnahme wird nie vorgeschlagen: sie ist ein bewusster Entscheid.
 */
export function beurteilungVorschlag(k: Pick<Kontrolle, 'punkte'>): Kontrolle['ergebnis'] {
  if (hatMangel(k)) return 'orange';
  return geprueft(k) === TOTAL_PUNKTE ? 'gruen' : undefined;
}

/** Nach einer Änderung an der Checkliste: Beurteilung nachführen, solange sie nicht von Hand gewählt wurde */
export function mitVorschlag(vorher: Pick<Kontrolle, 'punkte'>, k: Kontrolle): Kontrolle {
  if (k.punkte === vorher.punkte || (k.ergebnis && !k.ergebnisAuto)) return k;
  const e = beurteilungVorschlag(k);
  return { ...k, ergebnis: e, ergebnisAuto: e ? true : undefined };
}

/** Name für «Kontrolle durch», z.B. «A. Muster i.V. von M. Steiner, Projektleiter» */
export function ingUnterzeichner(k: Pick<Kontrolle, 'kontrolleur' | 'ing'>): string {
  const name = k.kontrolleur ?? '';
  return k.ing?.vertreter ? k.ing.vertreter + (name ? ' i.V. von ' + name : '') : name;
}

export const hatMangel = (k: Pick<Kontrolle, 'punkte'>) => Object.values(k.punkte).includes('m');

/** Beurteilung «i.O.», obwohl die Checkliste Anmerkungen enthält */
export const widerspruch = (k: Pick<Kontrolle, 'punkte' | 'ergebnis'>) => k.ergebnis === 'gruen' && hatMangel(k);

export function blockStand(b: Pick<EditorBlock, 'id' | 'typ'>, k: Kontrolle, p?: Projekt): BlockStand | null {
  switch (b.typ) {
    case 'freitext':
    case 'skizze':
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
      return gespiegelt(k).length || k.zeilen.some((z) => z.pos.trim() || zeileVoll(z)) ? 'voll' : 'leer';
    case 'erg':
      // Vollständig erst mit Massnahme und ohne Widerspruch zur Checkliste (wie die offenen Punkte)
      return !k.ergebnis ? 'leer' : (k.ergebnis === 'orange' && !k.massnahme) || widerspruch(k) ? 'teil' : 'voll';
  }
}

/** Stand eines Blocks: Icon, Wort, Farbe. Vollständig bleibt unauffällig, damit das Offene auffällt. */
export const STAND_SYM: Record<BlockStand, [string, string, string]> = {
  voll: ['ph-check-circle', 'vollständig', 'var(--ok-ink)'],
  teil: ['ph-circle-half', 'teilweise', 'var(--warn-ink)'],
  leer: ['ph-circle', 'leer', 'var(--muted)'],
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
  else if (widerspruch(k)) out.push({ text: 'Beurteilung «i.O.», aber die Checkliste enthält Anmerkungen', block: 'erg' });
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

/** Teile des Dateinamens ohne Datum, z.B. «Linden_Haus 8_Decke 1.OG». Leerschläge bleiben erhalten, nur unzulässige Zeichen fallen weg. */
export function dateiStamm(k: Kontrolle, p?: Projekt): string {
  const teil = (x?: string) =>
    (x ?? '')
      .replace(/[\\/:*?"<>|_]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  return [teil(p?.kurz) || teil(p?.name) || 'Projekt', p?.objOn ? teil(k.objekt) : '', teil(k.bauteil) || 'Bauteil'].filter(Boolean).join('_');
}

/** Dateiname des Protokolls, z.B. «20261008_Linden_Haus 8_Decke 1.OG.pdf»; eine Revision endet mit «_Rev1» */
export function dateiName(k: Kontrolle, p?: Projekt): string {
  const rev = revOf(k.bk);
  return [(k.datum ?? '').replace(/-/g, ''), dateiStamm(k, p), rev ? 'Rev' + rev : ''].filter(Boolean).join('_') + '.pdf';
}

/** Beide Visa vorhanden? Der Unternehmer zählt auch als «nicht anwesend» oder «verweigert». */
export const visaAnzahl = (k: Pick<Kontrolle, 'ing' | 'unt'>) => (k.ing?.status === 'signed' ? 1 : 0) + (k.unt?.status ? 1 : 0);

/** Name des Unterzeichners für den Unternehmer, z.B. «Max Muster i.V. von Gertrud». Nach dem Visum gilt der dort festgehaltene Name. */
export function untUnterzeichner(k: Pick<Kontrolle, 'objekt' | 'polier' | 'unt'>, p?: Projekt): string {
  const name = k.unt ? (k.unt.name ?? '') : polierOf(k, p);
  return k.unt?.vertreter ? k.unt.vertreter + (name ? ' i.V. von ' + name : '') : name;
}

export function bemSummary(k: Kontrolle): string {
  const n = gespiegelt(k).reduce((s, m) => s + Math.max(1, m.zeilen.length), 0) + k.zeilen.filter((z) => z.pos.trim() || zeileVoll(z)).length;
  return n === 0 ? 'Keine Bemerkungen' : n === 1 ? '1 Bemerkung' : n + ' Bemerkungen';
}
