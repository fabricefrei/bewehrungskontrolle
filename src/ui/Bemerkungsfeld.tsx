import { useState } from 'react';
import type { Zeichnung } from '../data/model';
import { NEUE_HOEHE } from '../lib/zeichnung';
import { Zeichenfeld } from './Zeichenfeld';

// Bemerkungsfeld (Vorlage: «Bemerkungsfeld-v2», Variante «umschalter» im Prototyp).
// Text: Diktieren über die Tastatur des Geräts (z.B. FUTO Keyboard). Chips hängen einen häufigen Mangel als Satz an.
// Mit «onZeichnung» gibt es oben rechts den Umschalter Text / Zeichnen.

export function Bemerkungsfeld({
  value,
  onChange,
  chips,
  placeholder = 'Schreiben, tippen oder diktieren',
  label,
  zeichnung,
  onZeichnung,
}: {
  value: string;
  onChange: (v: string) => void;
  chips?: string[];
  placeholder?: string;
  label?: string;
  zeichnung?: Zeichnung;
  onZeichnung?: (z: Zeichnung) => void;
}) {
  const [modus, setModus] = useState<'text' | 'zeichnen'>(() => (!value && zeichnung?.striche.length ? 'zeichnen' : 'text'));
  const add = (c: string) => onChange(value.trim() ? value.replace(/\s*$/, '') + ' ' + c + '.' : c + '.');
  const umschalter = !!onZeichnung;
  return (
    <div className="bemerkung">
      {modus === 'text' && !!chips?.length && (
        <div className="chips">
          {chips.map((c) => (
            <button key={c} type="button" className="chip" onClick={() => add(c)}>
              + {c}
            </button>
          ))}
        </div>
      )}
      <div className={'bem-feld' + (umschalter ? ' mit-umschalter' : '')}>
        {umschalter && (
          <div className="bem-umschalter" role="group" aria-label="Eingabeart">
            <button type="button" aria-label="Textmodus" aria-pressed={modus === 'text'} onClick={() => setModus('text')}>
              <i className="ph ph-text-t" aria-hidden />
            </button>
            <button type="button" aria-label="Zeichenmodus" aria-pressed={modus === 'zeichnen'} onClick={() => setModus('zeichnen')}>
              <i className="ph ph-pencil-simple" aria-hidden />
            </button>
          </div>
        )}
        {modus === 'text' ? (
          <textarea className="bem-text" value={value} rows={3} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <Zeichenfeld value={zeichnung} hoehe={NEUE_HOEHE.freitext} onChange={(z) => onZeichnung?.(z)} />
        )}
      </div>
    </div>
  );
}
