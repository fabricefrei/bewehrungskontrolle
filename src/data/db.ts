import Dexie, { type EntityTable } from 'dexie';
import type { FotoDatei, Kontrolle, Projekt, Settings } from './model';
import { HINWEIS, MAENGEL_DEFAULT } from './catalog';
import { clock, todayIso } from '../lib/format';

// Lokale Datenbank im Browser (IndexedDB). Kein Server.
export const db = new Dexie('baukontrolle') as Dexie & {
  projekte: EntityTable<Projekt, 'id'>;
  kontrollen: EntityTable<Kontrolle, 'id'>;
  settings: EntityTable<Settings, 'id'>;
  fotos: EntityTable<FotoDatei, 'id'>;
};

db.version(1).stores({
  projekte: 'id, sort, nr',
  kontrollen: 'id, projektId, status, bk, updatedAt',
  settings: 'id',
});
// Version 2: Fotos als eigene Dateien (nicht mehr Teil des Protokolls). Alte Fotos-Bausteine werden übernommen.
db.version(2)
  .stores({ fotos: 'id, gruppe, at' })
  .upgrade(async (tx) => {
    for (const k of await tx.table<Kontrolle, string>('kontrollen').toArray()) {
      const m = fotosAusBausteinen(k);
      if (!m) continue;
      await tx.table<Kontrolle, string>('kontrollen').put(m.k);
      await tx.table<FotoDatei, string>('fotos').bulkPut(m.fotos);
    }
  });

/** Schlüssel der Fotos einer Kontrolle; Revisionen übernehmen ihn */
export const fotoGruppe = (k: Pick<Kontrolle, 'id' | 'fotoGruppe'>) => k.fotoGruppe ?? k.id;

function dataUrlBlob(src: string): Blob {
  const typ = /^data:([^;,]+)/.exec(src)?.[1] ?? 'image/jpeg';
  const bin = atob(src.slice(src.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: typ });
}

/** Ältere Daten: Fotos aus «Fotos»-Bausteinen herauslösen. null, wenn es keine gibt. */
export function fotosAusBausteinen(k: Kontrolle): { k: Kontrolle; fotos: FotoDatei[] } | null {
  const alt = (k.bloecke ?? []).filter((c) => (c.typ as string) === 'fotos');
  if (!alt.length) return null;
  const fotos: FotoDatei[] = [];
  const bausteine = { ...k.bausteine };
  for (const c of alt) {
    for (const f of bausteine[c.id]?.fotos ?? []) {
      const blob = dataUrlBlob(f.img);
      fotos.push({ id: uid(), gruppe: fotoGruppe(k), blob, typ: blob.type, groesse: blob.size, vorschau: f.img, at: f.at });
    }
    delete bausteine[c.id];
  }
  return { k: { ...k, bloecke: k.bloecke!.filter((c) => (c.typ as string) !== 'fotos'), bausteine }, fotos };
}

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

/**
 * Neue Kontrolle mit der nächsten Protokollnummer des Projekts anlegen, z.B. P1002-BK-015.
 * Nummer und Eintrag entstehen in einer Transaktion (kein doppeltes Vergeben bei zwei schnellen Tipps).
 * Das Projekt merkt sich die höchste Nummer: die Nummer eines gelöschten Protokolls wird nicht neu vergeben.
 */
export async function kontrolleAnlegen(projekt: Projekt, daten: Omit<Kontrolle, 'id' | 'projektId' | 'bk' | 'createdAt' | 'updatedAt'>): Promise<Kontrolle> {
  return db.transaction('rw', db.projekte, db.kontrollen, async () => {
    const p = (await db.projekte.get(projekt.id)) ?? projekt;
    const prefix = p.nr + '-BK-';
    const alle = await db.kontrollen.where('bk').startsWith(prefix).toArray();
    const max = alle.reduce((m, k) => {
      const n = parseInt(k.bk.slice(prefix.length), 10);
      return Number.isFinite(n) && n > m ? n : m;
    }, p.letzteBk ?? 0);
    const now = Date.now();
    const k: Kontrolle = { ...daten, id: uid(), projektId: p.id, bk: prefix + String(max + 1).padStart(3, '0'), createdAt: now, updatedAt: now };
    await db.kontrollen.add(k);
    await db.projekte.update(p.id, { letzteBk: max + 1 });
    return k;
  });
}

/** Werte beim Start einer Kontrolle: Datum und Zeit jetzt. Witterung und Temperatur bleiben leer (werden jedes Mal neu erfasst). */
export async function startWerte(): Promise<Pick<Kontrolle, 'datum' | 'von' | 'datumAuto' | 'vonAuto'>> {
  const datum = todayIso();
  const von = clock();
  return { datum, von, datumAuto: datum, vonAuto: von };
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
  return db.transaction('rw', db.kontrollen, async () => {
    const alle = (await db.kontrollen.where('bk').startsWith(basis).toArray()).filter((x) => bkBasis(x.bk) === basis);
    // Gibt es schon einen Entwurf dieser Revision (zweiter Tipp, oder «Korrigieren» ein zweites Mal), wird er weiterverwendet
    const offen = alle.find((x) => x.revVon === k.id && (x.status === 'entwurf' || x.status === 'vorbereitet'));
    if (offen) return offen;
    const n = Math.max(0, ...alle.map((x) => revOf(x.bk))) + 1;
    const now = Date.now();
    const rev: Kontrolle = {
      ...k,
      id: uid(),
      fotoGruppe: fotoGruppe(k), // die Fotos gehören weiterhin dazu
      bk: basis + ' Rev. ' + n,
      status: 'entwurf',
      revVon: k.id,
      ing: undefined,
      unt: undefined,
      bis: undefined,
      closedAt: undefined,
      sentAt: undefined,
      spaeter: undefined,
      abschluss: undefined,
      createdAt: now,
      updatedAt: now,
    };
    // Endzeit der abgelegten Fassung nur am Tag der Kontrolle automatisch setzen
    if (k.status !== 'abgeschlossen') await db.kontrollen.update(k.id, { status: 'ersetzt', bis: k.bis ?? (k.datum === todayIso() ? clock() : undefined), closedAt: now, updatedAt: now });
    await db.kontrollen.add(rev);
    return rev;
  });
}
