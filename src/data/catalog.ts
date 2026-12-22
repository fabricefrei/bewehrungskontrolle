// Inhalte aus dem Claude-Design-Prototyp (design/Baukontrolle_Prototyp.html).
// Diese Texte sind die Vorlage für die Bewehrungskontrolle.

import type { Massnahme, Wetter } from './model';

export interface Pruefpunkt {
  id: string;
  label: string;
  sub?: string; // Unterpunkte, mit « · » getrennt, * = Pflicht
  bauleitung?: boolean; // Hinweis «* Verantwortung bei der Bauleitung»
}
export interface Gruppe {
  id: string;
  title: string;
  items: Pruefpunkt[];
}

export const GRUPPEN: Gruppe[] = [
  {
    id: 'u',
    title: 'Bewehrung',
    items: [
      { id: 'u1', label: 'Durchmesser, Abstände, Zulagen' },
      { id: 'u2', label: 'Stösse, Verankerungen' },
      { id: 'u3', label: 'Überdeckung, Distanzklötze, Bindedrähte' },
      { id: 'u4', label: 'Anschlussbewehrung' },
    ],
  },
  { id: 's', title: 'Schalung', items: [{ id: 's1', label: 'Schalung', bauleitung: true, sub: 'Oberfläche Arbeitsfugen / Rauigkeit · Aussparungen * · Sauberkeit / Dichtigkeit *' }] },
  {
    id: 'e',
    title: 'Statische Einlagen',
    items: [
      {
        id: 'e1',
        label: 'Statische Einlagen',
        sub: 'Querkraftdorne · Kragplattenanschlüsse · Gewi / Swif / Ancofix / Bartec etc. · Durchstanzbewehrung · Vorfabrizierte Betonstützen · Einbauteile aus Stahl · Hochbaulager',
      },
    ],
  },
  { id: 'h', title: 'Einlagen Haustechnik', items: [{ id: 'h1', label: 'Einlagen Haustechnik', bauleitung: true, sub: 'Sanitär · Lüftung · Elektro' }] },
  { id: 'a', title: 'Einlagen Abdichtung', items: [{ id: 'a1', label: 'Einlagen Abdichtung', bauleitung: true }] },
  {
    id: 'd',
    title: 'Diverses',
    items: [
      {
        id: 'd1',
        label: 'Diverses',
        sub: 'Höhenlage der Stützen/Wände · Bauteilstärken · Besondere Betonsorte / Nachbehandlung · Massnahmen infolge Witterung · Weitere Beobachtungen',
      },
    ],
  },
];

export const TOTAL_PUNKTE = GRUPPEN.reduce((n, g) => n + g.items.length, 0);

export const WETTER: [Wetter, string][] = [
  ['sonnig', 'Sonnig'],
  ['bewoelkt', 'Bewölkt'],
  ['regen', 'Regen'],
  ['schnee', 'Schnee'],
];

export const MASSNAHMEN: { id: Massnahme; label: string; icon: string; text: string }[] = [
  { id: 'beheben', label: 'Unternehmer garantiert Behebung', icon: 'ph-handshake', text: 'Der Unternehmer garantiert, dass die vom Ingenieur beanstandeten Mängel vor dem Betonieren behoben werden.' },
  { id: 'foto', label: 'Fotonachweis vor dem Betonieren', icon: 'ph-camera', text: 'Die Behebung der beanstandeten Mängel ist dem Ingenieur vor dem Betonieren mit Fotos nachzuweisen.' },
  {
    id: 'kontrolle',
    label: 'Erneute Kontrolle',
    icon: 'ph-arrow-counter-clockwise',
    text: 'Aufgrund grober Mängel und folglich zur Sicherstellung einer ordnungsgemässen Ausführung muss der Ingenieur nochmals zur Kontrolle auf die Baustelle aufgeboten werden.',
  },
];

/** Früherer Standardtext. Er gehört in kein echtes Protokoll: wo er noch gespeichert ist, gilt der Haftungshinweis als leer. */
export const HINWEIS_BEISPIEL =
  'Beispieltext für den Haftungshinweis. Jede Firma gibt ihren eigenen Text in den Einstellungen ein.';

export const VERTEILER = ['Projektordner', 'Kopie an Unternehmer (per Mail)', 'Kopie an Bauleitung (per Mail)'];

export const MAENGEL_DEFAULT: Record<string, string[]> = {
  u1: ['Zulagen gem. Plan ergänzen', 'Abstände zu gross'],
  u2: ['Stossüberlappung zu kurz', 'Verankerungslänge ungenügend'],
  u3: ['Distanzklötze ergänzen', 'Bindedrähte nachbinden', 'Überdeckung ungenügend'],
  u4: ['Anschlussbewehrung fehlt'],
  s1: ['Schalung reinigen', 'Aussparung fehlt oder falsch platziert', 'Arbeitsfuge aufrauen'],
  e1: ['Querkraftdorne fehlen', 'Kragplattenanschluss falsch eingebaut', 'Durchstanzbewehrung ergänzen'],
  h1: ['Leerrohre fehlen', 'Einlagen nicht fixiert'],
  a1: ['Fugenband fehlt oder nicht gestossen', 'Quellband ergänzen'],
  d1: ['Höhenlage korrigieren', 'Bauteilstärke abweichend'],
};

/** Tag für abgeschlossene Protokolle in der Liste */
export function ergebnisTag(erg?: string, massn?: string): [string, string, string] {
  if (erg === 'orange') {
    if (massn === 'foto') return ['! Fotonachweis', 'var(--warn-bg)', 'var(--warn-ink)'];
    if (massn === 'kontrolle') return ['! Erneute Kontrolle', 'var(--bad-bg)', 'var(--bad-ink)'];
    return ['! Behebung garantiert', 'var(--warn-bg)', 'var(--warn-ink)'];
  }
  return ['✓ i.O.', 'var(--ok-bg)', 'var(--ok-ink)'];
}
