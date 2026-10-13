import { describe, expect, it } from 'vitest';
import { TOTAL_PUNKTE } from './catalog';
import { bausteinEinfuegen, bausteinVoll, bemSummary, ingUnterzeichner, alleOk, betonDatumOf, dateiName, untUnterzeichner, visaAnzahl, blockStand, bloeckeOf, geprueft, gespiegelt, moveBlock, nachgetragen, naechsterArbeitstag, offenePunkte, toCfg } from './editor';
import type { Kontrolle, Projekt } from './model';

const k0 = (patch: Partial<Kontrolle> = {}): Kontrolle => ({
  id: 'k',
  projektId: 'p',
  bk: 'P1-BK-001',
  status: 'entwurf',
  bauteil: 'Decke 1.OG',
  kontrolleur: 'M. Steiner',
  datum: '2026-10-08',
  von: '09:41',
  datumAuto: '2026-10-08',
  vonAuto: '09:41',
  punkte: {},
  bemerkungen: {},
  zeilen: [],
  pendenzen: [],
  createdAt: 0,
  updatedAt: 0,
  ...patch,
});
const p0: Projekt = { id: 'p', nr: 'P1', name: 'Test', kurz: '', unt: 'Bau AG', planOn: false, objOn: true, objekte: [{ name: 'Haus 1', polier: 'Helga' }], sort: 0, createdAt: 0 };

describe('Blöcke', () => {
  it('liefert die Standardreihenfolge ohne Konfiguration', () => {
    expect(bloeckeOf(k0()).map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'bem', 'erg']);
  });
  it('übernimmt Reihenfolge, Titel und Ausblenden; Pflichtblöcke bleiben sichtbar', () => {
    const bl = bloeckeOf(k0({ bloecke: [{ id: 'bem', titel: 'Notizen' }, { id: 'zeit', hidden: true }, { id: 'check', hidden: true }, { id: 'xyz' }] }));
    expect(bl.map((b) => b.id)).toEqual(['bem', 'zeit', 'check', 'projekt', 'erg']);
    expect(bl[0].titel).toBe('Notizen');
    expect(bl[1].hidden).toBe(true);
    expect(bl[2].hidden).toBe(false);
  });
  it('speichert nur Abweichungen', () => {
    const bl = moveBlock(bloeckeOf(k0()), 'erg', -1);
    expect(bl.map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'erg', 'bem']);
    expect(toCfg(bl)).toEqual([{ id: 'projekt' }, { id: 'zeit' }, { id: 'check' }, { id: 'erg' }, { id: 'bem' }]);
    expect(moveBlock(bl, 'projekt', -1)).toBe(bl);
  });
});

describe('Checkliste', () => {
  it('zählt geprüfte Punkte und setzt offene auf i.O.', () => {
    const k = k0({ punkte: { u1: 'm', s1: 'nr' } });
    expect(geprueft(k)).toBe(2);
    const done = { ...k, ...alleOk(k) };
    expect(geprueft(done)).toBe(TOTAL_PUNKTE);
    expect(done.punkte.u1).toBe('m');
  });
  it('spiegelt Mängel mit Bemerkung in die Kontrollbemerkungen', () => {
    const m = gespiegelt(k0({ punkte: { u3: 'm', s1: 'm', u1: 'ok' }, bemerkungen: { u3: 'Distanzklötze fehlen' } }));
    expect(m).toEqual([
      { id: 'u3', pos: 'Bewehrung · Überdeckung, Distanzklötze, Bindedrähte', text: 'Distanzklötze fehlen' },
      { id: 's1', pos: 'Schalung', text: 'Ohne Bemerkung' },
    ]);
  });
});

describe('Stand und offene Punkte', () => {
  it('meldet fehlendes Objekt, Bauteil, Prüfpunkte und Ergebnis', () => {
    const o = offenePunkte(k0({ bauteil: ' ', punkte: { u1: 'ok' } }), p0).map((x) => x.text);
    expect(o).toEqual(['Objekt ist nicht gewählt', 'Pflichtfeld «Bauteil» ist leer', TOTAL_PUNKTE - 1 + ' Prüfpunkte nicht geprüft', 'Ergebnis nicht gewählt']);
    expect(blockStand({ id: 'projekt', typ: 'projekt' }, k0(), p0)).toBe('teil');
    expect(blockStand({ id: 'projekt', typ: 'projekt' }, k0({ objekt: 'Haus 1' }), p0)).toBe('voll');
  });
  it('ist leer, wenn alles erfasst ist', () => {
    const k = k0({ objekt: 'Haus 1', ergebnis: 'orange', massnahme: 'foto' });
    expect(offenePunkte({ ...k, ...alleOk(k) }, p0)).toEqual([]);
  });
});

describe('Datum', () => {
  it('rechnet den nächsten Arbeitstag', () => {
    expect(naechsterArbeitstag('2026-10-08')).toBe('2026-10-09'); // Do → Fr
    expect(naechsterArbeitstag('2026-10-09')).toBe('2026-10-12'); // Fr → Mo
    expect(naechsterArbeitstag('2026-10-10')).toBe('2026-10-12'); // Sa → Mo
    expect(naechsterArbeitstag('2026-12-31')).toBe('2027-01-01');
  });
  it('nimmt als Betonierdatum standardmässig den nächsten Arbeitstag', () => {
    expect(betonDatumOf(k0())).toBe('2026-10-09');
    expect(betonDatumOf(k0({ betonDatum: '2026-10-20' }))).toBe('2026-10-20');
  });
  it('erkennt nachgetragene Kontrollen', () => {
    expect(nachgetragen(k0())).toBe(false);
    expect(nachgetragen(k0({ datum: '2026-10-07' }))).toBe(true);
    expect(nachgetragen(k0({ datumAuto: undefined, vonAuto: undefined }))).toBe(false);
  });
});

describe('Protokoll', () => {
  it('bildet den Dateinamen', () => {
    expect(dateiName(k0({ objekt: 'Haus 8' }), { ...p0, kurz: 'Linden' })).toBe('20261008_Linden_Haus8_Decke1OG.pdf');
    expect(dateiName(k0(), { ...p0, objOn: false })).toBe('20261008_Test_Decke1OG.pdf');
  });
  it('zählt Visa; «nicht anwesend» zählt für den Unternehmer', () => {
    expect(visaAnzahl(k0())).toBe(0);
    expect(visaAnzahl(k0({ ing: { status: 'signed' }, unt: { status: 'abwesend' } }))).toBe(2);
  });
  it('nennt die Vertretung', () => {
    expect(untUnterzeichner(k0({ polier: 'Gertrud' }))).toBe('Gertrud');
    expect(untUnterzeichner(k0({ polier: 'Gertrud', unt: { name: 'Gertrud', vertreter: 'Max Muster' } }))).toBe('Max Muster i.V. von Gertrud');
  });
});

describe('Bausteine', () => {
  it('fügt ein, speichert Typ und Titel und lädt wieder', () => {
    const bl = bausteinEinfuegen(bloeckeOf(k0()), 'bem', 'skizze', 'skizze-1');
    expect(bl.map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'bem', 'skizze-1', 'erg']);
    const cfg = toCfg(bl.map((b) => (b.id === 'skizze-1' ? { ...b, titel: 'Bewehrungsplan' } : b)));
    expect(cfg[4]).toEqual({ id: 'skizze-1', typ: 'skizze', titel: 'Bewehrungsplan' });
    const back = bloeckeOf(k0({ bloecke: cfg }));
    expect(back[4]).toMatchObject({ id: 'skizze-1', typ: 'skizze', titel: 'Bewehrungsplan', baustein: true, pflicht: false });
    expect(bausteinEinfuegen(back, null, 'fotos', 'f').slice(-1)[0].id).toBe('f');
  });
  it('erkennt Inhalt; nur Radierer zählt nicht', () => {
    expect(bausteinVoll(undefined)).toBe(false);
    expect(bausteinVoll({ text: '  ' })).toBe(false);
    expect(bausteinVoll({ zeichnung: { hoehe: 0.3, striche: [{ farbe: '#000', breite: 2, radierer: true, punkte: [[0, 0, 0.5]] }] } })).toBe(false);
    expect(bausteinVoll({ fotos: [{ id: '1', img: '', text: '', at: 0 }] })).toBe(true);
    expect(blockStand({ id: 'x', typ: 'freitext' }, k0({ bausteine: { x: { text: 'Hallo' } } }))).toBe('voll');
  });
});

describe('Designentscheide', () => {
  it('Vertretung bei «Kontrolle durch»', () => {
    expect(ingUnterzeichner(k0())).toBe('M. Steiner');
    expect(ingUnterzeichner(k0({ ing: { vertreter: 'A. Muster', status: 'signed' } }))).toBe('A. Muster i.V. von M. Steiner');
  });
  it('Skizze zur Anmerkung ersetzt «Ohne Bemerkung»', () => {
    const z = { hoehe: 0.3, striche: [{ farbe: '#000', breite: 2, punkte: [[0.1, 0.1, 0.5]] as [number, number, number][] }] };
    const m = gespiegelt(k0({ punkte: { u1: 'm' }, skizzen: { u1: z } }));
    expect(m[0].text).toBe('');
    expect(m[0].zeichnung).toBe(z);
    expect(bemSummary(k0({ punkte: { u1: 'm' }, zeilen: [{ id: 'z', pos: 'A', text: '' }] }))).toBe('2 Bemerkungen');
  });
});
