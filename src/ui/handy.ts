import { useSyncExternalStore } from 'react';

// Formate: passen zu den CSS-Regeln @media (max-width: 600px) und @media (min-width: 1000px) in app.css.
const medium = (query: string) => {
  const subscribe = (cb: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  };
  return () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
};

/** Handy-Format: schmaler als 600 px (Hochformat) */
export const useHandy = medium('(max-width: 600px)');

/** Tablet quer oder PC: Platz für eine Liste neben dem Inhalt */
export const useBreit = medium('(min-width: 1000px)');
