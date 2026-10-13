import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { segment, zeichne, type Strich } from '../lib/signatur';

// Zeichenfläche für Unterschriften (Pointer Events).
// Handballen-Erkennung: Sobald ein Stift erkannt wurde, werden Berührungen mit dem Finger ignoriert.

export interface SignaturPadApi {
  striche: () => Strich[];
  rueckgaengig: () => void;
  loeschen: () => void;
}

export function SignaturPad({ ref, onChange }: { ref?: Ref<SignaturPadApi>; onChange?: (anzahl: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const striche = useRef<Strich[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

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
    zeichne(ctx, striche.current, w);
  };

  useImperativeHandle(ref, () => ({
    striche: () => striche.current,
    rueckgaengig: () => {
      striche.current = striche.current.slice(0, -1);
      redraw();
      onChangeRef.current?.(striche.current.length);
    },
    loeschen: () => {
      striche.current = [];
      redraw();
      onChangeRef.current?.(0);
    },
  }));

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    redraw();
    const ro = new ResizeObserver(redraw);
    ro.observe(c);

    let cur: Strich | null = null;
    let pointerId: number | null = null;
    let stiftErkannt = false;

    const pt = (e: PointerEvent): [number, number, number] => {
      const r = c.getBoundingClientRect();
      // Ohne Druckinformation melden Browser 0.5 (gedrückt) bzw. 0
      const druck = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width, druck];
    };
    const draw = (from: number) => {
      const ctx = c.getContext('2d');
      if (ctx && cur) segment(ctx, cur, from, c.clientWidth);
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'pen') stiftErkannt = true;
      else if (e.pointerType === 'touch' && stiftErkannt) return; // Handballen
      if (cur) return; // schon ein Strich aktiv (zweiter Finger)
      e.preventDefault();
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* nicht kritisch */
      }
      pointerId = e.pointerId;
      cur = [pt(e)];
      striche.current = [...striche.current, cur];
      draw(0);
    };
    const move = (e: PointerEvent) => {
      if (!cur || e.pointerId !== pointerId) return;
      e.preventDefault();
      const from = cur.length;
      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const ev of events.length ? events : [e]) cur.push(pt(ev));
      draw(from);
    };
    const up = (e: PointerEvent) => {
      if (!cur || e.pointerId !== pointerId) return;
      cur = null;
      pointerId = null;
      onChangeRef.current?.(striche.current.length);
    };

    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return () => {
      ro.disconnect();
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
  }, []);

  return <canvas ref={canvas} className="sig-canvas" aria-label="Unterschriftsfeld" />;
}
