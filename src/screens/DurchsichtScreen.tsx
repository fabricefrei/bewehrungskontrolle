import { useState } from 'react';
import { db } from '../data/db';
import { visaAnzahl } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { clock, fmtTimestamp } from '../lib/format';
import { dateiName } from '../data/editor';
import { neueRevision, revOf } from '../data/db';
import { mailBetreff, mailText, sendeProtokoll } from '../lib/versand';
import { shareOrDownload } from '../lib/share';
import { protokollPdf } from '../pdf';
import { goBack, navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { ProtokollBlatt } from './kontrolle/ProtokollBlatt';
import { ZoomUmschalter } from '../ui/ZoomUmschalter';

// Durchsicht mit dem Polier und Unterschriften. Vorlage: Screen «signieren» im Prototyp.
// Abgeschlossene Protokolle werden hier schreibgeschützt angezeigt.

export function DurchsichtScreen({ kontrolle: k, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [zoom, setZoom] = useState(false);
  const closed = k.status === 'abgeschlossen';
  const visa = visaAnzahl(k);
  const upd = (patch: Partial<Kontrolle>) => db.kontrollen.update(k.id, { ...patch, updatedAt: Date.now() });

  const finalize = async () => {
    const now = Date.now();
    await db.kontrollen.update(k.id, {
      status: 'abgeschlossen',
      closedAt: now,
      bis: k.bis ?? clock(new Date(now)),
      abschluss: { firma: settings.firma, adresse: settings.adresse, hinweis: settings.hinweis, logo: settings.logo },
      updatedAt: now,
    });
    setConfirm(false);
    toast('Protokoll abgeschlossen');
  };

  return (
    <div className="ed">
      <div className="ed-scroll" style={{ background: 'var(--color-bg)' }}>
        {closed && <Versand k={k} projekt={projekt} settings={settings} />}
        {!closed && !settings.unterschrift && !k.ing && (
          <div className="hint-bar">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Tipp: Eigene Unterschrift einmal hinterlegen, dann genügt hier ein Tipp.</span>
            <button className="btn btn-ghost btn-48" onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
              Hinterlegen
            </button>
          </div>
        )}
        <ZoomUmschalter zoom={zoom} setZoom={setZoom} />
        <ProtokollBlatt
          zoom={zoom}
          k={k}
          p={projekt}
          settings={closed && k.abschluss ? { ...settings, ...k.abschluss } : settings}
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
            <span className="nur-gross" style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>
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
              <span className="nur-gross">Zurück zur Bearbeitung</span>
              <span className="nur-handy">Bearbeiten</span>
            </button>
            <div className="foot-spacer" style={{ flex: 1 }} />
            <span className="muted" style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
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

/** Abgeschlossen: senden, speichern, ansehen, korrigieren. Vorlage: Screen «abschliessen» im Prototyp. */
function Versand({ k, projekt, settings }: { k: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<unknown>) => async () => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast('Fehler: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const senden = run(() => sendeProtokoll(k, projekt, settings, toast));
  const speichern = run(async () => {
    if ((await shareOrDownload(await protokollPdf(k, projekt, settings), dateiName(k, projekt), { nurDownload: true })) === 'downloaded') toast('PDF gespeichert');
  });
  const korrigieren = run(async () => {
    const rev = await neueRevision(k);
    toast('«' + rev.bk + '» angelegt. Das Original bleibt unverändert.');
    navigate({ name: 'kontrolle', id: rev.id });
  });

  return (
    <section className="versand" aria-label="Abschluss und Versand">
      <div style={{ display: 'grid', gridTemplateColumns: '56px minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
        <span className="versand-ok">✓</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 22, fontWeight: 500 }}>Abgeschlossen {fmtTimestamp(k.closedAt)}</span>
          <span className="muted" style={{ fontSize: 15, wordBreak: 'break-all' }}>{dateiName(k, projekt)}</span>
        </div>
      </div>
      {k.sentAt ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sent-bar">
            <i className="ph ph-check-circle" style={{ fontSize: 26 }} aria-hidden />
            Gesendet {fmtTimestamp(k.sentAt)}
            {settings.email ? ' an ' + settings.email : ''}
          </div>
          <div className="mail-preview">
            <span className="muted">Betreff</span>
            <span style={{ fontWeight: 500 }}>{mailBetreff(k, projekt)}</span>
            <span className="muted">Text</span>
            <span style={{ whiteSpace: 'pre-line' }}>{mailText(k, projekt)}</span>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="versand-grid">
            <button className="btn btn-primary versand-btn" disabled={busy} onClick={senden}>
              <span className="versand-btn-title">
                <i className="ph ph-paper-plane-tilt" aria-hidden />
                Per Mail an mich senden
              </span>
              <span style={{ fontSize: 15, fontWeight: 400 }}>{settings.email ? 'an ' + settings.email : 'Teilen-Menü öffnen'}</span>
            </button>
            <button className="btn btn-secondary versand-btn" disabled={busy} onClick={speichern}>
              <span className="versand-btn-title">
                <i className="ph ph-download-simple" aria-hidden />
                PDF speichern
              </span>
              <span style={{ fontSize: 15, fontWeight: 400 }}>In «Downloads» bzw. «Eigene Dateien»</span>
            </button>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 15, maxWidth: '70ch' }}>
            Öffnet das Teilen-Menü von Android. Dort dich selbst als Direktziel oder die Mail-App wählen. Ohne Netz bleibt die Mail im Postausgang und wird später gesendet.
            {!settings.email && ' Tipp: Eigene Adresse unter Einstellungen → «Mail an mich einrichten» eintragen.'}
          </p>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--color-divider)' }}>
        {k.sentAt && (
          <button className="btn btn-secondary btn-48" disabled={busy} onClick={senden}>
            Erneut senden
          </button>
        )}
        <button className="btn btn-ghost btn-48" onClick={() => navigate({ name: 'kontrolle', id: k.id, view: 'pdf' })}>
          PDF ansehen
        </button>
        <button className="btn btn-ghost btn-48" disabled={busy} onClick={korrigieren}>
          Korrigieren (Rev. {revOf(k.bk) + 1})
        </button>
      </div>
    </section>
  );
}
