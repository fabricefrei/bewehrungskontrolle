import { useState } from 'react';
import { GRUPPEN } from '../data/catalog';
import { updateSettings } from '../data/db';
import type { Settings } from '../data/model';

// Häufige Mängel pro Prüfpunkt. Stehen bei einer Anmerkung im Editor zur Auswahl.

export function MaengelScreen({ settings }: { settings: Settings }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const m = settings.maengel;

  const add = (id: string) => {
    const t = (drafts[id] || '').trim();
    if (!t) return;
    updateSettings({ maengel: { ...m, [id]: [...(m[id] || []), t] } });
    setDrafts({ ...drafts, [id]: '' });
  };
  const del = (id: string, i: number) => updateSettings({ maengel: { ...m, [id]: (m[id] || []).filter((_, k) => k !== i) } });

  return (
    <div className="content">
      <p className="muted" style={{ margin: 0, fontSize: 16, maxWidth: '70ch' }}>
        Pro Rubrik der Checkliste. Bei einer Anmerkung stehen diese Texte zur Auswahl und müssen nicht neu geschrieben werden.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32, maxWidth: 760 }}>
        {GRUPPEN.map((g) => (
          <section key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ paddingBottom: 10, borderBottom: 'var(--bw) solid var(--color-divider)' }}>{g.title}</h3>
            {g.items.map((u) => (
              <div key={u.id} style={{ display: 'flex', flexDirection: 'column' }}>
                {g.items.length > 1 && (
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '4px 0 6px' }}>
                    <span style={{ fontSize: 17, fontWeight: 500 }}>{u.label}</span>
                    <span className="muted" style={{ fontSize: 14 }}>
                      {(m[u.id] || []).length}
                    </span>
                  </div>
                )}
                {(m[u.id] || []).map((t, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 48px', gap: 8, alignItems: 'center', minHeight: 52, borderBottom: '1px solid var(--color-divider)' }}>
                    <span style={{ fontSize: 16 }}>{t}</span>
                    <button className="x-btn" aria-label={'Entfernen: ' + t} onClick={() => del(u.id, i)}>
                      <i className="ph ph-x ph-i" aria-hidden />
                    </button>
                  </div>
                ))}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 8, paddingTop: 10 }}>
                  <input
                    className="input mid"
                    value={drafts[u.id] || ''}
                    placeholder="Neuer Mangel"
                    aria-label={'Neuer Mangel für ' + u.label}
                    onChange={(e) => setDrafts({ ...drafts, [u.id]: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && add(u.id)}
                  />
                  <button className="btn btn-secondary btn-48" style={{ padding: '0 16px' }} onClick={() => add(u.id)}>
                    <i className="ph ph-plus" style={{ fontSize: 18 }} aria-hidden />
                    Hinzufügen
                  </button>
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
