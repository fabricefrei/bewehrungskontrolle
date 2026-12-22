import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, fotoGruppe, getSettings, kontrolleAnlegen } from '../data/db';
import { fotoFrist, fotoStand } from '../lib/fotos';
import { TOTAL_PUNKTE, ergebnisTag } from '../data/catalog';
import type { Kontrolle, Projekt } from '../data/model';
import { geprueft, gesperrt, zuSenden } from '../data/editor';
import { fmtDatum, fmtTimestamp } from '../lib/format';
import { kontrolleOeffnen } from '../ui/oeffnen';
import { navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { KontrolleDialog } from './KontrolleDialog';
import { ObjektEditor } from './ObjektEditor';
import { Eingabe } from '../ui/Eingabe';
import { exportProjekt } from '../data/backup';
import { bilderWaehlen, logoVerkleinern } from '../lib/bilder';
import { shareOrDownload } from '../lib/share';
import { insBild } from '../ui/insBild';

/** So viele abgeschlossene Protokolle stehen in der Liste, bis man alle anzeigt */
const FERTIG_MAX = 5;

export function ProjektScreen({ projekt, settingsOpen }: { projekt: Projekt; settingsOpen: boolean }) {
  const toast = useToast();
  const kontrollen = useLiveQuery(() => db.kontrollen.where('projektId').equals(projekt.id).reverse().sortBy('updatedAt'), [projekt.id]) ?? [];
  const [dialog, setDialog] = useState<null | 'start' | 'prep'>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const drafts = kontrollen.filter((k) => !gesperrt(k));
  const done = kontrollen.filter((k) => gesperrt(k));
  // Die neuesten zuerst; ältere erst auf Wunsch
  const [alle, setAlle] = useState(false);
  const [delFrage, setDelFrage] = useState<string | null>(null);
  const upd = (patch: Partial<Projekt>) => db.projekte.update(projekt.id, patch);
  const toggleSettings = () => navigate({ name: 'projekt', id: projekt.id, settings: !settingsOpen }, true);

  const del = async (k: Kontrolle) => {
    await db.kontrollen.delete(k.id);
    setMenuFor(null);
    setDelFrage(null);
    toast(k.status === 'abgeschlossen' ? 'Protokoll gelöscht' : 'Entwurf gelöscht', () => db.kontrollen.put(k));
  };
  const settings = useLiveQuery(() => getSettings(), []);
  // Fotos pro Kontrolle (Revisionen teilen sich die Fotos), z.B. «12 Fotos · übergeben, löschen ab 15.11.»
  const fotos = useLiveQuery(() => db.fotos.toArray(), []) ?? [];
  const fotoText = (k: Kontrolle) => {
    const g = fotoGruppe(k);
    const behalten = kontrollen.some((x) => fotoGruppe(x) === g && x.fotosBehalten);
    return fotoStand(
      fotos.filter((f) => f.gruppe === g),
      fotoFrist(settings ?? {}),
      behalten,
    );
  };
  // Neue Kontrolle mit Objekt, Bauteil, Plan und Block-Anordnung einer früheren, als vorbereiteter Entwurf
  const alsBasis = async (k: Kontrolle) => {
    const neu = await kontrolleAnlegen(projekt, {
      status: 'vorbereitet',
      objekt: k.objekt,
      polier: k.polier,
      bauteil: k.bauteil,
      plan: k.plan,
      planIndex: k.planIndex,
      kontrolleur: k.kontrolleur,
      bloecke: k.bloecke,
      punkte: {},
      bemerkungen: {},
      zeilen: [],
      pendenzen: [],
    });
    setMenuFor(null);
    toast('Als Entwurf vorbereitet: ' + neu.bk);
  };

  const listed = projekt.objekte.filter((o) => (projekt.objOn ? o.name : o.polier));

  return (
    <div className="content">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {settingsOpen && (
          <button className="btn btn-primary btn-48" style={{ alignSelf: 'flex-end', padding: '0 20px', fontSize: 16 }} onClick={toggleSettings}>
            Fertig
          </button>
        )}

        {settingsOpen && (
          <div className="panel">
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '14px 16px' }}>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="pj-name">Projektname</label>
                <Eingabe id="pj-name" className="input big" value={projekt.name} pflicht onWert={(v) => upd({ name: v })} />
              </div>
              <div className="field">
                <label htmlFor="pj-unt">Unternehmer</label>
                <Eingabe id="pj-unt" className="input big" value={projekt.unt} placeholder="z.B. Muster Bau AG" onWert={(v) => upd({ unt: v })} />
              </div>
              <div className="field">
                <label htmlFor="pj-nr">Projektnummer</label>
                <Eingabe id="pj-nr" className="input big" value={projekt.nr} pflicht onWert={(v) => upd({ nr: v.trim() })} />
              </div>
              <div className="field">
                <label htmlFor="pj-kurz">Projektkürzel · für Dateinamen</label>
                <Eingabe id="pj-kurz" className="input big" value={projekt.kurz} placeholder="z.B. SDC3" onWert={(v) => upd({ kurz: v })} />
              </div>
            </div>
            <div className="hr" />
            <ObjektEditor value={projekt} onChange={(p) => upd(p)} />
            <div className="hr" />
            {/* Eigenes Logo: ersetzt im Protokoll dieses Projekts das Standardlogo aus den Einstellungen und geht mit der Projekt-Datei mit */}
            <div className="field">
              <span className="field-label">Logo im Protokoll</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <div className="logo-box">
                  {(projekt.logo ?? settings?.logo) ? <img src={projekt.logo ?? settings?.logo} alt="Logo im Protokoll" /> : <span style={{ fontWeight: 600, fontSize: 20 }}>{settings?.firma || 'Kein Logo'}</span>}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-secondary btn-48"
                    style={{ padding: '0 14px' }}
                    onClick={async () => {
                      const [f] = await bilderWaehlen();
                      if (!f) return;
                      try {
                        await upd({ logo: await logoVerkleinern(f) });
                        toast('Logo für dieses Projekt gespeichert');
                      } catch {
                        toast('Bild konnte nicht gelesen werden');
                      }
                    }}
                  >
                    {projekt.logo ? 'Logo ersetzen' : 'Eigenes Logo wählen'}
                  </button>
                  {projekt.logo && (
                    <button
                      className="btn btn-ghost btn-48"
                      onClick={() => {
                        const old = projekt.logo;
                        upd({ logo: undefined });
                        toast('Wieder das Standardlogo', () => upd({ logo: old }));
                      }}
                    >
                      Standardlogo verwenden
                    </button>
                  )}
                </div>
              </div>
              <span className="muted" style={{ fontSize: 14 }}>
                {projekt.logo ? 'Eigenes Logo dieses Projekts.' : 'Standardlogo aus den Einstellungen.'} Gilt für neue und offene Protokolle; vom Polier unterschriebene und abgeschlossene behalten ihr Logo.
              </span>
            </div>
            <div className="hr" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary btn-48"
                style={{ padding: '0 14px', gap: 6 }}
                onClick={async () => {
                  const r = await shareOrDownload(await exportProjekt(projekt));
                  if (r !== 'cancelled') toast('Projekt exportiert');
                }}
              >
                <i className="ph ph-upload-simple ph-i" aria-hidden />
                Projekt exportieren
              </button>
              <span className="muted" style={{ flex: '1 1 260px', fontSize: 14 }}>
                Projektdaten, Objekte, Poliere, Logo und Häufige Mängel als Datei zum Weitergeben, ohne Protokolle. Import auf der Startseite über ⋯ → Importieren.
              </span>
            </div>
          </div>
        )}

        {/* Zuerst, wofür man herkommt: eine Kontrolle beginnen. Die Projektangaben stehen im Titel, Objekte und Poliere auf Wunsch */}
        {!settingsOpen && (
          <>
            <div className="aktionen">
              <BigAction primary icon="ph-plus" title="Neue Kontrolle" sub="Jetzt vor Ort starten" onClick={() => setDialog('start')} />
              <BigAction icon="ph-clipboard-text" title="Kontrolle vorbereiten" sub="Im Büro anlegen, später starten" onClick={() => setDialog('prep')} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              {/* Ein einziger Polier ohne Objekte: direkt nennen, da gibt es nichts aufzuklappen */}
              {!projekt.objOn && listed.length === 1 ? (
                <span className="muted" style={{ flex: 1, alignSelf: 'center' }}>
                  Polier: {listed[0].polier}
                </span>
              ) : listed.length > 0 ? (
                <details className="mehr">
                  <summary>
                    <i className="ph ph-caret-down" aria-hidden />
                    {projekt.objOn ? 'Objekte und Poliere' : 'Poliere'} ({listed.length})
                  </summary>
                  {listed.map((o, i) => (
                    <div key={i} className="mehr-zeile">
                      {projekt.objOn && <span style={{ fontWeight: 500 }}>{o.name}</span>}
                      <span className="muted">{o.polier || 'Polier offen'}</span>
                    </div>
                  ))}
                </details>
              ) : (
                <span style={{ flex: 1 }} />
              )}
              <button className="btn btn-ghost btn-48" aria-label="Projekt-Einstellungen" style={{ padding: '0 8px' }} onClick={toggleSettings}>
                <i className="ph ph-sliders-horizontal" style={{ fontSize: 20 }} aria-hidden />
                <span className="nur-gross">Projekt-Einstellungen</span>
                <span className="nur-handy">Bearbeiten</span>
              </button>
            </div>
          </>
        )}
      </div>

      {!settingsOpen && (
        <>
      <section className="liste">
        <div className="section-head">
          <h3>Entwürfe</h3>
          <span className="muted small">{drafts.length}</span>
        </div>
        {drafts.map((k) => {
          const prep = k.status === 'vorbereitet';
          const checked = geprueft(k);
          return (
            <div className="list-item" key={k.id}>
              <div className="list-item-row">
                <button className="zeile-haupt" onClick={() => kontrolleOeffnen(k)}>
                  <span className="zeile-titel">{[k.objekt, k.bauteil || 'Bauteil offen'].filter(Boolean).join(' · ')}</span>
                  <span className="muted small">{prep ? 'vorbereitet' : `${fmtDatum(k.datum)} · ${checked} von ${TOTAL_PUNKTE} geprüft`}</span>
                  <span className="muted" style={{ fontSize: 14 }}>{[k.bk, fotoText(k)].filter(Boolean).join(' · ')}</span>
                </button>
                <div className="zeile-knoepfe">
                  <button className="btn btn-secondary btn-48" style={{ padding: '0 16px' }} onClick={() => kontrolleOeffnen(k)}>
                    {prep ? 'Starten' : 'Öffnen'}
                  </button>
                  <button className="btn btn-secondary btn-sq" aria-label="Weitere Aktionen" onClick={() => setMenuFor(menuFor === k.id ? null : k.id)}>
                    ⋯
                  </button>
                </div>
              </div>
              {menuFor === k.id && (
                <div className="list-menu" ref={insBild}>
                  {!prep && (
                    <button className="btn btn-secondary btn-48" onClick={() => navigate({ name: 'kontrolle', id: k.id, view: 'pdf' })}>
                      PDF ansehen
                    </button>
                  )}
                  <button className="btn btn-secondary btn-48" onClick={() => alsBasis(k)}>
                    Als Basis für neue Kontrolle
                  </button>
                  <LoeschKnopf k={k} frage={delFrage === k.id} setFrage={(f) => setDelFrage(f ? k.id : null)} del={() => del(k)} />
                </div>
              )}
            </div>
          );
        })}
        {drafts.length === 0 && <div className="muted" style={{ padding: '16px 0' }}>Keine Entwürfe.</div>}
      </section>

      <section className="liste">
        <div className="section-head">
          <h3>Abgeschlossen</h3>
          <span className="muted small">{done.length}</span>
        </div>
        {(alle ? done : done.slice(0, FERTIG_MAX)).map((k) => {
          const [txt, bg, fg] = ergebnisTag(k.ergebnis, k.massnahme);
          return (
            <div className="list-item" key={k.id}>
              <div className="list-item-row">
                <button className="zeile-haupt" onClick={() => navigate({ name: 'kontrolle', id: k.id })}>
                  <span className="zeile-titel">{[projekt.objOn ? k.objekt : '', k.bauteil].filter(Boolean).join(' · ')}</span>
                  {k.status === 'ersetzt' ? (
                    <span className="muted small">frühere Fassung mit Unterschrift · ersetzt durch neuere</span>
                  ) : (
                    <span className="zeile-stand">
                      <span className="pill" style={{ fontSize: 14, fontWeight: 500, background: bg, color: fg }}>
                        {txt}
                      </span>
                      <span className="muted small">{zuSenden(k) ? 'noch nicht gesendet' : 'übergeben ' + fmtTimestamp(k.sentAt).slice(0, 10)}</span>
                    </span>
                  )}
                  <span className="muted" style={{ fontSize: 14 }}>
                    {[k.bk, fmtDatum(k.datum), k.status === 'abgeschlossen' && fotoText(k)].filter(Boolean).join(' · ')}
                  </span>
                </button>
                <div className="zeile-knoepfe">
                  {/* Ein Knopf für das Nächstliegende: noch senden, sonst ansehen. Alles Weitere im Menü ⋯ */}
                  {k.status === 'abgeschlossen' && zuSenden(k) ? (
                    <button className="btn btn-primary btn-48" style={{ padding: '0 16px' }} onClick={() => navigate({ name: 'kontrolle', id: k.id })}>
                      Senden
                    </button>
                  ) : (
                    <button className="btn btn-secondary btn-48" style={{ padding: '0 16px' }} onClick={() => navigate({ name: 'kontrolle', id: k.id, view: 'pdf' })}>
                      PDF
                    </button>
                  )}
                  <button className="btn btn-secondary btn-sq" aria-label="Weitere Aktionen" onClick={() => setMenuFor(menuFor === k.id ? null : k.id)}>
                    ⋯
                  </button>
                </div>
              </div>
              {menuFor === k.id && (
                <div className="list-menu" ref={insBild}>
                  {k.status === 'abgeschlossen' &&
                    (zuSenden(k) ? (
                      <button className="btn btn-secondary btn-48" onClick={() => navigate({ name: 'kontrolle', id: k.id, view: 'pdf' })}>
                        PDF ansehen
                      </button>
                    ) : (
                      <button className="btn btn-secondary btn-48" onClick={() => navigate({ name: 'kontrolle', id: k.id })}>
                        Nochmals senden
                      </button>
                    ))}
                  <button className="btn btn-secondary btn-48" onClick={() => alsBasis(k)}>
                    Als Basis für neue Kontrolle
                  </button>
                  <LoeschKnopf k={k} frage={delFrage === k.id} setFrage={(f) => setDelFrage(f ? k.id : null)} del={() => del(k)} />
                </div>
              )}
            </div>
          );
        })}
        {!alle && done.length > FERTIG_MAX && (
          <button className="btn btn-ghost btn-48" style={{ alignSelf: 'flex-start', padding: '0 8px' }} onClick={() => setAlle(true)}>
            Alle {done.length} anzeigen
          </button>
        )}
        {done.length === 0 && <div className="muted" style={{ padding: '16px 0' }}>Noch keine abgeschlossenen Protokolle.</div>}
      </section>

        </>
      )}

      {dialog && <KontrolleDialog projekt={projekt} mode={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

function BigAction({ primary, icon, title, sub, onClick }: { primary?: boolean; icon: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button
      className={'btn ' + (primary ? 'btn-primary' : 'btn-secondary')}
      onClick={onClick}
      style={{ minHeight: 76, flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 4, padding: '0 22px', textAlign: 'left' }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 21 }}>
        <i className={'ph ' + icon} style={{ fontSize: 24, lineHeight: 1 }} aria-hidden />
        {title}
      </span>
      <span className="muted" style={{ fontSize: 14, fontWeight: 400 }}>
        {sub}
      </span>
    </button>
  );
}

/** Löschen mit Rückfrage (Designentscheid: Löschen muss bestätigt werden) */
function LoeschKnopf({ k, frage, setFrage, del }: { k: Kontrolle; frage: boolean; setFrage: (f: boolean) => void; del: () => void }) {
  if (!frage)
    return (
      <button className="btn btn-secondary btn-48 btn-danger" onClick={() => setFrage(true)}>
        Löschen
      </button>
    );
  return (
    <div className="del-frage" style={{ flex: '1 1 100%' }}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 16, fontWeight: 500 }}>{k.status === 'entwurf' || k.status === 'vorbereitet' ? 'Entwurf «' + k.bk + '» löschen?' : 'Protokoll «' + k.bk + '» löschen?'}</span>
      <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(false)}>
        Abbrechen
      </button>
      <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={del}>
        Löschen
      </button>
    </div>
  );
}
