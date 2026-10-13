// Inhalte der Editor-Blöcke (Projektdaten, Datum/Zeit, Checkliste, Bemerkungen, Beurteilung)
// und die festen Abschlussblöcke (Hinweis, Visum, Ablage). Vorlage: Screen «editor» im Prototyp.

import { useId, useState } from 'react';
import { GRUPPEN, MASSNAHMEN, VERTEILER, WETTER } from '../../data/catalog';
import { betonDatumOf, gespiegelt, hatMangel, kontrolleurDefault, nachgetragen, naechsterArbeitstag, poliereOf } from '../../data/editor';
import { uid } from '../../data/db';
import type { Baustein, Ergebnis, Foto, Kontrolle, Massnahme, Pendenz, Projekt, PunktStatus, Settings, Unterschrift, Wetter } from '../../data/model';
import { bilderWaehlen, fotoVerkleinern } from '../../lib/bilder';
import { NEUE_HOEHE } from '../../lib/zeichnung';
import { Zeichenfeld } from '../../ui/Zeichenfeld';
import { fmtDatum } from '../../lib/format';
import { Bemerkungsfeld } from '../../ui/Bemerkungsfeld';
import { useToast } from '../../ui/Toast';

export type Upd = (patch: Partial<Kontrolle> | ((k: Kontrolle) => Partial<Kontrolle>)) => void;
export interface BlockProps {
  k: Kontrolle;
  p?: Projekt;
  settings: Settings;
  upd: Upd;
}

// ---------- Projektdaten ----------

export function ProjektBlock({ k, p, settings, upd }: BlockProps) {
  const kontrolleurAuto = kontrolleurDefault(settings);
  const setObjekt = (name: string) => {
    const o = p?.objekte.find((x) => x.name === name);
    upd({ objekt: name || undefined, ...(o?.polier ? { polier: o.polier } : {}) });
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="fixed-fields">
          <Fixed label="Projekt" value={p?.name} />
          <Fixed label="Projektnummer" value={p?.nr} />
          <Fixed label="Unternehmer" value={p?.unt} />
        </div>
        <span className="muted" style={{ fontSize: 13 }}>
          Aus dem Projekt. Ändern in den Projekt-Einstellungen.
        </span>
      </div>
      <div className="grid-2">
        {p?.objOn && (
          <EdField label="Objekt" pflichtLeer={!k.objekt}>
            {(id) => (
              <select id={id} className="input ed-input" value={k.objekt ?? ''} onChange={(e) => setObjekt(e.target.value)}>
                <option value="">Objekt wählen</option>
                {p.objekte
                  .filter((o) => o.name)
                  .map((o) => (
                    <option key={o.name} value={o.name}>
                      {o.name}
                    </option>
                  ))}
                {k.objekt && !p.objekte.some((o) => o.name === k.objekt) && <option value={k.objekt}>{k.objekt}</option>}
              </select>
            )}
          </EdField>
        )}
        <EdField label="Bauteil" pflichtLeer={!k.bauteil.trim()}>
          {(id) => <input id={id} className="input ed-input" value={k.bauteil} placeholder="z.B. Decke 2.OG" onChange={(e) => upd({ bauteil: e.target.value })} />}
        </EdField>
        <EdField label="Kontrolliert durch" reset={k.kontrolleur !== kontrolleurAuto && kontrolleurAuto ? () => upd({ kontrolleur: kontrolleurAuto }) : undefined}>
          {(id) => <input id={id} className="input ed-input" value={k.kontrolleur ?? ''} onChange={(e) => upd({ kontrolleur: e.target.value })} />}
        </EdField>
        {p?.planOn && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: 12 }}>
            <EdField label="Plannummer">{(id) => <input id={id} className="input ed-input" value={k.plan ?? ''} onChange={(e) => upd({ plan: e.target.value })} />}</EdField>
            <EdField label="Index">{(id) => <input id={id} className="input ed-input" value={k.planIndex ?? ''} onChange={(e) => upd({ planIndex: e.target.value })} />}</EdField>
          </div>
        )}
      </div>
    </div>
  );
}

function Fixed({ label, value }: { label: string; value?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span className="muted" style={{ fontSize: 13 }}>
        {label}
      </span>
      <span style={{ fontSize: 17 }}>{value || '–'}</span>
    </div>
  );
}

function EdField({ label, pflichtLeer, reset, children }: { label: string; pflichtLeer?: boolean; reset?: () => void; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 22 }}>
        <label htmlFor={id} className="muted" style={{ fontSize: 14 }}>
          {label}
        </label>
        {reset && (
          <button className="reset-btn" aria-label={label + ' zurücksetzen'} title="Zurücksetzen" onClick={reset}>
            ↺
          </button>
        )}
        {pflichtLeer && <span style={{ fontSize: 12, color: 'var(--bad-ink)' }}>Pflichtfeld</span>}
      </div>
      {children(id)}
    </div>
  );
}

// ---------- Datum / Zeit ----------

const WX_ICON: Record<Wetter, string> = { sonnig: 'ph-sun', bewoelkt: 'ph-cloud', regen: 'ph-cloud-rain', schnee: 'ph-snowflake' };
const wdName = (iso: string) => ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][new Date(iso + 'T12:00').getDay()];

export function ZeitBlock({ k, upd }: BlockProps) {
  const datum = k.datum ?? '';
  const beton = betonDatumOf(k);
  const morgen = datum ? naechsterArbeitstag(datum) : '';
  const betonSel = !beton ? null : beton === datum ? 'heute' : beton === morgen ? 'morgen' : 'datum';
  const morgenLabel = morgen && wdName(morgen) !== 'Montag' ? 'Morgen' : 'Montag';
  const temp = k.temp;
  const tPct = (((Math.max(-10, Math.min(40, temp ?? 10)) + 10) / 50) * 100).toFixed(1) + '%';
  const wxLabel = WETTER.find(([id]) => id === k.wetter)?.[1] ?? '–';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="zeit-grid">
        <EdField label="Datum" reset={k.datumAuto && k.datum !== k.datumAuto ? () => upd({ datum: k.datumAuto }) : undefined}>
          {(id) => <input id={id} type="date" className="input ed-input" value={datum} onChange={(e) => e.target.value && upd({ datum: e.target.value })} />}
        </EdField>
        <EdField label="Zeit" reset={k.vonAuto && k.von !== k.vonAuto ? () => upd({ von: k.vonAuto }) : undefined}>
          {(id) => <input id={id} type="time" className="input ed-input" value={k.von ?? ''} onChange={(e) => e.target.value && upd({ von: e.target.value })} />}
        </EdField>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span className="muted" style={{ fontSize: 14, minHeight: 22, display: 'flex', alignItems: 'center' }}>
            Betonierdatum · {beton ? fmtDatum(beton) : '–'}
          </span>
          <div className="seg3" role="group" aria-label="Betonierdatum">
            <button aria-pressed={betonSel === 'heute'} onClick={() => upd({ betonDatum: datum })}>
              Heute
            </button>
            <button aria-pressed={betonSel === 'morgen'} onClick={() => upd({ betonDatum: morgen })}>
              {morgenLabel}
            </button>
            <label aria-pressed={betonSel === 'datum'} className="seg-date">
              <i className="ph ph-calendar-blank" style={{ fontSize: 18 }} aria-hidden />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{betonSel === 'datum' && beton ? fmtDatum(beton).slice(0, 6) : 'Datum …'}</span>
              <input
                type="date"
                aria-label="Anderes Betonierdatum wählen"
                value={beton ?? ''}
                onChange={(e) => e.target.value && upd({ betonDatum: e.target.value })}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker();
                  } catch {
                    /* ältere Browser öffnen den Picker selbst */
                  }
                }}
              />
            </label>
          </div>
        </div>
      </div>
      {nachgetragen(k) && <div style={{ fontSize: 14, color: 'var(--warn-ink)' }}>Im PDF vermerkt: «nachgetragen am {fmtDatum(k.datumAuto)}»</div>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px 24px', flexWrap: 'wrap', paddingTop: 6 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="muted" style={{ fontSize: 14, minHeight: 22, display: 'flex', alignItems: 'center' }}>
            Witterung · {wxLabel}
          </span>
          <div className="wx" role="group" aria-label="Witterung">
            {WETTER.map(([id, label]) => (
              <button key={id} aria-label={label} title={label} aria-pressed={k.wetter === id} onClick={() => upd({ wetter: k.wetter === id ? undefined : id })}>
                <i className={'ph ' + WX_ICON[id]} style={{ fontSize: 22 }} aria-hidden />
              </button>
            ))}
          </div>
        </div>
        <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 22 }}>
            <span className="muted" style={{ fontSize: 14 }}>
              Temperatur · {temp != null ? temp + ' °C' : 'nicht erfasst'}
            </span>
            {temp != null && (
              <button className="reset-btn" aria-label="Temperatur entfernen" title="Entfernen" onClick={() => upd({ temp: undefined })}>
                ↺
              </button>
            )}
          </div>
          <div className="temp">
            <div className="temp-track" />
            {temp != null && <div className="temp-fill" style={{ width: tPct }} />}
            <div className={'temp-thumb' + (temp == null ? ' empty' : '')} style={{ left: tPct }}>
              {temp != null ? temp + '°' : '–'}
            </div>
            <input type="range" min={-10} max={40} step={1} value={temp ?? 10} aria-label="Temperatur in °C" onChange={(e) => upd({ temp: +e.target.value })} />
          </div>
          <div className="temp-scale muted">
            {[-10, 0, 10, 20, 30, 40].map((n) => (
              <span key={n}>{n < 0 ? '−' + -n : n}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Checkliste ----------

export function CheckBlock({ k, settings, upd }: BlockProps) {
  const set = (id: string, v: PunktStatus) =>
    upd((cur) => {
      const punkte = { ...cur.punkte };
      if (punkte[id] === v) delete punkte[id];
      else punkte[id] = v;
      return { punkte };
    });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {GRUPPEN.map((g) => {
        const multi = g.items.length > 1;
        const done = g.items.filter((it) => k.punkte[it.id]).length;
        return (
          <div key={g.id} style={{ display: 'flex', flexDirection: 'column' }}>
            {multi ? (
              <div className="check-head">
                <span style={{ flex: 1, fontSize: 18, fontWeight: 500 }}>{g.title}</span>
                <span className="muted" style={{ fontSize: 15 }}>
                  {done}/{g.items.length}
                </span>
              </div>
            ) : (
              <div style={{ borderBottom: 'var(--bw) solid var(--color-divider)' }} />
            )}
            {g.items.map((it) => {
              const v = k.punkte[it.id];
              return (
                <div key={it.id} className="check-item" data-punkt={it.id}>
                  <div className="check-row">
                    <div style={{ flex: '1 1 220px', minWidth: 0, opacity: v === 'nr' ? 0.5 : 1 }}>
                      <div style={{ fontSize: multi ? 17 : 18, fontWeight: multi ? 400 : 500, textDecoration: v === 'nr' ? 'line-through' : 'none' }}>{it.label}</div>
                      {it.sub && (
                        <div className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>
                          {it.sub}
                        </div>
                      )}
                      {it.bauleitung && (
                        <div className="muted" style={{ fontSize: 14 }}>
                          * Verantwortung bei der Bauleitung
                        </div>
                      )}
                    </div>
                    <div className="st-btns" role="group" aria-label={it.label}>
                      <button className="st-ok" aria-label="Kontrolliert" title="Kontrolliert" aria-pressed={v === 'ok'} onClick={() => set(it.id, 'ok')}>
                        <i className="ph ph-check" aria-hidden />
                      </button>
                      <button className="st-m" aria-label="Anmerkung" title="Anmerkung" aria-pressed={v === 'm'} onClick={() => set(it.id, 'm')}>
                        <i className="ph ph-chat-text" aria-hidden />
                      </button>
                      <button className="st-nr" aria-label="Nicht relevant" title="Nicht relevant – erscheint nicht im Protokoll" aria-pressed={v === 'nr'} onClick={() => set(it.id, 'nr')}>
                        <i className="ph ph-prohibit" aria-hidden />
                      </button>
                    </div>
                  </div>
                  {v === 'm' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0 16px' }}>
                      <Bemerkungsfeld
                        label={'Anmerkung ' + it.label}
                        value={k.bemerkungen[it.id] ?? ''}
                        chips={settings.maengel?.[it.id]}
                        onChange={(t) => upd((cur) => ({ bemerkungen: { ...cur.bemerkungen, [it.id]: t } }))}
                      />
                      <span className="muted" style={{ fontSize: 14 }}>
                        Wird in die Kontrollbemerkungen gespiegelt.
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Kontrollbemerkungen ----------

export function BemBlock({ k, upd }: BlockProps) {
  const toast = useToast();
  const mirrored = gespiegelt(k);
  const updZeile = (id: string, patch: { pos?: string; text?: string }) => upd((cur) => ({ zeilen: cur.zeilen.map((z) => (z.id === id ? { ...z, ...patch } : z)) }));
  const del = (id: string) => {
    const old = k.zeilen;
    const z = old.find((x) => x.id === id);
    upd({ zeilen: old.filter((x) => x.id !== id) });
    if (z && (z.pos.trim() || z.text.trim())) toast('Zeile gelöscht', () => upd({ zeilen: old }));
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="bem-grid bem-head">
        <span>Bauteil / Position</span>
        <span>Bemerkung</span>
        <span />
      </div>
      {mirrored.map((m) => (
        <div key={m.id} className="bem-grid bem-row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 16, fontWeight: 500 }}>{m.pos}</span>
            <span className="badge">aus Checkliste</span>
          </div>
          <span style={{ fontSize: 16, whiteSpace: 'pre-wrap' }}>{m.text}</span>
          <span />
        </div>
      ))}
      {k.zeilen.map((z) => (
        <div key={z.id} className="bem-grid bem-row" style={{ alignItems: 'start' }}>
          <input className="input ed-input" aria-label="Bauteil / Position" placeholder="z.B. Feld C–D, Achse 3" value={z.pos} onChange={(e) => updZeile(z.id, { pos: e.target.value })} />
          <Bemerkungsfeld label="Bemerkung" value={z.text} onChange={(t) => updZeile(z.id, { text: t })} />
          <button className="icon-btn danger-hover" aria-label="Zeile löschen" title="Zeile löschen" onClick={() => del(z.id)}>
            <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
          </button>
        </div>
      ))}
      {!mirrored.length && !k.zeilen.length && (
        <div className="muted" style={{ padding: '14px 0', fontSize: 15 }}>
          Noch keine Bemerkungen. Anmerkungen aus der Checkliste erscheinen hier automatisch.
        </div>
      )}
      <button className="btn btn-secondary" style={{ height: 52, alignSelf: 'flex-start', marginTop: 14, padding: '0 18px', fontSize: 16 }} onClick={() => upd((cur) => ({ zeilen: [...cur.zeilen, { id: uid(), pos: '', text: '' }] }))}>
        + Zeile
      </button>
    </div>
  );
}

// ---------- Kontrollbeurteilung ----------

const ERG: { id: Ergebnis; short: string; c: string; tint: string }[] = [
  { id: 'gruen', short: 'Stichprobenartig kontrolliert, i.O.', c: 'var(--ok)', tint: 'var(--ok-bg)' },
  { id: 'orange', short: 'Stichprobenartig kontrolliert mit Mängeln', c: 'var(--warn)', tint: 'var(--warn-bg)' },
];

export function ErgBlock({ k, p, upd }: BlockProps) {
  const pick = (id: Ergebnis) => upd((cur) => (cur.ergebnis === id ? { ergebnis: undefined } : { ergebnis: id, ...(id === 'orange' && !cur.massnahme ? { massnahme: 'beheben' as Massnahme } : {}) }));
  const setPend = (i: number, patch: Partial<Pendenz>) => upd((cur) => ({ pendenzen: cur.pendenzen.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {hatMangel(k) && <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--warn-ink)' }}>Anmerkungen in der Checkliste: «i.O.» ist nicht vorausgewählt.</div>}
      <div className="erg" role="radiogroup" aria-label="Kontrollbeurteilung">
        {ERG.map((e) => {
          const sel = k.ergebnis === e.id;
          return (
            <div key={e.id} style={{ display: 'flex', flexDirection: 'column', background: sel ? e.tint : 'var(--field-bg)' }}>
              <button role="radio" aria-checked={sel} className="erg-opt" onClick={() => pick(e.id)}>
                <span className="erg-ring" style={{ borderColor: sel ? e.c : 'var(--muted)' }}>
                  <span style={{ background: sel ? e.c : 'transparent' }} />
                </span>
                <span style={{ fontSize: 18, fontWeight: 500, lineHeight: 1.3 }}>{e.short}</span>
              </button>
              {sel && e.id === 'orange' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '0 20px 20px 62px' }}>
                  <span className="caps muted">Massnahme</span>
                  <div role="radiogroup" aria-label="Massnahme" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {MASSNAHMEN.map((m) => {
                      const on = k.massnahme === m.id;
                      return (
                        <button key={m.id} role="radio" aria-checked={on} className={'massn' + (on ? ' on' : '')} onClick={() => upd({ massnahme: m.id })}>
                          <i className={'ph ' + (on ? 'ph-check-circle' : m.icon)} style={{ fontSize: 22 }} aria-hidden />
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span className="massn-label">{m.label}</span>
                            <span className="muted" style={{ fontSize: 14, lineHeight: 1.4 }}>
                              {m.text}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12 }}>
        <div style={{ fontSize: 18, fontWeight: 500, paddingBottom: 8, borderBottom: 'var(--bw) solid var(--color-divider)' }}>Pendenzen</div>
        {k.pendenzen.length > 0 && (
          <div className="pend-grid caps muted" style={{ padding: '8px 0' }}>
            <span />
            <span>Was</span>
            <span>Wer</span>
            <span>Bis wann</span>
            <span />
          </div>
        )}
        {k.pendenzen.map((x, i) => (
          <div key={i} className="pend-grid" style={{ padding: '6px 0' }}>
            <span style={{ fontWeight: 500 }}>{i + 1}</span>
            <input className="input ed-input" aria-label={`Pendenz ${i + 1}: was`} placeholder="Was" value={x.was} onChange={(e) => setPend(i, { was: e.target.value })} />
            <input className="input ed-input" aria-label={`Pendenz ${i + 1}: wer`} placeholder="Wer" value={x.wer} onChange={(e) => setPend(i, { wer: e.target.value })} />
            <input className="input ed-input" type="date" aria-label={`Pendenz ${i + 1}: bis wann`} value={x.bis} onChange={(e) => setPend(i, { bis: e.target.value })} />
            <button className="icon-btn danger-hover" aria-label={`Pendenz ${i + 1} löschen`} onClick={() => upd((cur) => ({ pendenzen: cur.pendenzen.filter((_, j) => j !== i) }))}>
              <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
            </button>
          </div>
        ))}
        <button
          className="btn btn-secondary"
          style={{ height: 52, alignSelf: 'flex-start', marginTop: 8, padding: '0 18px', fontSize: 16 }}
          onClick={() => upd((cur) => ({ pendenzen: [...cur.pendenzen, { was: '', wer: p?.unt ?? '', bis: betonDatumOf(cur) ?? '' }] }))}
        >
          + Pendenz
        </button>
      </div>
    </div>
  );
}

// ---------- feste Abschlussblöcke ----------

export function HinweisBlock({ settings }: { settings: Settings }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, maxWidth: '70ch' }}>{settings.hinweis}</p>
      <span className="badge">In den Einstellungen bearbeitbar</span>
    </div>
  );
}

export function VisumBlock({ k, p, upd }: BlockProps) {
  const namen = poliereOf(p);
  if (k.polier && !namen.includes(k.polier)) namen.unshift(k.polier);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 28 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>
          Kontrolle durch
        </span>
        <span style={{ fontSize: 18, fontWeight: 500, minHeight: 52, display: 'flex', alignItems: 'center' }}>{k.kontrolleur || '–'}</span>
        <SigBox u={k.ing} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label htmlFor="ed-polier" className="muted" style={{ fontSize: 14, fontWeight: 500 }}>
          Polier · {p?.unt || 'Unternehmer'}
        </label>
        <input id="ed-polier" className="input ed-input" list="ed-poliere" value={k.polier ?? ''} placeholder="Name Polier" onChange={(e) => upd({ polier: e.target.value })} />
        <datalist id="ed-poliere">
          {namen.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <SigBox u={k.unt} />
      </div>
      <span className="muted" style={{ gridColumn: '1 / -1', fontSize: 14 }}>
        Unterschrieben wird in der Durchsicht mit dem Polier: «Protokoll abschliessen» → «Zur Unterschrift».
      </span>
    </div>
  );
}

function SigBox({ u }: { u?: Unterschrift }) {
  return (
    <div className="sig-box">
      {u?.img ? (
        <img src={u.img} alt="Unterschrift" style={{ maxHeight: 96, maxWidth: '100%', background: '#f3f5fe', borderRadius: 4, padding: 4 }} />
      ) : (
        <span className="muted" style={{ fontSize: 15 }}>
          {u?.status === 'abwesend' ? 'Unternehmer nicht anwesend' : u?.status === 'verweigert' ? 'Unterschrift verweigert' : 'Noch nicht unterschrieben'}
        </span>
      )}
    </div>
  );
}

export function AblageBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {VERTEILER.map((v) => (
        <div key={v} style={{ padding: '10px 0', borderBottom: '1px solid var(--color-divider)', fontSize: 16 }}>
          {v}
        </div>
      ))}
    </div>
  );
}

// ---------- eingefügte Bausteine ----------

export type BausteinProps = BlockProps & { id: string };

const updBaustein = (upd: Upd, id: string, fn: (b: Baustein) => Baustein) => upd((cur) => ({ bausteine: { ...cur.bausteine, [id]: fn(cur.bausteine?.[id] ?? {}) } }));

export function FreitextBaustein({ k, upd, id }: BausteinProps) {
  const b = k.bausteine?.[id] ?? {};
  const [zeichnen, setZeichnen] = useState(!!b.zeichnung?.striche.length);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Bemerkungsfeld label="Freitext" value={b.text ?? ''} onChange={(t) => updBaustein(upd, id, (x) => ({ ...x, text: t }))} />
      {zeichnen ? (
        <Zeichenfeld value={b.zeichnung} hoehe={NEUE_HOEHE.freitext} onChange={(z) => updBaustein(upd, id, (x) => ({ ...x, zeichnung: z }))} />
      ) : (
        <button className="btn btn-secondary" style={{ height: 48, alignSelf: 'flex-start', gap: 8, padding: '0 16px', fontSize: 15 }} onClick={() => setZeichnen(true)}>
          <i className="ph ph-pencil-simple" style={{ fontSize: 20 }} aria-hidden />
          Zeichnung hinzufügen
        </button>
      )}
    </div>
  );
}

export function SkizzeBaustein({ k, upd, id }: BausteinProps) {
  return <Zeichenfeld value={k.bausteine?.[id]?.zeichnung} hoehe={NEUE_HOEHE.skizze} onChange={(z) => updBaustein(upd, id, (x) => ({ ...x, zeichnung: z }))} />;
}

export function FotosBaustein({ k, upd, id }: BausteinProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const fotos = k.bausteine?.[id]?.fotos ?? [];
  const setFotos = (fn: (f: Foto[]) => Foto[]) => updBaustein(upd, id, (x) => ({ ...x, fotos: fn(x.fotos ?? []) }));
  const hinzu = async (kamera: boolean) => {
    const files = await bilderWaehlen({ kamera, mehrere: !kamera });
    if (!files.length) return;
    setBusy(true);
    try {
      const neu: Foto[] = [];
      for (const f of files) neu.push({ id: uid(), img: await fotoVerkleinern(f), text: '', at: Date.now() });
      setFotos((x) => [...x, ...neu]);
    } catch {
      toast('Bild konnte nicht gelesen werden');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {fotos.length > 0 && (
        <div className="fotos-grid">
          {fotos.map((f, i) => (
            <figure key={f.id} className="foto">
              <img src={f.img} alt={f.text || 'Foto ' + (i + 1)} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="input ed-input" aria-label={`Bildtext Foto ${i + 1}`} placeholder={`Foto ${i + 1} · Bildtext`} value={f.text} onChange={(e) => setFotos((x) => x.map((y) => (y.id === f.id ? { ...y, text: e.target.value } : y)))} />
                <button
                  className="icon-btn danger-hover"
                  aria-label={`Foto ${i + 1} löschen`}
                  onClick={() => {
                    const old = fotos;
                    setFotos((x) => x.filter((y) => y.id !== f.id));
                    toast('Foto gelöscht', () => setFotos(() => old));
                  }}
                >
                  <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
                </button>
              </div>
            </figure>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-secondary" disabled={busy} style={{ height: 52, gap: 8, padding: '0 18px', fontSize: 16 }} onClick={() => hinzu(true)}>
          <i className="ph ph-camera" style={{ fontSize: 20 }} aria-hidden />
          Kamera
        </button>
        <button className="btn btn-secondary" disabled={busy} style={{ height: 52, gap: 8, padding: '0 18px', fontSize: 16 }} onClick={() => hinzu(false)}>
          <i className="ph ph-image" style={{ fontSize: 20 }} aria-hidden />
          Mediathek
        </button>
        {busy && <span className="muted">Wird verkleinert …</span>}
      </div>
    </div>
  );
}
