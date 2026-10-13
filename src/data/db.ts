import Dexie, { type EntityTable } from 'dexie';
import type { Kontrolle, Projekt, Settings } from './model';
import { HINWEIS, MAENGEL_DEFAULT } from './catalog';
import { clock, todayIso } from '../lib/format';

// Lokale Datenbank im Browser (IndexedDB). Kein Server.
export const db = new Dexie('baukontrolle') as Dexie & {
  projekte: EntityTable<Projekt, 'id'>;
  kontrollen: EntityTable<Kontrolle, 'id'>;
  settings: EntityTable<Settings, 'id'>;
};

db.version(1).stores({
  projekte: 'id, sort, nr',
  kontrollen: 'id, projektId, status, bk, updatedAt',
  settings: 'id',
});

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  name: '',
  funktion: 'Projektleiter Bauingenieur',
  kuerzel: '',
  email: '',
  firma: '',
  adresse: '',
  hinweis: HINWEIS,
  mode: 'dunkel',
  maengel: MAENGEL_DEFAULT,
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('settings')) ?? DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Settings>) {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...patch, id: 'settings' });
}

/** Nächste Protokollnummer für ein Projekt, z.B. P1002-BK-015 */
export async function nextBk(nr: string): Promise<string> {
  const prefix = nr + '-BK-';
  const all = await db.kontrollen.where('bk').startsWith(prefix).toArray();
  const max = all.reduce((m, k) => {
    const n = parseInt(k.bk.slice(prefix.length), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return prefix + String(max + 1).padStart(3, '0');
}

/** Werte beim Start einer Kontrolle: Datum und Zeit jetzt, Witterung vom letzten Protokoll desselben Tages */
export async function startWerte(): Promise<Pick<Kontrolle, 'datum' | 'von' | 'datumAuto' | 'vonAuto' | 'wetter' | 'temp'>> {
  const datum = todayIso();
  const von = clock();
  const heute = await db.kontrollen.filter((k) => k.datum === datum && k.status !== 'vorbereitet').toArray();
  const last = heute.filter((k) => k.wetter || k.temp != null).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return { datum, von, datumAuto: datum, vonAuto: von, wetter: last?.wetter, temp: last?.temp };
}

/** Browser bitten, die Daten nicht automatisch zu löschen */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** Revisionsnummer aus der Protokollnummer, z.B. «P1002-BK-014 Rev. 2» → 2 */
export const revOf = (bk: string) => Number(/ Rev\. (\d+)$/.exec(bk)?.[1] ?? 0);
export const bkBasis = (bk: string) => bk.replace(/ Rev\. \d+$/, '');

/**
 * Neue Revision als Entwurf, ohne Unterschriften. Das Original bleibt erhalten:
 * - nach dem Abschliessen («Korrigieren») bleibt es abgeschlossen,
 * - bei einem unterschriebenen Entwurf («Zurück zur Bearbeitung») wird es als unterschriebene Fassung abgelegt (Status «ersetzt»).
 */
export async function neueRevision(k: Kontrolle): Promise<Kontrolle> {
  const basis = bkBasis(k.bk);
  const alle = await db.kontrollen.where('bk').startsWith(basis).toArray();
  const n = Math.max(0, ...alle.filter((x) => bkBasis(x.bk) === basis).map((x) => revOf(x.bk))) + 1;
  const now = Date.now();
  const rev: Kontrolle = {
    ...k,
    id: uid(),
    bk: basis + ' Rev. ' + n,
    status: 'entwurf',
    revVon: k.id,
    ing: undefined,
    unt: undefined,
    bis: undefined,
    closedAt: undefined,
    sentAt: undefined,
    abschluss: undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction('rw', db.kontrollen, async () => {
    if (k.status !== 'abgeschlossen') await db.kontrollen.update(k.id, { status: 'ersetzt', bis: k.bis ?? clock(), closedAt: Date.now(), updatedAt: Date.now() });
    await db.kontrollen.add(rev);
  });
  return rev;
}
