import { useEffect, useRef, useState } from 'react';
import { dateiName } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { protokollPdf } from '../pdf';
import { shareOrDownload } from '../lib/share';
import { sendeProtokoll } from '../lib/versand';
import { goBack } from '../ui/route';
import { useToast } from '../ui/Toast';
import { ZoomUmschalter } from '../ui/ZoomUmschalter';
import { NeuLaden } from '../ui/Fehler';
import { istLadefehler } from '../ui/status';

// PDF-Vorschau. Vorlage: Screen «pdf» im Prototyp.

export function PdfScreen({ kontrolle: k, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ seiten?: number; fehler?: string; update?: boolean }>({});
  const [zoom, setZoom] = useState(false);
  const closed = k.status === 'abgeschlossen';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const file = await protokollPdf(k, projekt, settings);
        const { renderPdf } = await import('../pdf/vorschau');
        if (cancelled || !box.current) return;
        const seiten = await renderPdf(new Uint8Array(await file.arrayBuffer()), box.current, () => cancelled, zoom ? 2 : 1);
        if (!cancelled) setState({ seiten });
      } catch (e) {
        if (!cancelled) setState({ fehler: (e as Error).message, update: istLadefehler(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [k, projekt, settings, zoom]);

  const speichern = async () => {
    const r = await shareOrDownload(await protokollPdf(k, projekt, settings), dateiName(k, projekt), { nurDownload: true });
    if (r === 'downloaded') toast('PDF gespeichert');
  };

  return (
    <div className="ed">
      <div className="ed-scroll pdf-scroll">
        {!state.seiten && !state.fehler && <div className="muted" style={{ padding: 24, textAlign: 'center' }}>PDF wird erzeugt …</div>}
        {state.fehler && (state.update ? <NeuLaden text="Die App wurde aktualisiert. Für die Vorschau bitte neu laden – deine Eingaben sind gespeichert." /> : <div className="hint-bar">PDF konnte nicht erzeugt werden: {state.fehler}</div>)}
        <ZoomUmschalter zoom={zoom} setZoom={setZoom} />
        <div ref={box} className={'pdf-pages' + (zoom ? ' zoom' : '')} data-seiten={state.seiten ?? ''} />
      </div>
      <div className="ed-foot">
        <span className="muted foot-datei" style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {dateiName(k, projekt)}
          {state.seiten ? ` · ${state.seiten} ${state.seiten === 1 ? 'Seite' : 'Seiten'}` : ''}
        </span>
        {closed ? (
          <>
            <button className="btn btn-secondary" onClick={speichern} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
              <span className="nur-gross">PDF speichern</span>
              <span className="nur-handy">Speichern</span>
            </button>
            <button className="btn btn-primary" onClick={() => sendeProtokoll(k, projekt, settings, toast)} style={{ height: 56, minWidth: 240, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
              <span className="nur-gross">Per Mail an mich senden</span>
              <span className="nur-handy">Senden</span>
            </button>
          </>
        ) : (
          <button className="btn btn-secondary" onClick={() => goBack({ name: 'kontrolle', id: k.id })} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
            Zurück
          </button>
        )}
      </div>
    </div>
  );
}
