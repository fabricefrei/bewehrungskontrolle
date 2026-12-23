import { useEffect, useRef, useState } from 'react';

// Einfaches Hash-Routing. Damit funktioniert die Android-Zurück-Taste wie erwartet.
export type Route =
  | { name: 'projekte' }
  | { name: 'projekt'; id: string; settings?: boolean }
  | { name: 'kontrolle'; id: string; view?: KontrollView }
  | { name: 'maengel' }
  | { name: 'einstellungen'; unterschrift?: boolean; mail?: boolean; bereich?: EinstBereich };

/** Unterseiten der Einstellungen */
export const EINST_BEREICHE = ['profil', 'firma', 'sicherung', 'fotos', 'darstellung'] as const;
export type EinstBereich = (typeof EINST_BEREICHE)[number];
export const BEREICH_TITEL: Record<EinstBereich, string> = {
  profil: 'Profil und Unterschrift',
  firma: 'Firma und Logo',
  sicherung: 'Sicherung',
  fotos: 'Fotos und Speicher',
  darstellung: 'Darstellung',
};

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
    case 'einstellungen': {
      if (parts[1] === 'unterschrift') return { name: 'einstellungen', unterschrift: true };
      if (parts[1] === 'mail') return { name: 'einstellungen', mail: true };
      const bereich = EINST_BEREICHE.find((b) => b === parts[1]);
      return { name: 'einstellungen', ...(bereich ? { bereich } : {}) };
    }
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
      return '#/einstellungen' + (r.unterschrift ? '/unterschrift' : r.mail ? '/mail' : r.bereich ? '/' + r.bereich : '');
    default:
      return `#/${r.name}`;
  }
}

// Jeder Eintrag der App merkt sich den Weg dorthin («spur»). So kann «Zurück» gezielt zu einem früheren Screen springen,
// statt nur einen Schritt zurück (z.B. «Zum Projekt» nach dem Abschliessen: danach führt «Projekte» zu den Projekten).
const spurJetzt = (): string[] => (Array.isArray(history.state?.spur) ? history.state.spur : [location.hash || '#/']);

// --- Dialoge im Verlauf ---
// Ein offener Dialog (oder die Liste «Inhalt») belegt einen eigenen Eintrag im Verlauf, mit der gleichen Adresse.
// So schliesst die Zurück-Taste zuerst den Dialog, statt den Screen darunter zu verlassen.

interface DialogEintrag {
  id: number;
  schliessen: () => void;
}
const dialoge: DialogEintrag[] = [];
let dialogNr = 0;
let abbau: number | undefined; // geplantes Entfernen des Eintrags, nachdem ein Dialog über einen Knopf geschlossen wurde
let nachZurueck: (() => void) | null = null;
// Ein Schritt zurück ist ausgelöst, aber noch nicht angekommen (history.go wirkt verzögert). In dieser Zeit darf kein
// zweiter ausgelöst werden, sonst landet man einen Screen zu weit hinten.
let unterwegs: number | undefined;
const angekommen = () => {
  window.clearTimeout(unterwegs);
  unterwegs = undefined;
};
function gehe(schritte: number) {
  window.clearTimeout(unterwegs);
  unterwegs = window.setTimeout(angekommen, 2000); // Auffangnetz, falls kein popstate kommt
  history.go(schritte);
}

/** Liegt zuoberst im Verlauf der Eintrag eines Dialogs? */
const dialogOben = () => history.state?.dialog != null;

window.addEventListener('popstate', () => {
  angekommen();
  const weiter = nachZurueck;
  if (weiter) {
    nachZurueck = null;
    return weiter();
  }
  const oben = dialoge[dialoge.length - 1];
  if (oben && history.state?.dialog !== oben.id) oben.schliessen();
});

const eintragen = (id: number) => history.pushState({ ...history.state, spur: spurJetzt(), dialog: id }, '');

function dialogOeffnen(d: DialogEintrag) {
  dialoge.push(d);
  // Folgt ein Dialog direkt auf einen anderen, übernimmt er dessen Eintrag
  if (abbau != null && dialogOben()) {
    window.clearTimeout(abbau);
    abbau = undefined;
    history.replaceState({ ...history.state, dialog: d.id }, '');
  } else eintragen(d.id);
}

function dialogSchliessen(d: DialogEintrag) {
  dialoge.splice(dialoge.indexOf(d), 1);
  if (history.state?.dialog !== d.id) return; // über die Zurück-Taste geschlossen, oder navigate() hat den Eintrag übernommen
  // Erst nach einem allfälligen Screen-Wechsel im gleichen Zug: dieser übernimmt den Eintrag des Dialogs
  abbau = window.setTimeout(() => {
    abbau = undefined;
    if (unterwegs == null && history.state?.dialog === d.id) gehe(-1);
  });
}

/**
 * Solange «offen» gilt, schliesst die Zurück-Taste (über «onZurueck») statt den Screen zu verlassen.
 * Lässt «onZurueck» den Dialog offen (Rückfrage bei Eingaben), ruft er die gelieferte Funktion auf: dann gilt die Taste ein weiteres Mal.
 */
export function useZurueckTaste(offen: boolean, onZurueck: () => void): () => void {
  const fn = useRef(onZurueck);
  fn.current = onZurueck;
  const eintrag = useRef<DialogEintrag | null>(null);
  useEffect(() => {
    if (!offen) return;
    const d: DialogEintrag = { id: ++dialogNr, schliessen: () => fn.current() };
    eintrag.current = d;
    dialogOeffnen(d);
    return () => dialogSchliessen(d);
  }, [offen]);
  return () => {
    if (eintrag.current && history.state?.dialog !== eintrag.current.id) eintragen(eintrag.current.id);
  };
}

export function navigate(r: Route, replace = false) {
  // Der Eintrag eines Dialogs liegt über dem Screen: zum Ersetzen des Screens zuerst dorthin zurück
  if (unterwegs != null || (replace && dialogOben())) {
    nachZurueck = () => navigate(r, replace);
    if (unterwegs == null) gehe(-1);
    return;
  }
  const h = href(r);
  const spur = spurJetzt();
  // Ein State markiert Einträge, die die App selbst angelegt hat: dorthin führt «Zurück» per history.back()
  // (replace übernimmt den bisherigen State, sonst führte «Zurück» aus der App hinaus)
  if (replace) history.replaceState({ ...history.state, spur: [...spur.slice(0, -1), h] }, '', h);
  // Aus einem Dialog heraus übernimmt der neue Screen dessen Eintrag
  else history[dialogOben() ? 'replaceState' : 'pushState']({ app: true, spur: [...spur, h] }, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Zurück zum letzten Vorkommen von «ziel» im Verlauf der App, sonst gezielt dorthin (ersetzt den aktuellen Eintrag) */
export function goBack(ziel: Route) {
  if (unterwegs != null) {
    nachZurueck = () => goBack(ziel);
    return;
  }
  const spur = spurJetzt();
  const i = spur.length > 1 ? spur.lastIndexOf(href(ziel), spur.length - 2) : -1;
  if (history.state?.app && i >= 0) gehe(i - (spur.length - 1) - (dialogOben() ? 1 : 0));
  else navigate(ziel, true);
}

/** Einen Schritt zurück (dorthin, woher man kam); ohne Verlauf der App gezielt zu «sonst» */
export function zurueck(sonst: Route) {
  if (history.state?.app && spurJetzt().length > 1) gehe(dialogOben() ? -2 : -1);
  else navigate(sonst, true);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    // Gleiche Adresse (Dialog auf oder zu): gleiches Objekt, damit nichts neu geladen wird
    const on = () => setRoute((alt) => (href(alt) === href(parseHash(location.hash)) ? alt : parseHash(location.hash)));
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);
  return route;
}
