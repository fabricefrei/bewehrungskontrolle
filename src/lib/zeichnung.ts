// Freihand-Zeichnungen für Skizze- und Freitext-Bausteine.
// Koordinaten relativ zur Breite (0…1), damit die Zeichnung bei jeder Breite gleich aussieht.

import type { Zeichnung } from '../data/model';

export const FARBEN: [string, string][] = [
  ['#000000', 'Schwarz'],
  ['#ec3013', 'Rot'],
  ['#1f5fbf', 'Blau'],
];
export const NEUE_HOEHE = { freitext: 0.25, skizze: 0.45 };
export const PLATZ = 0.15;

type Strich = Zeichnung['striche'][number];

/** Strichbreite in px bei gegebener Flächenbreite */
export const breitePx = (s: Strich, druck: number, w: number) => (s.radierer ? 18 : s.breite * (0.6 + druck)) * (w / 700);

/** Ein Stück eines Strichs zeichnen, ab Punkt «from» */
export function zeichneStrich(ctx: CanvasRenderingContext2D, s: Strich, w: number, from = 0) {
  ctx.save();
  ctx.globalCompositeOperation = s.radierer ? 'destination-out' : 'source-over';
  ctx.strokeStyle = s.farbe;
  ctx.fillStyle = s.farbe;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const P = s.punkte;
  if (P.length === 1) {
    ctx.beginPath();
    ctx.arc(P[0][0] * w, P[0][1] * w, breitePx(s, P[0][2], w) / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = Math.max(1, from); i < P.length; i++) {
    ctx.lineWidth = breitePx(s, (P[i - 1][2] + P[i][2]) / 2, w);
    ctx.beginPath();
    ctx.moveTo(P[i - 1][0] * w, P[i - 1][1] * w);
    ctx.lineTo(P[i][0] * w, P[i][1] * w);
    ctx.stroke();
  }
  ctx.restore();
}

export function zeichneAlles(ctx: CanvasRenderingContext2D, z: Zeichnung, w: number) {
  for (const s of z.striche) zeichneStrich(ctx, s, w);
}

export const hatInhalt = (z?: Zeichnung) => !!z?.striche.some((s) => !s.radierer);

/** Senkrechter Bereich mit Strichen (relativ), mit etwas Rand; leer: null */
export function inhaltY(z: Zeichnung): [number, number] | null {
  let y0 = Infinity,
    y1 = -Infinity;
  for (const s of z.striche)
    if (!s.radierer)
      for (const [, y] of s.punkte) {
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (y0 === Infinity) return null;
  const pad = 0.04;
  return [Math.max(0, y0 - pad), Math.min(z.hoehe, y1 + pad)];
}

/** Zeichnung als PNG auf weissem Grund (für Protokollblatt und PDF), in voller Breite, oben und unten auf den Inhalt zugeschnitten. Leer: null. */
export function zeichnungPng(z: Zeichnung | undefined, w = 1400): string | null {
  const y = z && inhaltY(z);
  if (!z || !y) return null;
  const h = Math.max(1, Math.round((y[1] - y[0]) * w));
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lc = layer.getContext('2d');
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oc = out.getContext('2d');
  if (!lc || !oc) return null;
  lc.translate(0, -y[0] * w);
  zeichneAlles(lc, z, w); // Radierer schneidet nur in die Zeichnung, nicht in den weissen Grund
  oc.fillStyle = '#ffffff';
  oc.fillRect(0, 0, w, h);
  oc.drawImage(layer, 0, 0);
  return out.toDataURL('image/png');
}
