// Fotos zur Kontrolle. Sie sind nicht Teil des Protokolls: kein Bild und kein Verweis im PDF.
// Beim Abschliessen werden sie wahlweise mitgeteilt (einzeln) oder am PC heruntergeladen (als ZIP).
// Einmal übergebene Fotos gelten als «gesichert». Nach einer Frist schlägt die Startseite vor, sie zu löschen; gelöscht wird erst nach einem Tipp,
// weil die App nicht weiss, ob die Mail wirklich abging.

import { db, fotoGruppe, uid } from '../data/db';
import { dateiStamm } from '../data/editor';
import type { FotoDatei, Kontrolle, Projekt, Settings } from '../data/model';
import { verkleinernBlob, verkleinern } from './bilder';
import { zipErstellen } from './zip';

export const FRIST_STANDARD = 30;
export const MAIL_GRENZE_STANDARD = 15;
const TAG = 86_400_000;

export const fotoFrist = (s: Pick<Settings, 'fotoFrist'>) => s.fotoFrist ?? FRIST_STANDARD;
export const mailGrenze = (s: Pick<Settings, 'mailGrenzeMb'>) => s.mailGrenzeMb ?? MAIL_GRENZE_STANDARD;

export const fotosVon = (k: Pick<Kontrolle, 'id' | 'fotoGruppe'>) => db.fotos.where('gruppe').equals(fotoGruppe(k)).sortBy('at');

/** Foto aus Kamera oder Mediathek übernehmen. Gespeichert wird das Original, dazu eine kleine Vorschau. */
export async function fotoHinzufuegen(k: Pick<Kontrolle, 'id' | 'fotoGruppe'>, f: File, at = Date.now()): Promise<FotoDatei> {
  const foto: FotoDatei = { id: uid(), gruppe: fotoGruppe(k), blob: f, typ: f.type || 'image/jpeg', groesse: f.size, vorschau: await verkleinern(f, 480, 480, 'image/jpeg', 0.7), at };
  await db.fotos.add(foto);
  return foto;
}

/** Komprimiert: längste Seite 2000 px, JPEG 80 % */
export const komprimieren = (b: Blob) => verkleinernBlob(b, 2000, 2000, 'image/jpeg', 0.8);

const endung = (typ: string) => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif' })[typ] ?? 'jpg';
const nr = (i: number, n: number) => String(i + 1).padStart(Math.max(2, String(n).length), '0');

/**
 * Fotos heissen wie das Protokoll, ohne Datum, durchnummeriert: «Linden_Haus 8_Decke 1.OG_01.jpg».
 * «komprimiert»: bereits verkleinerte Bilder nach Foto-ID; fehlt eines oder ist «original» gewählt, geht die Originaldatei mit.
 */
export function fotoDateien(fotos: FotoDatei[], k: Kontrolle, p: Projekt | undefined, original: boolean, komprimiert: Record<string, Blob> = {}): File[] {
  const stamm = dateiStamm(k, p);
  return fotos.map((f, i) => {
    const klein = original ? undefined : komprimiert[f.id];
    const typ = klein ? 'image/jpeg' : f.typ;
    return new File([klein ?? f.blob], `${stamm}_${nr(i, fotos.length)}.${endung(typ)}`, { type: typ, lastModified: f.at });
  });
}

/** «Linden_Haus 8_Decke 1.OG_Fotos.pdf»; teil: z.B. [1, 2], wenn die Fotos nicht in ein PDF passen */
export const fotoPdfName = (k: Kontrolle, p?: Projekt, teil?: [number, number]) => dateiStamm(k, p) + '_Fotos' + (teil && teil[1] > 1 ? ' ' + teil[0] + ' von ' + teil[1] : '') + '.pdf';

export const zipName = (k: Kontrolle, p?: Projekt) => dateiStamm(k, p) + '_Fotos.zip';
export const fotosZip = (dateien: File[], k: Kontrolle, p?: Projekt) => zipErstellen(dateien, zipName(k, p));

export async function alsGesichertMarkieren(fotos: FotoDatei[]) {
  const now = Date.now();
  await db.fotos.bulkUpdate(fotos.filter((f) => !f.gesichertAt).map((f) => ({ key: f.id, changes: { gesichertAt: now } })));
}

/** Ab wann das Löschen eines gesicherten Fotos vorgeschlagen wird; undefined = nie */
export function loeschDatum(f: Pick<FotoDatei, 'gesichertAt'>, frist: number, behalten: boolean): number | undefined {
  if (!f.gesichertAt || behalten || frist <= 0) return undefined;
  return f.gesichertAt + frist * TAG;
}

const kurzDatum = (t: number) => {
  const d = new Date(t);
  return d.getDate() + '.' + (d.getMonth() + 1) + '.';
};

/** Stand der Fotos einer Kontrolle für Listen, z.B. «12 Fotos · übergeben, löschen ab 15.11.». «Übergeben» heisst: einmal geteilt oder gespeichert (gesichertAt). */
export function fotoStand(fotos: Pick<FotoDatei, 'gesichertAt'>[], frist: number, behalten: boolean): string {
  if (!fotos.length) return '';
  const anzahl = fotos.length === 1 ? '1 Foto' : fotos.length + ' Fotos';
  const offen = fotos.filter((f) => !f.gesichertAt).length;
  if (offen) return anzahl + ' · ' + (offen === fotos.length ? 'noch nicht gesendet' : offen + ' noch nicht gesendet');
  if (behalten) return anzahl + ' · übergeben, bleiben gespeichert';
  const daten = fotos.map((f) => loeschDatum(f, frist, false)).filter((x): x is number => x != null);
  if (!daten.length) return anzahl + ' · übergeben';
  return anzahl + ' · übergeben, löschen ab ' + kurzDatum(Math.min(...daten));
}

/** «Fotos nicht löschen» für alle Fassungen einer Kontrolle (Revisionen teilen sich die Fotos) */
export async function behaltenSetzen(k: Pick<Kontrolle, 'id' | 'fotoGruppe'>, behalten: boolean) {
  const g = fotoGruppe(k);
  await db.kontrollen.filter((x) => fotoGruppe(x) === g).modify({ fotosBehalten: behalten });
}

/** Gruppen, deren Fotos behalten werden sollen */
async function behalteneGruppen(): Promise<Set<string>> {
  return new Set((await db.kontrollen.filter((k) => !!k.fotosBehalten).toArray()).map(fotoGruppe));
}

/** Fotos, deren Frist abgelaufen ist, nach Gruppe: die Startseite fragt, ob sie gelöscht werden sollen. Nicht übergebene Fotos sind nie dabei. */
export async function abgelaufeneFotos(s: Pick<Settings, 'fotoFrist'>, jetzt = Date.now()): Promise<Map<string, string[]>> {
  const frist = fotoFrist(s);
  const behalten = await behalteneGruppen();
  const out = new Map<string, string[]>();
  for (const f of await db.fotos.toArray()) {
    const d = loeschDatum(f, frist, behalten.has(f.gruppe));
    if (d != null && d <= jetzt) out.set(f.gruppe, [...(out.get(f.gruppe) ?? []), f.id]);
  }
  return out;
}

/** Beim App-Start: Fotos ohne Kontrolle (gelöschter Entwurf oder gelöschtes Projekt) entfernen. Alle anderen löscht nur die Person selbst. */
export async function fotosAufraeumen(): Promise<number> {
  const gruppen = new Set((await db.kontrollen.toArray()).map(fotoGruppe));
  const weg = (await db.fotos.toArray()).filter((f) => !gruppen.has(f.gruppe)).map((f) => f.id);
  if (weg.length) await db.fotos.bulkDelete(weg);
  return weg.length;
}

export function mb(bytes: number): string {
  const v = bytes / 1_000_000;
  return (v < 0.1 ? '< 0.1' : v < 10 ? v.toFixed(1) : Math.round(v).toString()) + ' MB';
}
