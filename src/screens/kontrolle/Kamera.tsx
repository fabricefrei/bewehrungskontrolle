// Kamera im Vollbild: auslösen, so oft man will, dann «Fertig». Jedes Foto wird sofort gespeichert.

import { useEffect, useRef, useState } from 'react';
import { aufnehmen, kameraStarten, kameraStoppen, lichtMoeglich, lichtSetzen } from '../../lib/kamera';
import { Dialog } from '../../ui/Dialog';
import { useToast } from '../../ui/Toast';

export function Kamera({ onFoto, onKameraApp, onClose }: { onFoto: (f: File) => Promise<{ vorschau: string }>; onKameraApp: () => void; onClose: () => void }) {
  const toast = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [strom, setStrom] = useState<MediaStream | null>(null);
  const [fehler, setFehler] = useState(false);
  const [busy, setBusy] = useState(false);
  const [licht, setLicht] = useState(false);
  const [anzahl, setAnzahl] = useState(0);
  const [letztes, setLetztes] = useState('');

  // Verdeckt (andere App, Bildschirm aus) gibt die App die Kamera frei und startet sie beim Zurückkehren neu
  useEffect(() => {
    let lauf = 0;
    let jetzt: MediaStream | null = null;
    const stopp = () => {
      lauf++;
      kameraStoppen(jetzt);
      jetzt = null;
    };
    const start = async () => {
      stopp();
      const nr = lauf;
      setFehler(false);
      setLicht(false);
      try {
        const s = await kameraStarten();
        if (nr !== lauf) return kameraStoppen(s);
        jetzt = s;
        setStrom(s);
      } catch {
        if (nr === lauf) setFehler(true);
      }
    };
    const wechsel = () => (document.visibilityState === 'visible' ? start() : stopp());
    start();
    document.addEventListener('visibilitychange', wechsel);
    return () => {
      document.removeEventListener('visibilitychange', wechsel);
      stopp();
    };
  }, []);

  useEffect(() => {
    if (video.current) video.current.srcObject = strom;
  }, [strom]);

  const ausloesen = async () => {
    if (busy || !strom || !video.current) return;
    setBusy(true);
    try {
      const { vorschau } = await onFoto(await aufnehmen(strom, video.current));
      setLetztes(vorschau);
      setAnzahl((n) => n + 1);
    } catch {
      toast('Foto nicht gespeichert. Bitte nochmals auslösen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog titelId="kamera-titel" voll onClose={onClose}>
      <h2 id="kamera-titel" className="nur-vorlesen">
        Fotos aufnehmen
      </h2>
      {fehler ? (
        <div className="kamera-fehler">
          <span>Die Kamera lässt sich hier nicht öffnen. Erlaube sie in den Einstellungen des Browsers für diese App, oder nimm die Fotos einzeln mit der Kamera-App auf.</span>
          <button className="btn btn-primary btn-48" onClick={onKameraApp}>
            Kamera-App öffnen
          </button>
        </div>
      ) : (
        <video ref={video} className="kamera-bild" autoPlay playsInline muted />
      )}
      <div className="kamera-leiste">
        <div className="kamera-stand" role="status">
          {letztes && <img src={letztes} alt="" />}
          <span>{anzahl === 1 ? '1 Foto' : anzahl + ' Fotos'}</span>
        </div>
        <button className="ausloeser" aria-label="Foto aufnehmen" disabled={fehler || !strom || busy} onClick={ausloesen} />
        <div className="kamera-rechts">
          {strom && !fehler && lichtMoeglich(strom) && (
            <button
              className="icon-btn"
              aria-label="Licht"
              aria-pressed={licht}
              onClick={() =>
                lichtSetzen(strom, !licht).then(
                  () => setLicht(!licht),
                  () => toast('Licht nicht verfügbar'),
                )
              }
            >
              <i className="ph ph-flashlight" aria-hidden />
            </button>
          )}
          <button className="btn btn-primary btn-48" onClick={onClose}>
            Fertig
          </button>
        </div>
      </div>
    </Dialog>
  );
}
