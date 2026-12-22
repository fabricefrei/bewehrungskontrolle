import { useState } from 'react';

// Textfelder, die direkt in die Datenbank schreiben (Einstellungen, Projekt).
// Der gespeicherte Wert kommt erst nach dem Schreiben zurück. Übernähme das Feld ihn sofort, spränge der Cursor
// beim Ändern mitten im Text ans Ende. Darum gilt beim Tippen der eigene Stand; der gespeicherte erst ohne Fokus.

interface Regeln {
  pflicht?: boolean; // leer wird nicht gespeichert; beim Verlassen gilt wieder der Wert vom Anfang
  sauber?: (v: string) => string; // unzulässige Zeichen gleich beim Tippen entfernen
}

function usePuffer(value: string, onWert: (v: string) => void, { pflicht, sauber }: Regeln) {
  const [lokal, setLokal] = useState(value);
  const [fokus, setFokus] = useState(false);
  const [anfang, setAnfang] = useState(value);
  const [vorher, setVorher] = useState(value);
  if (value !== vorher) {
    setVorher(value);
    if (!fokus) setLokal(value);
  }
  return {
    value: lokal,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const v = sauber ? sauber(e.target.value) : e.target.value;
      setLokal(v);
      if (!pflicht || v.trim()) onWert(v);
    },
    onFocus: () => {
      setFokus(true);
      setAnfang(value);
    },
    onBlur: () => {
      setFokus(false);
      if (pflicht && !lokal.trim()) {
        setLokal(anfang);
        onWert(anfang);
      }
    },
  };
}

type Ohne<T> = Omit<T, 'value' | 'onChange' | 'onFocus' | 'onBlur'>;
type Feld = { value: string; onWert: (v: string) => void } & Regeln;

export function Eingabe({ value, onWert, pflicht, sauber, ...rest }: Ohne<React.InputHTMLAttributes<HTMLInputElement>> & Feld) {
  return <input {...rest} {...usePuffer(value, onWert, { pflicht, sauber })} />;
}

export function Textbereich({ value, onWert, pflicht, sauber, ...rest }: Ohne<React.TextareaHTMLAttributes<HTMLTextAreaElement>> & Feld) {
  return <textarea {...rest} {...usePuffer(value, onWert, { pflicht, sauber })} />;
}
