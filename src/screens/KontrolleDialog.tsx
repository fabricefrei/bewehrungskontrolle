import { useState } from 'react';
import { getSettings, kontrolleAnlegen, startWerte } from '../data/db';
import { polierOf } from '../data/editor';
import type { Projekt } from '../data/model';
import { navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { Dialog } from '../ui/Dialog';

// «Neue Kontrolle» (sofort starten) und «Kontrolle vorbereiten» (als Entwurf ablegen)

export function KontrolleDialog({ projekt, mode, onClose }: { projekt: Projekt; mode: 'start' | 'prep'; onClose: () => void }) {
  const toast = useToast();
  const [objekt, setObjekt] = useState('');
  const [bauteil, setBauteil] = useState('');
  const [plan, setPlan] = useState('');

  const objekte = projekt.objekte.filter((x) => x.name);
  const kacheln = objekte.length <= 6;
  const [busy, setBusy] = useState(false);
  const polier = polierOf({ objekt }, projekt);
  const untTxt = (projekt.unt ? 'Unternehmer ' + projekt.unt : 'Kein Unternehmer erfasst') + (polier ? ' · Polier ' + polier : '');

  const submit = async () => {
    if (projekt.objOn && !objekt) return toast('Objekt fehlt');
    if (!bauteil.trim()) return toast('Bauteil fehlt');
    // Ein zweiter Tipp legt keine zweite Kontrolle an
    if (busy) return;
    setBusy(true);
    const s = await getSettings();
    const k = await kontrolleAnlegen(projekt, {
      status: mode === 'start' ? 'entwurf' : 'vorbereitet',
      objekt: projekt.objOn ? objekt : undefined,
      polier: polier || undefined,
      bauteil: bauteil.trim(),
      plan: projekt.planOn ? plan.trim() : undefined,
      planIndex: projekt.planOn ? '0' : undefined,
      kontrolleur: [s.name, s.funktion].filter(Boolean).join(', '),
      ...(mode === 'start' ? await startWerte() : {}),
      punkte: {},
      bemerkungen: {},
      zeilen: [],
      pendenzen: [],
    });
    onClose();
    if (mode === 'start') navigate({ name: 'kontrolle', id: k.id });
    else toast('Als Entwurf abgelegt: ' + k.bk);
  };

  return (
    <Dialog titelId="nk-title" onClose={onClose} eingaben={!!(objekt || bauteil.trim() || plan.trim())}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="dialog-title" id="nk-title">
          {mode === 'start' ? 'Neue Kontrolle' : 'Kontrolle vorbereiten'}
        </div>
        <span className="muted small">{projekt.name + (mode === 'start' ? '' : ' · Datum und Zeit setzt die App beim Start')}</span>
      </div>
      {projekt.objOn && (
        <div className="field">
          {/* Wenige Objekte stehen als Knöpfe da (ein Tipp statt drei), viele in einer Auswahlliste */}
          {kacheln ? (
            <>
              <span className="field-label" id="nk-obj-label">
                Objekt
              </span>
              <div className="objekte" role="radiogroup" aria-labelledby="nk-obj-label">
                {objekte.map((x) => (
                  <button key={x.name} type="button" role="radio" aria-checked={objekt === x.name} className="objekt" onClick={() => setObjekt(x.name)}>
                    <span style={{ fontSize: 17, fontWeight: 500 }}>{x.name}</span>
                    <span className="muted" style={{ fontSize: 14 }}>
                      {x.polier || 'Polier offen'}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
          <>
          <label htmlFor="nk-obj">Objekt</label>
          <select id="nk-obj" className="input big" value={objekt} onChange={(e) => setObjekt(e.target.value)}>
            <option value="">Objekt wählen</option>
            {objekte.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} · Polier {x.polier || 'offen'}
              </option>
            ))}
          </select>
          </>
          )}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        <div className="field">
          <label htmlFor="nk-bt">Bauteil</label>
          <input id="nk-bt" className="input big" value={bauteil} placeholder="z.B. Decke 2.OG" onChange={(e) => setBauteil(e.target.value)} />
        </div>
        {projekt.planOn && (
          <div className="field">
            <label htmlFor="nk-plan">Plannummer</label>
            <input id="nk-plan" className="input big" value={plan} onChange={(e) => setPlan(e.target.value)} />
          </div>
        )}
      </div>
      {!projekt.objOn && <span className="muted small">{untTxt}</span>}
      <div className="dialog-knoepfe">
        <button className="btn btn-primary btn-big" style={{ minWidth: 240 }} disabled={busy} onClick={submit}>
          {mode === 'start' ? 'Kontrolle starten' : 'Als Entwurf ablegen'}
        </button>
        <button className="btn btn-secondary btn-big" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </Dialog>
  );
}
