import type { Objekt } from '../data/model';
import { SettingRow } from '../ui/Toggle2';
import { Eingabe } from '../ui/Eingabe';

// Gemeinsamer Teil von «Neues Projekt» und den Projekt-Einstellungen:
// Plannummer an/aus, Objekte an/aus, Liste Objekte + Poliere.

export interface ObjektConfig {
  planOn: boolean;
  objOn: boolean;
  objekte: Objekt[];
}

export function ObjektEditor({ value, onChange }: { value: ObjektConfig; onChange: (patch: Partial<ObjektConfig>) => void }) {
  const { objOn, objekte } = value;
  const setRow = (i: number, patch: Partial<Objekt>) => onChange({ objekte: objekte.map((o, k) => (k === i ? { ...o, ...patch } : o)) });
  const del = (i: number) => onChange({ objekte: objekte.filter((_, k) => k !== i) });
  const add = () => onChange({ objekte: [...objekte, { name: objOn ? 'Objekt ' + (objekte.length + 1) : '', polier: '' }] });

  return (
    <>
      <SettingRow title="Plannummer und Index erfassen" hint="Erscheint in den Projektdaten jeder Kontrolle." value={value.planOn} onChange={(v) => onChange({ planOn: v })} />
      <SettingRow
        title="Objekte im Protokoll"
        hint="Für Projekte mit mehreren Objekten wie Baufeldern oder Häusern. Jedes Objekt hat einen Polier."
        value={objOn}
        onChange={(v) =>
          onChange(
            v
              ? { objOn: true, objekte: (objekte.length ? objekte : [{ name: '', polier: '' }]).map((o, i) => ({ ...o, name: o.name || 'Objekt ' + (i + 1) })) }
              : { objOn: false },
          )
        }
      />
      {objOn ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr) 48px', gap: 10, fontSize: 13 }} className="muted">
            <span>Objekt</span>
            <span>Polier (unterschreibt)</span>
            <span />
          </div>
          {objekte.map((o, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr) 48px', gap: 10, alignItems: 'center' }}>
              <Eingabe className="input mid" value={o.name} onWert={(v) => setRow(i, { name: v })} aria-label="Objekt" />
              <Eingabe className="input mid" value={o.polier} placeholder="Name Polier" onWert={(v) => setRow(i, { polier: v })} aria-label="Polier" />
              <button className="x-btn" aria-label="Objekt entfernen" onClick={() => del(i)}>
                ×
              </button>
            </div>
          ))}
          <button className="btn btn-secondary btn-48" style={{ alignSelf: 'flex-start', padding: '0 16px' }} onClick={add}>
            + Objekt
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="muted" style={{ fontSize: 13 }}>
            Polier (unterschreibt die Protokolle)
          </span>
          {objekte.map((o, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,420px) 48px', gap: 10, alignItems: 'center' }}>
              <Eingabe className="input mid" value={o.polier} placeholder="Name Polier" onWert={(v) => setRow(i, { polier: v })} aria-label="Polier" />
              <button className="x-btn" aria-label="Polier entfernen" onClick={() => del(i)}>
                ×
              </button>
            </div>
          ))}
          {/* Ohne Objekte unterschreibt ein Polier (keine Auswahl beim Unterschreiben): mehrere gehören zu Objekten */}
          {objekte.length === 0 && (
            <button className="btn btn-secondary btn-48" style={{ alignSelf: 'flex-start', padding: '0 16px' }} onClick={add}>
              + Polier
            </button>
          )}
          {objekte.filter((o) => o.polier.trim()).length > 1 && (
            <span className="muted" style={{ fontSize: 14 }}>
              Verwendet wird der erste Polier. Für mehrere Poliere «Objekte im Protokoll» einschalten: jedes Objekt hat dann seinen Polier.
            </span>
          )}
        </div>
      )}
    </>
  );
}

export const cleanObjekte = (c: ObjektConfig): Objekt[] =>
  c.objekte.map((o) => ({ name: o.name.trim(), polier: o.polier.trim() })).filter((o) => (c.objOn ? o.name : o.polier));
