import { useEffect, useRef, useState } from 'react';
import type { Zeichnung } from '../data/model';
import { useHandy } from './handy';
import { FARBEN, PLATZ, zeichneAlles, zeichneStrich } from '../lib/zeichnung';

// Zeichenfläche für Skizzen. Vorlage: Bemerkungsfeld (Zeichenmodus) im Prototyp.
// Mit dem Stift (oder der Maus) zeichnen; der Finger scrollt die Seite. Ohne Stift: «Finger» einschalten (am Handy von Anfang an ein).
// Sobald ein Stift zeichnet, gilt der Finger wieder nur zum Scrollen (sonst zeichnet der Handballen mit).

type Strich = Zeichnung['striche'][number];

export function Zeichenfeld({ value, hoehe, onChange }: { value?: Zeichnung; hoehe: number; onChange: (z: Zeichnung) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const z = useRef<Zeichnung>(value ?? { hoehe, striche: [] });
  const [tool, setTool] = useState({ farbe: FARBEN[0][0], breite: 2, radierer: false });
  const handy = useHandy();
  const [fingerWahl, setFinger] = useState<boolean | null>(null);
  const finger = fingerWahl ?? handy;
  const fingerRef = useRef(finger);
  fingerRef.current = finger;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [, rerender] = useState(0);

  const redraw = () => {
    const c = canvas.current;
    if (!c) return;
    const w = c.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr);
    c.height = Math.round(c.clientHeight * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    zeichneAlles(ctx, z.current, w);
  };
  const commit = () => {
    onChangeRef.current({ hoehe: z.current.hoehe, striche: z.current.striche });
    rerender((n) => n + 1);
  };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(redraw);
    ro.observe(c);
    let cur: Strich | null = null;
    let pid: number | null = null;
    const pt = (e: PointerEvent): [number, number, number] => {
      const r = c.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5];
    };
    const down = (e: PointerEvent) => {
      if (cur || (e.pointerType === 'touch' && !fingerRef.current)) return; // Finger scrollt
      if (e.pointerType === 'pen' && fingerRef.current) setFinger(false);
      e.preventDefault();
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* nicht kritisch */
      }
      pid = e.pointerId;
      const t = toolRef.current;
      cur = { farbe: t.farbe, breite: t.breite, ...(t.radierer ? { radierer: true } : {}), punkte: [pt(e)] };
      z.current = { ...z.current, striche: [...z.current.striche, cur] };
      const ctx = c.getContext('2d');
      if (ctx) zeichneStrich(ctx, cur, c.clientWidth);
    };
    const move = (e: PointerEvent) => {
      if (!cur || e.pointerId !== pid) return;
      e.preventDefault();
      const from = cur.punkte.length;
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const ev of evs.length ? evs : [e]) cur.punkte.push(pt(ev));
      const ctx = c.getContext('2d');
      if (ctx) zeichneStrich(ctx, cur, c.clientWidth, from);
    };
    const up = (e: PointerEvent) => {
      if (!cur || e.pointerId !== pid) return;
      cur = null;
      pid = null;
      commit();
    };
    // Auf Android scrollt auch der Stift die Seite (touch-action gilt für Finger und Stift). Läuft ein Strich,
    // wird das Scrollen dieser Berührung unterbunden; der Finger (kein Strich) scrollt weiterhin.
    // Am echten Tablet noch zu bestätigen: im Test-Browser lässt sich Stift-Scrollen nicht nachstellen.
    const keinScroll = (e: TouchEvent) => {
      if (cur && e.cancelable) e.preventDefault();
    };
    c.addEventListener('touchstart', keinScroll, { passive: false });
    c.addEventListener('touchmove', keinScroll, { passive: false });
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return () => {
      ro.disconnect();
      c.removeEventListener('touchstart', keinScroll);
      c.removeEventListener('touchmove', keinScroll);
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
  }, []);

  const leer = !z.current.striche.length;
  return (
    <div className={'zeichenfeld' + (finger ? ' finger' : '')}>
      <div className="zf-tools">
        {FARBEN.map(([c, label]) => (
          <button key={c} aria-label={label} aria-pressed={!tool.radierer && tool.farbe === c} className="zf-tool" onClick={() => setTool({ ...tool, farbe: c, radierer: false })}>
            <span style={{ width: 20, height: 20, background: c }} />
          </button>
        ))}
        <span className="zf-sep" />
        <button aria-label="Dünn" aria-pressed={!tool.radierer && tool.breite === 2} className="zf-tool" onClick={() => setTool({ ...tool, breite: 2, radierer: false })}>
          <span style={{ width: 20, height: 2, background: 'var(--color-text)' }} />
        </button>
        <button aria-label="Dick" aria-pressed={!tool.radierer && tool.breite === 5} className="zf-tool" onClick={() => setTool({ ...tool, breite: 5, radierer: false })}>
          <span style={{ width: 20, height: 5, background: 'var(--color-text)' }} />
        </button>
        <button aria-pressed={tool.radierer} className="zf-tool zf-text" onClick={() => setTool({ ...tool, radierer: !tool.radierer })}>
          Radierer
        </button>
        <button aria-label="Mit Finger zeichnen" aria-pressed={finger} title="Mit dem Finger zeichnen statt scrollen" className="zf-tool zf-text" onClick={() => setFinger(!finger)}>
          Finger
        </button>
        <button
          className="zf-tool zf-text"
          disabled={leer}
          onClick={() => {
            z.current = { ...z.current, striche: z.current.striche.slice(0, -1) };
            redraw();
            commit();
          }}
        >
          ↶ Rückgängig
        </button>
        <button
          className="zf-tool zf-text"
          onClick={() => {
            z.current = { ...z.current, hoehe: z.current.hoehe + PLATZ };
            commit();
          }}
        >
          + Platz
        </button>
      </div>
      <div className="zf-flaeche" style={{ aspectRatio: `1 / ${z.current.hoehe}` }}>
        <canvas ref={canvas} aria-label="Zeichenfläche" />
        {leer && <span className="zf-hint">{finger ? 'Mit Finger oder Stift zeichnen · daneben wischen scrollt' : 'Mit dem Stift zeichnen · Finger scrollt'}</span>}
      </div>
    </div>
  );
}
