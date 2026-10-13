import { useEffect, useState } from 'react';

// Einfaches Hash-Routing. Damit funktioniert die Android-Zurück-Taste wie erwartet.
export type Route =
  | { name: 'projekte' }
  | { name: 'projekt'; id: string; settings?: boolean }
  | { name: 'kontrolle'; id: string; view?: KontrollView }
  | { name: 'maengel' }
  | { name: 'einstellungen'; unterschrift?: boolean; mail?: boolean };

/** Editor (Standard), Durchsicht mit Unterschriftsfeldern, Unterschrift Ingenieur bzw. Polier */
export type KontrollView = 'durchsicht' | 'sign-ing' | 'sign-unt' | 'pdf';
const VIEW_PATH: Record<KontrollView, string> = { durchsicht: 'durchsicht', pdf: 'pdf', 'sign-ing': 'unterschrift/ing', 'sign-unt': 'unterschrift/unt' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'projekt':
      return parts[1] ? { name: 'projekt', id: decodeURIComponent(parts[1]), settings: parts[2] === 'einstellungen' } : { name: 'projekte' };
    case 'kontrolle': {
      if (!parts[1]) return { name: 'projekte' };
      const rest = parts.slice(2).join('/');
      const view = (Object.keys(VIEW_PATH) as KontrollView[]).find((v) => VIEW_PATH[v] === rest);
      return { name: 'kontrolle', id: decodeURIComponent(parts[1]), ...(view ? { view } : {}) };
    }
    case 'maengel':
      return { name: 'maengel' };
    case 'einstellungen':
      return parts[1] === 'unterschrift' ? { name: 'einstellungen', unterschrift: true } : parts[1] === 'mail' ? { name: 'einstellungen', mail: true } : { name: 'einstellungen' };
    default:
      return { name: 'projekte' };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'projekt':
      return `#/projekt/${encodeURIComponent(r.id)}${r.settings ? '/einstellungen' : ''}`;
    case 'kontrolle':
      return `#/kontrolle/${encodeURIComponent(r.id)}${r.view ? '/' + VIEW_PATH[r.view] : ''}`;
    case 'projekte':
      return '#/';
    case 'einstellungen':
      return r.unterschrift ? '#/einstellungen/unterschrift' : r.mail ? '#/einstellungen/mail' : '#/einstellungen';
    default:
      return `#/${r.name}`;
  }
}

export function navigate(r: Route, replace = false) {
  const h = href(r);
  // Ein State markiert Einträge, die die App selbst angelegt hat: dorthin führt «Zurück» per history.back()
  // (replace übernimmt den bisherigen State, sonst führte «Zurück» aus der App hinaus)
  if (replace) history.replaceState(history.state, '', h);
  else history.pushState({ app: true }, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Zurück zum vorherigen Screen der App, sonst gezielt zur angegebenen Route */
export function goBack(fallback: Route) {
  if (history.state?.app) history.back();
  else navigate(fallback, true);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);
  return route;
}
