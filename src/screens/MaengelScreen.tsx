import { useState } from 'react';
import { GRUPPEN } from '../data/catalog';
import { updateSettings } from '../data/db';
import type { Settings } from '../data/model';

// Häufige Mängel pro Prüfpunkt. Stehen bei einer Anmerkung im Editor zur Auswahl.

export function MaengelScreen({ settings }: { settings: Settings }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [offen, setOffen] = useState<string | null>(null);
  const m = settings.maengel;

  const add = (id: string) => {
    const t = (drafts[id] || '').trim();
    if (!t) return;
    updateSettings({ maengel: { ...m, [id]: [...(m[id] || []), t] } });
    setDrafts({ ...drafts, [id]: '' });
  };
  const del = (id: string, i: number) => updateSettings({ maengel: { ...m, [id]: (m[id] || []).filter((_, k) => k !== i) } });

  return (
    <div className="content" style={{ gap: 16 }}>
      <p className="muted" style={{ margin: 0, fontSize: 16 }}>
        Textbausteine für Anmerkungen in der Checkliste. Prüfpunkt antippen, um sie zu ändern.
      </p>
      {/* Übersicht auf einen Blick: ein Prüfpunkt ist offen, die anderen zeigen nur die Anzahl */}
      <div className="karte">
        {GRUPPEN.flatMap((g) => g.items).map((u) => {
          const liste = m[u.id] || [];
          const auf = offen === u.id;
          return (
            <section key={u.id} className="klapp" aria-label={u.label}>
              <button className="klapp-kopf" aria-expanded={auf} onClick={() => setOffen(auf ? null : u.id)}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 500 }}>{u.label}</span>
                <span className="muted">{liste.length}</span>
                <i className={'ph ' + (auf ? 'ph-caret-up' : 'ph-caret-down')} style={{ fontSize: 20 }} aria-hidden />
              </button>
              {auf && (
                <div className="klapp-inhalt">
                  {liste.map((t, i) => (
                    <div key={i} className="mangel">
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
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
