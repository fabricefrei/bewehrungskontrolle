import { describe, expect, it } from 'vitest';
import { fotoStand, loeschDatum, mb } from './fotos';
import { crc32 } from './zip';

const TAG = 86_400_000;

describe('Fotos', () => {
  it('Löschdatum nur für gesicherte Fotos, nicht bei «behalten» oder Frist «nie»', () => {
    expect(loeschDatum({}, 30, false)).toBeUndefined();
    expect(loeschDatum({ gesichertAt: 1000 }, 30, false)).toBe(1000 + 30 * TAG);
    expect(loeschDatum({ gesichertAt: 1000 }, 30, true)).toBeUndefined();
    expect(loeschDatum({ gesichertAt: 1000 }, 0, false)).toBeUndefined();
  });
  it('Stand für die Kontrollliste', () => {
    const am = new Date(2026, 9, 16).getTime();
    expect(fotoStand([], 30, false)).toBe('');
    expect(fotoStand([{}, {}], 30, false)).toBe('2 Fotos · noch nicht gesendet');
    expect(fotoStand([{ gesichertAt: am }, {}], 30, false)).toBe('2 Fotos · 1 noch nicht gesendet');
    expect(fotoStand(Array(12).fill({ gesichertAt: am }), 30, false)).toBe('12 Fotos · übergeben, löschen ab 15.11.');
    expect(fotoStand([{ gesichertAt: am }], 30, true)).toBe('1 Foto · übergeben, bleiben gespeichert');
    expect(fotoStand([{ gesichertAt: am }], 0, false)).toBe('1 Foto · übergeben');
  });
  it('Grösse in MB', () => {
    expect(mb(2_345_678)).toBe('2.3 MB');
    expect(mb(15_600_000)).toBe('16 MB');
  });
  it('CRC-32 für das ZIP', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
