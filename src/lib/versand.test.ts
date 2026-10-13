import { describe, expect, it } from 'vitest';
import { bkBasis, revOf } from '../data/db';
import type { Kontrolle, Projekt } from '../data/model';
import { mailBetreff, mailText } from './versand';

const k = { bk: 'P1002-BK-014', bauteil: 'Decke 1.OG', objekt: 'Haus 8', datum: '2026-10-08', ergebnis: 'orange', massnahme: 'kontrolle', pendenzen: [{ was: 'Fugenband', wer: 'ARGE', bis: '' }], zeilen: [], punkte: {}, bemerkungen: {} } as unknown as Kontrolle;
const p = { name: 'Lindenareal 3', kurz: 'Linden', objOn: true } as Projekt;

describe('Versand', () => {
  it('bildet Betreff und Text', () => {
    expect(mailBetreff(k, p)).toBe('Baukontrolle Lindenareal 3 – Haus 8 Decke 1.OG – 08.10.2026');
    expect(mailText(k, p)).toBe(
      'P1002-BK-014\nErgebnis: Stichprobenartig kontrolliert mit Mängeln – Erneute Kontrolle\n\nPDF im Anhang: 20261008_Linden_Haus 8_Decke 1.OG.pdf',
    );
    expect(mailText(k, p, { pdf: true, fotos: 12 }).split('\n').slice(-1)[0]).toBe('12 Fotos im Anhang (Linden_Haus 8_Decke 1.OG_Fotos.zip)');
  });
  it('liest Revisionen aus der Protokollnummer', () => {
    expect(revOf('P1002-BK-014')).toBe(0);
    expect(revOf('P1002-BK-014 Rev. 2')).toBe(2);
    expect(bkBasis('P1002-BK-014 Rev. 2')).toBe('P1002-BK-014');
  });
});
