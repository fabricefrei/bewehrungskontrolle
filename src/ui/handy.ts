import { useSyncExternalStore } from 'react';

// Handy-Format: schmaler als 600 px (Hochformat). Passt zu den CSS-Regeln @media (max-width: 600px) in app.css.
const QUERY = '(max-width: 600px)';

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

export function useHandy(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
}
