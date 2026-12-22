import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, fotoGruppe, getSettings, updateSettings } from '../data/db';
import { TOTAL_PUNKTE } from '../data/catalog';
import { bkBasis, geprueft, gesperrt, zuSenden as istZuSenden } from '../data/editor';
import { exportProjekt, sicherungFaellig } from '../data/backup';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { fmtDatum, fmtTimestamp } from '../lib/format';
import { abgelaufeneFotos, behaltenSetzen } from '../lib/fotos';
import { shareOrDownload } from '../lib/share';
import { sichern } from '../lib/sicherung';
import { kontrolleOeffnen } from '../ui/oeffnen';
import { navigate, type Route } from '../ui/route';
import { useToast } from '../ui/Toast';
import { useImport } from '../ui/useImport';
import { NeuesProjektDialog } from './NeuesProjektDialog';

/** So viele angefangene Kontrollen stehen auf der Startseite; alle stehen im Projekt */
const OFFEN_MAX = 3;

type Mode = null | 'edit' | 'sort' | 'del' | 'exp';

const HINTS: Record<Exclude<Mode, null>, string> = {
  edit: 'Projekt antippen, um Name, Nummer, Unternehmer und Objekte zu bearbeiten.',
  sort: 'Mit den Pfeilen die Reihenfolge ändern.',
  del: 'Zu löschendes Projekt wählen. Seine Protokolle werden ebenfalls gelöscht.',
  exp: 'Projekt wählen. Exportiert werden Projektdaten, Objekte, Poliere, das Projektlogo und die Häufigen Mängel als Datei zum Weitergeben (ohne Protokolle).',
};

export function ProjekteScreen() {
  const toast = useToast();
  const projekte = useLiveQuery(() => db.projekte.orderBy('sort').toArray(), []) ?? [];
  const kontrollen = useLiveQuery(() => db.kontrollen.toArray(), []) ?? [];
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const settings = useLiveQuery(() => getSettings(), []);
  const sicherungTage = settings ? sicherungFaellig(settings, kontrollen) : 0;
  const [importieren, importDialog] = useImport();

  // Reihenfolge neu durchnummerieren: importierte Projekte können denselben Sortierwert haben, ein blosses Tauschen bewirkte dann nichts
  const move = async (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= projekte.length) return;
    const neu = [...projekte];
    [neu[i], neu[j]] = [neu[j], neu[i]];
    await db.transaction('rw', db.projekte, async () => {
      for (const [n, p] of neu.entries()) if (p.sort !== n) await db.projekte.update(p.id, { sort: n });
    });
  };

  const del = async (p: Projekt) => {
    const ks = await db.kontrollen.where('projektId').equals(p.id).toArray();
    await db.transaction('rw', db.projekte, db.kontrollen, async () => {
      await db.projekte.delete(p.id);
      await db.kontrollen.bulkDelete(ks.map((k) => k.id));
    });
    setConfirmDel(null);
    toast('Projekt gelöscht', async () => {
      await db.projekte.put(p);
      await db.kontrollen.bulkPut(ks);
    });
  };

  const doImport = () => {
    setMenu(false);
    return importieren();
  };

  // Abgeschlossen, aber noch nicht gesendet (z.B. auf der Baustelle «Später senden» gewählt)
  const offen = kontrollen.filter((k) => !gesperrt(k)).sort((a, b) => b.updatedAt - a.updatedAt);
  const zuSenden = kontrollen.filter(istZuSenden).sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0));

  return (
    <div className="content">
      {/* Zuerst die Arbeit: was angefangen oder noch nicht gesendet ist, dann die Hinweise, dann alle Projekte */}
      {offen.length > 0 && !mode && (
        <section aria-label="Weiterarbeiten" className="liste">
          <div className="section-head">
            <h3>Weiterarbeiten</h3>
            {offen.length > OFFEN_MAX && <span className="muted small">die letzten {OFFEN_MAX} von {offen.length}</span>}
          </div>
          {offen.slice(0, OFFEN_MAX).map((k) => (
            <button key={k.id} className="zeile" onClick={() => kontrolleOeffnen(k)}>
              <span className="zeile-text">
                <span className="zeile-titel">{[k.objekt, k.bauteil || 'Bauteil offen'].filter(Boolean).join(' · ')}</span>
                <span className="muted small">{[projekte.find((p) => p.id === k.projektId)?.name, k.status === 'vorbereitet' ? 'vorbereitet' : `${geprueft(k)} von ${TOTAL_PUNKTE} geprüft`].filter(Boolean).join(' · ')}</span>
              </span>
              <i className="ph ph-caret-right muted" style={{ fontSize: 22 }} aria-hidden />
            </button>
          ))}
        </section>
      )}
      {zuSenden.length > 0 && !mode && (
        <section aria-label="Zu senden" className="liste">
          <div className="section-head">
            <h3>Zu senden</h3>
            <span className="muted small">{zuSenden.length}</span>
          </div>
          {zuSenden.map((k) => (
            <button key={k.id} className="zeile" onClick={() => navigate({ name: 'kontrolle', id: k.id })}>
              <span className="zeile-text">
                <span className="zeile-titel">{[k.objekt, k.bauteil].filter(Boolean).join(' · ')}</span>
                <span className="muted small">{[projekte.find((p) => p.id === k.projektId)?.name, 'abgeschlossen ' + fmtTimestamp(k.closedAt).slice(0, 10)].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="pill pill-warn">Senden</span>
              <i className="ph ph-caret-right muted" style={{ fontSize: 22 }} aria-hidden />
            </button>
          ))}
        </section>
      )}
      {settings && !mode && <Einrichten s={settings} onSetup={importieren} />}
      {sicherungTage > 0 && !mode && (
        <section aria-label="Sicherung" className="panel" style={{ gap: 10 }}>
          <strong style={{ fontSize: 19, fontWeight: 500 }}>{settings?.lastBackup ? `Letzte Sicherung vor ${sicherungTage} Tagen` : 'Noch keine Sicherung'}</strong>
          <span className="muted">Alle Protokolle liegen nur auf diesem Gerät. Geht es verloren oder kaputt, sind sie ohne Sicherung weg.</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-48" style={{ padding: '0 16px' }} onClick={() => sichern(toast)}>
              Jetzt sichern
            </button>
            <button className="btn btn-ghost btn-48" onClick={() => updateSettings({ backupSpaeter: Date.now() + 3 * 86_400_000 })}>
              In 3 Tagen erinnern
            </button>
          </div>
        </section>
      )}
      {settings && !mode && <FotosAlt s={settings} kontrollen={kontrollen} />}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h3>Projekte</h3>
            <span className="muted small">{projekte.length}</span>
            <span style={{ flex: 1 }} />
            {mode && (
              <button className="btn btn-primary" style={{ height: 48, padding: '0 20px', fontSize: 16 }} onClick={() => (setMode(null), setConfirmDel(null))}>
                Fertig
              </button>
            )}
            {/* Die häufigste Aktion steht sichtbar da; Verwalten (sortieren, importieren, löschen) bleibt im Menü */}
            {projekte.length > 0 && !mode && (
              <button className="btn btn-secondary btn-48" style={{ padding: '0 14px', gap: 6 }} onClick={() => (setShowNew(true), setMenu(false))}>
                <i className="ph ph-plus ph-i" aria-hidden />
                Neues Projekt
              </button>
            )}
            <button className="btn btn-secondary btn-sq" aria-label="Projekte verwalten" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              ⋯
            </button>
          </div>
          {menu && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-secondary btn-48" onClick={() => (setMode('edit'), setMenu(false))}>
                <i className="ph ph-pencil-simple ph-i" aria-hidden />
                Bearbeiten
              </button>
              <button className="btn btn-secondary btn-48" onClick={() => (setMode('sort'), setMenu(false))}>
                <i className="ph ph-arrows-down-up ph-i" aria-hidden />
                Anders anordnen
              </button>
              <button className="btn btn-secondary btn-48" onClick={doImport}>
                <i className="ph ph-download-simple ph-i" aria-hidden />
                Importieren
              </button>
              <button className="btn btn-secondary btn-48" onClick={() => (setMode('exp'), setMenu(false))}>
                <i className="ph ph-upload-simple ph-i" aria-hidden />
                Exportieren
              </button>
              <button className="btn btn-secondary btn-48 btn-danger" onClick={() => (setMode('del'), setMenu(false))}>
                <i className="ph ph-trash ph-i" aria-hidden />
                Löschen
              </button>
            </div>
          )}
          {mode && <span className="muted small">{HINTS[mode]}</span>}
        </div>

        {projekte.length === 0 && (
          <div className="panel" style={{ gap: 12 }}>
            <strong style={{ fontSize: 19, fontWeight: 500 }}>Noch keine Projekte</strong>
            <span className="muted">Lege dein erstes Projekt an. Projektnummer und Unternehmer werden danach in jede Kontrolle übernommen.</span>
            <button className="btn btn-primary btn-big" style={{ alignSelf: 'flex-start' }} onClick={() => setShowNew(true)}>
              <i className="ph ph-plus ph-i" aria-hidden />
              Neues Projekt
            </button>
          </div>
        )}

        {projekte.map((p, i) => (
          <ProjektKarte
            key={p.id}
            p={p}
            kontrollen={kontrollen.filter((k) => k.projektId === p.id)}
            mode={mode}
            isFirst={i === 0}
            isLast={i === projekte.length - 1}
            confirmDel={confirmDel === p.id}
            onOpen={() => navigate({ name: 'projekt', id: p.id, ...(mode === 'edit' ? { settings: true } : {}) })}
            onUp={() => move(i, -1)}
            onDown={() => move(i, 1)}
            onAskDel={() => setConfirmDel(p.id)}
            onCancelDel={() => setConfirmDel(null)}
            onDel={() => del(p)}
            onExp={async () => {
              const r = await shareOrDownload(await exportProjekt(p));
              if (r !== 'cancelled') toast('Projekt exportiert');
            }}
          />
        ))}
      </section>
      {showNew && <NeuesProjektDialog onClose={() => setShowNew(false)} nextSort={(projekte[0]?.sort ?? 0) - 1} />}
      {importDialog}
    </div>
  );
}

/** Übergebene Fotos nach Ablauf der Frist: löschen erst, wenn die Person bestätigt, dass sie angekommen sind */
function FotosAlt({ s, kontrollen }: { s: Settings; kontrollen: Kontrolle[] }) {
  const toast = useToast();
  const alt = useLiveQuery(() => abgelaufeneFotos(s), [s.fotoFrist, kontrollen]);
  if (!alt?.size) return null;
  const ids = [...alt.values()].flat();
  const betroffen = kontrollen.filter((k) => alt.has(fotoGruppe(k)));
  const nummern = [...new Set(betroffen.map((k) => bkBasis(k.bk)))];
  const loeschen = async () => {
    const weg = (await db.fotos.bulkGet(ids)).filter((f) => !!f);
    await db.fotos.bulkDelete(ids);
    toast(ids.length === 1 ? 'Foto gelöscht' : 'Fotos gelöscht', () => db.fotos.bulkPut(weg));
  };
  const behalten = async () => {
    for (const k of betroffen) await behaltenSetzen(k, true);
    toast('Fotos bleiben gespeichert');
  };
  return (
    <section aria-label="Alte Fotos" className="panel" style={{ gap: 10 }}>
      <strong style={{ fontSize: 19, fontWeight: 500 }}>{ids.length === 1 ? '1 älteres Foto löschen?' : ids.length + ' ältere Fotos löschen?'}</strong>
      <span className="muted">
        Zu {nummern.slice(0, 3).join(', ')}
        {nummern.length > 3 ? ` und ${nummern.length - 3} weiteren` : ''}. Sie wurden an eine App übergeben. Bitte nur löschen, wenn sie dort angekommen sind.
      </span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-48 btn-danger" onClick={loeschen}>
          Löschen
        </button>
        <button className="btn btn-ghost btn-48" onClick={behalten}>
          Behalten
        </button>
      </div>
    </section>
  );
}

/** Erste Einrichtung: was für ein vollständiges Protokoll und das Senden noch fehlt. Verschwindet, wenn alles erledigt ist. */
function Einrichten({ s, onSetup }: { s: Settings; onSetup: () => void }) {
  const schritte: [boolean, string, string, Route][] = [
    [!!s.name.trim(), 'Eigenen Namen eintragen', 'Steht im Protokoll bei «Kontrolle durch».', { name: 'einstellungen', bereich: 'profil' }],
    [!!(s.firma.trim() && s.hinweis.trim()), 'Firma und Haftungshinweis eintragen', 'Stehen im Kopf und am Schluss jedes Protokolls.', { name: 'einstellungen', bereich: 'firma' }],
    [!!s.kuerzel?.trim(), 'Kürzel in der Protokollnummer', 'Damit zwei Geräte nie die gleiche Nummer vergeben.', { name: 'einstellungen', bereich: 'profil' }],
    [!!s.unterschrift, 'Eigene Unterschrift speichern', 'Dann genügt beim Unterschreiben ein Tipp.', { name: 'einstellungen', unterschrift: true }],
    [!!s.email.trim(), 'Eigene Mail-Adresse eintragen', 'Dorthin sendest du die Protokolle.', { name: 'einstellungen', mail: true }],
  ];
  const offen = schritte.filter(([ok]) => !ok).length;
  if (s.einrichtenAus || !offen) return null;
  return (
    <section aria-label="Einrichten" className="panel" style={{ gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <strong style={{ flex: 1, fontSize: 19, fontWeight: 500 }}>Einrichten</strong>
        <span className="muted small">
          noch {offen} von {schritte.length}
        </span>
      </div>
      {/* Nur was noch fehlt: Erledigtes braucht keinen Platz */}
      {schritte
        .filter(([ok]) => !ok)
        .map(([, titel, text, ziel]) => (
          <button key={titel} className="setting-link" onClick={() => navigate(ziel)}>
            <span className="zeile-text">
              <span style={{ fontSize: 17, fontWeight: 500 }}>{titel}</span>
              <span className="muted" style={{ fontSize: 14 }}>
                {text}
              </span>
            </span>
            <i className="ph ph-caret-right" style={{ fontSize: 20 }} aria-hidden />
          </button>
        ))}
      <div style={{ display: 'flex', gap: '0 16px', flexWrap: 'wrap' }}>
        {/* Wer eine Setup-Datei der Firma erhalten hat, muss Firma, Logo und Haftungshinweis nicht von Hand eintragen */}
        {!s.firma.trim() && (
          <button className="btn btn-ghost btn-48" style={{ padding: '0 8px', gap: 6 }} onClick={onSetup}>
            <i className="ph ph-download-simple ph-i" aria-hidden />
            Setup-Datei der Firma importieren
          </button>
        )}
        <button className="btn btn-ghost btn-48" style={{ padding: '0 8px' }} onClick={() => updateSettings({ einrichtenAus: true })}>
          Nicht mehr anzeigen
        </button>
      </div>
    </section>
  );
}

function ProjektKarte(props: {
  p: Projekt;
  kontrollen: Kontrolle[];
  mode: Mode;
  isFirst: boolean;
  isLast: boolean;
  confirmDel: boolean;
  onOpen: () => void;
  onUp: () => void;
  onDown: () => void;
  onAskDel: () => void;
  onCancelDel: () => void;
  onDel: () => void;
  onExp: () => void;
}) {
  const { p, kontrollen, mode } = props;
  const done = kontrollen.filter((k) => k.status === 'abgeschlossen');
  const drafts = kontrollen.filter((k) => k.status === 'entwurf' || k.status === 'vorbereitet');
  const unsent = done.filter(istZuSenden).length;
  const last = kontrollen
    .map((k) => k.datum)
    .filter(Boolean)
    .sort()
    .pop();

  return (
    <div className="card-row">
      <button className="card-main" onClick={mode && mode !== 'edit' ? undefined : props.onOpen} style={{ cursor: mode && mode !== 'edit' ? 'default' : 'pointer' }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="muted" style={{ fontSize: 14 }}>
            {[p.nr, p.unt].filter(Boolean).join(' · ')}
          </span>
          <span style={{ fontSize: 21, fontWeight: 500, lineHeight: 1.25 }}>{p.name}</span>
          <span className="muted small">
            {done.length} abgeschlossen
            {last ? ' · zuletzt ' + fmtDatum(last) : ''}
          </span>
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          {drafts.length > 0 && (
            <span className="pill pill-sel">
              {drafts.length} {drafts.length === 1 ? 'Entwurf' : 'Entwürfe'}
            </span>
          )}
          {unsent > 0 && <span className="pill pill-warn">{unsent} zu senden</span>}
        </span>
      </button>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {!mode && <i className="ph ph-caret-right muted" style={{ fontSize: 22, width: 28 }} aria-hidden />}
        {mode === 'edit' && <i className="ph ph-pencil-simple muted" style={{ fontSize: 22, width: 28 }} aria-hidden />}
        {mode === 'sort' && (
          <>
            <button className="btn btn-secondary btn-sq" aria-label="Nach oben" disabled={props.isFirst} onClick={props.onUp}>
              <i className="ph ph-arrow-up ph-i" aria-hidden />
            </button>
            <button className="btn btn-secondary btn-sq" aria-label="Nach unten" disabled={props.isLast} onClick={props.onDown}>
              <i className="ph ph-arrow-down ph-i" aria-hidden />
            </button>
          </>
        )}
        {mode === 'exp' && (
          <button className="btn btn-secondary btn-48" onClick={props.onExp}>
            <i className="ph ph-upload-simple ph-i" aria-hidden />
            Exportieren
          </button>
        )}
        {mode === 'del' && !props.confirmDel && (
          <button className="btn btn-secondary btn-sq btn-danger" aria-label="Projekt löschen" onClick={props.onAskDel}>
            <i className="ph ph-trash ph-i" aria-hidden />
          </button>
        )}
        {mode === 'del' && props.confirmDel && (
          <>
            <button className="btn btn-ghost btn-48" onClick={props.onCancelDel}>
              Abbrechen
            </button>
            <button
              onClick={props.onDel}
              style={{ height: 48, padding: '0 16px', border: 0, borderRadius: 'var(--radius-md)', background: 'var(--bad-bg)', color: 'var(--bad-ink)', font: 'inherit', fontSize: 15, fontWeight: 500, cursor: 'pointer' }}
            >
              Löschen bestätigen
            </button>
          </>
        )}
      </span>
    </div>
  );
}
