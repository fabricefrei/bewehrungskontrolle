import { useEffect, useState } from 'react';

// Einfaches Hash-Routing. Damit funktioniert die Android-Zurück-Taste wie erwartet.
export type Route =
  | { name: 'projekte' }
  | { name: 'projekt'; id: string; settings?: boolean }
  | { name: 'kontrolle'; id: string }
  | { name: 'maengel' }
  | { name: 'einstellungen' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'projekt':
      return parts[1] ? { name: 'projekt', id: decodeURIComponent(parts[1]), settings: parts[2] === 'einstellungen' } : { name: 'projekte' };
    case 'kontrolle':
      return parts[1] ? { name: 'kontrolle', id: decodeURIComponent(parts[1]) } : { name: 'projekte' };
    case 'maengel':
      return { name: 'maengel' };
    case 'einstellungen':
      return { name: 'einstellungen' };
    default:
      return { name: 'projekte' };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'projekt':
      return `#/projekt/${encodeURIComponent(r.id)}${r.settings ? '/einstellungen' : ''}`;
    case 'kontrolle':
      return `#/kontrolle/${encodeURIComponent(r.id)}`;
    case 'projekte':
      return '#/';
    default:
      return `#/${r.name}`;
  }
}

export function navigate(r: Route, replace = false) {
  const h = href(r);
  if (replace) history.replaceState(null, '', h);
  else history.pushState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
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
