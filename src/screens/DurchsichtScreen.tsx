import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { unterschrieben, visaAnzahl } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { clock, fmtTimestamp } from '../lib/format';
import { dateiName } from '../data/editor';
import { bkBasis, neueRevision, revOf } from '../data/db';
import { sendeProtokoll, type Auswahl } from '../lib/versand';
import { behaltenSetzen, fotoFrist, fotoStand, fotosVon, komprimieren, mailGrenze, mb } from '../lib/fotos';
import { protokollPdf } from '../pdf';
import { goBack, navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { ProtokollBlatt } from './kontrolle/ProtokollBlatt';
import { ZoomUmschalter } from '../ui/ZoomUmschalter';

// Durchsicht mit dem Polier und Unterschriften. Vorlage: Screen «signieren» im Prototyp.
// Abgeschlossen: Screen «Abschliessen und senden» (ohne Blatt, PDF über «PDF ansehen»).
// Ersetzt (unterschriebene Fassung vor einer Revision): Blatt schreibgeschützt.

export function DurchsichtScreen({ kontrolle: k, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [zoom, setZoom] = useState(false);
  const closed = k.status === 'abgeschlossen';
  const ersetzt = k.status === 'ersetzt';
  const [revFrage, setRevFrage] = useState(false);
  // Nach dem Unterschreiben bleibt die unterschriebene Fassung gespeichert; bearbeitet wird eine neue Revision
  const zurBearbeitung = async () => {
    if (!unterschrieben(k)) return goBack({ name: 'kontrolle', id: k.id });
    const rev = await neueRevision(k);
    setRevFrage(false);
    toast('Unterschriebene Version «' + k.bk + '» gespeichert');
    navigate({ name: 'kontrolle', id: rev.id }, true);
  };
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
        {ersetzt && (
          <div className="hint-bar">
            <i className="ph ph-lock-simple" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Unterschriebene Fassung vom {fmtTimestamp(k.closedAt)}. Weiterbearbeitet in einer neueren Revision.</span>
          </div>
        )}
        {!closed && !ersetzt && !settings.unterschrift && !k.ing && (
          <div className="hint-bar">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Tipp: Eigene Unterschrift einmal hinterlegen, dann genügt hier ein Tipp.</span>
            <button className="btn btn-ghost btn-48" onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
              Hinterlegen
            </button>
          </div>
        )}
        {!closed && <ZoomUmschalter zoom={zoom} setZoom={setZoom} />}
        {!closed && <ProtokollBlatt
          zoom={zoom}
          k={k}
          p={projekt}
          settings={k.abschluss ? { ...settings, ...k.abschluss } : settings}
          sign={
            ersetzt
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
        />}
      </div>

      <div className="ed-foot">
        {closed || ersetzt ? (
          <>
            <span className="muted nur-gross foot-datei" style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {dateiName(k, projekt)}
            </span>
            <button className="btn btn-primary" onClick={() => goBack({ name: 'projekt', id: k.projektId })} style={{ height: 56, padding: '0 20px', fontSize: 18 }}>
              Zum Projekt
            </button>
          </>
        ) : (
          <>
            <span className="muted nur-gross foot-datei" style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {dateiName(k, projekt)}
            </span>
            <button className="btn btn-secondary" onClick={() => (unterschrieben(k) ? setRevFrage(true) : zurBearbeitung())} style={{ height: 56, padding: '0 18px', gap: 8, fontSize: 17 }}>
              <i className="ph ph-pencil-simple" style={{ fontSize: 20 }} aria-hidden />
              <span className="nur-gross">Zurück zur Bearbeitung</span>
              <span className="nur-handy">Bearbeiten</span>
            </button>
            <span className="muted" style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
              Visa {visa}/2
            </span>
            <button className="btn btn-primary" disabled={visa < 2} onClick={() => setConfirm(true)} style={{ height: 56, minWidth: 200, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
              Abschliessen
            </button>
          </>
        )}
      </div>

      {revFrage && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setRevFrage(false)}>
          <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="rev-title" style={{ width: 'min(540px, 100%)', gap: 18 }}>
            <div className="dialog-title" id="rev-title">
              Zurück zur Bearbeitung?
            </div>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
              Die unterschriebene Version wird als «{k.bk}» gespeichert. Zur Bearbeitung öffnet sich eine neue Version ohne Unterschriften («{bkBasis(k.bk)} Rev. {revOf(k.bk) + 1}»).
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={zurBearbeitung} style={{ height: 56, justifyContent: 'flex-start', padding: '0 20px', fontSize: 17 }}>
                Speichern und bearbeiten
              </button>
              <button className="btn btn-secondary" onClick={() => setRevFrage(false)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      )}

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

/**
 * Abgeschlossen: senden (Teilen-Menü) oder später senden (in der App ablegen), ansehen, korrigieren. Vorlage: Screen «abschliessen» im Prototyp.
 * Mit Häkchen wählbar: Protokoll (PDF) und Fotos (ZIP). Im Normalfall geht nur das Protokoll.
 */
function Versand({ k, projekt, settings }: { k: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const fotos = useLiveQuery(() => fotosVon(k), [k.id, k.fotoGruppe]) ?? [];
  const [mitPdf, setMitPdf] = useState(true);
  const [mitFotos, setMitFotos] = useState(false);
  const [original, setOriginal] = useState(false);
  const [pdfGroesse, setPdfGroesse] = useState<number | null>(null);
  const [komprimiert, setKomprimiert] = useState<Record<string, number>>({});

  useEffect(() => {
    let weg = false;
    protokollPdf(k, projekt, settings)
      .then((f) => !weg && setPdfGroesse(f.size))
      .catch(() => {});
    return () => {
      weg = true;
    };
  }, [k, projekt, settings]);
  // Grösse der komprimierten Fotos erst ausrechnen, wenn sie gebraucht wird
  const fehlend = mitFotos && !original ? fotos.filter((f) => komprimiert[f.id] == null) : [];
  const fehlendKey = fehlend.map((f) => f.id).join();
  useEffect(() => {
    if (!fehlendKey) return;
    let weg = false;
    (async () => {
      for (const f of fotos) {
        if (weg || komprimiert[f.id] != null) continue;
        const g = await komprimieren(f.blob).then((b) => b.size, () => f.groesse);
        if (!weg) setKomprimiert((x) => ({ ...x, [f.id]: g }));
      }
    })();
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fehlendKey]);

  const fotoGroesse = fotos.reduce((n, f) => n + (original ? f.groesse : (komprimiert[f.id] ?? 0)), 0);
  const rechnet = (mitPdf && pdfGroesse == null) || fehlend.length > 0;
  const total = (mitPdf ? (pdfGroesse ?? 0) : 0) + (mitFotos ? fotoGroesse : 0);
  const grenze = mailGrenze(settings);
  const zuGross = total > grenze * 1_000_000;
  const auswahl: Auswahl = { pdf: mitPdf, fotos: mitFotos ? fotos : [], original };
  const leer = !mitPdf && !(mitFotos && fotos.length);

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
  const senden = run(() => sendeProtokoll(k, projekt, settings, toast, auswahl));
  const korrigieren = run(async () => {
    const rev = await neueRevision(k);
    toast('«' + rev.bk + '» angelegt. Das Original bleibt unverändert.');
    navigate({ name: 'kontrolle', id: rev.id });
  });
  // Auf der Baustelle ohne Zeit oder Netz: das Protokoll bleibt mit den Fotos in der App und wird später gesendet
  const spaeter = async () => {
    await db.kontrollen.update(k.id, { spaeter: true });
    toast('Abgelegt unter «Zu senden». Später senden, z.B. im Büro.');
    goBack({ name: 'projekt', id: k.projektId });
  };

  return (
    <section className="versand" aria-label="Abschluss und Versand">
      <div style={{ display: 'grid', gridTemplateColumns: '56px minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
        <span className="versand-ok">✓</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 22, fontWeight: 500 }}>
            {k.bk} · abgeschlossen {fmtTimestamp(k.closedAt)} · schreibgeschützt
          </span>
          <span className="muted" style={{ fontSize: 15, wordBreak: 'break-all' }}>
            {dateiName(k, projekt)}
          </span>
          {/* Nach dem Senden bleibt die Ansicht gleich (nochmals senden, Fotos separat, später senden); nur dieser Vermerk kommt dazu */}
          {k.sentAt && (
            <span className="versand-gesendet">
              <i className="ph ph-check-circle" aria-hidden /> Gesendet {fmtTimestamp(k.sentAt)}
              {k.spaeter ? ' · wieder unter «Zu senden»' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="auswahl" role="group" aria-label="Was mitgeht">
        <label className="auswahl-zeile">
          <input type="checkbox" checked={mitPdf} onChange={(e) => setMitPdf(e.target.checked)} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 18, fontWeight: 500 }}>Protokoll (PDF)</span>
          </span>
          <span className="muted">{pdfGroesse == null ? '…' : mb(pdfGroesse)}</span>
        </label>
        {fotos.length > 0 && (
          <>
            <label className="auswahl-zeile">
              <input type="checkbox" checked={mitFotos} onChange={(e) => setMitFotos(e.target.checked)} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 18, fontWeight: 500 }}>Fotos (ZIP)</span>
                <span className="muted" style={{ fontSize: 14 }}>
                  {fotoStand(fotos, fotoFrist(settings), !!k.fotosBehalten)}
                </span>
              </span>
              <span className="muted">{mitFotos && !original && fehlend.length ? '…' : mb(original || !mitFotos ? fotos.reduce((n, f) => n + f.groesse, 0) : fotoGroesse)}</span>
            </label>
            {mitFotos && (
              <div className="seg3 auswahl-qualitaet" role="group" aria-label="Grösse der Fotos">
                <button aria-pressed={!original} onClick={() => setOriginal(false)}>
                  Komprimiert (2000 px)
                </button>
                <button aria-pressed={original} onClick={() => setOriginal(true)}>
                  Originalgrösse
                </button>
              </div>
            )}
            <label className="auswahl-zeile auswahl-unter">
              <input type="checkbox" checked={!!k.fotosBehalten} onChange={(e) => behaltenSetzen(k, e.target.checked)} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Fotos nicht löschen</span>
                <span className="muted" style={{ fontSize: 14 }}>
                  {fotoFrist(settings) ? 'Sonst werden sie ' + fotoFrist(settings) + ' Tage nach dem Senden gelöscht (Einstellungen → Speicher).' : 'In den Einstellungen ist «nie löschen» gewählt.'}
                </span>
              </span>
            </label>
          </>
        )}
        <div className="auswahl-total">
          <span>Auswahl</span>
          <strong>{rechnet ? 'wird berechnet …' : mb(total)}</strong>
        </div>
        {zuGross && !rechnet && (
          <div className="auswahl-warnung" role="alert">
            <i className="ph ph-warning" style={{ fontSize: 20 }} aria-hidden />
            <span>
              Könnte für eine Mail zu gross sein (über {grenze} MB). {mitFotos && !original ? 'Weniger Fotos wählen oder über OneDrive teilen.' : mitFotos ? '«Komprimiert» wählen oder über OneDrive teilen.' : ''}
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="versand-grid">
          <button className="btn btn-primary versand-btn" disabled={busy || leer} onClick={senden}>
            <span className="versand-btn-title">
              <i className="ph ph-paper-plane-tilt" aria-hidden />
              Senden
            </span>
            <span style={{ fontSize: 15, fontWeight: 400 }}>Teilen-Menü: Outlook, OneDrive, Mail …</span>
          </button>
          <button className="btn btn-secondary versand-btn" disabled={busy} onClick={spaeter}>
            <span className="versand-btn-title">
              <i className="ph ph-clock" aria-hidden />
              Später senden
            </span>
            <span style={{ fontSize: 15, fontWeight: 400 }}>In der App ablegen, mit den Fotos</span>
          </button>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 15, maxWidth: '70ch' }}>
          «Senden» öffnet das Teilen-Menü des Geräts. Dort z.B. Outlook, OneDrive oder dich selbst als Direktziel wählen. «Später senden» behält das Protokoll in der App; es steht dann auf der
          Startseite unter «Zu senden».
        </p>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--color-divider)' }}>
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
