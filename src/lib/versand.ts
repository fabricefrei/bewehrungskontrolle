// Versand des Protokolls (und auf Wunsch der Fotos) per Android-Teilen-Menü an die eigene Mail-Adresse.
// Die Adresse wird vorher kopiert, damit sie im Feld «An» eingefügt werden kann.

import { db } from '../data/db';
import { dateiName } from '../data/editor';
import { MASSNAHMEN } from '../data/catalog';
import type { FotoDatei, Kontrolle, Projekt, Settings } from '../data/model';
import { alsGesichertMarkieren, fotoDateien, fotosZip, zipName } from './fotos';
import { protokollPdf } from '../pdf';
import { fmtDatum } from './format';
import { kannTeilen, kopieren, shareOrDownload } from './share';

export function mailBetreff(k: Kontrolle, p?: Projekt): string {
  return ['Baukontrolle ' + (p?.name ?? ''), [p?.objOn ? k.objekt : '', k.bauteil].filter(Boolean).join(' '), fmtDatum(k.datum)].filter(Boolean).join(' – ');
}

export function mailText(k: Kontrolle, p?: Projekt, o: { pdf?: boolean; fotos?: number } = { pdf: true }): string {
  const erg =
    k.ergebnis === 'gruen'
      ? 'Stichprobenartig kontrolliert, i.O.'
      : k.ergebnis === 'orange'
        ? 'Stichprobenartig kontrolliert mit Mängeln – ' + (MASSNAHMEN.find((m) => m.id === k.massnahme)?.label ?? '')
        : 'nicht beurteilt';
  return [
    k.bk,
    'Ergebnis: ' + erg,
    '',
    ...(o.pdf !== false ? ['PDF im Anhang: ' + dateiName(k, p)] : []),
    ...(o.fotos ? [(o.fotos === 1 ? '1 Foto' : o.fotos + ' Fotos') + ' im Anhang (' + zipName(k, p) + ')'] : []),
  ].join('\n');
}

/** Was mitgeht: das Protokoll und/oder Fotos (Original oder komprimiert) */
export interface Auswahl {
  pdf: boolean;
  fotos: FotoDatei[];
  original: boolean;
}
export const NUR_PDF: Auswahl = { pdf: true, fotos: [], original: false };

/** Dateien zum Teilen und zum Speichern. Fotos als ZIP; kann das Gerät kein ZIP teilen (Chrome auf Android), einzeln. */
async function dateien(k: Kontrolle, p: Projekt | undefined, s: Settings, a: Auswahl): Promise<{ teilen: File[]; speichern: File[] }> {
  const pdf = a.pdf ? [await protokollPdf(k, p, s)] : [];
  const bilder = a.fotos.length ? await fotoDateien(a.fotos, k, p, a.original) : [];
  const speichern = bilder.length ? [...pdf, await fotosZip(bilder, k, p)] : pdf;
  return { teilen: kannTeilen(speichern) ? speichern : [...pdf, ...bilder], speichern };
}

/** Teilen. Bei Erfolg wird beim Protokoll «gesendet» vermerkt, Fotos gelten als gesichert. */
export async function sendeProtokoll(k: Kontrolle, p: Projekt | undefined, s: Settings, toast: (t: string) => void, a: Auswahl = NUR_PDF): Promise<boolean> {
  const d = await dateien(k, p, s, a);
  if (!kannTeilen(d.teilen)) {
    await shareOrDownload(d.speichern, undefined, { nurDownload: true });
    if (a.fotos.length) await alsGesichertMarkieren(a.fotos);
    toast('Teilen nicht verfügbar – ' + (d.speichern.length > 1 ? 'Dateien' : 'PDF') + ' heruntergeladen');
    return false;
  }
  const kopiert = s.email ? await kopieren(s.email) : false;
  if (kopiert) toast('Adresse kopiert – im Mailprogramm einfügen');
  const r = await shareOrDownload(d.teilen, mailBetreff(k, p), { text: mailText(k, p, { pdf: a.pdf, fotos: a.fotos.length }) });
  if (r !== 'shared') return false;
  if (a.pdf) await db.kontrollen.update(k.id, { sentAt: Date.now() });
  if (a.fotos.length) await alsGesichertMarkieren(a.fotos);
  toast(s.email ? 'Gesendet an ' + s.email : 'Geteilt');
  return true;
}

/** Speichern (Download): Protokoll als PDF, Fotos als ZIP */
export async function speichereDateien(k: Kontrolle, p: Projekt | undefined, s: Settings, toast: (t: string) => void, a: Auswahl) {
  const d = await dateien(k, p, s, a);
  await shareOrDownload(d.speichern, undefined, { nurDownload: true });
  if (a.fotos.length) await alsGesichertMarkieren(a.fotos);
  toast(d.speichern.length > 1 ? 'Dateien gespeichert' : a.pdf ? 'PDF gespeichert' : 'Fotos gespeichert');
}
