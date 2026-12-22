import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, bkAnfang, kuerzelSauber, nachgefuehrt } from './db';
import { mitSetup, pruefeLogo, pruefeSetup, setupAus, sicherungFaellig } from './backup';
import { HINWEIS_BEISPIEL } from './catalog';
import type { Kontrolle, Projekt, Settings } from './model';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('Setup-Datei', () => {
  const eigene: Settings = { ...DEFAULT_SETTINGS, name: 'M. Steiner', email: 'm@example.org', unterschrift: PNG, firma: 'Alt AG', maengel: { u1: ['Eigener Mangel'] } };

  it('enthält nur Angaben der Firma, nichts Persönliches', () => {
    const s = setupAus({ ...eigene, logo: PNG, hinweis: 'Haftung' });
    expect(Object.keys(s).sort()).toEqual(['adresse', 'app', 'exportedAt', 'firma', 'hinweis', 'logo', 'maengel', 'mailGrenzeMb', 'typ', 'version']);
    expect(JSON.stringify(s)).not.toContain('Steiner');
    expect(JSON.stringify(s)).not.toContain('m@example.org');
  });
  it('prüft Aufbau und Logo einer Datei von aussen', () => {
    const s = pruefeSetup({ firma: 'Neu AG', adresse: 5, hinweis: 'x'.repeat(9000), logo: PNG, maengel: { u1: ['A', 7, ''], u2: 'kein Array' }, mailGrenzeMb: '20', name: 'Fremd' });
    expect(s.firma).toBe('Neu AG');
    expect(s.adresse).toBe('');
    expect(s.hinweis.length).toBe(4000);
    expect(s.maengel).toEqual({ u1: ['A'] });
    expect(s.mailGrenzeMb).toBe(20);
    expect('name' in s).toBe(false);
    expect(pruefeLogo(undefined)).toBeUndefined();
    expect(() => pruefeLogo('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toThrow(/PNG- oder JPEG/);
    expect(() => pruefeLogo('https://example.org/logo.png')).toThrow(/PNG- oder JPEG/);
    expect(() => pruefeLogo('data:image/png;base64,' + 'A'.repeat(800_000))).toThrow(/zu gross/);
  });
  it('ersetzt beim Import die Firmenangaben, ergänzt die Mängel und lässt Persönliches stehen', () => {
    const neu = mitSetup(eigene, pruefeSetup({ firma: 'Neu AG', hinweis: 'Haftung neu', logo: PNG, maengel: { u1: ['Aus Setup', 'Eigener Mangel'], s1: ['Schalung'] } }));
    expect(neu.firma).toBe('Neu AG');
    expect(neu.hinweis).toBe('Haftung neu');
    expect(neu.logo).toBe(PNG);
    expect(neu.adresse).toBe(eigene.adresse); // leeres Feld der Datei ändert nichts
    expect(neu.maengel).toEqual({ u1: ['Eigener Mangel', 'Aus Setup'], s1: ['Schalung'] });
    expect([neu.name, neu.email, neu.unterschrift, neu.mode]).toEqual([eigene.name, eigene.email, eigene.unterschrift, eigene.mode]);
  });
});

describe('Protokollnummer', () => {
  it('nimmt das Kürzel des Geräts auf, ohne Kürzel bleibt das Format', () => {
    expect(bkAnfang('P1002')).toBe('P1002-BK-');
    expect(bkAnfang('P1002', 'MS')).toBe('P1002-BK-MS-');
    expect(bkAnfang(' ', '')).toBe('BK-');
    expect(kuerzelSauber(' m.s-t 12345')).toBe('MST123');
  });
});

describe('Ältere Daten', () => {
  const p = { id: 'p', nr: 'P1', name: 'Test', kurz: '', unt: 'Bau AG', planOn: false, objOn: false, objekte: [], sort: 0, createdAt: 0 } as Projekt;
  const s: Settings = { ...DEFAULT_SETTINGS, firma: 'Muster AG', hinweis: HINWEIS_BEISPIEL };
  const k = (x: Partial<Kontrolle>) => ({ id: 'k', projektId: 'p', bk: 'P1-BK-001', status: 'entwurf', ...x }) as Kontrolle;
  it('hält Projekt- und Firmenangaben unterschriebener Protokolle fest', () => {
    expect(nachgefuehrt(k({}), p, s, [])).toBeNull();
    const alt = { firma: 'Alt AG', adresse: '', hinweis: 'Alt' };
    expect(nachgefuehrt(k({ status: 'abgeschlossen', abschluss: alt }), p, s, [])?.abschluss).toMatchObject({ ...alt, projekt: { name: 'Test', unt: 'Bau AG' } });
    expect(nachgefuehrt(k({ unt: { status: 'signed' } }), p, s, [])?.abschluss).toMatchObject({ firma: 'Muster AG', hinweis: '' });
    expect(nachgefuehrt(k({ status: 'ersetzt' }), p, s, [k({ id: 'r', revVon: 'k', bk: 'P1-BK-001 Rev. 1' })])?.ersetztDurch).toBe('P1-BK-001 Rev. 1');
  });
  it('übernimmt den Beispieltext nicht aus einer Setup-Datei', () => {
    expect(pruefeSetup({ hinweis: HINWEIS_BEISPIEL }).hinweis).toBe('');
  });
});

describe('Erinnerung an die Sicherung', () => {
  const T = 86_400_000;
  const jetzt = 100 * T;
  it('nach 14 Tagen mit neuen Protokollen, sonst nicht', () => {
    const k = [{ createdAt: 80 * T, updatedAt: 90 * T }];
    expect(sicherungFaellig({}, [], jetzt)).toBe(0);
    expect(sicherungFaellig({}, k, jetzt)).toBe(20);
    expect(sicherungFaellig({ lastBackup: 85 * T }, k, jetzt)).toBe(15);
    expect(sicherungFaellig({ lastBackup: 87 * T }, k, jetzt)).toBe(0); // erst 13 Tage her
    expect(sicherungFaellig({ lastBackup: 85 * T }, [{ createdAt: 80 * T, updatedAt: 82 * T }], jetzt)).toBe(0); // nichts Neues
    expect(sicherungFaellig({ backupSpaeter: jetzt + T }, k, jetzt)).toBe(0);
  });
});
