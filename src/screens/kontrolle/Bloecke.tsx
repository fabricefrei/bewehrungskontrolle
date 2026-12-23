// Inhalte der Editor-Blöcke (Projektdaten, Datum/Zeit, Checkliste, Bemerkungen, Beurteilung) und der Bausteine.
// Vorlage: Screen «editor» im Prototyp. Hinweistext, Visum und Ablage gibt es nur in Vorschau und PDF.

import { useId, useRef, useState } from 'react';
import { GRUPPEN, MASSNAHMEN, WETTER } from '../../data/catalog';
import { anmerkungenOf, betonDatumOf, gespiegelt, hatMangel, kontrolleurDefault, nachgetragen, naechsterArbeitstag, widerspruch, zeileVoll } from '../../data/editor';
import { uid } from '../../data/db';
import type { AnmerkungsZeile, Baustein, BemerkungsZeile, Ergebnis, Kontrolle, Projekt, PunktStatus, Settings, Wetter } from '../../data/model';
import { NEUE_HOEHE } from '../../lib/zeichnung';
import { Zeichenfeld } from '../../ui/Zeichenfeld';
import { fmtDatum } from '../../lib/format';
import { Bemerkungsfeld } from '../../ui/Bemerkungsfeld';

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
    // Der Polier folgt dem Objekt; hat es keinen, bleibt keiner vom vorherigen Objekt stehen
    upd({ objekt: name || undefined, polier: o?.polier || undefined });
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
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <button className="temp-step" aria-label="Kälter" onClick={() => upd({ temp: Math.max(-10, (temp ?? 11) - 1) })}>
            −
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
          <div className="temp">
            <div className="temp-track" />
            {temp != null && <div className="temp-fill" style={{ width: tPct }} />}
            <div className={'temp-thumb' + (temp == null ? ' empty' : '')} style={{ left: tPct }}>
              {temp != null ? temp + '°' : '–'}
            </div>
            <input type="range" min={-10} max={40} step={1} value={temp ?? 10} aria-label="Temperatur in °C" onChange={(e) => upd({ temp: +e.target.value })} />
            <TempGriff onWert={(t) => upd({ temp: t })} />
          </div>
          <div className="temp-scale muted">
            {[-10, 0, 10, 20, 30, 40].map((n) => (
              <span key={n}>{n < 0 ? '−' + -n : n}</span>
            ))}
          </div>
          </div>
          <button className="temp-step" aria-label="Wärmer" onClick={() => upd({ temp: Math.min(40, (temp ?? 9) + 1) })}>
            +
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Bedienfläche über dem Regler. Der Schieberegler des Browsers springt schon beim Berühren: wer über ihn hinweg scrollte, setzte eine Temperatur.
 * Hier zählt erst ein Tipp oder waagrechtes Ziehen; beim senkrechten Wischen übernimmt der Browser das Scrollen (pointercancel).
 */
function TempGriff({ onWert }: { onWert: (t: number) => void }) {
  const zug = useRef<{ x: number; y: number; aktiv: boolean } | null>(null);
  const setze = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Links und rechts ragt die Fläche je 26 px über die Skala hinaus
    const anteil = (e.clientX - r.left - 26) / (r.width - 52);
    onWert(Math.round(-10 + Math.max(0, Math.min(1, anteil)) * 50));
  };
  return (
    <div
      className="temp-griff"
      onPointerDown={(e) => {
        zug.current = { x: e.clientX, y: e.clientY, aktiv: false };
      }}
      onPointerMove={(e) => {
        const z = zug.current;
        if (!z) return;
        const dx = Math.abs(e.clientX - z.x);
        if (!z.aktiv && dx > 6 && dx > Math.abs(e.clientY - z.y)) {
          z.aktiv = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        if (z.aktiv) setze(e);
      }}
      onPointerUp={(e) => {
        const z = zug.current;
        zug.current = null;
        if (z && (z.aktiv || Math.abs(e.clientY - z.y) < 6)) setze(e);
      }}
      onPointerCancel={() => {
        zug.current = null;
      }}
    />
  );
}

// ---------- Checkliste ----------

export function CheckBlock({ k, settings, upd }: BlockProps) {
  // Stichworte zum Prüfpunkt nur auf Wunsch (Knopf «i»), damit die Liste ruhig bleibt
  const [info, setInfo] = useState<string | null>(null);
  const set = (id: string, v: PunktStatus) =>
    upd((cur) => {
      const punkte = { ...cur.punkte };
      if (punkte[id] === v) delete punkte[id];
      else punkte[id] = v;
      return { punkte };
    });
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {GRUPPEN.map((g) => {
        const multi = g.items.length > 1;
        const done = g.items.filter((it) => k.punkte[it.id]).length;
        return (
          <div key={g.id} style={{ display: 'flex', flexDirection: 'column' }}>
            {multi && (
              <div className="check-head">
                <span style={{ flex: 1, fontSize: 18, fontWeight: 500 }}>{g.title}</span>
                <span className="muted" style={{ fontSize: 15 }}>
                  {done}/{g.items.length}
                </span>
              </div>
            )}
            {g.items.map((it) => {
              const v = k.punkte[it.id];
              return (
                <div key={it.id} className="check-item" data-punkt={it.id}>
                  <div className="check-row">
                    <div className="check-text" style={{ opacity: v === 'nr' ? 0.7 : 1 }}>
                      <span style={{ fontSize: 17, fontWeight: 500, textDecoration: v === 'nr' ? 'line-through' : 'none' }}>{it.label}</span>
                      {(it.sub || it.bauleitung) && (
                        <button className="icon-btn" aria-label={'Angaben zu ' + it.label} aria-expanded={info === it.id} onClick={() => setInfo(info === it.id ? null : it.id)}>
                          <i className="ph ph-info" aria-hidden />
                        </button>
                      )}
                    </div>
                    <div className="st-btns" role="group" aria-label={it.label}>
                      {/* Symbol mit Wort darunter: ohne Beschriftung muss man die Bedeutung kennen */}
                      <button className="st-ok" aria-label="Kontrolliert" title="Kontrolliert, in Ordnung" aria-pressed={v === 'ok'} onClick={() => set(it.id, 'ok')}>
                        <i className="ph ph-check" aria-hidden />
                        <span aria-hidden>i.O.</span>
                      </button>
                      <button className="st-m" aria-label="Anmerkung" title="Anmerkung oder Mangel erfassen" aria-pressed={v === 'm'} onClick={() => set(it.id, 'm')}>
                        <i className="ph ph-chat-text" aria-hidden />
                        <span aria-hidden>Anmerkung</span>
                      </button>
                      <button className="st-nr" aria-label="Nicht relevant" title="Nicht relevant bei dieser Kontrolle" aria-pressed={v === 'nr'} onClick={() => set(it.id, 'nr')}>
                        <i className="ph ph-prohibit" aria-hidden />
                        <span aria-hidden>entfällt</span>
                      </button>
                    </div>
                  </div>
                  {info === it.id && (
                    <div className="check-info">
                      {it.sub && (
                        <ul>
                          {it.sub.split(' · ').map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      )}
                      {/* Der Stern bezieht sich auf die Stichworte darüber */}
                      {it.bauleitung && <span>{it.sub?.includes('*') ? '* ' : ''}Verantwortung bei der Bauleitung</span>}
                    </div>
                  )}
                  {v === 'm' && <Anmerkungen k={k} punkt={it.id} label={it.label} chips={settings.maengel?.[it.id]} upd={upd} />}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Anmerkungen zu einem Prüfpunkt: je Bemerkung eine Zeile (Text oder Skizze). Im Protokoll mit Punkt untereinander. */
function Anmerkungen({ k, punkt, label, chips, upd }: { k: Kontrolle; punkt: string; label: string; chips?: string[]; upd: Upd }) {
  const [frage, setFrage] = useState<string | null>(null);
  const liste = anmerkungenOf(k, punkt);
  // Ohne Anmerkung steht eine leere Zeile bereit; sie wird beim ersten Eintrag gespeichert
  const zeilen: AnmerkungsZeile[] = liste.length ? liste : [{ id: punkt + '-1', text: '' }];
  const setListe = (fn: (l: AnmerkungsZeile[]) => AnmerkungsZeile[]) => upd((cur) => ({ anmerkungen: { ...cur.anmerkungen, [punkt]: fn(anmerkungenOf(cur, punkt)) } }));
  const setZeile = (id: string, patch: Partial<AnmerkungsZeile>) =>
    setListe((l) => (l.some((z) => z.id === id) ? l.map((z) => (z.id === id ? { ...z, ...patch } : z)) : [...l, { id, text: '', ...patch }]));
  const neueZeile = (text = '') => setListe((l) => [...(l.length ? l : zeilen), { id: uid(), text }]);
  // Häufiger Mangel: füllt die letzte leere Zeile, sonst neue Zeile
  const chip = (c: string) => {
    const letzte = zeilen[zeilen.length - 1];
    if (!zeileVoll(letzte)) setZeile(letzte.id, { text: c + '.' });
    else neueZeile(c + '.');
  };
  const entfernen = (id: string) => {
    setListe((l) => l.filter((z) => z.id !== id));
    setFrage(null);
  };
  return (
    <div className="anm" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 0 16px' }}>
      {!!chips?.length && (
        <div className="chips">
          {chips.map((c) => (
            <button key={c} type="button" className="chip" onClick={() => chip(c)}>
              + {c}
            </button>
          ))}
        </div>
      )}
      {zeilen.map((z, i) => (
        <div key={z.id} className="anm-zeile">
          {zeilen.length > 1 && <span className="anm-punkt" aria-hidden>•</span>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Bemerkungsfeld label={`Anmerkung ${i + 1} ${label}`} value={z.text} onChange={(t) => setZeile(z.id, { text: t })} zeichnung={z.zeichnung} onZeichnung={(zz) => setZeile(z.id, { zeichnung: zz })} />
          </div>
          {(zeilen.length > 1 || zeileVoll(z)) && (
            <button className="icon-btn danger-hover" aria-label="Anmerkung löschen" title="Anmerkung löschen" style={frage === z.id ? { color: 'var(--bad-ink)' } : undefined} onClick={() => (zeileVoll(z) ? setFrage(frage === z.id ? null : z.id) : entfernen(z.id))}>
              <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
            </button>
          )}
          {frage === z.id && (
            <div className="del-frage">
              <span style={{ flex: 1, minWidth: 180, fontSize: 16, fontWeight: 500 }}>Diese Anmerkung löschen?</span>
              <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(null)}>
                Abbrechen
              </button>
              <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={() => entfernen(z.id)}>
                Löschen
              </button>
            </div>
          )}
        </div>
      ))}
      <button className="btn btn-secondary" style={{ height: 48, alignSelf: 'flex-start', padding: '0 16px', fontSize: 15 }} disabled={!zeileVoll(zeilen[zeilen.length - 1])} onClick={() => neueZeile()}>
        + Anmerkung
      </button>
    </div>
  );
}

// ---------- Kontrollbemerkungen ----------

export function BemBlock({ k, upd }: BlockProps) {
  const [frage, setFrage] = useState<string | null>(null);
  const mirrored = gespiegelt(k);
  const updZeile = (id: string, patch: Partial<BemerkungsZeile>) => upd((cur) => ({ zeilen: cur.zeilen.map((z) => (z.id === id ? { ...z, ...patch } : z)) }));
  const entfernen = (id: string) => {
    upd((cur) => ({ zeilen: cur.zeilen.filter((x) => x.id !== id) }));
    setFrage(null);
  };
  // Leere Zeilen werden direkt entfernt, sonst wird nachgefragt
  const del = (z: BemerkungsZeile) => (z.pos.trim() || z.text.trim() || z.zeichnung?.striche.length ? setFrage(frage === z.id ? null : z.id) : entfernen(z.id));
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {m.zeilen.length === 0 && <span style={{ fontSize: 16 }}>Ohne Bemerkung</span>}
            {m.zeilen.map((z) => (
              <span key={z.id} className={m.zeilen.length > 1 ? 'anm-gespiegelt punkt' : 'anm-gespiegelt'} style={{ fontSize: 16, whiteSpace: 'pre-wrap' }}>
                {z.text}
                {z.zeichnung && <span className="muted"> {z.text ? '· ' : ''}mit Skizze</span>}
              </span>
            ))}
          </div>
          <span />
        </div>
      ))}
      {k.zeilen.map((z) => (
        <div key={z.id} className="bem-grid bem-row" style={{ alignItems: 'start' }}>
          <input className="input ed-input" aria-label="Bauteil / Position" placeholder="z.B. Feld C–D, Achse 3" value={z.pos} onChange={(e) => updZeile(z.id, { pos: e.target.value })} />
          <Bemerkungsfeld label="Bemerkung" value={z.text} onChange={(t) => updZeile(z.id, { text: t })} zeichnung={z.zeichnung} onZeichnung={(zz) => updZeile(z.id, { zeichnung: zz })} />
          <button className="icon-btn danger-hover" aria-label="Zeile löschen" title="Zeile löschen" style={frage === z.id ? { color: 'var(--bad-ink)' } : undefined} onClick={() => del(z)}>
            <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
          </button>
          {frage === z.id && (
            <div className="del-frage">
              <span style={{ flex: 1, minWidth: 180, fontSize: 16, fontWeight: 500 }}>Diese Zeile löschen?</span>
              <button className="btn btn-ghost" style={{ height: 48, fontSize: 15 }} onClick={() => setFrage(null)}>
                Abbrechen
              </button>
              <button className="btn btn-secondary btn-danger" style={{ height: 48, fontSize: 15 }} onClick={() => entfernen(z.id)}>
                Löschen
              </button>
            </div>
          )}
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
  { id: 'gruen', short: 'Stichprobenartig kontrolliert, i.O.', c: 'var(--ok-ink)', tint: 'var(--ok-bg)' },
  { id: 'orange', short: 'Stichprobenartig kontrolliert mit Mängeln', c: 'var(--warn-ink)', tint: 'var(--warn-bg)' },
];

export function ErgBlock({ k, upd }: BlockProps) {
  // Ein Tipp auf die gewählte Beurteilung hebt sie auf. Ist sie nur ein Vorschlag aus der Checkliste, bestätigt der Tipp sie.
  // Die Massnahme wählt man bewusst: sie wird nie vorausgewählt.
  const pick = (id: Ergebnis) => upd((cur) => (cur.ergebnis === id && !cur.ergebnisAuto ? { ergebnis: undefined } : { ergebnis: id, ergebnisAuto: undefined }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {k.ergebnisAuto && (
        <div className="muted" style={{ fontSize: 15 }}>
          Vorschlag aus der Checkliste{hatMangel(k) ? ' (Anmerkungen vorhanden)' : ' (alles i.O.)'}. Bei Bedarf ändern{k.ergebnis === 'orange' && !k.massnahme ? '; die Massnahme bitte wählen' : ''}.
        </div>
      )}
      {widerspruch(k) && (
        <div role="status" style={{ fontSize: 15, color: 'var(--warn-ink)' }}>
          Die Checkliste enthält Anmerkungen. Stimmt «i.O.» trotzdem?
        </div>
      )}
      {!k.ergebnisAuto && k.ergebnis === 'orange' && !k.massnahme && (
        <div role="status" style={{ fontSize: 15, color: 'var(--warn-ink)' }}>
          Bitte noch die Massnahme wählen.
        </div>
      )}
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
                <div className="erg-massn">
                  <span className="caps muted">Massnahme</span>
                  <div role="radiogroup" aria-label="Massnahme" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {MASSNAHMEN.map((m) => {
                      const on = k.massnahme === m.id;
                      return (
                        <button key={m.id} role="radio" aria-checked={on} className={'massn' + (on ? ' on' : '')} onClick={() => upd({ massnahme: m.id, ergebnisAuto: undefined })}>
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

    </div>
  );
}

// ---------- eingefügte Bausteine ----------

export type BausteinProps = BlockProps & { id: string };

const updBaustein = (upd: Upd, id: string, fn: (b: Baustein) => Baustein) => upd((cur) => ({ bausteine: { ...cur.bausteine, [id]: fn(cur.bausteine?.[id] ?? {}) } }));

export function FreitextBaustein({ k, upd, id }: BausteinProps) {
  const b = k.bausteine?.[id] ?? {};
  return (
    <Bemerkungsfeld
      label="Freitext"
      value={b.text ?? ''}
      onChange={(t) => updBaustein(upd, id, (x) => ({ ...x, text: t }))}
      zeichnung={b.zeichnung}
      onZeichnung={(z) => updBaustein(upd, id, (x) => ({ ...x, zeichnung: z }))}
    />
  );
}

export function SkizzeBaustein({ k, upd, id }: BausteinProps) {
  return <Zeichenfeld value={k.bausteine?.[id]?.zeichnung} hoehe={NEUE_HOEHE.skizze} onChange={(z) => updBaustein(upd, id, (x) => ({ ...x, zeichnung: z }))} />;
}
