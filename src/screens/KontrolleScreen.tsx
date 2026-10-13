import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { db, neueRevision, uid } from '../data/db';
import { TOTAL_PUNKTE } from '../data/catalog';
import {
  BAUSTEINE,
  STAND_SYM,
  alleOk,
  bausteinEinfuegen,
  bemSummary,
  blockStand,
  bloeckeOf,
  geprueft,
  hatMangel,
  moveBlock,
  offenePunkte,
  projektSummary,
  toCfg,
  unterschrieben,
  zeitSummary,
  type BlockTyp,
  type EditorBlock,
} from '../data/editor';
import type { BausteinTyp, Kontrolle, Projekt, Settings } from '../data/model';
import { useToast } from '../ui/Toast';
import { navigate } from '../ui/route';
import { BemBlock, CheckBlock, ErgBlock, FotosBaustein, FreitextBaustein, ProjektBlock, SkizzeBaustein, ZeitBlock, type BausteinProps, type BlockProps, type Upd } from './kontrolle/Bloecke';

// Protokoll-Editor. Vorlage: Screen «editor» im Prototyp, Designentscheidungen «Protokoll-Editor».
// Einspaltig, in Blöcke gegliedert. Hinweistext, Visum und Ablage erscheinen nur in Vorschau und PDF.
// Der Editor arbeitet auf einer lokalen Kopie und speichert verzögert in die Datenbank,
// damit beim Tippen nichts verloren geht und der Cursor nicht springt.

/** Lokale Kopie der Kontrolle, die verzögert gespeichert wird */
function useAutosave(initial: Kontrolle): [Kontrolle, Upd, () => Promise<unknown>] {
  const [k, setK] = useState(initial);
  const current = useRef(initial);
  const pending = useRef<Kontrolle | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return Promise.resolve();
    pending.current = null;
    return db.kontrollen.put(p);
  }, []);

  const upd = useCallback<Upd>(
    (patch) => {
      const cur = current.current;
      // Ein unterschriebener Entwurf wird nicht verändert: bearbeitet wird eine neue Revision
      if (unterschrieben(cur)) return;
      const next = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch), updatedAt: Date.now() };
      if (next.status === 'vorbereitet') next.status = 'entwurf';
      current.current = next;
      pending.current = next;
      setK(next);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 400);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return [k, upd, flush];
}

const BODY: Record<BlockTyp, (p: BausteinProps) => React.ReactNode> = {
  projekt: ProjektBlock,
  zeit: ZeitBlock,
  check: CheckBlock,
  bem: BemBlock,
  erg: ErgBlock,
  freitext: FreitextBaustein,
  skizze: SkizzeBaustein,
  fotos: FotosBaustein,
};

/** Ziehen am Griff ⠿: Zielposition aus der Zeigerhöhe bestimmen */
function useDrag(scroller: React.RefObject<HTMLDivElement | null>, onDrop: (id: string, vor: string | null) => void) {
  const [drag, setDrag] = useState<{ id: string; vor: string | null } | null>(null);
  const start = (id: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* nicht kritisch */
    }
    let vor: string | null = null;
    setDrag({ id, vor: null });
    const ziel = (y: number) => {
      const sc = scroller.current;
      if (!sc) return null;
      // Am Rand automatisch scrollen
      const r = sc.getBoundingClientRect();
      if (y < r.top + 60) sc.scrollTop -= 12;
      else if (y > r.bottom - 60) sc.scrollTop += 12;
      const blocks = [...sc.querySelectorAll<HTMLElement>('[data-block]')];
      for (const b of blocks) {
        const br = b.getBoundingClientRect();
        if (y < br.top + br.height / 2) return b.dataset.block ?? null;
      }
      return null; // ans Ende
    };
    const move = (ev: PointerEvent) => {
      vor = ziel(ev.clientY);
      setDrag({ id, vor });
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setDrag(null);
      if (vor !== id) onDrop(id, vor);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  return { drag, start };
}

export function KontrolleScreen({ kontrolle, projekt, settings }: { kontrolle: Kontrolle; projekt?: Projekt; settings: Settings }) {
  const toast = useToast();
  const [k, upd, flush] = useAutosave(kontrolle);
  const signiert = unterschrieben(k);
  const [navOpen, setNavOpen] = useState(false);
  // Projektdaten und Kontrollbemerkungen sind standardmässig zugeklappt
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => ({ projekt: !!kontrolle.bauteil.trim(), bem: true }));
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [closeAsk, setCloseAsk] = useState(false);
  const [insertAt, setInsertAt] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState<{ id: string } | null>(null);

  const bloecke = bloeckeOf(k);
  const sichtbar = bloecke.filter((b) => !b.hidden);
  const checked = geprueft(k);
  const props: BlockProps = { k, p: projekt, settings, upd };
  const setBloecke = (bl: EditorBlock[]) => upd({ bloecke: toCfg(bl) });
  const { drag, start } = useDrag(scroller, (id, vor) => {
    const rest = bloecke.filter((b) => b.id !== id);
    const b = bloecke.find((x) => x.id === id)!;
    const i = vor ? rest.findIndex((x) => x.id === vor) : rest.length;
    rest.splice(i < 0 ? rest.length : i, 0, b);
    setBloecke(rest);
  });

  // Nach dem Rendern zum gewünschten Block scrollen (er kann eben erst aufgeklappt worden sein)
  useEffect(() => {
    if (!jump || !scroller.current) return;
    const el = scroller.current.querySelector<HTMLElement>(`[data-block="${jump.id}"]`);
    if (el) scroller.current.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
  }, [jump]);

  const jumpTo = (id: string) => {
    if (bloecke.some((b) => b.id === id && b.hidden)) setBloecke(bloecke.map((b) => (b.id === id ? { ...b, hidden: false } : b)));
    setCollapsed((c) => ({ ...c, [id]: false }));
    setJump({ id });
    setNavOpen(false);
  };

  const einfuegen = (typ: BausteinTyp) => {
    const id = typ + '-' + uid().slice(0, 8);
    setBloecke(bausteinEinfuegen(bloecke, insertAt, typ, id));
    setInsertAt(null);
    setJump({ id });
  };
  const duplizieren = (b: EditorBlock) => {
    const id = b.typ + '-' + uid().slice(0, 8);
    const bl = bausteinEinfuegen(bloecke, b.id, b.typ as BausteinTyp, id).map((x) => (x.id === id ? { ...x, titel: b.titel + ' (Kopie)' } : x));
    upd((cur) => ({ bloecke: toCfg(bl), bausteine: { ...cur.bausteine, [id]: structuredClone(cur.bausteine?.[b.id] ?? {}) } }));
    setMenuFor(null);
  };
  const loeschen = (b: EditorBlock) => {
    const old = { bloecke: k.bloecke, bausteine: k.bausteine };
    const rest = { ...k.bausteine };
    delete rest[b.id];
    upd({ bloecke: toCfg(bloecke.filter((x) => x.id !== b.id)), bausteine: rest });
    setMenuFor(null);
    toast('«' + b.titel + '» gelöscht', () => upd(old));
  };
  const hide = (b: EditorBlock) => {
    const old = k.bloecke;
    setBloecke(bloecke.map((x) => (x.id === b.id ? { ...x, hidden: true } : x)));
    setMenuFor(null);
    toast('«' + b.titel + '» ausgeblendet', () => upd({ bloecke: old }));
  };

  const offen = offenePunkte(k, projekt);
  // Erst speichern, dann wechseln: der nächste Screen liest aus der Datenbank
  const wechsle = async (view: 'durchsicht' | 'pdf') => {
    await flush();
    navigate({ name: 'kontrolle', id: k.id, view });
  };
  const neueVersion = async () => {
    const rev = await neueRevision(k);
    toast('Unterschriebene Version «' + k.bk + '» gespeichert');
    navigate({ name: 'kontrolle', id: rev.id }, true);
  };

  return (
    <div className="ed">
      <div className="ed-bar">
        <button className="btn btn-secondary" onClick={() => setNavOpen(!navOpen)} aria-expanded={navOpen} aria-label="Blöcke" style={{ height: 48, gap: 8, padding: '0 14px', fontSize: 16 }}>
          <i className="ph ph-list-bullets" style={{ fontSize: 20 }} aria-hidden />
          <span className="nur-gross">Blöcke</span>
        </button>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <strong>{projekt?.name}</strong> · {projekt?.objOn && k.objekt ? k.objekt + ' · ' : ''}
            {k.bauteil || 'Bauteil offen'} · {projekt?.nr}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_PUNKTE} aria-valuenow={checked} aria-label="Geprüfte Punkte">
              <div style={{ width: (checked / TOTAL_PUNKTE) * 100 + '%' }} />
            </div>
            <span style={{ fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap' }}>
              {checked} von {TOTAL_PUNKTE} Punkten geprüft
            </span>
          </div>
        </div>
      </div>

      {signiert && (
        <div className="hint-bar" style={{ margin: 0, borderRadius: 0, borderWidth: '0 0 var(--bw)' }}>
          <i className="ph ph-signature" style={{ fontSize: 22 }} aria-hidden />
          <span style={{ flex: 1 }}>Unterschrieben. Zum Ändern wird eine neue Version ohne Unterschriften angelegt; die unterschriebene bleibt gespeichert.</span>
          <button className="btn btn-primary btn-48" onClick={neueVersion}>
            Neue Version bearbeiten
          </button>
        </div>
      )}

      <div className="ed-main">
        {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} />}
        {navOpen && (
          <nav aria-label="Sprungliste" className="jump">
            <div className="caps muted" style={{ padding: '14px 16px 8px' }}>
              Blöcke
            </div>
            {bloecke.map((b, i) => {
              const st = blockStand(b, k, projekt);
              return (
                <div key={b.id} className="jump-row">
                  <button className="jump-btn" onClick={() => jumpTo(b.id)}>
                    <span className="muted" style={{ width: 22, flex: 'none', fontSize: 14 }}>
                      {i + 1}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 500, opacity: b.hidden ? 0.5 : 1 }}>{b.titel}</span>
                    {st && (
                      <span style={{ fontSize: 16, color: STAND_SYM[st][2] }} title={STAND_SYM[st][1]}>
                        {STAND_SYM[st][0]}
                      </span>
                    )}
                  </button>
                  {b.hidden && (
                    <button className="btn btn-secondary" style={{ height: 40, marginRight: 8, padding: '0 10px', fontSize: 13 }} onClick={() => setBloecke(bloecke.map((x) => (x.id === b.id ? { ...x, hidden: false } : x)))}>
                      Einblenden
                    </button>
                  )}
                </div>
              );
            })}
          </nav>
        )}

        <div ref={scroller} className="ed-scroll" data-editor-scroller>
          <fieldset className="ed-blocks" disabled={signiert} style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 900 }}>
            {sichtbar.map((b) => {
              const i = bloecke.indexOf(b);
              const st = blockStand(b, k, projekt);
              const isCollapsed = !!collapsed[b.id];
              const summary = b.id === 'projekt' ? projektSummary(k, projekt) : b.id === 'zeit' ? zeitSummary(k) : b.id === 'bem' ? bemSummary(k) : '';
              const Body = BODY[b.typ];
              const toggle = () => setCollapsed((c) => ({ ...c, [b.id]: !isCollapsed }));
              return (
                <Fragment key={b.id}>
                  {drag && drag.vor === b.id && drag.id !== b.id && <div className="drop-line" />}
                  <section data-block={b.id} className={'block' + (drag?.id === b.id ? ' dragging' : '')} aria-label={b.titel}>
                    {/* Ein Tipp irgendwo auf die Kopfleiste klappt auf oder zu – ausser auf Griff und Menü */}
                    <div className="block-head" onClick={toggle}>
                      <span className="drag-handle" title="Ziehen zum Verschieben" aria-label={'«' + b.titel + '» verschieben'} role="button" onPointerDown={signiert ? undefined : start(b.id)} onClick={(e) => e.stopPropagation()}>
                        ⠿
                      </span>
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        {renaming === b.id ? (
                          <input
                            className="input"
                            autoFocus
                            aria-label="Titel des Blocks"
                            defaultValue={b.titel}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={(e) => {
                              setBloecke(bloecke.map((x) => (x.id === b.id ? { ...x, titel: e.target.value } : x)));
                              setRenaming(null);
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                            style={{ maxWidth: 380, minHeight: 44, fontSize: 18, background: 'var(--field-bg)' }}
                          />
                        ) : (
                          <h2 className="block-title">{b.titel}</h2>
                        )}
                        {b.pflicht && <span className="badge">Pflicht</span>}
                      </div>
                      {st && b.id !== 'zeit' && (
                        <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', color: STAND_SYM[st][2], paddingRight: 4 }}>
                          <span title={STAND_SYM[st][1]}>{STAND_SYM[st][0]}</span> <span className="nur-gross">{STAND_SYM[st][1]}</span>
                        </span>
                      )}
                      {b.id === 'check' && !hatMangel(k) && checked < TOTAL_PUNKTE && (
                        <button
                          className="btn btn-secondary"
                          title="Alle offenen Prüfpunkte als kontrolliert markieren"
                          style={{ height: 44, gap: 6, padding: '0 14px', fontSize: 15 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            upd(alleOk);
                          }}
                        >
                          <i className="ph ph-checks" style={{ fontSize: 18 }} aria-hidden />
                          Alles i.O.
                        </button>
                      )}
                      <span className="icon-btn" aria-hidden>
                        <i className={'ph ' + (isCollapsed ? 'ph-caret-down' : 'ph-caret-up')} style={{ fontSize: 22 }} />
                      </span>
                      <button
                        className="icon-btn"
                        aria-label="Block-Menü"
                        aria-expanded={menuFor === b.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuFor(menuFor === b.id ? null : b.id);
                        }}
                        style={{ fontSize: 24 }}
                      >
                        ⋯
                      </button>
                    </div>
                    {menuFor === b.id && (
                      <div className="block-menu">
                        {!b.pflicht && (
                          <button className="btn btn-secondary btn-48" onClick={() => hide(b)}>
                            Ausblenden
                          </button>
                        )}
                        {b.baustein && b.typ !== 'fotos' && (
                          <button className="btn btn-secondary btn-48" onClick={() => duplizieren(b)}>
                            Duplizieren
                          </button>
                        )}
                        <button
                          className="btn btn-secondary btn-48"
                          onClick={() => {
                            setRenaming(b.id);
                            setMenuFor(null);
                          }}
                        >
                          Titel ändern
                        </button>
                        {b.baustein && (
                          <button className="btn btn-secondary btn-48 btn-danger" onClick={() => loeschen(b)}>
                            Löschen
                          </button>
                        )}
                        <button className="btn btn-secondary btn-48" aria-label="Nach oben" title="Nach oben" disabled={i === 0} onClick={() => setBloecke(moveBlock(bloecke, b.id, -1))}>
                          <i className="ph ph-arrow-up" aria-hidden />
                        </button>
                        <button className="btn btn-secondary btn-48" aria-label="Nach unten" title="Nach unten" disabled={i === bloecke.length - 1} onClick={() => setBloecke(moveBlock(bloecke, b.id, 1))}>
                          <i className="ph ph-arrow-down" aria-hidden />
                        </button>
                      </div>
                    )}
                    {isCollapsed ? (
                      <button type="button" className="block-summary" onClick={toggle}>
                        <span className="muted" style={{ flex: 1, minWidth: 0, fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {summary || 'Zugeklappt'}
                        </span>
                        <span style={{ fontSize: 15, color: 'var(--color-accent)' }}>Bearbeiten</span>
                      </button>
                    ) : (
                      <div className="block-body">
                        <Body {...props} id={b.id} />
                      </div>
                    )}
                  </section>
                  <button type="button" className="add-baustein" onClick={() => setInsertAt(b.id)}>
                    <span style={{ fontSize: 22, lineHeight: 1 }}>+</span>Baustein
                  </button>
                </Fragment>
              );
            })}
            {drag && drag.vor === null && <div className="drop-line" />}
          </fieldset>
        </div>
      </div>

      <div className="ed-foot">
        <div className="foot-spacer" style={{ flex: 1 }} />
        <button className="btn btn-secondary" onClick={() => wechsle('pdf')} style={{ height: 56, minWidth: 130, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
          Vorschau
        </button>
        {signiert ? (
          <button className="btn btn-primary" onClick={() => wechsle('durchsicht')} style={{ height: 56, minWidth: 240, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
            Zur Durchsicht
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => setCloseAsk(true)} style={{ height: 56, minWidth: 240, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
            <span className="nur-gross">Protokoll abschliessen</span>
            <span className="nur-handy">Abschliessen</span>
          </button>
        )}
      </div>

      {insertAt && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setInsertAt(null)}>
          <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="ins-title" style={{ width: 'min(520px, 100%)', gap: 16 }}>
            <div className="dialog-title" id="ins-title">
              Baustein einfügen
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', borderTop: 'var(--bw) solid var(--color-divider)' }}>
              {(Object.keys(BAUSTEINE) as BausteinTyp[]).map((t) => (
                <button key={t} className="ins-opt" onClick={() => einfuegen(t)}>
                  <span style={{ fontSize: 18, fontWeight: 500 }}>{BAUSTEINE[t].titel}</span>
                  <span className="muted" style={{ fontSize: 15 }}>
                    {BAUSTEINE[t].beschreibung}
                  </span>
                </button>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 14 }}>
              Gilt nur für dieses Protokoll. Freitext und Skizzen erscheinen im PDF nach den Kontrollbemerkungen, Fotos auf den Folgeseiten.
            </div>
            <button className="btn btn-secondary" onClick={() => setInsertAt(null)} style={{ height: 52, alignSelf: 'flex-start', padding: '0 20px', fontSize: 17 }}>
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {closeAsk && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setCloseAsk(false)}>
          <div className="dialog big" role="dialog" aria-modal="true" aria-labelledby="close-title" style={{ width: 'min(560px, 100%)', gap: 18 }}>
            <div className="dialog-title" id="close-title">
              Protokoll abschliessen?
            </div>
            {offen.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--warn-ink)' }}>{offen.length === 1 ? '1 Punkt ist noch offen:' : offen.length + ' Punkte sind noch offen:'}</span>
                <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--color-divider)' }}>
                  {offen.map((x) => (
                    <div key={x.text} className="issue-row">
                      <span style={{ fontSize: 16 }}>{x.text}</span>
                      <button
                        className="btn btn-ghost"
                        style={{ height: 44, fontSize: 15 }}
                        onClick={() => {
                          setCloseAsk(false);
                          jumpTo(x.block);
                        }}
                      >
                        Springen ›
                      </button>
                    </div>
                  ))}
                </div>
                <span className="muted" style={{ fontSize: 14 }}>
                  Offene Prüfpunkte erscheinen im Protokoll als «nicht geprüft».
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>
                <i className="ph ph-check-circle" style={{ fontSize: 24, color: 'var(--ok-ink)' }} aria-hidden />
                Alle Felder sind ausgefüllt.
              </div>
            )}
            <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.5 }}>
              Das Protokoll öffnet sich in der Vorschau. Dort geht ihr die Punkte gemeinsam durch und unterschreibt in den vorgesehenen Feldern.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => wechsle('durchsicht')} style={{ height: 56, minWidth: 240, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
                {offen.length ? 'Trotzdem zur Unterschrift' : 'Zur Unterschrift'}
              </button>
              <button className="btn btn-secondary" onClick={() => setCloseAsk(false)} style={{ height: 56, padding: '0 20px', fontSize: 17 }}>
                Weiter bearbeiten
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
