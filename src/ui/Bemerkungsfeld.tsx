// Textfeld für Bemerkungen. Diktieren über die Tastatur des Geräts (z.B. FUTO Keyboard).
// Chips hängen einen häufigen Mangel als Satz an.

export function Bemerkungsfeld({
  value,
  onChange,
  chips,
  placeholder = 'Schreiben, tippen oder diktieren',
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  chips?: string[];
  placeholder?: string;
  label?: string;
}) {
  const add = (c: string) => onChange(value.trim() ? value.replace(/\s*$/, '') + ' ' + c + '.' : c + '.');
  return (
    <div className="bemerkung">
      {!!chips?.length && (
        <div className="chips">
          {chips.map((c) => (
            <button key={c} type="button" className="chip" onClick={() => add(c)}>
              + {c}
            </button>
          ))}
        </div>
      )}
      <textarea className="bem-text" value={value} rows={3} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
