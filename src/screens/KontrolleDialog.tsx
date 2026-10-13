import { useState } from 'react';
import { db, getSettings, nextBk, uid } from '../data/db';
import type { Kontrolle, Projekt } from '../data/model';
import { clock, todayIso } from '../lib/format';
import { navigate } from '../ui/route';
import { useToast } from '../ui/Toast';

// «Neue Kontrolle» (sofort starten) und «Kontrolle vorbereiten» (als Entwurf ablegen)

export function KontrolleDialog({ projekt, mode, onClose }: { projekt: Projekt; mode: 'start' | 'prep'; onClose: () => void }) {
  const toast = useToast();
  const [objekt, setObjekt] = useState('');
  const [bauteil, setBauteil] = useState('');
  const [plan, setPlan] = useState('');

  const o = projekt.objOn ? projekt.objekte.find((x) => x.name === objekt) : null;
  const polier = o ? o.polier : projekt.objekte.find((x) => x.polier)?.polier;
  const untTxt = (projekt.unt ? 'Unternehmer ' + projekt.unt : 'Kein Unternehmer erfasst') + (polier ? ' · Polier ' + polier : '');

  const submit = async () => {
    if (projekt.objOn && !objekt) return toast('Objekt fehlt');
    if (!bauteil.trim()) return toast('Bauteil fehlt');
    const s = await getSettings();
    const now = Date.now();
    const k: Kontrolle = {
      id: uid(),
      projektId: projekt.id,
      bk: await nextBk(projekt.nr),
      status: mode === 'start' ? 'entwurf' : 'vorbereitet',
      objekt: projekt.objOn ? objekt : undefined,
      polier,
      bauteil: bauteil.trim(),
      plan: projekt.planOn ? plan.trim() : undefined,
      planIndex: projekt.planOn ? '0' : undefined,
      kontrolleur: [s.name, s.funktion].filter(Boolean).join(', '),
      datum: mode === 'start' ? todayIso() : undefined,
      von: mode === 'start' ? clock() : undefined,
      punkte: {},
      bemerkungen: {},
      zeilen: [],
      pendenzen: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.kontrollen.add(k);
    onClose();
    if (mode === 'start') navigate({ name: 'kontrolle', id: k.id });
    else toast('Als Entwurf abgelegt: ' + k.bk);
  };

  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="nk-title">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div className="dialog-title" id="nk-title">
            {mode === 'start' ? 'Neue Kontrolle' : 'Kontrolle vorbereiten'}
          </div>
          <span className="muted small">{mode === 'start' ? projekt.name : projekt.name + ' · wird als Entwurf abgelegt. Datum und Zeit setzt die App beim Start.'}</span>
        </div>
        {projekt.objOn && (
          <div className="field">
            <label htmlFor="nk-obj">Objekt</label>
            <select id="nk-obj" className="input big" value={objekt} onChange={(e) => setObjekt(e.target.value)}>
              <option value="">Objekt wählen</option>
              {projekt.objekte.map((x) => (
                <option key={x.name} value={x.name}>
                  {x.name} · Polier {x.polier || 'offen'}
                </option>
              ))}
            </select>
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
        <span className="muted small">{untTxt}</span>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-big" style={{ minWidth: 240 }} onClick={submit}>
            {mode === 'start' ? 'Kontrolle starten' : 'Als Entwurf ablegen'}
          </button>
          <button className="btn btn-secondary btn-big" onClick={onClose}>
            Abbrechen
          </button>
        </div>
        {mode === 'start' && <div className="muted" style={{ fontSize: 14 }}>Datum und Startzeit werden beim Start gesetzt.</div>}
      </div>
    </div>
  );
}
