import { useState, type ReactNode } from 'react';
import { importSetup, importSicherung, leseDatei, type ImportVorschau } from '../data/backup';
import { fmtTimestamp } from '../lib/format';
import { pickFile } from '../lib/share';
import { useToast } from './Toast';

// Import einer Datei der App: Sicherung, Projekt-Datei oder Setup-Datei (die Datei sagt selbst, was sie ist).
// Würde etwas überschrieben, fragt ein Dialog nach; die Einstellungen des Geräts (Name, Unterschrift, Farbmodus)
// bleiben, ausser man wählt es anders. Eine Setup-Datei ersetzt die Firmenangaben: immer mit Rückfrage.

const KNOPF = { height: 56, padding: '0 20px' };

export function useImport(): [starten: () => Promise<void>, dialog: ReactNode] {
  const toast = useToast();
  const [v, setV] = useState<ImportVorschau | null>(null);
  const [mitEinst, setMitEinst] = useState(false);

  const ausfuehren = async (vv: ImportVorschau, einstellungen: boolean) => {
    try {
      if (vv.art === 'setup') {
        await importSetup(vv.setup);
        toast('Setup importiert' + (vv.setup.firma ? ': ' + vv.setup.firma : ''));
      } else {
        const r = await importSicherung(vv, { einstellungen });
        toast(`Importiert: ${r.projekte} Projekt(e), ${r.kontrollen} Protokoll(e)`);
      }
    } catch (e) {
      toast('Import fehlgeschlagen: ' + (e as Error).message);
    }
    setV(null);
  };

  const starten = async () => {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const vv = await leseDatei(f);
      if (!vv.rueckfrage) return await ausfuehren(vv, true);
      setMitEinst(false);
      setV(vv);
    } catch (e) {
      toast('Import fehlgeschlagen: ' + (e as Error).message);
    }
  };

  const knoepfe = v && (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      <button className="btn btn-primary" onClick={() => ausfuehren(v, mitEinst)} style={{ ...KNOPF, minWidth: 200, justifyContent: 'flex-start', fontSize: 18 }}>
        Importieren
      </button>
      <button className="btn btn-secondary" onClick={() => setV(null)} style={{ ...KNOPF, fontSize: 17 }}>
        Abbrechen
      </button>
    </div>
  );

  const dialog = v && (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setV(null)}>
      <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="imp-title" style={{ width: 'min(560px, 100%)', gap: 18 }}>
        {v.art === 'setup' ? (
          <>
            <div className="dialog-title" id="imp-title">
              Setup-Datei importieren?
            </div>
            {v.setup.logo && (
              <div className="logo-box">
                <img src={v.setup.logo} alt="Logo aus der Datei" />
              </div>
            )}
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
              {v.setup.firma ? <strong>{v.setup.firma}</strong> : 'Setup-Datei'}
              {v.setup.exportedAt && !Number.isNaN(Date.parse(v.setup.exportedAt)) ? ' · Stand ' + fmtTimestamp(Date.parse(v.setup.exportedAt)) : ''}
              <br />
              Enthält: {setupInhalt(v.setup).join(', ') || 'keine Angaben'}.
            </p>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
              Diese Angaben ersetzen die Firmenangaben auf diesem Gerät. Dein Name, deine Unterschrift und deine Mail-Adresse bleiben. Bereits abgeschlossene Protokolle ändern sich nicht.
            </p>
            {knoepfe}
          </>
        ) : (
          <>
            <div className="dialog-title" id="imp-title">
              {v.art === 'projekt' ? 'Projekt importieren?' : 'Sicherung importieren?'}
            </div>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
              {v.exportedAt ? (v.art === 'projekt' ? 'Projekt-Datei vom ' : 'Sicherung vom ') + fmtTimestamp(Date.parse(v.exportedAt)) + ': ' : ''}
              {v.projekte} Projekt(e), {v.kontrollen} Protokoll(e).
              {v.ueberschreibt > 0 && (
                <>
                  {' '}
                  <strong>{v.ueberschreibt === 1 ? '1 Eintrag gibt es auf diesem Gerät schon; er wird' : v.ueberschreibt + ' Einträge gibt es auf diesem Gerät schon; sie werden'} durch den Stand der Datei ersetzt.</strong>
                </>
              )}
            </p>
            {v.einstellungen && (
              <button role="checkbox" aria-checked={mitEinst} className="checkbox" onClick={() => setMitEinst(!mitEinst)}>
                <span className="checkbox-box">{mitEinst && <i className="ph ph-check" aria-hidden />}</span>
                <span style={{ textAlign: 'left' }}>Auch die Einstellungen übernehmen (Name, Firma, Unterschrift, Häufige Mängel)</span>
              </button>
            )}
            {knoepfe}
          </>
        )}
      </div>
    </div>
  );
  return [starten, dialog];
}

/** Was eine Setup-Datei mitbringt, in Worten */
function setupInhalt(s: Extract<ImportVorschau, { art: 'setup' }>['setup']): string[] {
  const maengel = Object.values(s.maengel ?? {}).reduce((n, l) => n + l.length, 0);
  return [s.firma && 'Firmenname', s.adresse && 'Adresse', s.hinweis && 'Haftungshinweis', s.logo && 'Logo', maengel > 0 && `Häufige Mängel (${maengel})`].filter((x): x is string => !!x);
}
