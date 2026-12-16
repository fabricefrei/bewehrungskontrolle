import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './db';
import { mitSetup, pruefeLogo, pruefeSetup, setupAus } from './backup';
import type { Settings } from './model';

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
