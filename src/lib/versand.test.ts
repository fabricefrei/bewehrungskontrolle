import { describe, expect, it } from 'vitest';
import { bkBasis, revOf } from '../data/editor';
import type { Kontrolle, Projekt } from '../data/model';
import { mailBetreff, mailText, pakete, teileFuer } from './versand';

const k = { bk: 'P1002-BK-014', bauteil: 'Decke 1.OG', objekt: 'Haus 8', datum: '2026-10-08', ergebnis: 'orange', massnahme: 'kontrolle', pendenzen: [{ was: 'Fugenband', wer: 'ARGE', bis: '' }], zeilen: [], punkte: {}, bemerkungen: {} } as unknown as Kontrolle;
const p = { name: 'Lindenareal 3', kurz: 'Linden', objOn: true } as Projekt;

describe('Versand', () => {
  it('bildet Betreff und Text', () => {
    expect(mailBetreff(k, p)).toBe('Baukontrolle Lindenareal 3 – Haus 8 Decke 1.OG – 08.10.2026');
    expect(mailText(k, p)).toBe(
      'P1002-BK-014\nErgebnis: Stichprobenartig kontrolliert mit Mängeln – Erneute Kontrolle\n\nPDF im Anhang: 20261008_Linden_Haus 8_Decke 1.OG.pdf',
    );
    expect(mailText(k, p, { pdf: true, fotos: 12 }).split('\n').slice(-1)[0]).toBe('12 Fotos im Anhang');
    // Fotos als PDF: Dateiname statt Anzahl
    expect(mailText(k, p, { pdf: true, fotoPdfs: ['Linden_Fotos.pdf'] }).split('\n').slice(-1)[0]).toBe('Fotos im Anhang: Linden_Fotos.pdf');
    // Bei mehreren Teilen steht der Teil dabei
    expect(mailText(k, p, { pdf: false, fotos: 3, teil: [2, 2] })).toBe('P1002-BK-014 (Teil 2 von 2)\nErgebnis: Stichprobenartig kontrolliert mit Mängeln – Erneute Kontrolle\n\n3 Fotos im Anhang');
  });
  it('teilt in Pakete: höchstens 10 Dateien und begrenzte Grösse pro Teilen', () => {
    const f = (n: number) => ({ size: n }) as File;
    expect(pakete(Array.from({ length: 13 }, () => f(1000))).map((x) => x.length)).toEqual([10, 3]);
    expect(pakete([f(30), f(30), f(30)], 10, 70).map((x) => x.length)).toEqual([2, 1]);
    expect(pakete([f(100)], 10, 70).map((x) => x.length)).toEqual([1]);
    expect(pakete([])).toEqual([]);
  });
  it('sagt voraus, in wie vielen Teilen gesendet wird (Protokoll zählt als Datei)', () => {
    expect([0, 9, 10, 12, 19, 20].map((n) => teileFuer(n))).toEqual([1, 1, 2, 2, 2, 3]);
    expect(teileFuer(10, false)).toBe(1);
  });
  it('liest Revisionen aus der Protokollnummer', () => {
    expect(revOf('P1002-BK-014')).toBe(0);
    expect(revOf('P1002-BK-014 Rev. 2')).toBe(2);
    expect(bkBasis('P1002-BK-014 Rev. 2')).toBe('P1002-BK-014');
  });
});
