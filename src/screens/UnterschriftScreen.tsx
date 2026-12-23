import { useRef, useState } from 'react';
import { db, updateSettings } from '../data/db';
import { eigeneKontrolle, polierOf, projektStand } from '../data/editor';
import type { Kontrolle, Projekt, Settings, Unterschrift } from '../data/model';
import { alsPng } from '../lib/signatur';
import { fmtDatum, todayIso } from '../lib/format';
import { SignaturPad, type SignaturPadApi } from '../ui/SignaturPad';
import { goBack, zurueck as schrittZurueck } from '../ui/route';
import { useToast } from '../ui/Toast';
import { LANGSAM, langsamMelden } from '../ui/status';
import { firmaAktuell } from '../pdf';

// Unterschreiben auf dem Tablet. Vorlage: Screen «unterschreiben» im Prototyp.
//  - wer 'ing': Kontrolle durch (Ingenieur, ohne Vertretung: der Name steht schon in «Kontrolliert durch»),
//    optional gleich als hinterlegte Unterschrift speichern
//  - wer 'unt': Polier aus Projekt/Objekt (keine Auswahl) oder «Vertreten durch», alternativ «nicht anwesend» / «verweigert»
//  - wer 'hinterlegen': eigene Unterschrift für die Einstellungen

type Props = { wer: 'hinterlegen'; settings: Settings } | { wer: 'ing' | 'unt'; settings: Settings; kontrolle: Kontrolle; projekt?: Projekt };

export function UnterschriftScreen(props: Props) {
  const { wer, settings } = props;
  const k = 'kontrolle' in props ? props.kontrolle : undefined;
  const p = 'projekt' in props ? props.projekt : undefined;
  const toast = useToast();
  const pad = useRef<SignaturPadApi>(null);
  const [anzahl, setAnzahl] = useState(0);
  // Polier aus dem Projekt bzw. dem Objekt der Kontrolle (auch nach einem Objektwechsel oder einer Änderung im Projekt)
  const polier = k ? polierOf(k, p) : '';
  // «Vertreten durch» nur beim Polier; ohne erfassten Polier ist es nötig
  const [vertr, setVertr] = useState(wer === 'unt' && (!!k?.unt?.vertreter || !polier));
  const [vertrName, setVertrName] = useState(k?.unt?.vertreter ?? '');
  // Als eigene Unterschrift speichern nur, wenn unter «Kontrolliert durch» der eigene Name steht
  const eigene = !!k && eigeneKontrolle(k, settings);
  const [alsHinterlegt, setAlsHinterlegt] = useState(!settings.unterschrift && eigene);

  // Hinterlegen ist aus den Einstellungen und aus der Durchsicht erreichbar: zurück dorthin, woher man kam
  const zurueck = () => (k ? goBack({ name: 'kontrolle', id: k.id, view: 'durchsicht' }) : schrittZurueck({ name: 'einstellungen' }));
  const vertreter = wer === 'unt' && vertr && vertrName.trim() ? vertrName.trim() : undefined;
  const untName = polier || undefined;

  const speichere = (patch: Partial<Kontrolle>) => langsamMelden(db.kontrollen.update(k!.id, { ...patch, updatedAt: Date.now() }), () => toast(LANGSAM));
  // Was der Polier unterschreibt, bleibt so: Projekt- und Firmenangaben werden mit der Unterschrift festgehalten
  const speichereUnt = (u: Unterschrift) =>
    speichere({ unt: u, abschluss: u.status === 'signed' ? { ...firmaAktuell(p, settings), ...(p ? { projekt: projektStand(p) } : {}) } : undefined });

  const bestaetigen = async () => {
    const img = alsPng(pad.current?.striche() ?? []);
    if (!img) return toast('Bitte im Feld unterschreiben');
    if (wer === 'hinterlegen') {
      await updateSettings({ unterschrift: img });
      toast('Unterschrift hinterlegt');
    } else if (wer === 'ing') {
      await speichere({ ing: { img, name: k!.kontrolleur, at: Date.now(), status: 'signed' } });
      if (alsHinterlegt) await updateSettings({ unterschrift: img });
    } else {
      if (vertr && !vertreter) return toast('Name der Vertretung fehlt');
      await speichereUnt({ img, name: untName, vertreter, at: Date.now(), status: 'signed' });
    }
    zurueck();
  };

  const ohneUnterschrift = async (status: 'abwesend' | 'verweigert') => {
    await speichereUnt({ name: untName, vertreter, at: Date.now(), status });
    zurueck();
  };

  const iv = (name?: string) => (vertreter ? vertreter + (name ? ' i.V. von ' + name : '') : name);
  const unterzeichner = wer === 'unt' ? iv(untName) || 'Polier' : wer === 'ing' ? k?.kontrolleur : [settings.name, settings.funktion].filter(Boolean).join(', ');
  const caption = [unterzeichner, wer === 'unt' ? p?.unt : ''].filter(Boolean).join(', ') + ' · ' + fmtDatum(k?.datum ?? todayIso());

  return (
    <div className="sign-screen">
      <div className="hint-bar only-portrait">
        <i className="ph ph-device-rotate" style={{ fontSize: 22 }} aria-hidden />
        <span style={{ flex: 1 }}>Querformat empfohlen: Gerät drehen für mehr Platz zum Unterschreiben.</span>
      </div>
      <div className="sign-kopf">
        <h2 className="sign-title">
          {wer === 'unt' ? 'Unterschrift Polier' : wer === 'ing' ? 'Unterschrift Kontrolle durch' : 'Eigene Unterschrift hinterlegen'}
          {unterzeichner && wer !== 'unt' ? ' – ' + unterzeichner : ''}
        </h2>
        {wer === 'unt' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px 20px', flexWrap: 'wrap' }}>
            <span className="sign-polier" aria-label="Polier">
              {polier ? (
                <>
                  <span className="muted">Polier:</span> <strong>{polier}</strong>
                </>
              ) : (
                <span className="muted">{p?.objOn && k?.objekt ? `Für ${k.objekt} ist kein Polier erfasst` : 'Kein Polier im Projekt erfasst'}</span>
              )}
            </span>
            <button role="checkbox" aria-checked={vertr} className="checkbox" disabled={!polier} onClick={() => setVertr(!vertr)}>
              <span className="checkbox-box">{vertr && <i className="ph ph-check" aria-hidden />}</span>
              Vertreten durch
            </button>
            {vertr && <input className="input ed-input" style={{ width: 300, maxWidth: '100%' }} aria-label="Name der Vertretung" placeholder="Name der Vertretung" autoFocus value={vertrName} onChange={(e) => setVertrName(e.target.value)} />}
          </div>
        )}
        {wer === 'ing' && !settings.unterschrift && eigene && (
          <button role="checkbox" aria-checked={alsHinterlegt} className="checkbox" onClick={() => setAlsHinterlegt(!alsHinterlegt)}>
            <span className="checkbox-box">{alsHinterlegt && <i className="ph ph-check" aria-hidden />}</span>
            Auch als hinterlegte Unterschrift speichern
          </button>
        )}
      </div>

      <div className="sig-area">
        <SignaturPad ref={pad} onChange={setAnzahl} />
        <div className="sig-line" />
        <span className="sig-x">×</span>
        <span className="sig-caption">{caption}</span>
      </div>

      <div className="sign-knoepfe">
        {wer === 'unt' && (
          <>
            <button className="btn btn-secondary" onClick={() => ohneUnterschrift('abwesend')} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
              Nicht anwesend
            </button>
            <button className="btn btn-secondary" onClick={() => ohneUnterschrift('verweigert')} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
              Verweigert
            </button>
          </>
        )}
        <button className="btn btn-secondary nur-kompakt" onClick={zurueck} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
          Abbrechen
        </button>
        <div style={{ flex: 1 }} />
        <button className="btn btn-secondary" disabled={!anzahl} onClick={() => pad.current?.rueckgaengig()} style={{ height: 56, padding: '0 18px', fontSize: 17, gap: 8 }}>
          <i className="ph ph-arrow-counter-clockwise" style={{ fontSize: 20 }} aria-hidden />
          Rückgängig
        </button>
        <button className="btn btn-secondary" disabled={!anzahl} onClick={() => pad.current?.loeschen()} style={{ height: 56, minWidth: 120, padding: '0 18px', fontSize: 17 }}>
          Löschen
        </button>
        <button className="btn btn-primary" disabled={!anzahl} onClick={bestaetigen} style={{ height: 56, minWidth: 200, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
          Bestätigen
        </button>
      </div>
    </div>
  );
}
