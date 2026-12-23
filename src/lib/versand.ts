// Versand des Protokolls (und auf Wunsch der Fotos) per Android-Teilen-Menü an die eigene Mail-Adresse.
// Die Adresse wird vorher kopiert, damit sie im Feld «An» eingefügt werden kann.
// Der Browser erlaubt das Teilen nur kurz nach dem Tipp (rund 5 Sekunden): Dateien mit Fotos werden deshalb
// vorher aufbereitet (sendungVorbereiten) und beim Tipp nur noch übergeben.

import { db } from '../data/db';
import { dateiName } from '../data/editor';
import { MASSNAHMEN } from '../data/catalog';
import type { FotoDatei, Kontrolle, Projekt, Settings } from '../data/model';
import { alsGesichertMarkieren, fotoDateien, fotoPdfName, fotosVon, fotosZip, mailGrenze } from './fotos';
import { fotoPdf, protokollPdf } from '../pdf';
import { fmtDatum } from './format';
import { herunterladen, kannTeilen, kopieren, teilen } from './share';

/**
 * Chrome teilt pro Vorgang höchstens 10 Dateien und 50 MB (Chromium: kMaxSharedFileCount, kMaxSharedFileBytes;
 * zuletzt nachgeprüft am 16.12.2026); bei der Grösse mit etwas Reserve. Mehr lehnt der Browser ab (NotAllowedError).
 */
export const MAX_DATEIEN = 10;
export const MAX_BYTES = 45_000_000;

export function mailBetreff(k: Kontrolle, p?: Projekt): string {
  return ['Baukontrolle ' + (p?.name ?? ''), [p?.objOn ? k.objekt : '', k.bauteil].filter(Boolean).join(' '), fmtDatum(k.datum)].filter(Boolean).join(' – ');
}

/** fotos: Anzahl Fotos einzeln im Anhang; fotoPdfs: Dateinamen der Foto-PDF; teil: z.B. [1, 2] für «Teil 1 von 2» */
export function mailText(k: Kontrolle, p?: Projekt, o: { pdf?: boolean; fotos?: number; fotoPdfs?: string[]; teil?: [number, number] } = { pdf: true }): string {
  const erg =
    k.ergebnis === 'gruen'
      ? 'Stichprobenartig kontrolliert, i.O.'
      : k.ergebnis === 'orange'
        ? 'Stichprobenartig kontrolliert mit Mängeln – ' + (MASSNAHMEN.find((m) => m.id === k.massnahme)?.label ?? '')
        : 'nicht beurteilt';
  return [
    k.bk + (o.teil ? ` (Teil ${o.teil[0]} von ${o.teil[1]})` : ''),
    'Ergebnis: ' + erg,
    '',
    ...(o.pdf !== false ? ['PDF im Anhang: ' + dateiName(k, p)] : []),
    ...(o.fotoPdfs ?? []).map((n) => 'Fotos im Anhang: ' + n),
    ...(o.fotos ? [(o.fotos === 1 ? '1 Foto' : o.fotos + ' Fotos') + ' im Anhang'] : []),
  ].join('\n');
}

/** Der Reihe nach in Gruppen aufteilen: begrenzte Anzahl und Grösse pro Gruppe, mindestens ein Eintrag. vorab: was in der ersten Gruppe schon belegt ist. */
function gruppieren<T>(xs: T[], groesse: (x: T) => number, maxAnzahl: number, maxBytes: number, vorab = 0): T[][] {
  const out: T[][] = [];
  let bytes = vorab;
  for (const x of xs) {
    const cur = out[out.length - 1];
    if (!cur) out.push([x]);
    else if (cur.length >= maxAnzahl || bytes + groesse(x) > maxBytes) {
      out.push([x]);
      bytes = 0;
    } else cur.push(x);
    bytes += groesse(x);
  }
  return out;
}

/** Dateien in Pakete aufteilen, die sich in einem Vorgang teilen lassen (Anzahl und Grösse begrenzt) */
export const pakete = (dateien: File[], maxDateien = MAX_DATEIEN, maxBytes = MAX_BYTES): File[][] => gruppieren(dateien, (f) => f.size, maxDateien, maxBytes);

/**
 * Gehen die Fotos auf diesem Gerät einzeln mit? (Ja, sobald es ein Teilen-Menü hat; nur beim Herunterladen am PC gibt es ein ZIP.)
 * Nur dann zählt jedes Foto als Datei und die Grenze von 10 Dateien wirkt sich aus.
 */
export const fotosEinzeln = () => kannTeilen([new File(['%PDF'], 'Protokoll.pdf', { type: 'application/pdf' })]);

/** In wie vielen Teilen das Protokoll mit so vielen Fotos gesendet wird (nach Anzahl Dateien; grosse Fotos können mehr Teile ergeben) */
export const teileFuer = (fotos: number, pdf = true) => Math.max(1, Math.ceil((fotos + (pdf ? 1 : 0)) / MAX_DATEIEN));

/** Wie die Fotos mitgehen: zusammen als ein PDF (Standard) oder als einzelne Bilder, beides verkleinert, oder einzeln als unveränderte Originale */
export type FotoForm = 'pdf' | 'einzeln' | 'original';

/** Was mitgeht: das Protokoll und/oder Fotos */
export interface Auswahl {
  pdf: boolean;
  fotos: FotoDatei[];
  form: FotoForm;
}

/**
 * Aufbereitete Dateien. «teilbar»: das Gerät hat ein Teilen-Menü; dann ein Tipp pro Eintrag in «teile».
 * Sonst (PC) ist «teile» ein einziger Eintrag zum Herunterladen.
 */
export interface Sendung {
  teile: File[][];
  teilbar: boolean;
  protokoll?: File; // welche der Dateien das Protokoll ist (auch die Fotos können ein PDF sein)
  nichtImPdf: number; // Fotos, die sich nicht lesen lassen: sie gehen einzeln mit, nicht im Foto-PDF
}

/** Verkleinerte Fotos sind immer JPEG. Was der Browser nicht lesen konnte, liegt noch im Original vor und kommt nicht ins PDF. */
const verkleinert = (f: FotoDatei, komprimiert: Record<string, Blob>) => !!komprimiert[f.id] && komprimiert[f.id] !== f.blob;

/**
 * Fotos als PDF. Sind sie zusammen grösser als maxBytes, werden es mehrere PDF (eines pro Mail); die Fotos bleiben durchgehend nummeriert.
 * Reserve von 0.6 MB für das Logo im Kopf (Einstellungen: höchstens 500 KB) und den Text.
 */
async function fotoPdfs(k: Kontrolle, p: Projekt | undefined, s: Settings, fotos: FotoDatei[], alle: FotoDatei[], komprimiert: Record<string, Blob>, maxBytes: number, vorab: number): Promise<File[]> {
  const gruppen = gruppieren(fotos, (f) => komprimiert[f.id].size + 1000, Infinity, maxBytes - 600_000, vorab);
  const out: File[] = [];
  for (const [i, g] of gruppen.entries()) {
    const bilder = await Promise.all(g.map(async (f) => ({ jpeg: new Uint8Array(await komprimiert[f.id].arrayBuffer()), nr: alle.indexOf(f) + 1, at: f.at })));
    out.push(await fotoPdf(k, p, s, bilder, fotoPdfName(k, p, [i + 1, gruppen.length])));
  }
  return out;
}

/** Dateien bereitstellen. «komprimiert»: verkleinerte Fotos nach Foto-ID (siehe fotoDateien). */
export async function sendungVorbereiten(k: Kontrolle, p: Projekt | undefined, s: Settings, a: Auswahl, pdf: File | undefined, komprimiert: Record<string, Blob>): Promise<Sendung> {
  const pdfs = a.pdf && pdf ? [pdf] : [];
  const dateien = fotoDateien(a.fotos, k, p, a.form === 'original', komprimiert);
  const teilbar = kannTeilen([...pdfs, ...dateien].slice(0, 1));
  const imPdf = a.form === 'pdf' ? a.fotos.filter((f) => verkleinert(f, komprimiert)) : [];
  const bilder = dateien.filter((_, i) => !imPdf.includes(a.fotos[i]));
  // Foto-PDF so aufteilen, dass jede Mail unter der Mail-Grenze bleibt (Einstellungen); am PC eine einzige Datei zum Herunterladen
  const maxMail = Math.min(mailGrenze(s) * 1_000_000, MAX_BYTES);
  const fotoTeile = imPdf.length ? await fotoPdfs(k, p, s, imPdf, a.fotos, komprimiert, teilbar ? maxMail : Infinity, pdfs[0]?.size ?? 0) : [];
  const rest = { protokoll: a.pdf ? pdf : undefined, nichtImPdf: a.form === 'pdf' ? bilder.length : 0 };
  // Geteilt werden die Fotos immer einzeln (Chrome lehnt ZIP ab); ein ZIP gibt es nur zum Herunterladen am PC
  if (teilbar && fotoTeile.length) return { teile: [[...pdfs, fotoTeile[0]], ...fotoTeile.slice(1).map((f) => [f]), ...pakete(bilder)], teilbar, ...rest };
  if (teilbar) return { teile: pakete([...pdfs, ...bilder]), teilbar, ...rest };
  pdfs.push(...fotoTeile);
  return { teile: [bilder.length ? [...pdfs, await fotosZip(bilder, k, p)] : pdfs], teilbar, ...rest };
}

export type TeilErgebnis = 'shared' | 'cancelled' | 'failed' | 'downloaded';

/**
 * Einen Teil der Sendung teilen (teil: 0, 1, …). Ohne Teilen-Menü (PC) werden die Dateien heruntergeladen.
 * Nach dem Teil mit dem Protokoll wird «übergeben» vermerkt, nach dem letzten Teil gelten die Fotos als gesichert.
 * Ob die gewählte App die Mail wirklich abschickt, erfährt der Browser nicht: der Vermerk lässt sich zurücknehmen (nichtGesendet).
 */
export async function sendeTeil(k: Kontrolle, p: Projekt | undefined, s: Settings, toast: (t: string) => void, a: Auswahl, sendung: Sendung, teil: number): Promise<TeilErgebnis> {
  const dateien = sendung.teile[teil];
  if (!sendung.teilbar) {
    for (const [i, f] of dateien.entries()) {
      // Mehrere Downloads kurz nacheinander: sonst blockiert der Browser die weiteren
      if (i) await new Promise((r) => setTimeout(r, 400));
      herunterladen(f);
    }
    if (a.fotos.length) await alsGesichertMarkieren(a.fotos);
    toast('Teilen nicht verfügbar – ' + (dateien.length > 1 ? 'Dateien' : 'PDF') + ' heruntergeladen');
    return 'downloaded';
  }
  const n = sendung.teile.length;
  const mitPdf = !!sendung.protokoll && dateien.includes(sendung.protokoll);
  const fotoPdfs = dateien.filter((f) => f.type === 'application/pdf' && f !== sendung.protokoll).map((f) => f.name);
  const fotos = dateien.length - (mitPdf ? 1 : 0) - fotoPdfs.length;
  const kopiert = s.email ? await kopieren(s.email) : false;
  if (kopiert) toast('Adresse kopiert – im Mailprogramm einfügen');
  const r = await teilen(dateien, mailBetreff(k, p) + (n > 1 ? ` (${teil + 1}/${n})` : ''), mailText(k, p, { pdf: mitPdf, fotos, fotoPdfs, ...(n > 1 ? { teil: [teil + 1, n] as [number, number] } : {}) }));
  if (r === 'failed') toast('Teilen hat nicht geklappt. Nochmals auf «Senden» tippen.');
  if (r !== 'shared') return r;
  if (mitPdf) await db.kontrollen.update(k.id, { sentAt: Date.now(), spaeter: undefined });
  if (teil === n - 1) {
    if (a.fotos.length) await alsGesichertMarkieren(a.fotos);
    toast('An die gewählte App übergeben');
  }
  return r;
}

/** Die Mail ging doch nicht ab: Vermerk zurücknehmen, das Protokoll steht wieder unter «Zu senden» und die Fotos gelten als nicht gesendet */
export async function nichtGesendet(k: Kontrolle) {
  const ids = (await fotosVon(k)).map((f) => f.id);
  await db.transaction('rw', db.kontrollen, db.fotos, async () => {
    await db.kontrollen.update(k.id, { sentAt: undefined, spaeter: undefined });
    await db.fotos.bulkUpdate(ids.map((key) => ({ key, changes: { gesichertAt: undefined } })));
  });
}

/** Nur das Protokoll teilen (z.B. aus der PDF-Vorschau). Das PDF ist schnell erzeugt, das reicht innerhalb der Frist des Browsers. */
export async function sendeProtokoll(k: Kontrolle, p: Projekt | undefined, s: Settings, toast: (t: string) => void): Promise<boolean> {
  const a: Auswahl = { pdf: true, fotos: [], form: 'pdf' };
  const sendung = await sendungVorbereiten(k, p, s, a, await protokollPdf(k, p, s), {});
  return (await sendeTeil(k, p, s, toast, a, sendung, 0)) === 'shared';
}
