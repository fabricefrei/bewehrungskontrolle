import { describe, expect, it } from 'vitest';
import { TOTAL_PUNKTE } from './catalog';
import { anmerkungenOf, bausteinEinfuegen, bausteinVoll, bemerkungsTeile, bemSummary, ingUnterzeichner, alleOk, betonDatumOf, dateiName, dateiStamm, untUnterzeichner, visaAnzahl, blockStand, bloeckeOf, geprueft, gespiegelt, nachgetragen, naechsterArbeitstag, offenePunkte, toCfg, polierOf, polierUnterschrieben, beurteilungVorschlag, mitVorschlag, eigeneKontrolle, endeVorBeginn, kennzeichen, projektFuer, projektStand } from './editor';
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
  it('feste Reihenfolge (alte eigene Anordnung wird ignoriert), Titel bleiben; ausblenden lassen sich nur angefügte Bausteine', () => {
    const bl = bloeckeOf(k0({ bloecke: [{ id: 'bem', titel: 'Notizen' }, { id: 'freitext-1', typ: 'freitext', hidden: true }, { id: 'zeit', hidden: true }, { id: 'check', hidden: true }, { id: 'xyz' }] }));
    expect(bl.map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'bem', 'erg', 'freitext-1']);
    expect(bl[3].titel).toBe('Notizen');
    expect(bl[1].hidden).toBe(false);
    expect(bl[2].hidden).toBe(false);
    expect(bl[5].hidden).toBe(true);
  });
  it('ignoriert alte Fotos-Bausteine (Fotos sind nicht Teil des Protokolls)', () => {
    const bl = bloeckeOf(k0({ bloecke: [{ id: 'fotos-1', typ: 'fotos' as never }] }));
    expect(bl.map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'bem', 'erg']);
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
  it('spiegelt Mängel mit Bemerkung in die Kontrollbemerkungen (ältere Form: eine Anmerkung pro Prüfpunkt)', () => {
    const m = gespiegelt(k0({ punkte: { u3: 'm', s1: 'm', u1: 'ok' }, bemerkungen: { u3: 'Distanzklötze fehlen' } }));
    expect(m).toEqual([
      { id: 'u3', pos: 'Bewehrung · Überdeckung, Distanzklötze, Bindedrähte', zeilen: [{ id: 'u3', text: 'Distanzklötze fehlen' }] },
      { id: 's1', pos: 'Schalung', zeilen: [] },
    ]);
    expect(bemerkungsTeile(m[1].zeilen)).toEqual([{ id: '', text: 'Ohne Bemerkung', punkt: false }]);
  });
  it('mehrere Anmerkungen pro Prüfpunkt: leere fallen weg, im Protokoll mit Punkt untereinander', () => {
    const k = k0({
      punkte: { u1: 'm' },
      bemerkungen: { u1: 'alt' },
      anmerkungen: {
        u1: [
          { id: 'a', text: ' Zulagen ergänzen ' },
          { id: 'b', text: '' },
          { id: 'c', text: 'Eckzulagen' },
        ],
      },
    });
    expect(anmerkungenOf(k, 'u1')).toHaveLength(3);
    const m = gespiegelt(k);
    expect(m[0].zeilen.map((z) => z.text)).toEqual(['Zulagen ergänzen', 'Eckzulagen']);
    expect(bemerkungsTeile(m[0].zeilen).map((t) => [t.text, t.punkt])).toEqual([
      ['Zulagen ergänzen', true],
      ['Eckzulagen', true],
    ]);
    expect(bemerkungsTeile([{ id: 'a', text: 'Eine' }])[0].punkt).toBe(false);
    expect(bemSummary(k)).toBe('2 Bemerkungen');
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

describe('Prüfbericht vom 22.12.2026', () => {
  it('meldet «i.O.» trotz Anmerkungen und zeigt die Beurteilung erst mit Massnahme als vollständig', () => {
    const k = k0({ objekt: 'Haus 1', ergebnis: 'gruen', punkte: { u1: 'm' } });
    const voll = { ...k, ...alleOk(k) };
    expect(offenePunkte(voll, p0).map((x) => x.text)).toEqual(['Beurteilung «i.O.», aber die Checkliste enthält Anmerkungen']);
    const erg = { id: 'erg', typ: 'erg' } as const;
    expect(blockStand(erg, voll)).toBe('teil');
    expect(blockStand(erg, k0({ ergebnis: 'orange' }))).toBe('teil');
    expect(blockStand(erg, k0({ ergebnis: 'orange', massnahme: 'foto' }))).toBe('voll');
    expect(blockStand(erg, k0({ ergebnis: 'gruen' }))).toBe('voll');
  });
  it('setzt die gespeicherte Unterschrift nur beim eigenen Namen ein', () => {
    const s = { name: 'M. Steiner' };
    expect(eigeneKontrolle({ kontrolleur: 'M. Steiner, Projektleiter' }, s)).toBe(true);
    expect(eigeneKontrolle({ kontrolleur: ' m.  steiner' }, s)).toBe(true);
    expect(eigeneKontrolle({ kontrolleur: 'A. Andere' }, s)).toBe(false);
    expect(eigeneKontrolle({ kontrolleur: 'M. Steinerberg' }, s)).toBe(false);
    expect(eigeneKontrolle({ kontrolleur: 'A. Andere' }, { name: '' })).toBe(false);
    expect(eigeneKontrolle({ kontrolleur: '' }, s)).toBe(true);
  });
  it('zeigt festgehaltene Projektangaben auch nach einer Änderung im Projekt', () => {
    const k = k0({ abschluss: { firma: '', adresse: '', hinweis: '', projekt: projektStand(p0) } });
    const neu = { ...p0, name: 'Anders', unt: 'GANZ ANDERE AG' };
    expect(projektFuer(k, neu)).toMatchObject({ name: 'Test', unt: 'Bau AG' });
    expect(projektFuer(k0(), neu)?.name).toBe('Anders');
  });
  it('kennzeichnet Entwurf und ersetzte Fassung', () => {
    expect(kennzeichen({ status: 'entwurf' })).toBe('ENTWURF');
    expect(kennzeichen({ status: 'abgeschlossen' })).toBe('');
    expect(kennzeichen({ status: 'ersetzt', ersetztDurch: 'P1-BK-001 Rev. 2' })).toBe('ERSETZT DURCH REV. 2');
    expect(kennzeichen({ status: 'ersetzt' })).toBe('ERSETZT');
  });
  it('gibt der Revision einen eigenen Dateinamen und bemerkt ein Ende vor dem Beginn', () => {
    expect(dateiName(k0({ bk: 'P1-BK-001 Rev. 1' }), { ...p0, objOn: false })).toBe('20261008_Test_Decke 1.OG_Rev1.pdf');
    expect(endeVorBeginn('19:01', '00:01')).toBe(true);
    expect(endeVorBeginn('09:00', '10:00')).toBe(false);
    expect(endeVorBeginn('09:00', '')).toBe(false);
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
    expect(dateiName(k0({ objekt: 'Haus 8' }), { ...p0, kurz: 'Linden' })).toBe('20261008_Linden_Haus 8_Decke 1.OG.pdf');
    expect(dateiName(k0(), { ...p0, objOn: false })).toBe('20261008_Test_Decke 1.OG.pdf');
  });
  it('behält Leerschläge, entfernt unzulässige Zeichen', () => {
    expect(dateiStamm(k0({ objekt: 'BF5', bauteil: 'Decke über  EZ / Et.3' }), { ...p0, name: 'WDC3: Nord' })).toBe('WDC3 Nord_BF5_Decke über EZ Et.3');
  });
  it('zählt Visa; «nicht anwesend» zählt für den Unternehmer', () => {
    expect(visaAnzahl(k0())).toBe(0);
    expect(visaAnzahl(k0({ ing: { status: 'signed' }, unt: { status: 'abwesend' } }))).toBe(2);
  });
  it('nennt die Vertretung', () => {
    expect(untUnterzeichner(k0({ polier: 'Gertrud' }))).toBe('Gertrud');
    expect(untUnterzeichner(k0({ polier: 'Gertrud', unt: { name: 'Gertrud', vertreter: 'Max Muster' } }))).toBe('Max Muster i.V. von Gertrud');
  });
  it('nimmt den Polier aus Projekt und Objekt, nicht aus dem Stand beim Anlegen', () => {
    const p: Projekt = { ...p0, objekte: [{ name: 'Haus 1', polier: 'Helga' }, { name: 'Haus 2', polier: '' }] };
    // Polier im Projekt geändert bzw. Objekt gewechselt: der alte Name in der Kontrolle gilt nicht mehr
    expect(polierOf(k0({ objekt: 'Haus 1', polier: 'Alt' }), p)).toBe('Helga');
    // Objekt ohne Polier: keiner (nicht der Polier eines anderen Objekts)
    expect(polierOf(k0({ objekt: 'Haus 2', polier: 'Helga' }), p)).toBe('');
    // Objekt gibt es im Projekt nicht mehr, oder kein Projekt: Stand der Kontrolle
    expect(polierOf(k0({ objekt: 'Haus 9', polier: 'Alt' }), p)).toBe('Alt');
    expect(polierOf(k0({ polier: 'Alt' }))).toBe('Alt');
    // Ohne Objekte: der erste erfasste Polier
    expect(polierOf(k0(), { ...p, objOn: false, objekte: [{ name: '', polier: '' }, { name: '', polier: 'Kurt' }] })).toBe('Kurt');
    // Vor dem Visum folgt das Protokoll dem Projekt, danach bleibt der unterschriebene Name
    expect(untUnterzeichner(k0({ objekt: 'Haus 1', polier: 'Alt' }), p)).toBe('Helga');
    expect(untUnterzeichner(k0({ objekt: 'Haus 1', unt: { name: 'Alt', status: 'signed' } }), p)).toBe('Alt');
  });
  it('sperrt erst nach der Unterschrift des Poliers', () => {
    expect(polierUnterschrieben(k0({ ing: { status: 'signed' } }))).toBe(false);
    expect(polierUnterschrieben(k0({ unt: { status: 'abwesend' } }))).toBe(false);
    expect(polierUnterschrieben(k0({ unt: { status: 'signed' } }))).toBe(true);
  });
  it('schlägt die Beurteilung aus der Checkliste vor, solange sie nicht von Hand gewählt ist', () => {
    const alle = alleOk(k0()).punkte!;
    expect(beurteilungVorschlag(k0())).toBeUndefined();
    expect(beurteilungVorschlag(k0({ punkte: alle }))).toBe('gruen');
    expect(beurteilungVorschlag(k0({ punkte: { ...alle, u3: 'm' } }))).toBe('orange');
    const vorher = k0();
    // Vorschlag, ohne Massnahme (die wird bewusst gewählt)
    expect(mitVorschlag(vorher, k0({ punkte: { u3: 'm' } }))).toMatchObject({ ergebnis: 'orange', ergebnisAuto: true });
    expect(mitVorschlag(vorher, k0({ punkte: { u3: 'm' } })).massnahme).toBeUndefined();
    // Anmerkung wieder weg, noch nicht alles geprüft: Vorschlag fällt weg
    expect(mitVorschlag(k0({ punkte: { u3: 'm' } }), k0({ punkte: { u3: 'ok' }, ergebnis: 'orange', ergebnisAuto: true })).ergebnis).toBeUndefined();
    // Von Hand gewählt: bleibt
    expect(mitVorschlag(vorher, k0({ punkte: { u3: 'm' }, ergebnis: 'gruen' })).ergebnis).toBe('gruen');
    // Checkliste unverändert: nichts tun
    const gleich = k0({ ergebnis: undefined });
    expect(mitVorschlag(gleich, { ...gleich, bauteil: 'x' }).ergebnis).toBeUndefined();
  });
});

describe('Bausteine', () => {
  it('fügt unten an, speichert Typ und Titel und lädt wieder', () => {
    const bl = bausteinEinfuegen(bloeckeOf(k0()), null, 'skizze', 'skizze-1');
    expect(bl.map((b) => b.id)).toEqual(['projekt', 'zeit', 'check', 'bem', 'erg', 'skizze-1']);
    const cfg = toCfg(bl.map((b) => (b.id === 'skizze-1' ? { ...b, titel: 'Bewehrungsplan' } : b)));
    expect(cfg[5]).toEqual({ id: 'skizze-1', typ: 'skizze', titel: 'Bewehrungsplan' });
    const back = bloeckeOf(k0({ bloecke: cfg }));
    expect(back[5]).toMatchObject({ id: 'skizze-1', typ: 'skizze', titel: 'Bewehrungsplan', baustein: true, pflicht: false });
    expect(bausteinEinfuegen(back, 'skizze-1', 'freitext', 'f').map((b) => b.id).slice(-2)).toEqual(['skizze-1', 'f']);
  });
  it('erkennt Inhalt; nur Radierer zählt nicht', () => {
    expect(bausteinVoll(undefined)).toBe(false);
    expect(bausteinVoll({ text: '  ' })).toBe(false);
    expect(bausteinVoll({ zeichnung: { hoehe: 0.3, striche: [{ farbe: '#000', breite: 2, radierer: true, punkte: [[0, 0, 0.5]] }] } })).toBe(false);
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
    expect(m[0].zeilen).toEqual([{ id: 'u1', text: '', zeichnung: z }]);
    expect(bemerkungsTeile(m[0].zeilen)[0]).toEqual({ id: 'u1', text: '', punkt: false, zeichnung: z });
    expect(bemSummary(k0({ punkte: { u1: 'm' }, zeilen: [{ id: 'z', pos: 'A', text: '' }] }))).toBe('2 Bemerkungen');
  });
});
