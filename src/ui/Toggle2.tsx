export function Toggle2({ value, onChange, labels = ['Aus', 'An'] }: { value: boolean; onChange: (v: boolean) => void; labels?: [string, string] }) {
  return (
    <div className="toggle2" role="group">
      <button className={!value ? 'on' : ''} aria-pressed={!value} onClick={() => onChange(false)}>
        {labels[0]}
      </button>
      <button className={value ? 'on' : ''} aria-pressed={value} onClick={() => onChange(true)}>
        {labels[1]}
      </button>
    </div>
  );
}

export function SettingRow({ title, hint, value, onChange }: { title: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting-row">
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <strong>{title}</strong>
        <span className="muted" style={{ fontSize: 14 }}>
          {hint}
        </span>
      </span>
      <Toggle2 value={value} onChange={onChange} />
    </div>
  );
}
