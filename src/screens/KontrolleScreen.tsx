import type { Kontrolle, Projekt } from '../data/model';
import { TOTAL_PUNKTE } from '../data/catalog';
import { fmtDatum } from '../lib/format';

// Platzhalter: Der Protokoll-Editor (Checkliste, Bemerkungen, Beurteilung, Visum)
// wird im nächsten Schritt aus dem Prototyp übernommen.

export function KontrolleScreen({ kontrolle, projekt }: { kontrolle: Kontrolle; projekt?: Projekt }) {
  const checked = Object.keys(kontrolle.punkte).length;
  return (
    <>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 16, padding: '10px 16px', borderBottom: 'var(--bw) solid var(--color-divider)' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <strong>{projekt?.name}</strong> · {kontrolle.objekt ? kontrolle.objekt + ' · ' : ''}
            {kontrolle.bauteil} · {projekt?.nr}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, height: 10, background: 'var(--track)', border: '1px solid var(--color-divider)' }}>
              <div style={{ height: '100%', width: (checked / TOTAL_PUNKTE) * 100 + '%', background: 'var(--ok)' }} />
            </div>
            <span className="muted" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
              {checked} von {TOTAL_PUNKTE} Punkten geprüft
            </span>
          </div>
        </div>
      </div>
      <div className="content">
        <div className="panel" style={{ gap: 12 }}>
          <strong style={{ fontSize: 19, fontWeight: 500 }}>Protokoll-Editor folgt im nächsten Schritt</strong>
          <span className="muted">
            Die Kontrolle ist angelegt und gespeichert: {kontrolle.bk}, gestartet am {fmtDatum(kontrolle.datum)} um {kontrolle.von}. Checkliste, Bemerkungen, Beurteilung, Unterschriften und PDF
            werden als Nächstes aus dem Design übernommen.
          </span>
        </div>
      </div>
    </>
  );
}
