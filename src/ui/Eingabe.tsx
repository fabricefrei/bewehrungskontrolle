import { useState } from 'react';

// Textfelder, die direkt in die Datenbank schreiben (Einstellungen, Projekt).
// Der gespeicherte Wert kommt erst nach dem Schreiben zurück. Übernähme das Feld ihn sofort, spränge der Cursor
// beim Ändern mitten im Text ans Ende. Darum gilt beim Tippen der eigene Stand; der gespeicherte erst ohne Fokus.

function usePuffer(value: string, onWert: (v: string) => void) {
  const [lokal, setLokal] = useState(value);
  const [fokus, setFokus] = useState(false);
  const [vorher, setVorher] = useState(value);
  if (value !== vorher) {
    setVorher(value);
    if (!fokus) setLokal(value);
  }
  return {
    value: lokal,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setLokal(e.target.value);
      onWert(e.target.value);
    },
    onFocus: () => setFokus(true),
    onBlur: () => setFokus(false),
  };
}

type Ohne<T> = Omit<T, 'value' | 'onChange' | 'onFocus' | 'onBlur'>;

export function Eingabe({ value, onWert, ...rest }: Ohne<React.InputHTMLAttributes<HTMLInputElement>> & { value: string; onWert: (v: string) => void }) {
  return <input {...rest} {...usePuffer(value, onWert)} />;
}

export function Textbereich({ value, onWert, ...rest }: Ohne<React.TextareaHTMLAttributes<HTMLTextAreaElement>> & { value: string; onWert: (v: string) => void }) {
  return <textarea {...rest} {...usePuffer(value, onWert)} />;
}
