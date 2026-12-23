import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { Kontrolle, Projekt } from '../data/model';
import { erzeugeFotoPdf } from './fotos';

const k = { id: 'k', bk: 'P1002-BK-014', status: 'abgeschlossen', bauteil: 'Decke 1.OG', objekt: 'Haus 8', datum: '2026-10-08', datumAuto: '2026-10-08', von: '09:41', bis: '10:24' } as Kontrolle;
const p = { name: 'Lindenareal 3', objOn: true } as Projekt;
// JPEG, 40 × 30 px, einfarbig
const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAeACgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCYBFUAAAAAAAAAB//Z'), (c) => c.charCodeAt(0));
const erzeuge = async (n: number) =>
  PDFDocument.load(await erzeugeFotoPdf(k, p, { firma: 'Muster AG', adresse: '', hinweis: '' }, Array.from({ length: n }, (_, i) => ({ jpeg, nr: i + 1, at: 1 })), 'Fotos.pdf'));

describe('Foto-PDF', () => {
  it('bettet die JPEG-Daten unverändert ein', async () => {
    const doc = await erzeuge(1);
    const bilder = doc.context
      .enumerateIndirectObjects()
      .map(([, o]) => o)
      .filter((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
    expect(bilder.length).toBe(1);
    expect([...bilder[0].contents]).toEqual([...jpeg]);
  });
  it('bricht auf weitere Seiten um', async () => {
    expect((await erzeuge(2)).getPageCount()).toBe(1);
    const viele = (await erzeuge(50)).getPageCount();
    expect(viele).toBeGreaterThan(5);
    expect(viele).toBeLessThan(18);
  });
});
