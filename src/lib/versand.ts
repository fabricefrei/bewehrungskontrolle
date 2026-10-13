// Versand des Protokolls per Android-Teilen-Menü an die eigene Mail-Adresse.
// Die Adresse wird vorher kopiert, damit sie im Feld «An» eingefügt werden kann.

import { db } from '../data/db';
import { dateiName } from '../data/editor';
import { MASSNAHMEN } from '../data/catalog';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { protokollPdf } from '../pdf';
import { fmtDatum } from './format';
import { kopieren, shareOrDownload } from './share';

export function mailBetreff(k: Kontrolle, p?: Projekt): string {
  return ['Baukontrolle ' + (p?.name ?? ''), [p?.objOn ? k.objekt : '', k.bauteil].filter(Boolean).join(' '), fmtDatum(k.datum)].filter(Boolean).join(' – ');
}

export function mailText(k: Kontrolle, p?: Projekt): string {
  const erg =
    k.ergebnis === 'gruen'
      ? 'Stichprobenartig kontrolliert, i.O.'
      : k.ergebnis === 'orange'
        ? 'Stichprobenartig kontrolliert mit Mängeln – ' + (MASSNAHMEN.find((m) => m.id === k.massnahme)?.label ?? '')
        : 'nicht beurteilt';
  const pend = k.pendenzen.filter((x) => x.was.trim());
  return [
    k.bk,
    'Ergebnis: ' + erg,
    ...(pend.length ? ['', 'Pendenzen:', ...pend.map((x, i) => `${i + 1}) ${x.was}${x.wer ? ' – ' + x.wer : ''}${x.bis ? ' – bis ' + fmtDatum(x.bis) : ''}`)] : []),
    '',
    'PDF im Anhang: ' + dateiName(k, p),
  ].join('\n');
}

/** PDF teilen. Bei Erfolg wird «gesendet» vermerkt. */
export async function sendeProtokoll(k: Kontrolle, p: Projekt | undefined, s: Settings, toast: (t: string) => void): Promise<boolean> {
  const file = await protokollPdf(k, p, s);
  const kopiert = s.email ? await kopieren(s.email) : false;
  if (kopiert) toast('Adresse kopiert – im Mailprogramm einfügen');
  const r = await shareOrDownload(file, mailBetreff(k, p), { text: mailText(k, p) });
  if (r === 'shared') {
    await db.kontrollen.update(k.id, { sentAt: Date.now() });
    toast(s.email ? 'Gesendet an ' + s.email : 'Geteilt');
    return true;
  }
  if (r === 'downloaded') toast('Teilen nicht verfügbar – PDF heruntergeladen');
  return false;
}
