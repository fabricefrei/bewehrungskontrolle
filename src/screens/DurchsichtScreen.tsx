import { useState } from 'react';
import { db } from '../data/db';
import { visaAnzahl } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { clock, fmtTimestamp } from '../lib/format';
import { goBack, navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { ProtokollBlatt } from './kontrolle/ProtokollBlatt';

// Durchsicht mit dem Polier und Unterschriften. Vorlage: Screen «signieren» im Prototyp.
// Abgeschlossene Protokolle werden hier schreibgeschützt angezeigt.

export function DurchsichtScreen({ kontrolle: k, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const closed = k.status === 'abgeschlossen';
  const visa = visaAnzahl(k);
  const upd = (patch: Partial<Kontrolle>) => db.kontrollen.update(k.id, { ...patch, updatedAt: Date.now() });

  const finalize = async () => {
    const now = Date.now();
    await db.kontrollen.update(k.id, { status: 'abgeschlossen', closedAt: now, bis: k.bis ?? clock(new Date(now)), updatedAt: now });
    setConfirm(false);
    toast('Protokoll abgeschlossen');
  };

  return (
    <div className="ed">
      <div className="ed-scroll" style={{ background: 'var(--color-bg)' }}>
        {!closed && !settings.unterschrift && !k.ing && (
          <div className="hint-bar">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Tipp: Eigene Unterschrift einmal hinterlegen, dann genügt hier ein Tipp.</span>
            <button className="btn btn-ghost btn-48" onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
              Hinterlegen
            </button>
          </div>
        )}
        <ProtokollBlatt
          k={k}
          p={projekt}
          settings={settings}
          sign={
            closed
              ? undefined
              : {
                  ingHinterlegt: settings.unterschrift ? () => upd({ ing: { img: settings.unterschrift, name: k.kontrolleur, at: Date.now(), status: 'signed' } }) : undefined,
                  ingUnterschreiben: () => navigate({ name: 'kontrolle', id: k.id, view: 'sign-ing' }),
                  untUnterschreiben: () => navigate({ name: 'kontrolle', id: k.id, view: 'sign-unt' }),
                  ingEntfernen: () => {
                    const old = k.ing;
                    upd({ ing: undefined });
                    toast('Unterschrift entfernt', () => upd({ ing: old }));
                  },
                  untEntfernen: () => {
                    const old = k.unt;
                    upd({ unt: undefined });
                    toast('Visum Unternehmer entfernt', () => upd({ unt: old }));
                  },
                }
          }
        />
      </div>

      <div className="ed-foot">
        {closed ? (
          <>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>
              <i className="ph ph-lock-simple" style={{ fontSize: 22 }} aria-hidden />
              Abgeschlossen {fmtTimestamp(k.closedAt)} · schreibgeschützt
            </span>
            <button className="btn btn-primary" onClick={() => navigate({ name: 'projekt', id: k.projektId })} style={{ height: 56, padding: '0 20px', fontSize: 18 }}>
              Zum Projekt
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-secondary" onClick={() => goBack({ name: 'kontrolle', id: k.id })} style={{ height: 56, padding: '0 18px', gap: 8, fontSize: 17 }}>
              <i className="ph ph-pencil-simple" style={{ fontSize: 20 }} aria-hidden />
              Zurück zur Bearbeitung
            </button>
            <div style={{ flex: 1 }} />
            <span className="muted" style={{ fontSize: 15 }}>
              Visa {visa}/2
            </span>
            <button className="btn btn-primary" disabled={visa < 2} onClick={() => setConfirm(true)} style={{ height: 56, minWidth: 200, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
              Abschliessen
            </button>
          </>
        )}
      </div>

      {confirm && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setConfirm(false)}>
          <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="fin-title" style={{ width: 'min(540px, 100%)', gap: 18 }}>
            <div className="dialog-title" id="fin-title">
              Protokoll abschliessen?
            </div>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>Das Protokoll wird schreibgeschützt. Die Endzeit wird auf {k.bis ?? clock()} gesetzt.</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={finalize} style={{ height: 56, minWidth: 220, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
                Abschliessen
              </button>
              <button className="btn btn-secondary" onClick={() => setConfirm(false)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
