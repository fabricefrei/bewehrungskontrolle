// Kamera in der App: Vorschau mit Auslöser, damit sich mehrere Fotos nacheinander aufnehmen lassen.
// (Die Kamera des Geräts gibt über die Dateiauswahl immer nur ein Foto zurück.)

/** ImageCapture fehlt in den Typen von TypeScript; vorhanden in Chrome auf Android und am PC */
interface Aufnahme {
  takePhoto(o?: { imageWidth?: number; imageHeight?: number }): Promise<Blob>;
  getPhotoCapabilities(): Promise<{ imageWidth?: { max: number }; imageHeight?: { max: number } }>;
}
declare global {
  interface Window {
    ImageCapture?: new (spur: MediaStreamTrack) => Aufnahme;
  }
}

const FRIST = 6000;
const LAENGSTE_SEITE = 4000; // rund 12 Megapixel: genug fürs Detail, ohne den Speicher zu füllen

export const kameraMoeglich = () => !!navigator.mediaDevices?.getUserMedia;

/** Rückkamera starten; wirft, wenn sie fehlt oder nicht erlaubt ist */
export const kameraStarten = () => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });

export const kameraStoppen = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

export const lichtMoeglich = (s: MediaStream) => !!(s.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
export const lichtSetzen = (s: MediaStream, an: boolean) => s.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: an } as MediaTrackConstraintSet] });

const mitFrist = <T>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, nein) => setTimeout(() => nein(new Error('Kamera antwortet nicht')), FRIST))]);

/** Foto in voller Auflösung; kann das Gerät das nicht, das Bild der Vorschau */
export async function aufnehmen(s: MediaStream, video: HTMLVideoElement): Promise<File> {
  const datei = (b: Blob) => new File([b], 'foto.jpg', { type: b.type || 'image/jpeg', lastModified: Date.now() });
  if (window.ImageCapture) {
    try {
      const c = new window.ImageCapture(s.getVideoTracks()[0]);
      const { imageWidth: w, imageHeight: h } = await mitFrist(c.getPhotoCapabilities());
      const f = w?.max && h?.max ? Math.min(1, LAENGSTE_SEITE / Math.max(w.max, h.max)) : 0;
      const blob = await mitFrist(c.takePhoto(f ? { imageWidth: Math.round(w!.max * f), imageHeight: Math.round(h!.max * f) } : undefined));
      if (blob.size) return datei(blob);
    } catch (e) {
      console.warn('Foto in voller Auflösung nicht möglich', e);
    }
  }
  if (!video.videoWidth) throw new Error('Kamera liefert kein Bild');
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext('2d')!.drawImage(video, 0, 0);
  return new Promise((ja, nein) => c.toBlob((b) => (b ? ja(datei(b)) : nein(new Error('Foto konnte nicht gespeichert werden'))), 'image/jpeg', 0.92));
}
