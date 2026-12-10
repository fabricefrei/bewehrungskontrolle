import { useState, type ReactNode } from 'react';
import { importSicherung, leseSicherung, type ImportVorschau } from '../data/backup';
import { fmtTimestamp } from '../lib/format';
import { pickFile } from '../lib/share';
import { useToast } from './Toast';

// Import einer Sicherung oder eines Projekts. Würde etwas überschrieben, fragt ein Dialog nach;
// die Einstellungen des Geräts (Name, Unterschrift, Farbmodus) bleiben, ausser man wählt es anders.

export function useImport(): [starten: () => Promise<void>, dialog: ReactNode] {
  const toast = useToast();
  const [v, setV] = useState<ImportVorschau | null>(null);
  const [mitEinst, setMitEinst] = useState(false);

  const ausfuehren = async (vv: ImportVorschau, einstellungen: boolean) => {
    try {
      const r = await importSicherung(vv, { einstellungen });
      toast(`Importiert: ${r.projekte} Projekt(e), ${r.kontrollen} Protokoll(e)`);
    } catch (e) {
      toast('Import fehlgeschlagen: ' + (e as Error).message);
    }
    setV(null);
  };

  const starten = async () => {
    const f = await pickFile('application/json,.json');
    if (!f) return;
    try {
      const vv = await leseSicherung(f);
      if (!vv.rueckfrage) return await ausfuehren(vv, true);
      setMitEinst(false);
      setV(vv);
    } catch (e) {
      toast('Import fehlgeschlagen: ' + (e as Error).message);
    }
  };

  const dialog = v && (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setV(null)}>
      <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="imp-title" style={{ width: 'min(560px, 100%)', gap: 18 }}>
        <div className="dialog-title" id="imp-title">
          Sicherung importieren?
        </div>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
          {v.exportedAt ? 'Sicherung vom ' + fmtTimestamp(Date.parse(v.exportedAt)) + ': ' : ''}
          {v.projekte} Projekt(e), {v.kontrollen} Protokoll(e).
          {v.ueberschreibt > 0 && (
            <>
              {' '}
              <strong>{v.ueberschreibt === 1 ? '1 Eintrag gibt es auf diesem Gerät schon; er wird' : v.ueberschreibt + ' Einträge gibt es auf diesem Gerät schon; sie werden'} durch den Stand der Sicherung ersetzt.</strong>
            </>
          )}
        </p>
        {v.einstellungen && (
          <button role="checkbox" aria-checked={mitEinst} className="checkbox" onClick={() => setMitEinst(!mitEinst)}>
            <span className="checkbox-box">{mitEinst && <i className="ph ph-check" aria-hidden />}</span>
            <span style={{ textAlign: 'left' }}>Auch die Einstellungen übernehmen (Name, Firma, Unterschrift, Häufige Mängel)</span>
          </button>
        )}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => ausfuehren(v, mitEinst)} style={{ height: 56, minWidth: 200, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
            Importieren
          </button>
          <button className="btn btn-secondary" onClick={() => setV(null)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
            Abbrechen
          </button>
        </div>
      </div>
    </div>
  );
  return [starten, dialog];
}
