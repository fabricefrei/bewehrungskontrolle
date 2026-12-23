// Fotos zur Kontrolle als ein PDF: gleicher Kopf wie das Protokoll, zwei Fotos nebeneinander (bis zu 6 im Querformat pro Seite).
// Die JPEG-Daten werden unverändert eingebettet: Qualität und Grösse wie beim Senden einzelner Fotos.

import { PDFDocument } from 'pdf-lib';
import type { Kontrolle, Projekt } from '../data/model';
import { fmtTimestamp } from '../lib/format';
import { GREY, Layout, M, kv, pdfText, row, zeichneFusszeilen, zeichneKopf, zeitText, type PdfFirma } from './protokoll';

/** jpeg: aufrecht stehendes JPEG (pdf-lib wertet die Ausrichtung aus der Kamera nicht aus) */
export interface PdfFoto {
  jpeg: Uint8Array;
  nr: number;
  at: number;
}

const ABSTAND = 12;
const ZEILE = 24; // Bildunterschrift und Abstand zur nächsten Reihe
const MAX_H = { quer: 178, hoch: 235 };

export async function erzeugeFotoPdf(k: Kontrolle, p: Projekt | undefined, f: PdfFirma, fotos: PdfFoto[], name: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfText('Fotos zur Baukontrolle ' + k.bk));
  doc.setAuthor(pdfText(k.kontrolleur ?? ''));
  doc.setCreator('Baukontrolle');
  const L = new Layout(doc);
  await L.init();
  await zeichneKopf(L, f, 'Fotos zur Baukontrolle', k);
  const links: [string, string][] = [['Projekt', p?.name ?? '']];
  if (p?.objOn) links.push(['Objekt', k.objekt ?? '']);
  await row(
    L,
    [L.w / 2, L.w / 2],
    [
      { runs: kv(links) },
      {
        runs: kv([
          ['Bauteil', k.bauteil],
          ['Datum / Zeit', zeitText(k)],
        ]),
      },
    ],
  );
  L.y -= 14;

  const spalte = (L.w - ABSTAND) / 2;
  for (let i = 0; i < fotos.length; i += 2) {
    const reihe = await Promise.all(
      fotos.slice(i, i + 2).map(async (foto) => {
        const img = await doc.embedJpg(foto.jpeg);
        const s = Math.min(spalte / img.width, (img.height > img.width ? MAX_H.hoch : MAX_H.quer) / img.height);
        return { foto, img, w: img.width * s, h: img.height * s };
      }),
    );
    const h = Math.max(...reihe.map((r) => r.h));
    L.ensure(h + ZEILE - 8);
    reihe.forEach((r, j) => {
      const x = M.l + j * (spalte + ABSTAND);
      L.page.drawImage(r.img, { x, y: L.y - r.h, width: r.w, height: r.h });
      const titel = 'Foto ' + r.foto.nr;
      L.text(titel, x, L.y - r.h - 11, { bold: true, size: 8.5 });
      L.text(fmtTimestamp(r.foto.at) + ' Uhr', x + L.bold.widthOfTextAtSize(titel, 8.5) + 8, L.y - r.h - 11, { size: 8.5, color: GREY });
    });
    L.y -= h + ZEILE;
  }
  zeichneFusszeilen(L, name);
  return doc.save();
}
