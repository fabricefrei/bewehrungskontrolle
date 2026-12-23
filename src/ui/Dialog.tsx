import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useZurueckTaste } from './route';

// Dialog mit abgedunkeltem Hintergrund. Die Zurück-Taste, Escape und ein Tipp daneben schliessen ihn.
// Mit «voll» füllt er den ganzen Bildschirm (Kamera).
// Mit «eingaben» (es wurde schon etwas eingetippt) fragt er vorher nach, damit nichts versehentlich verloren geht.

export function Dialog({ titelId, onClose, eingaben, voll, style, children }: { titelId: string; onClose: () => void; eingaben?: boolean; voll?: boolean; style?: CSSProperties; children: ReactNode }) {
  const [frage, setFrage] = useState(false);
  const wegtippen = () => {
    if (eingaben) setFrage(true);
    else onClose();
  };
  const offenHalten = useZurueckTaste(true, () => {
    // Zweites «Zurück» bei offener Rückfrage: zurück zu den Eingaben
    if (frage) setFrage(false);
    else wegtippen();
    if (eingaben) offenHalten();
  });
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (frage ? setFrage(false) : wegtippen());
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  return (
    <div className={voll ? 'dialog-backdrop voll' : 'dialog-backdrop'} onClick={(e) => e.target === e.currentTarget && wegtippen()}>
      <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby={titelId} style={style}>
        {frage && (
          <div className="del-frage verwerfen-frage" role="alert">
            <span style={{ flex: 1, minWidth: 180, fontSize: 16, fontWeight: 500 }}>Eingaben verwerfen?</span>
            <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(false)}>
              Weiter bearbeiten
            </button>
            <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={onClose}>
              Verwerfen
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
