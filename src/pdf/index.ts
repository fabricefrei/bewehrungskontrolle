import { dateiName } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import type { PdfFirma } from './protokoll';

/** Firmenangaben fürs PDF: beim abgeschlossenen Protokoll die eingefrorenen, sonst die aktuellen */
export function firmaFuer(k: Kontrolle, s: Settings): PdfFirma {
  return k.abschluss ?? { firma: s.firma, adresse: s.adresse, hinweis: s.hinweis, logo: s.logo };
}

/** Das Protokoll als PDF-Datei (zum Teilen, Speichern oder für die Vorschau) */
export async function protokollPdf(k: Kontrolle, p: Projekt | undefined, s: Settings): Promise<File> {
  // pdf-lib erst bei Bedarf laden: hält den App-Start schlank
  const { erzeugePdf } = await import('./protokoll');
  const bytes = await erzeugePdf(k, p, firmaFuer(k, s));
  return new File([bytes as BlobPart], dateiName(k, p), { type: 'application/pdf' });
}
