import { describe, expect, it } from 'vitest';
import { bbox, strichBreite } from './signatur';

describe('Unterschrift', () => {
  it('berechnet das umgebende Rechteck', () => {
    expect(bbox([])).toBeNull();
    expect(bbox([[[0.1, 0.2, 0.5]], [[0.4, 0.05, 0.5], [0.3, 0.3, 1]]])).toEqual({ x0: 0.1, y0: 0.05, x1: 0.4, y1: 0.3 });
  });
  it('zeichnet mit mehr Druck breiter und skaliert mit der Fläche', () => {
    expect(strichBreite(1, 700)).toBeGreaterThan(strichBreite(0.2, 700));
    expect(strichBreite(0.5, 1400)).toBeCloseTo(2 * strichBreite(0.5, 700));
    expect(strichBreite(0, 100)).toBe(1.2);
  });
});
