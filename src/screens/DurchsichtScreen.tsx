import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { bkBasis, dateiName, eigeneKontrolle, endeVorBeginn, polierUnterschrieben, projektStand, revOf, visaAnzahl } from '../data/editor';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { clock, fmtDatum, fmtTimestamp, todayIso } from '../lib/format';
import { neueRevision } from '../data/db';
import { MAX_DATEIEN, fotosEinzeln, nichtGesendet, sendeTeil, sendungVorbereiten, teileFuer, type Auswahl, type FotoForm, type Sendung } from '../lib/versand';
import { behaltenSetzen, fotoFrist, fotoStand, fotosVon, komprimieren, mailGrenze, mb } from '../lib/fotos';
import { firmaAktuell, firmaFuer, protokollPdf } from '../pdf';
import { goBack, navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { Dialog } from '../ui/Dialog';
import { NeuLaden } from '../ui/Fehler';
import { LANGSAM, istLadefehler, langsamMelden } from '../ui/status';
import { ProtokollBlatt } from './kontrolle/ProtokollBlatt';

// Durchsicht mit dem Polier und Unterschriften. Vorlage: Screen «signieren» im Prototyp.
// Der nächste Schritt steht immer unten rechts: eigene Unterschrift → Polier → Abschliessen.
// Abgeschlossen: Screen «Protokoll senden» (ohne Blatt, PDF über «PDF ansehen»).
// Ersetzt (unterschriebene Fassung vor einer Revision): Blatt schreibgeschützt.

export function DurchsichtScreen({ kontrolle: k, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  // Abschliessen-Dialog: null = zu, sonst die vorgeschlagene Endzeit (änderbar)
  const [bis, setBis] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const closed = k.status === 'abgeschlossen';
  const ersetzt = k.status === 'ersetzt';
  const [revFrage, setRevFrage] = useState(false);
  const heute = k.datum === todayIso();
  // Hat der Polier unterschrieben, bleibt die unterschriebene Fassung gespeichert; bearbeitet wird eine neue Revision.
  // Sonst geht es direkt zurück: die eigene Unterschrift fällt weg, sobald im Editor etwas geändert wird.
  const zurBearbeitung = async () => {
    if (!polierUnterschrieben(k)) return goBack({ name: 'kontrolle', id: k.id });
    if (busy) return;
    setBusy(true);
    const rev = await neueRevision(k);
    setRevFrage(false);
    toast('Unterschriebene Version «' + k.bk + '» gespeichert');
    navigate({ name: 'kontrolle', id: rev.id }, true);
  };
  const visa = visaAnzahl(k);
  const upd = (patch: Partial<Kontrolle>) => langsamMelden(db.kontrollen.update(k.id, { ...patch, updatedAt: Date.now() }), () => toast(LANGSAM));
  // Die gespeicherte Unterschrift gehört zum eigenen Namen: kontrolliert jemand anderes, wird von Hand unterschrieben
  const eigene = eigeneKontrolle(k, settings);
  const ingHinterlegt = settings.unterschrift && eigene ? () => upd({ ing: { img: settings.unterschrift, name: k.kontrolleur, at: Date.now(), status: 'signed' } }) : undefined;
  const ingUnterschreiben = () => navigate({ name: 'kontrolle', id: k.id, view: 'sign-ing' });
  const untUnterschreiben = () => navigate({ name: 'kontrolle', id: k.id, view: 'sign-unt' });

  const finalize = async () => {
    if (busy) return;
    setBusy(true);
    const now = Date.now();
    try {
      await upd({
        status: 'abgeschlossen',
        closedAt: now,
        bis: bis || undefined,
        // Hat der Polier unterschrieben, stehen die Angaben seit der Unterschrift fest
        abschluss: k.abschluss ?? { ...firmaAktuell(projekt, settings), ...(projekt ? { projekt: projektStand(projekt) } : {}) },
      });
      setBis(null);
      toast('Protokoll abgeschlossen');
    } catch {
      toast('Abschliessen fehlgeschlagen. Bitte nochmals versuchen.');
    } finally {
      setBusy(false);
    }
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
        {!closed && !ersetzt && !!settings.unterschrift && !eigene && !k.ing && (
          <div className="hint-bar">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Kontrolliert durch {k.kontrolleur}: bitte von Hand unterschreiben. Die gespeicherte Unterschrift gehört zu {settings.name || 'einem anderen Namen'}.</span>
          </div>
        )}
        {!closed && !ersetzt && !settings.unterschrift && eigene && !k.ing && (
          <div className="hint-bar">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span style={{ flex: 1 }}>Tipp: Eigene Unterschrift einmal hinterlegen, dann genügt hier ein Tipp.</span>
            <button className="btn btn-ghost btn-48" onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
              Hinterlegen
            </button>
          </div>
        )}
        {!closed && (
          <ProtokollBlatt
            k={k}
            p={projekt}
            settings={{ ...settings, ...firmaFuer(k, projekt, settings) }}
            sign={
              ersetzt
                ? undefined
                : {
                    ingHinterlegt,
                    ingUnterschreiben,
                    untUnterschreiben,
                    ingEntfernen: () => {
                      const old = k.ing;
                      upd({ ing: undefined });
                      toast('Unterschrift entfernt', () => upd({ ing: old }));
                    },
                    untEntfernen: () => {
                      const { unt, abschluss } = k;
                      upd({ unt: undefined, abschluss: undefined });
                      toast('Visum Unternehmer entfernt', () => upd({ unt, abschluss }));
                    },
                  }
            }
          />
        )}
      </div>

      <div className="ed-foot">
        {closed || ersetzt ? (
          <>
            <span className="muted nur-gross foot-datei" style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {dateiName(k, projekt)}
            </span>
            {/* Zweitrangig: die Hauptaktion auf diesem Screen ist «Senden» */}
            <button className="btn btn-secondary" onClick={() => goBack({ name: 'projekt', id: k.projektId })} style={{ height: 56, padding: '0 20px', fontSize: 18 }}>
              Zum Projekt
            </button>
          </>
        ) : (
          <>
            <button
              className="btn btn-secondary foot-icon"
              aria-label="Zurück zur Bearbeitung"
              onClick={() => (polierUnterschrieben(k) ? setRevFrage(true) : zurBearbeitung())}
              style={{ height: 56, padding: '0 18px', gap: 8, fontSize: 17 }}
            >
              <i className="ph ph-pencil-simple" style={{ fontSize: 20 }} aria-hidden />
              <span className="nur-gross">Bearbeiten</span>
            </button>
            <span className="muted nur-gross foot-datei" style={{ flex: 1, minWidth: 0, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {dateiName(k, projekt)}
            </span>
            <span className="muted" role="status" aria-label={`Unterschriften ${visa} von 2`} style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
              <span className="nur-gross">Unterschriften {visa} von 2</span>
              <span className="nur-handy">{visa}/2</span>
            </span>
            {/* Der nächste Schritt als Hauptknopf; im Blatt bleiben die Knöpfe für die Wahl zwischen hinterlegt und von Hand */}
            {!k.ing ? (
              <button className="btn btn-primary" onClick={ingHinterlegt ?? ingUnterschreiben} style={{ height: 56, minWidth: 200, padding: '0 20px', fontSize: 18 }}>
                {ingHinterlegt ? 'Meine Unterschrift einsetzen' : 'Ich unterschreibe'}
              </button>
            ) : !k.unt?.status ? (
              <button className="btn btn-primary" onClick={untUnterschreiben} style={{ height: 56, minWidth: 200, padding: '0 20px', fontSize: 18 }}>
                Polier unterschreibt
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => setBis(k.bis ?? (heute ? clock() : ''))} style={{ height: 56, minWidth: 200, padding: '0 20px', fontSize: 18 }}>
                Abschliessen
              </button>
            )}
          </>
        )}
      </div>

      {revFrage && (
        <Dialog titelId="rev-title" onClose={() => setRevFrage(false)} style={{ width: 'min(540px, 100%)', gap: 18 }}>
          <div className="dialog-title" id="rev-title">
            Zurück zur Bearbeitung?
          </div>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
            Der Polier hat unterschrieben. Die unterschriebene Version wird als «{k.bk}» gespeichert. Zur Bearbeitung öffnet sich eine neue Version ohne Unterschriften («{bkBasis(k.bk)} Rev.{' '}
            {revOf(k.bk) + 1}»).
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" disabled={busy} onClick={zurBearbeitung} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
              Speichern und bearbeiten
            </button>
            <button className="btn btn-secondary" onClick={() => setRevFrage(false)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
              Abbrechen
            </button>
          </div>
        </Dialog>
      )}

      {bis != null && (
        <Dialog titelId="fin-title" onClose={() => setBis(null)} style={{ width: 'min(540px, 100%)', gap: 18 }}>
          <div className="dialog-title" id="fin-title">
            Protokoll abschliessen?
          </div>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>Danach lässt sich das Protokoll nicht mehr ändern, nur noch korrigieren (neue Fassung).</p>
          <div className="field">
            <label htmlFor="fin-bis">Ende der Kontrolle</label>
            <input id="fin-bis" type="time" className="input big" style={{ maxWidth: 220 }} value={bis} onChange={(e) => setBis(e.target.value)} />
            <span className="muted" style={{ fontSize: 14 }}>
              {heute ? 'Vorschlag: jetzt. Bei Bedarf anpassen.' : `Die Kontrolle war am ${fmtDatum(k.datum)}. Endzeit bei Bedarf eintragen; leer erscheint nur die Startzeit.`}
            </span>
            {endeVorBeginn(k.von, bis) && (
              <span role="alert" style={{ fontSize: 15, color: 'var(--warn-ink)' }}>
                Das Ende liegt vor dem Beginn ({k.von} Uhr). Stimmt das, z.B. bei einer Kontrolle über Mitternacht?
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" disabled={busy} onClick={finalize} style={{ height: 56, minWidth: 220, padding: '0 20px', fontSize: 18 }}>
              {endeVorBeginn(k.von, bis) ? 'Trotzdem abschliessen' : 'Abschliessen'}
            </button>
            <button className="btn btn-secondary" onClick={() => setBis(null)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
              Abbrechen
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const FORM_TEXT: Record<FotoForm, string> = {
  pdf: 'Alle Fotos zusammen, verkleinert für die Mail. Sehr viele verteilt die App auf mehrere Mails.',
  einzeln: 'Jedes Foto als eigenes Bild, verkleinert für die Mail.',
  original: 'Jedes Foto als eigenes Bild, unverändert aus der Kamera. Für eine Mail schnell zu gross.',
};

/**
 * Abgeschlossen: senden (Teilen-Menü) oder später senden (in der App ablegen), ansehen, korrigieren. Vorlage: Screen «abschliessen» im Prototyp.
 * Im Normalfall geht nur das Protokoll; Fotos mit einem Häkchen dazu, zusammen als ein PDF. Einzeln oder als Originale: unter «Foto-Optionen».
 * Die Dateien werden aufbereitet, bevor getippt wird: der Browser erlaubt das Teilen nur kurz nach dem Tipp.
 * Mehr als 10 Dateien oder 50 MB teilt Chrome (Android und PC; Safari auf iOS hat die Grenze nicht) nicht in einem Vorgang: dann in mehreren Teilen.
 */
function Versand({ k, projekt, settings }: { k: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const fotos = useLiveQuery(() => fotosVon(k), [k.id, k.fotoGruppe]);
  const [mitPdf, setMitPdf] = useState(true);
  const [mitFotos, setMitFotos] = useState(false);
  const [form, setForm] = useState<FotoForm>('pdf');
  const original = form === 'original';
  const [optionen, setOptionen] = useState(false);
  const [pdf, setPdf] = useState<File | null>(null);
  const [komprimiert, setKomprimiert] = useState<Record<string, Blob>>({});
  const [sendung, setSendung] = useState<Sendung | null>(null);
  const [teil, setTeil] = useState(0);
  const [fehler, setFehler] = useState<unknown>(null);

  // Das PDF hängt nur vom Inhalt ab, nicht vom Vermerk «gesendet»: sonst würde es nach jedem Teil neu erzeugt
  useEffect(() => {
    let weg = false;
    protokollPdf(k, projekt, settings)
      .then((f) => !weg && setPdf(f))
      .catch((e) => !weg && setFehler(e));
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k.id, k.updatedAt, projekt, settings]);

  // Komprimierte Fotos erst erzeugen, wenn sie gebraucht werden; sie bleiben für das Senden bereit
  const alle = fotos ?? [];
  const fehlend = mitFotos && !original ? alle.filter((f) => !komprimiert[f.id]) : [];
  const fehlendKey = fehlend.map((f) => f.id).join();
  useEffect(() => {
    if (!fehlendKey) return;
    let weg = false;
    (async () => {
      for (const f of fehlend) {
        if (weg) return;
        const b = await komprimieren(f.blob).catch(() => f.blob);
        if (!weg) setKomprimiert((x) => ({ ...x, [f.id]: b }));
      }
    })();
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fehlendKey]);

  const grenze = mailGrenze(settings);
  const gewaehlt = mitFotos ? alle : [];
  const leer = !mitPdf && !gewaehlt.length;
  const fotoKey = gewaehlt.map((f) => f.id).join();
  const bereit = !leer && (!mitPdf || !!pdf) && !fehlend.length;
  // Dateien bereitstellen, sobald die Auswahl steht; beim Tipp auf «Senden» werden sie nur noch übergeben
  useEffect(() => {
    setSendung(null);
    if (!bereit) return;
    let weg = false;
    sendungVorbereiten(k, projekt, settings, { pdf: mitPdf, fotos: gewaehlt, form }, pdf ?? undefined, komprimiert)
      .then((s) => !weg && setSendung(s))
      .catch((e) => !weg && setFehler(e));
    return () => {
      weg = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bereit, pdf, mitPdf, form, fotoKey, grenze]);
  // Eine andere Auswahl beginnt wieder beim ersten Teil
  useEffect(() => setTeil(0), [mitPdf, form, fotoKey]);

  const fotoGroesse = alle.reduce((n, f) => n + (original ? f.groesse : (komprimiert[f.id]?.size ?? 0)), 0);
  const rechnet = !leer && !sendung;
  const total = (mitPdf ? (pdf?.size ?? 0) : 0) + (mitFotos ? fotoGroesse : 0);
  // Geteilt wird in Teilen: es zählt die grösste einzelne Mail
  const groessteMail = sendung?.teilbar ? Math.max(...sendung.teile.map((t) => t.reduce((n, f) => n + f.size, 0))) : total;
  const zuGross = groessteMail > grenze * 1_000_000;
  const auswahl: Auswahl = { pdf: mitPdf, fotos: gewaehlt, form };
  const teile = sendung?.teile.length ?? 1;
  // Einzelne Fotos: schon vor dem Häkchen «Fotos mitsenden» sagen, dass es mit so vielen in mehreren Teilen geht
  const inTeilen = form !== 'pdf' && fotosEinzeln() ? teileFuer(alle.length, mitPdf) : 1;

  const run = (fn: () => Promise<unknown>) => async () => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (istLadefehler(e)) setFehler(e);
      else toast('Fehler: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const senden = run(async () => {
    if (!sendung) return;
    const r = await sendeTeil(k, projekt, settings, toast, auswahl, sendung, teil);
    if (r === 'shared') setTeil(teil + 1 < sendung.teile.length ? teil + 1 : 0);
  });
  // Im Mailprogramm abgebrochen: das erfährt die App nicht, darum lässt sich der Vermerk zurücknehmen
  const zuruecknehmen = run(async () => {
    await nichtGesendet(k);
    setTeil(0);
    toast('Steht wieder unter «Zu senden»');
  });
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
      {fehler != null &&
        (istLadefehler(fehler) ? (
          <NeuLaden text="Die App wurde aktualisiert. Zum Senden bitte neu laden – das Protokoll ist gespeichert." />
        ) : (
          <div className="hint-bar" role="alert">
            PDF konnte nicht erzeugt werden: {String((fehler as Error)?.message ?? fehler)}
          </div>
        ))}
      <div style={{ display: 'grid', gridTemplateColumns: '56px minmax(0, 1fr)', gap: 16, alignItems: 'center' }}>
        <span className="versand-ok">✓</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 20, fontWeight: 500, lineHeight: 1.25 }}>{[projekt?.objOn && k.objekt, k.bauteil].filter(Boolean).join(' · ')}</span>
          <span className="muted" style={{ fontSize: 15 }}>
            {k.bk} · abgeschlossen {fmtTimestamp(k.closedAt)}
          </span>
          {/* Nach dem Senden bleibt die Ansicht gleich (nochmals senden, Fotos separat, später senden); nur dieser Vermerk kommt dazu */}
          {k.sentAt && (
            <span className="versand-gesendet">
              <i className="ph ph-check-circle" aria-hidden /> An eine App übergeben {fmtTimestamp(k.sentAt)}
              {k.spaeter ? ' · wieder unter «Zu senden»' : ''}
              {!k.spaeter && (
                <button className="btn btn-ghost btn-48" disabled={busy} style={{ padding: '0 8px', fontSize: 15 }} onClick={zuruecknehmen}>
                  Doch nicht abgeschickt?
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Ohne Fotos gibt es nichts auszuwählen: es geht das Protokoll */}
      <div className="auswahl" role="group" aria-label="Was mitgeht" hidden={!alle.length && !zuGross}>
        <label className="auswahl-zeile">
          <input type="checkbox" checked={mitPdf} onChange={(e) => setMitPdf(e.target.checked)} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 18, fontWeight: 500 }}>Protokoll (PDF)</span>
          </span>
          <span className="muted">{pdf ? mb(pdf.size) : '…'}</span>
        </label>
        {alle.length > 0 && (
          <>
            <label className="auswahl-zeile">
              <input type="checkbox" checked={mitFotos} onChange={(e) => setMitFotos(e.target.checked)} />
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 18, fontWeight: 500 }}>Fotos mitsenden</span>
                <span className="muted" style={{ fontSize: 14 }}>
                  {fotoStand(alle, fotoFrist(settings), !!k.fotosBehalten)}
                  {form === 'pdf' ? ' · als ein PDF, verkleinert' : ''}
                  {!mitFotos && inTeilen > 1 ? ` · ergibt ${mitPdf ? 'mit dem Protokoll ' : ''}${inTeilen} Mails (höchstens ${MAX_DATEIEN} Dateien auf einmal)` : ''}
                </span>
              </span>
              <span className="muted">{mitFotos && fehlend.length ? '…' : mb(original || (!mitFotos && form !== 'pdf') ? alle.reduce((n, f) => n + f.groesse, 0) : fotoGroesse)}</span>
            </label>
            <div className="auswahl-unter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="btn btn-ghost btn-48" aria-expanded={optionen} style={{ alignSelf: 'flex-start', gap: 6, padding: '0 8px' }} onClick={() => setOptionen(!optionen)}>
                <i className={'ph ' + (optionen ? 'ph-caret-up' : 'ph-caret-down')} aria-hidden />
                Foto-Optionen
              </button>
              {optionen && (
                <>
                  <div className="seg3 auswahl-qualitaet" role="group" aria-label="Fotos senden als">
                    <button aria-pressed={form === 'pdf'} onClick={() => setForm('pdf')}>
                      Ein PDF
                    </button>
                    <button aria-pressed={form === 'einzeln'} onClick={() => setForm('einzeln')}>
                      Einzeln
                    </button>
                    <button aria-pressed={original} onClick={() => setForm('original')}>
                      Originale
                    </button>
                  </div>
                  <span className="muted" style={{ fontSize: 14, marginLeft: 40 }}>
                    {FORM_TEXT[form]}
                  </span>
                  <label className="auswahl-zeile" style={{ border: 0, padding: 0 }}>
                    <input type="checkbox" checked={!!k.fotosBehalten} onChange={(e) => behaltenSetzen(k, e.target.checked)} />
                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span>Fotos nicht löschen</span>
                      <span className="muted" style={{ fontSize: 14 }}>
                        {fotoFrist(settings) ? 'Sonst werden sie ' + fotoFrist(settings) + ' Tage nach dem Senden zum Löschen vorgeschlagen (Einstellungen → Speicher).' : 'In den Einstellungen ist «nie» gewählt.'}
                      </span>
                    </span>
                  </label>
                </>
              )}
            </div>
          </>
        )}
        <div className="auswahl-total">
          <span>Auswahl</span>
          <strong>{leer ? '–' : rechnet ? (fehlend.length > 1 ? `Foto ${alle.length - fehlend.length + 1} von ${alle.length} wird verkleinert …` : 'wird vorbereitet …') : mb(total)}</strong>
        </div>
        {zuGross && !rechnet && (
          <div className="auswahl-warnung" role="alert">
            <i className="ph ph-warning" style={{ fontSize: 20 }} aria-hidden />
            <span>
              Könnte für eine Mail zu gross sein (über {grenze} MB). {mitFotos && !original ? 'Über OneDrive teilen oder die Fotos separat senden.' : mitFotos ? '«Ein PDF» wählen oder über OneDrive teilen.' : ''}
            </span>
          </div>
        )}
        {!!sendung?.nichtImPdf && (
          <div className="auswahl-warnung" role="status">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span>{sendung.nichtImPdf === 1 ? '1 Foto lässt' : sendung.nichtImPdf + ' Fotos lassen'} sich hier nicht verkleinern und {sendung.nichtImPdf === 1 ? 'geht' : 'gehen'} als Originaldatei mit, nicht im PDF.</span>
          </div>
        )}
        {teile > 1 && (
          <div className="auswahl-warnung" role="status">
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span>
              {form === 'pdf' ? `Zusammen zu gross für eine Mail (über ${grenze} MB).` : `Beim Senden gehen höchstens ${MAX_DATEIEN} Dateien und 50 MB auf einmal (Grenze des Browsers).`} Darum werden es {teile} Mails: nach jeder nochmals auf «Senden» tippen, der Knopf zeigt den nächsten Teil.
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="versand-grid">
          <button className="btn btn-primary versand-btn" disabled={busy || leer || !sendung} onClick={senden}>
            <span className="versand-btn-title">
              <i className="ph ph-paper-plane-tilt" aria-hidden />
              {teile > 1 ? `Senden · Teil ${teil + 1} von ${teile}` : 'Senden'}
            </span>
            <span style={{ fontSize: 15, fontWeight: 400 }}>{pdf && !alle.length ? `Protokoll als PDF, ${mb(pdf.size)}` : 'Mail-App wählen, Adresse einfügen'}</span>
          </button>
          <button className="btn btn-secondary versand-btn" disabled={busy} onClick={spaeter}>
            <span className="versand-btn-title">
              <i className="ph ph-clock" aria-hidden />
              Später senden
            </span>
            <span style={{ fontSize: 15, fontWeight: 400 }}>Bleibt auf der Startseite unter «Zu senden»</span>
          </button>
        </div>
        {settings.email && (
          <p className="muted" style={{ margin: 0, fontSize: 15, maxWidth: '70ch' }}>
            Deine Adresse wird dabei kopiert: im Mail bei «An» lange tippen und «Einfügen» wählen.
          </p>
        )}
        {!settings.mailTestAt && (
          <button className="btn btn-ghost btn-48" style={{ alignSelf: 'flex-start', padding: '0 8px' }} onClick={() => navigate({ name: 'einstellungen', mail: true })}>
            {settings.email ? 'Zum ersten Mal? Anleitung «Mail an mich einrichten»' : 'Eigene Mail-Adresse hinterlegen'}
          </button>
        )}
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
