import { PDFArray, PDFDocument, PDFRawStream, StandardFonts, decodePDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { Kontrolle, Projekt } from '../data/model';
import { erzeugePdf, pdfText, umbrechen } from './protokoll';

const k: Kontrolle = {
  id: 'k',
  projektId: 'p',
  bk: 'P1002-BK-014',
  status: 'abgeschlossen',
  bauteil: 'Decke 1.OG',
  objekt: 'Haus 8',
  polier: 'Gertrud',
  kontrolleur: 'M. Steiner, Projektleiter',
  datum: '2026-10-08',
  von: '09:41',
  bis: '10:24',
  wetter: 'regen',
  temp: 12,
  punkte: { u1: 'ok', u3: 'm', s1: 'nr' },
  bemerkungen: { u3: 'Distanzklötze im Feld C–D fehlen 😬' },
  zeilen: [{ id: 'z', pos: 'Treppenhaus', text: 'Aussparung verschoben' }],
  ergebnis: 'orange',
  massnahme: 'foto',
  pendenzen: [{ was: 'Distanzklötze ergänzen', wer: 'ARGE', bis: '2026-10-09' }],
  ing: { name: 'M. Steiner', at: 1, status: 'signed' },
  unt: { name: 'Gertrud', status: 'abwesend' },
  createdAt: 0,
  updatedAt: 0,
};
const p: Projekt = { id: 'p', nr: 'P1002', name: 'Lindenareal 3', kurz: '', unt: 'ARGE Muster Bau AG', planOn: true, objOn: true, objekte: [], sort: 0, createdAt: 0 };
const firma = { firma: 'Muster Ingenieure AG', adresse: 'Musterstrasse 1, CH-3000 Bern', hinweis: 'Beispieltext für den Haftungshinweis.' };

/** Inhalt einer Seite als Text der Zeichenbefehle (Wörter stehen als Hex-Zeichenketten darin) */
function seitenInhalt(doc: PDFDocument, i: number): string {
  const c = doc.getPage(i).node.Contents();
  const streams = c instanceof PDFArray ? c.asArray().map((r) => doc.context.lookup(r)) : [c];
  return streams.map((s) => new TextDecoder('latin1').decode(decodePDFRawStream(s as PDFRawStream).decode())).join('\n');
}
const hex = (t: string) => [...t].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();

describe('PDF', () => {
  it('ersetzt Zeichen, die Helvetica nicht kennt', () => {
    expect(pdfText('Überdeckung «30 mm» – ok ✓ 😬 °C')).toBe('Überdeckung «30 mm» – ok v  °C');
    expect(pdfText('👷‍♂️ Привет')).toBe(' ??????');
  });
  it('bricht Text nach Breite um', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const lines = umbrechen('eins zwei drei vier fünf sechs sieben acht', font, 10, 60);
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect(font.widthOfTextAtSize(l, 10)).toBeLessThanOrEqual(60);
    expect(umbrechen('A'.repeat(80), font, 10, 60).length).toBeGreaterThan(1);
  });
  it('erzeugt ein lesbares PDF, eine Seite für ein normales Protokoll', async () => {
    const bytes = await erzeugePdf(k, p, firma);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe('Baukontrolle P1002-BK-014');
  });
  it('bricht lange Protokolle auf mehrere Seiten um', async () => {
    const lang = { ...k, zeilen: Array.from({ length: 40 }, (_, i) => ({ id: String(i), pos: 'Achse ' + i, text: 'Bemerkung mit etwas mehr Text, damit die Zeile umbricht. '.repeat(3) })) };
    const doc = await PDFDocument.load(await erzeugePdf(lang, p, firma));
    expect(doc.getPageCount()).toBeGreaterThan(2);
  });
  it('führt eine Bemerkung, die höher ist als eine Seite, über mehrere Seiten (nichts wird abgeschnitten)', async () => {
    const text = Array.from({ length: 150 }, (_, i) => `Marke${i + 1}x Bewehrung kontrolliert`).join('\n');
    const doc = await PDFDocument.load(await erzeugePdf({ ...k, punkte: {}, bemerkungen: {}, zeilen: [{ id: 'z', pos: 'Feld C', text }] }, p, firma));
    const seiten = Array.from({ length: doc.getPageCount() }, (_, i) => seitenInhalt(doc, i));
    expect(seiten.length).toBeGreaterThanOrEqual(3);
    // Die Zeile beginnt auf Seite 1 (nicht erst nach einer fast leeren Seite) und jede Zeile steht genau einmal im PDF
    expect(seiten[0]).toContain(hex('Marke1x'));
    for (let i = 1; i <= 150; i++) expect(seiten.filter((s) => s.includes(hex(`Marke${i}x`))).length, 'Zeile ' + i).toBe(1);
    expect(seiten[1]).toContain(hex('(Fortsetzung)'));
  });
  it('mehrere Anmerkungen mit Skizze und angefügter Freitext bleiben auf einer Seite (keine Fotos, keine Checkliste)', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const mehr = { ...k, punkte: { ...k.punkte, u1: 'm' as const }, anmerkungen: { u1: [{ id: 'a1', text: 'Zulagen ergänzen' }, { id: 'a2', text: 'Eckzulagen' }] } };
    const mit = await PDFDocument.load(await erzeugePdf(mehr, p, firma, [{ titel: 'Freitext', text: 'Zusatz', bilder: [] }], { a2: png }));
    expect(mit.getPageCount()).toBe(1);
  });
});
