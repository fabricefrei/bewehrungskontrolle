import { useSyncExternalStore } from 'react';

// Speicherstand für die Anzeige oben rechts: der Editor meldet, ob gerade gespeichert wird oder das Speichern scheiterte.
export type SpeicherStand = 'ok' | 'speichert' | 'fehler';

let stand: SpeicherStand = 'ok';
const hoerer = new Set<() => void>();

export function setSpeicherStand(s: SpeicherStand) {
  if (s === stand) return;
  stand = s;
  hoerer.forEach((f) => f());
}

function subscribe(cb: () => void) {
  hoerer.add(cb);
  return () => hoerer.delete(cb);
}

export function useSpeicherStand(): SpeicherStand {
  return useSyncExternalStore(subscribe, () => stand);
}

/** Meldung des Browsers, wenn ein nachgeladener Teil der App fehlt (nach einem Update der App, solange sie offen war) */
export const istLadefehler = (e: unknown) => /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String((e as Error)?.message ?? e));
