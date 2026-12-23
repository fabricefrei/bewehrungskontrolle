import { bausteinVoll, bloeckeOf, dateiName, gespiegelt } from '../data/editor';
import { zeichnungPng } from '../lib/zeichnung';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import type { PdfFoto } from './fotos';
import type { PdfExtra, PdfFirma } from './protokoll';

/** Aktuelle Firmenangaben: aus den Einstellungen; hat das Projekt ein eigenes Logo, ersetzt es das Standardlogo */
export function firmaAktuell(p: Projekt | undefined, s: Settings): PdfFirma {
  return { firma: s.firma, adresse: s.adresse, hinweis: s.hinweis, logo: p?.logo ?? s.logo };
}

/** Firmenangaben fürs Protokoll: beim abgeschlossenen die eingefrorenen, sonst die aktuellen */
export function firmaFuer(k: Kontrolle, p: Projekt | undefined, s: Settings): PdfFirma {
  return k.abschluss ?? firmaAktuell(p, s);
}

/** Angefügte Bausteine (sichtbar und mit Inhalt), in der Reihenfolge des Editors, als Text und Bilder. Fotos gehören nicht ins Protokoll. */
export function extrasFuer(k: Kontrolle): PdfExtra[] {
  const out: PdfExtra[] = [];
  for (const b of bloeckeOf(k)) {
    const x = k.bausteine?.[b.id];
    if (!b.baustein || b.hidden || !bausteinVoll(x)) continue;
    const skizze = zeichnungPng(x?.zeichnung);
    out.push({
      titel: b.titel,
      text: b.typ === 'freitext' ? x?.text : undefined,
      bilder: skizze ? [{ src: skizze, rahmen: true }] : [],
    });
  }
  return out;
}

/** Skizzen zu Anmerkungen und Bemerkungszeilen (nach Zeilen-ID) als Bilder */
export function skizzenFuer(k: Kontrolle): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of gespiegelt(k))
    for (const z of m.zeilen) {
      const png = zeichnungPng(z.zeichnung);
      if (png) out[z.id] = png;
    }
  for (const z of k.zeilen) {
    const png = zeichnungPng(z.zeichnung);
    if (png) out[z.id] = png;
  }
  return out;
}

/** Das Protokoll als PDF-Datei (zum Teilen, Speichern oder für die Vorschau) */
export async function protokollPdf(k: Kontrolle, p: Projekt | undefined, s: Settings): Promise<File> {
  // pdf-lib erst bei Bedarf laden: hält den App-Start schlank
  const { erzeugePdf } = await import('./protokoll');
  const bytes = await erzeugePdf(k, p, firmaFuer(k, p, s), extrasFuer(k), skizzenFuer(k));
  return new File([bytes as BlobPart], dateiName(k, p), { type: 'application/pdf' });
}

/** Fotos als PDF-Datei. Die Bilder müssen aufrecht stehende JPEG sein (siehe komprimieren). */
export async function fotoPdf(k: Kontrolle, p: Projekt | undefined, s: Settings, fotos: PdfFoto[], name: string): Promise<File> {
  const { erzeugeFotoPdf } = await import('./fotos');
  const bytes = await erzeugeFotoPdf(k, p, firmaFuer(k, p, s), fotos, name);
  return new File([bytes as BlobPart], name, { type: 'application/pdf' });
}
