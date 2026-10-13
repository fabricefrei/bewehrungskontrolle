// Bilder verkleinern: Foto-Vorschauen und komprimierte Fotos als JPEG, Logos als PNG (Transparenz).

async function laden(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function zeichnen(file: Blob, maxW: number, maxH: number, typ: 'image/jpeg' | 'image/png'): Promise<HTMLCanvasElement> {
  const img = await laden(file);
  const s = Math.min(1, maxW / img.width, maxH / img.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  const ctx = c.getContext('2d')!;
  if (typ === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if ('close' in img && typeof img.close === 'function') img.close();
  return c;
}

export async function verkleinern(file: Blob, maxW: number, maxH: number, typ: 'image/jpeg' | 'image/png', qualitaet = 0.8): Promise<string> {
  return (await zeichnen(file, maxW, maxH, typ)).toDataURL(typ, qualitaet);
}

export async function verkleinernBlob(file: Blob, maxW: number, maxH: number, typ: 'image/jpeg' | 'image/png', qualitaet = 0.8): Promise<Blob> {
  const c = await zeichnen(file, maxW, maxH, typ);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden'))), typ, qualitaet));
}
/** Firmenlogo: höchstens 800 × 300 px, PNG */
export const logoVerkleinern = (f: Blob) => verkleinern(f, 800, 300, 'image/png');

/** Dateiauswahl; «kamera» öffnet auf dem Tablet direkt die Kamera */
export function bilderWaehlen(o: { kamera?: boolean; mehrere?: boolean } = {}): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (o.kamera) input.capture = 'environment';
    if (o.mehrere) input.multiple = true;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}
