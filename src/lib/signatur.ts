// Unterschriften als Striche. Koordinaten relativ zur Breite der Zeichenfläche (0…1),
// damit die Unterschrift beim Drehen des Tablets erhalten bleibt.

export type Punkt = [x: number, y: number, druck: number];
export type Strich = Punkt[];

export const TINTE = '#1b2a6b';

/** Strichbreite in px bei gegebener Flächenbreite. Ohne Druckinformation (Finger, Maus) gilt 0.5. */
export const strichBreite = (druck: number, breite: number) => Math.max(1.2, (breite / 700) * (1.4 + 3.2 * druck));

/** Umgebendes Rechteck aller Punkte (relativ), oder null bei leerer Unterschrift */
export function bbox(striche: Strich[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const s of striche)
    for (const [x, y] of s) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

/** Zeichnet Striche in einen Kontext. «scale» rechnet relative Koordinaten in px um. */
export function zeichne(ctx: CanvasRenderingContext2D, striche: Strich[], scale: number, dx = 0, dy = 0) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = TINTE;
  ctx.fillStyle = TINTE;
  for (const s of striche) segment(ctx, s, 0, scale, dx, dy);
}

/** Zeichnet einen Strich ab Punkt «from» (für das Live-Zeichnen nur das neue Stück) */
export function segment(ctx: CanvasRenderingContext2D, s: Strich, from: number, scale: number, dx = 0, dy = 0) {
  const P = (i: number) => [(s[i][0] - dx) * scale, (s[i][1] - dy) * scale] as const;
  if (s.length === 1) {
    const [x, y] = P(0);
    ctx.beginPath();
    ctx.arc(x, y, strichBreite(s[0][2], scale) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  for (let i = Math.max(1, from); i < s.length; i++) {
    const [ax, ay] = P(i - 1);
    const [bx, by] = P(i);
    ctx.lineWidth = strichBreite((s[i - 1][2] + s[i][2]) / 2, scale);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
}

/** PNG mit transparentem Hintergrund, auf die Unterschrift zugeschnitten. Höhe ca. 240 px. */
export function alsPng(striche: Strich[]): string | null {
  const b = bbox(striche);
  if (!b) return null;
  const pad = 0.02;
  const w = b.x1 - b.x0 + 2 * pad;
  const h = b.y1 - b.y0 + 2 * pad;
  // Massstab so, dass die Strichbreite wie auf einer 700 px breiten Fläche aussieht, mal 2 für scharfen Druck
  const scale = 1400;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * scale));
  c.height = Math.max(1, Math.ceil(h * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  zeichne(ctx, striche, scale, b.x0 - pad, b.y0 - pad);
  return c.toDataURL('image/png');
}
