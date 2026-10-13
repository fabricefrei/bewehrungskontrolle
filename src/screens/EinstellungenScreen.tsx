import { useEffect, useState } from 'react';
import { exportAll, importFile } from '../data/backup';
import { requestPersistence, updateSettings } from '../data/db';
import type { EditorLayout, Mode, Settings } from '../data/model';
import { fmtTimestamp } from '../lib/format';
import { pickFile, shareOrDownload } from '../lib/share';
import { useToast } from '../ui/Toast';
import { navigate } from '../ui/route';
import { bilderWaehlen, logoVerkleinern } from '../lib/bilder';

const PROFIL: [keyof Settings, string][] = [
  ['name', 'Name'],
  ['funktion', 'Funktion'],
  ['kuerzel', 'Kürzel'],
  ['email', 'Eigene E-Mail-Adresse (Empfänger)'],
];
const FIRMA: [keyof Settings, string][] = [
  ['firma', 'Firmenname'],
  ['adresse', 'Adresse (PDF-Fusszeile)'],
];
const MODES: [Mode, string, string][] = [
  ['dunkel', 'Dunkel', 'Standard, blendarm'],
  ['hell', 'Hell', 'Helle Umgebung'],
  ['sonnenlicht', 'Sonnenlicht', 'Maximaler Kontrast, dicke Linien'],
];
const LAYOUTS: [EditorLayout, string, string][] = [
  ['einspaltig', 'Einspaltig', 'Alle Blöcke untereinander, Sprungliste bei Bedarf'],
  ['geteilt', 'Geteilt', 'Sprungliste immer links sichtbar (am Handy einspaltig)'],
  ['fokus', 'Fokus', 'Ein Block aufs Mal, mit Zurück und Weiter'],
];

export function EinstellungenScreen({ settings }: { settings: Settings }) {
  const toast = useToast();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false));
  }, []);

  const set = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => updateSettings({ [k]: e.target.value });

  const doExport = async () => {
    const r = await shareOrDownload(await exportAll(), 'Sicherung Baukontrolle');
    if (r === 'cancelled') return;
    await updateSettings({ lastBackup: Date.now() });
    toast('Sicherung exportiert');
  };
  const doImport = async () => {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const r = await importFile(f);
      toast(`Importiert: ${r.projekte} Projekt(e), ${r.kontrollen} Protokoll(e)`);
    } catch (e) {
      toast('Import fehlgeschlagen: ' + (e as Error).message);
    }
  };

  return (
    <div className="content" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '36px 32px', alignContent: 'start' }}>
      <Section title="Profil">
        {PROFIL.map(([k, label]) => (
          <Field key={k} label={label} value={String(settings[k] ?? '')} onChange={set(k)} type={k === 'email' ? 'email' : 'text'} />
        ))}
        <button className="btn btn-secondary" style={{ height: 52, alignSelf: 'flex-start', padding: '0 18px', fontSize: 16, gap: 8 }} onClick={() => navigate({ name: 'einstellungen', mail: true })}>
          <i className="ph ph-paper-plane-tilt" style={{ fontSize: 20 }} aria-hidden />
          Mail an mich einrichten
        </button>
      </Section>

      <Section title="Unterschrift">
        <p className="muted small" style={{ margin: 0 }}>
          Wird in der Durchsicht mit einem Tipp ins Feld «Kontrolle durch» eingesetzt.
        </p>
        <div className="sig-box" style={{ background: '#f3f5fe', justifyContent: 'center' }}>
          {settings.unterschrift ? (
            <img src={settings.unterschrift} alt="Hinterlegte Unterschrift" style={{ maxHeight: 100, maxWidth: '100%' }} />
          ) : (
            <span style={{ color: '#595d6c', fontSize: 15 }}>Keine Unterschrift hinterlegt</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={() => navigate({ name: 'einstellungen', unterschrift: true })}>
            {settings.unterschrift ? 'Neu unterschreiben' : 'Unterschrift hinterlegen'}
          </button>
          {settings.unterschrift && (
            <button
              className="btn btn-secondary btn-danger"
              style={{ height: 52, padding: '0 18px', fontSize: 16 }}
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
      </Section>

      <Section title="Firma">
        {FIRMA.map(([k, label]) => (
          <Field key={k} label={label} value={String(settings[k] ?? '')} onChange={set(k)} />
        ))}
        <div className="field">
          <span className="field-label" style={{ fontWeight: 500 }}>
            Logo (Protokoll und PDF)
          </span>
          <div className="sig-box" style={{ background: '#ffffff', justifyContent: 'center', height: 100 }}>
            {settings.logo ? (
              <img src={settings.logo} alt="Firmenlogo" style={{ maxHeight: 80, maxWidth: '100%' }} />
            ) : (
              <span style={{ color: '#595d6c', fontSize: 15 }}>Kein Logo – im Kopf steht der Firmenname</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary"
              style={{ height: 52, padding: '0 18px', fontSize: 16 }}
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
                className="btn btn-secondary btn-danger"
                style={{ height: 52, padding: '0 18px', fontSize: 16 }}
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
        </div>
        <div className="field">
          <label htmlFor="st-hinweis">Haftungshinweis</label>
          <textarea id="st-hinweis" className="input big" value={settings.hinweis} onChange={set('hinweis')} />
        </div>
      </Section>

      <Section title="Sicherung">
        <p className="muted small" style={{ margin: 0 }}>
          Alle Daten liegen nur auf diesem Gerät. Sicherung als JSON-Datei, z.B. per Mail an dich oder in einen Cloud-Ordner. Tablet und Handy haben getrennte Daten: zum Übertragen hier exportieren und auf dem anderen Gerät importieren.
          {settings.lastBackup ? ' Letzte Sicherung: ' + fmtTimestamp(settings.lastBackup) + '.' : ' Noch keine Sicherung erstellt.'}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" style={{ height: 52, padding: '0 18px', fontSize: 16 }} onClick={doExport}>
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

      <Section title="Darstellung" wide>
        <Choice options={MODES} value={settings.mode} onPick={(mode) => updateSettings({ mode })} />
      </Section>

      <Section title="Protokoll-Editor" wide>
        <Choice options={LAYOUTS} value={settings.layout ?? 'einspaltig'} onPick={(layout) => updateSettings({ layout })} />
      </Section>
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

function Section({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 14, gridColumn: wide ? '1 / -1' : undefined }}>
      <h3 style={{ paddingBottom: 10, borderBottom: 'var(--bw) solid var(--color-divider)' }}>{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: React.ChangeEventHandler<HTMLInputElement>; type?: string }) {
  const id = 'st-' + label.replace(/\W+/g, '-');
  return (
    <div className="field">
      <label htmlFor={id} style={{ fontWeight: 500 }}>
        {label}
      </label>
      <input id={id} className="input big" type={type} value={value} onChange={onChange} />
    </div>
  );
}
