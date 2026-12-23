import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { exportSetup } from '../data/backup';
import { bkAnfang, db, fotoGruppe, kuerzelSauber, requestPersistence, updateSettings } from '../data/db';
import type { Kontrolle, Mode, Settings } from '../data/model';
import { behaltenSetzen, fotoFrist, fotoStand, mailGrenze, mb } from '../lib/fotos';
import { fmtTimestamp } from '../lib/format';
import { shareOrDownload } from '../lib/share';
import { sichern } from '../lib/sicherung';
import { useToast } from '../ui/Toast';
import { BEREICH_TITEL, navigate, type EinstBereich } from '../ui/route';
import { useBreit } from '../ui/handy';
import { bilderWaehlen, logoVerkleinern } from '../lib/bilder';
import { Eingabe, Textbereich } from '../ui/Eingabe';
import { useImport } from '../ui/useImport';

const PROFIL: [keyof Settings, string][] = [
  ['name', 'Name'],
  ['funktion', 'Funktion'],
];
const FIRMA: [keyof Settings, string][] = [
  ['firma', 'Firmenname'],
  ['adresse', 'Adresse (PDF-Fusszeile)'],
];
const MODES: [Mode, string, string][] = [
  ['dunkel', 'Dunkel', 'Standard, blendarm'],
  ['hell', 'Hell', 'Hoher Kontrast, auch draussen gut lesbar'],
];

/** Übersicht mit dem heutigen Stand; jeder Bereich ist eine eigene Seite (Tablet quer: daneben) */
export function EinstellungenScreen({ settings, bereich }: { settings: Settings; bereich?: EinstBereich }) {
  const toast = useToast();
  const breit = useBreit();
  const fotoAnzahl = useLiveQuery(() => db.fotos.count(), []) ?? 0;
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false));
  }, []);

  const set = (k: keyof Settings) => (v: string) => updateSettings({ [k]: v });

  const [doImport, importDialog] = useImport();
  const setupExport = async () => {
    const r = await shareOrDownload(await exportSetup(), 'Setup Baukontrolle');
    if (r !== 'cancelled') toast(r === 'downloaded' ? 'Setup-Datei wird heruntergeladen' : 'Setup-Datei exportiert');
  };

  const seiten: Record<EinstBereich, React.ReactNode> = {
    profil: (
      <Section title="Profil">
        {PROFIL.map(([k, label]) => (
          <Field key={k} label={label} value={String(settings[k] ?? '')} onChange={set(k)} />
        ))}
        {/* Zwei Geräte mit demselben Projekt vergäben sonst beide z.B. P1002-BK-001 */}
        <div className="field">
          <label htmlFor="st-kuerzel" style={{ fontWeight: 500 }}>
            Kürzel in der Protokollnummer
          </label>
          <Eingabe id="st-kuerzel" className="input big" style={{ maxWidth: 220 }} value={settings.kuerzel ?? ''} placeholder="z.B. MS" autoCapitalize="characters" sauber={kuerzelSauber} onWert={set('kuerzel')} />
          <span className="muted" style={{ fontSize: 14 }}>
            Neue Protokolle heissen z.B. {bkAnfang('P1002', settings.kuerzel)}001. Auf jedem Gerät ein anderes Kürzel wählen, z.B. MST am Tablet und MSH am Handy: so gibt es keine Nummer doppelt.
          </span>
        </div>
        <div className="field">
          <span className="field-label" style={{ fontWeight: 500 }}>
            Hinterlegte Unterschrift
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div className="sig-box sig-hinterlegt">
              {settings.unterschrift ? <img src={settings.unterschrift} alt="Hinterlegte Unterschrift" /> : <span style={{ color: '#595d6c', fontSize: 15 }}>Keine hinterlegt</span>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-secondary btn-48" style={{ padding: '0 14px' }} onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
                {settings.unterschrift ? 'Neu zeichnen' : 'Hinterlegen'}
              </button>
              {settings.unterschrift && (
                <button
                  className="btn btn-ghost btn-48"
                  onClick={() => {
                    const old = settings.unterschrift;
                    updateSettings({ unterschrift: undefined });
                    toast('Unterschrift entfernt', () => updateSettings({ unterschrift: old }));
                  }}
                >
                  Entfernen
                </button>
              )}
            </div>
          </div>
        </div>
      </Section>

    ),
    firma: (
      <>
        <Section title="Firma">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div className="logo-box">{settings.logo ? <img src={settings.logo} alt="Firmenlogo" /> : <span style={{ fontWeight: 600, fontSize: 20 }}>{settings.firma || 'Logo'}</span>}</div>
            <button
              className="btn btn-secondary btn-48"
              style={{ padding: '0 14px' }}
              onClick={async () => {
                const [f] = await bilderWaehlen();
                if (!f) return;
                try {
                  await updateSettings({ logo: await logoVerkleinern(f) });
                  toast('Logo gespeichert');
                } catch {
                  toast('Bild konnte nicht gelesen werden');
                }
              }}
            >
              {settings.logo ? 'Logo ersetzen' : 'Logo wählen'}
            </button>
            {settings.logo && (
              <button
                className="btn btn-ghost btn-48"
                onClick={() => {
                  const old = settings.logo;
                  updateSettings({ logo: undefined });
                  toast('Logo entfernt', () => updateSettings({ logo: old }));
                }}
              >
                Entfernen
              </button>
            )}
          </div>
          {FIRMA.map(([k, label]) => (
            <Field key={k} label={label} value={String(settings[k] ?? '')} onChange={set(k)} />
          ))}
          <div className="field">
            <label htmlFor="st-hinweis" style={{ fontWeight: 500 }}>
              Haftungshinweis
            </label>
            <Textbereich id="st-hinweis" className="input big" rows={5} placeholder="Text eurer Firma. Ohne Eintrag steht im Protokoll kein Haftungshinweis." value={settings.hinweis} onWert={set('hinweis')} />
          </div>
        </Section>

        <Section title="Setup-Datei">
          <p className="muted small" style={{ margin: 0 }}>
          Firmenangaben und Häufige Mängel als Datei an andere weitergeben, die die App nutzen. Persönliches (Name, Unterschrift, Mail) ist nicht darin.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={doImport}>
              Setup importieren
            </button>
            <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={setupExport}>
              Setup exportieren
            </button>
          </div>
        </Section>

      </>
    ),
    sicherung: (
      <Section title="Sicherung">
        <p className="muted small" style={{ margin: 0 }}>
          Alle Daten liegen nur auf diesem Gerät. Bewahre die Datei anderswo auf, z.B. per Mail an dich oder in einem Cloud-Ordner. Fotos sind nicht darin.
          {settings.lastBackup ? ' Letzte Sicherung gestartet: ' + fmtTimestamp(settings.lastBackup) + '.' : ' Noch keine Sicherung erstellt.'}
        </p>
        <p className="muted small" style={{ margin: 0 }}>
          Vom Tablet aufs Handy oder umgekehrt: hier exportieren, auf dem anderen Gerät importieren.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={() => sichern(toast)}>
            Sicherung exportieren
          </button>
          <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={doImport}>
            Sicherung importieren
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {persisted ? (
            <span className="pill" style={{ background: 'var(--ok-bg)', color: 'var(--ok-ink)', fontWeight: 500 }}>
              ✓ Speicher geschützt
            </span>
          ) : (
            <>
              <span className="pill pill-warn">Speicher nicht geschützt</span>
              <button
                className="btn btn-ghost btn-48"
                onClick={async () => {
                  const ok = await requestPersistence();
                  setPersisted(ok);
                  toast(ok ? 'Speicher ist jetzt geschützt' : 'Nicht möglich – App zuerst auf dem Startbildschirm installieren');
                }}
              >
                Schützen
              </button>
            </>
          )}
        </div>
      </Section>

    ),
    fotos: (
      <Section title="Speicher (Fotos)">
        <Speicher settings={settings} />
      </Section>

    ),
    darstellung: (
      <Section title="Darstellung">
        <Choice options={MODES} value={settings.mode} onPick={(mode) => updateSettings({ mode })} />
      </Section>
    ),
  };
  // Der heutige Stand steht gleich in der Übersicht: so muss man eine Seite nur öffnen, um etwas zu ändern
  const zeilen: { id: EinstBereich | 'mail'; icon: string; titel: string; stand: string; offen?: boolean }[] = [
    { id: 'profil', icon: 'ph-user', titel: BEREICH_TITEL.profil, stand: [settings.name || 'Name fehlt', settings.unterschrift ? 'Unterschrift gespeichert' : 'ohne Unterschrift'].join(' · '), offen: !settings.name.trim() },
    { id: 'firma', icon: 'ph-buildings', titel: BEREICH_TITEL.firma, stand: [settings.firma || 'Firma fehlt', !settings.hinweis.trim() && 'ohne Haftungshinweis'].filter(Boolean).join(' · '), offen: !settings.firma.trim() },
    { id: 'mail', icon: 'ph-paper-plane-tilt', titel: 'Mail an mich', stand: settings.email ? settings.email + (settings.mailTestAt ? ' · eingerichtet' : '') : 'Adresse fehlt', offen: !settings.email.trim() },
    { id: 'sicherung', icon: 'ph-floppy-disk', titel: BEREICH_TITEL.sicherung, stand: settings.lastBackup ? 'zuletzt ' + fmtTimestamp(settings.lastBackup) : 'noch keine Sicherung', offen: !settings.lastBackup },
    { id: 'fotos', icon: 'ph-camera', titel: BEREICH_TITEL.fotos, stand: fotoAnzahl === 1 ? '1 Foto auf dem Gerät' : fotoAnzahl + ' Fotos auf dem Gerät' },
    { id: 'darstellung', icon: 'ph-sun', titel: BEREICH_TITEL.darstellung, stand: MODES.find(([m]) => m === settings.mode)?.[1] ?? 'Dunkel' },
  ];
  // Tablet quer: Übersicht und Seite nebeneinander
  const aktiv = bereich ?? (breit ? 'profil' : undefined);

  return (
    <div className={'content einst' + (breit ? ' geteilt' : '')}>
      {(breit || !aktiv) && (
        <nav className="karte einst-liste" aria-label="Bereiche der Einstellungen">
          {zeilen.map((z) => (
            <button key={z.id} className="einst-zeile" aria-current={z.id === aktiv ? 'page' : undefined} onClick={() => navigate(z.id === 'mail' ? { name: 'einstellungen', mail: true } : { name: 'einstellungen', bereich: z.id }, breit && !!bereich && z.id !== 'mail')}>
              <i className={'ph ' + z.icon} style={{ fontSize: 24 }} aria-hidden />
              <span className="zeile-text">
                <span style={{ fontSize: 18, fontWeight: 500 }}>{z.titel}</span>
                <span className={z.offen ? undefined : 'muted'} style={{ fontSize: 15, ...(z.offen ? { color: 'var(--warn-ink)' } : {}) }}>
                  {z.stand}
                </span>
              </span>
              <i className="ph ph-caret-right muted" style={{ fontSize: 20 }} aria-hidden />
            </button>
          ))}
        </nav>
      )}
      {aktiv && <div className="einst-seite">{seiten[aktiv]}</div>}
      {importDialog}
    </div>
  );
}

function Choice<T extends string>({ options, value, onPick }: { options: [T, string, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
      {options.map(([id, label, desc]) => {
        const on = value === id;
        return (
          <button
            key={id}
            onClick={() => onPick(id)}
            aria-pressed={on}
            style={{
              minHeight: 96,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 8,
              padding: '14px 16px',
              border: `${on ? '2px' : '1px'} solid ${on ? 'var(--color-accent)' : 'var(--color-divider)'}`,
              background: 'var(--field-bg)',
              color: 'var(--color-text)',
              font: 'inherit',
              textAlign: 'left',
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <span style={{ fontSize: 19, fontWeight: 500 }}>{label}</span>
            <span style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8, fontSize: 14 }}>
              <span className="muted">{desc}</span>
              <span style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{on ? '● Aktiv' : ''}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h3 style={{ paddingBottom: 10, borderBottom: 'var(--bw) solid var(--color-divider)' }}>{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = 'st-' + label.replace(/\W+/g, '-');
  return (
    <div className="field">
      <label htmlFor={id} style={{ fontWeight: 500 }}>
        {label}
      </label>
      <Eingabe id={id} className="input big" value={value} onWert={onChange} />
    </div>
  );
}

const FRISTEN: [number, string][] = [
  [7, '7 Tage'],
  [14, '14 Tage'],
  [30, '30 Tage'],
  [60, '60 Tage'],
  [90, '90 Tage'],
  [0, 'nie'],
];

/** Fotos im App-Speicher: Grösse pro Kontrolle, Löschen, Frist für gesicherte Fotos, Grenze für Mails */
function Speicher({ settings }: { settings: Settings }) {
  const toast = useToast();
  const fotos = useLiveQuery(() => db.fotos.toArray(), []) ?? [];
  const kontrollen = useLiveQuery(() => db.kontrollen.toArray(), []) ?? [];
  const projekte = useLiveQuery(() => db.projekte.toArray(), []) ?? [];
  const [frage, setFrage] = useState<string | null>(null);
  const frist = fotoFrist(settings);

  const gruppen = [...new Set(fotos.map((f) => f.gruppe))]
    .map((g) => {
      const fs = fotos.filter((f) => f.gruppe === g);
      const ks = kontrollen.filter((k) => fotoGruppe(k) === g).sort((a, b) => b.updatedAt - a.updatedAt);
      return { g, fs, k: ks[0] as Kontrolle | undefined, behalten: ks.some((k) => k.fotosBehalten), groesse: fs.reduce((n, f) => n + f.groesse, 0) };
    })
    .sort((a, b) => b.groesse - a.groesse);
  const total = fotos.reduce((n, f) => n + f.groesse, 0);
  const gesichert = fotos.filter((f) => f.gesichertAt);

  const loeschen = async (ids: string[], text: string) => {
    const alt = fotos.filter((f) => ids.includes(f.id));
    await db.fotos.bulkDelete(ids);
    setFrage(null);
    toast(text, () => db.fotos.bulkPut(alt));
  };

  return (
    <>
      <p className="muted small" style={{ margin: 0 }}>
        Fotos liegen nur auf diesem Gerät. Nach dem Senden fragt die Startseite nach der Frist, ob du sie löschen willst. Von selbst wird keines gelöscht.
      </p>
      <div className="field">
        <label htmlFor="st-frist" style={{ fontWeight: 500 }}>
          Übergebene Fotos zum Löschen vorschlagen nach
        </label>
        <select id="st-frist" className="input big" value={frist} onChange={(e) => updateSettings({ fotoFrist: Number(e.target.value) })}>
          {FRISTEN.map(([n, t]) => (
            <option key={n} value={n}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="st-grenze" style={{ fontWeight: 500 }}>
          Höchste Grösse pro Mail (MB)
        </label>
        <span className="muted" style={{ fontSize: 14 }}>
          Viele Fotos verteilt die App auf mehrere Mails, jede bis zu dieser Grösse.
        </span>
        <Eingabe
          id="st-grenze"
          className="input big"
          type="number"
          inputMode="numeric"
          min={1}
          value={String(mailGrenze(settings))}
          onWert={(v) => Number(v) > 0 && updateSettings({ mailGrenzeMb: Number(v) })}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 17 }}>
        <span>{fotos.length === 1 ? '1 Foto' : fotos.length + ' Fotos'}</span>
        <strong>{mb(total)}</strong>
      </div>
      {gruppen.map(({ g, fs, k, behalten, groesse }) => (
        <div key={g} className="speicher-zeile">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 16, fontWeight: 500 }}>{k ? [k.bk, k.bauteil].filter(Boolean).join(' · ') : 'Ohne Kontrolle'}</span>
              <span className="muted" style={{ fontSize: 14 }}>
                {[projekte.find((p) => p.id === k?.projektId)?.name, fotoStand(fs, frist, behalten)].filter(Boolean).join(' · ')}
              </span>
            </div>
            <span style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>{mb(groesse)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {k && (
              <label className="auswahl-zeile" style={{ flex: 1, minHeight: 48, border: 0, padding: 0 }}>
                <input type="checkbox" checked={behalten} onChange={(e) => behaltenSetzen(k, e.target.checked)} />
                <span>Nicht löschen</span>
              </label>
            )}
            {frage === g ? (
              <div className="del-frage" style={{ flex: '1 1 100%' }}>
                <span style={{ flex: 1, minWidth: 160, fontSize: 16, fontWeight: 500 }}>{fs.length === 1 ? 'Das Foto löschen?' : 'Die ' + fs.length + ' Fotos löschen?'}</span>
                <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(null)}>
                  Abbrechen
                </button>
                <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={() => loeschen(fs.map((f) => f.id), 'Fotos gelöscht')}>
                  Löschen
                </button>
              </div>
            ) : (
              <button className="btn btn-secondary btn-48 btn-danger" onClick={() => setFrage(g)}>
                Löschen
              </button>
            )}
          </div>
        </div>
      ))}
      {gesichert.length > 0 &&
        (frage === 'alle' ? (
          <div className="del-frage">
            <span style={{ flex: 1, minWidth: 160, fontSize: 16, fontWeight: 500 }}>Alle {gesichert.length} übergebenen Fotos löschen?</span>
            <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(null)}>
              Abbrechen
            </button>
            <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={() => loeschen(gesichert.map((f) => f.id), 'Übergebene Fotos gelöscht')}>
              Löschen
            </button>
          </div>
        ) : (
          <button className="btn btn-secondary btn-danger" style={{ height: 52, alignSelf: 'flex-start', padding: '0 18px', fontSize: 16 }} onClick={() => setFrage('alle')}>
            Alle übergebenen Fotos löschen
          </button>
        ))}
    </>
  );
}
