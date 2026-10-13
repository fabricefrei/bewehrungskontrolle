import { useRef, useState } from 'react';
import { db, updateSettings } from '../data/db';
import { poliereOf } from '../data/editor';
import type { Kontrolle, Projekt, Settings, Unterschrift } from '../data/model';
import { alsPng } from '../lib/signatur';
import { fmtDatum, todayIso } from '../lib/format';
import { SignaturPad, type SignaturPadApi } from '../ui/SignaturPad';
import { goBack } from '../ui/route';
import { useToast } from '../ui/Toast';

// Unterschreiben auf dem Tablet. Vorlage: Screen «unterschreiben» im Prototyp.
//  - wer 'ing': Kontrolle durch (Ingenieur), optional gleich als hinterlegte Unterschrift speichern
//  - wer 'unt': Polier bzw. Vertretung, alternativ «nicht anwesend» / «verweigert»
//  - wer 'hinterlegen': eigene Unterschrift für die Einstellungen

type Props = { wer: 'hinterlegen'; settings: Settings } | { wer: 'ing' | 'unt'; settings: Settings; kontrolle: Kontrolle; projekt?: Projekt };

export function UnterschriftScreen(props: Props) {
  const { wer, settings } = props;
  const k = 'kontrolle' in props ? props.kontrolle : undefined;
  const p = 'projekt' in props ? props.projekt : undefined;
  const toast = useToast();
  const pad = useRef<SignaturPadApi>(null);
  const [anzahl, setAnzahl] = useState(0);
  const [name, setName] = useState(k?.unt?.name ?? k?.polier ?? '');
  // «Vertreten durch» gibt es bei beiden Unterschriften (Designentscheid)
  const bisher = wer === 'ing' ? k?.ing : k?.unt;
  const [vertr, setVertr] = useState(!!bisher?.vertreter);
  const [vertrName, setVertrName] = useState(bisher?.vertreter ?? '');
  const [alsHinterlegt, setAlsHinterlegt] = useState(!settings.unterschrift);

  const zurueck = () => (k ? goBack({ name: 'kontrolle', id: k.id, view: 'durchsicht' }) : goBack({ name: 'einstellungen' }));
  const namen = poliereOf(p);
  if (name && !namen.includes(name)) namen.unshift(name);
  const vertreter = vertr && vertrName.trim() ? vertrName.trim() : undefined;
  const untName = name.trim() || undefined;

  const speichereUnt = (u: Unterschrift) => db.kontrollen.update(k!.id, { unt: u, ...(untName ? { polier: untName } : {}), updatedAt: Date.now() });

  const bestaetigen = async () => {
    const img = alsPng(pad.current?.striche() ?? []);
    if (!img) return toast('Bitte im Feld unterschreiben');
    if (wer === 'hinterlegen') {
      await updateSettings({ unterschrift: img });
      toast('Unterschrift hinterlegt');
    } else if (wer === 'ing') {
      await db.kontrollen.update(k!.id, { ing: { img, name: k!.kontrolleur, vertreter, at: Date.now(), status: 'signed' }, updatedAt: Date.now() });
      // Die Unterschrift einer Vertretung wird nicht als eigene hinterlegt
      if (alsHinterlegt && !vertreter) await updateSettings({ unterschrift: img });
    } else {
      if (!untName && !vertreter) return toast('Name des Poliers fehlt');
      await speichereUnt({ img, name: untName, vertreter, at: Date.now(), status: 'signed' });
    }
    zurueck();
  };

  const ohneUnterschrift = async (status: 'abwesend' | 'verweigert') => {
    await speichereUnt({ name: untName, vertreter, at: Date.now(), status });
    zurueck();
  };

  const iv = (name?: string) => (vertreter ? vertreter + (name ? ' i.V. von ' + name : '') : name);
  const unterzeichner = wer === 'unt' ? iv(untName) || 'Polier' : wer === 'ing' ? iv(k?.kontrolleur) : [settings.name, settings.funktion].filter(Boolean).join(', ');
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
        {wer !== 'hinterlegen' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px 20px', flexWrap: 'wrap' }}>
            {wer === 'unt' && (
              <>
                <input className="input ed-input" style={{ width: 320, maxWidth: '100%' }} aria-label="Name Polier" placeholder="Name Polier" list="sig-poliere" value={name} onChange={(e) => setName(e.target.value)} />
                <datalist id="sig-poliere">
                  {namen.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </>
            )}
            <button role="checkbox" aria-checked={vertr} className="checkbox" onClick={() => setVertr(!vertr)}>
              <span className="checkbox-box">{vertr && <i className="ph ph-check" aria-hidden />}</span>
              Vertreten durch
            </button>
            {vertr && <input className="input ed-input" style={{ width: 300, maxWidth: '100%' }} aria-label="Name der Vertretung" placeholder="Name der Vertretung" autoFocus value={vertrName} onChange={(e) => setVertrName(e.target.value)} />}
          </div>
        )}
        {wer === 'ing' && !settings.unterschrift && !vertr && (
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
