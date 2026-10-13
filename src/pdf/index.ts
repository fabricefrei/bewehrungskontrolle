import { bausteinVoll, bloeckeOf, dateiName, gespiegelt } from '../data/editor';
import { zeichnungPng } from '../lib/zeichnung';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import type { PdfExtra, PdfFirma } from './protokoll';

/** Firmenangaben fürs PDF: beim abgeschlossenen Protokoll die eingefrorenen, sonst die aktuellen */
export function firmaFuer(k: Kontrolle, s: Settings): PdfFirma {
  return k.abschluss ?? { firma: s.firma, adresse: s.adresse, hinweis: s.hinweis, logo: s.logo };
}

/** Eingefügte Bausteine (sichtbar und mit Inhalt), in der Reihenfolge des Editors, als Text und Bilder */
export function extrasFuer(k: Kontrolle): PdfExtra[] {
  const out: PdfExtra[] = [];
  for (const b of bloeckeOf(k)) {
    const x = k.bausteine?.[b.id];
    if (!b.baustein || b.hidden || !bausteinVoll(x)) continue;
    const skizze = zeichnungPng(x?.zeichnung);
    out.push({
      titel: b.titel,
      text: b.typ === 'freitext' ? x?.text : undefined,
      bilder: [...(skizze ? [{ src: skizze, rahmen: true }] : []), ...(b.typ === 'fotos' ? (x?.fotos ?? []).map((f) => ({ src: f.img, text: f.text })) : [])],
      anhang: b.typ === 'fotos',
    });
  }
  return out;
}

/** Skizzen zu Anmerkungen (nach Prüfpunkt) und Bemerkungszeilen (nach Zeilen-ID) als Bilder */
export function skizzenFuer(k: Kontrolle): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of gespiegelt(k)) {
    const png = zeichnungPng(m.zeichnung);
    if (png) out[m.id] = png;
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
  const bytes = await erzeugePdf(k, p, firmaFuer(k, s), extrasFuer(k), skizzenFuer(k));
  return new File([bytes as BlobPart], dateiName(k, p), { type: 'application/pdf' });
}
