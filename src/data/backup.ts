import { db, fotosAusBausteinen } from './db';
import type { FotoDatei } from './model';
import type { Kontrolle, Projekt, Settings } from './model';

// Sicherung aller Daten als JSON-Datei. Wichtig, weil die Daten nur auf dem Tablet liegen.

export interface BackupFile {
  app: 'baukontrolle';
  version: 1;
  exportedAt: string;
  projekte: Projekt[];
  kontrollen: Kontrolle[];
  settings?: Settings;
  maengel?: Record<string, string[]>; // Projekt-Export: Häufige Mängel, werden beim Import ergänzt
}

const stamp = () => new Date().toISOString().slice(0, 10);

export async function exportAll(): Promise<File> {
  const data: BackupFile = {
    app: 'baukontrolle',
    version: 1,
    exportedAt: new Date().toISOString(),
    projekte: await db.projekte.toArray(),
    kontrollen: await db.kontrollen.toArray(),
    settings: await db.settings.get('settings'),
  };
  return new File([JSON.stringify(data, null, 2)], `baukontrolle-sicherung-${stamp()}.json`, { type: 'application/json' });
}

/** Projekt als Datei: Projektdaten, Objekte, Poliere und die Häufigen Mängel (Designentscheid) */
export async function exportProjekt(p: Projekt): Promise<File> {
  const maengel = (await db.settings.get('settings'))?.maengel;
  const data: BackupFile = { app: 'baukontrolle', version: 1, exportedAt: new Date().toISOString(), projekte: [p], kontrollen: [], maengel };
  return new File([JSON.stringify(data, null, 2)], `projekt-${p.kurz || p.nr}.json`, { type: 'application/json' });
}

/** Inhalt einer Datei vor dem Import, für die Rückfrage */
export interface ImportVorschau {
  data: BackupFile;
  exportedAt?: string;
  projekte: number;
  kontrollen: number;
  einstellungen: boolean; // die Datei enthält Einstellungen (ganze Sicherung)
  ueberschreibt: number; // Projekte und Protokolle, die es auf diesem Gerät schon gibt
  rueckfrage: boolean; // es würde etwas überschrieben: vorher nachfragen
}

export async function leseSicherung(file: File): Promise<ImportVorschau> {
  let data: BackupFile;
  try {
    data = JSON.parse(await file.text()) as BackupFile;
  } catch {
    throw new Error('Die Datei ist keine gültige Sicherung');
  }
  if (data?.app !== 'baukontrolle') throw new Error('Keine Sicherungsdatei dieser App');
  const pIds = (data.projekte ?? []).map((p) => p.id);
  const kIds = (data.kontrollen ?? []).map((k) => k.id);
  const vorhanden = (await db.projekte.where('id').anyOf(pIds).count()) + (await db.kontrollen.where('id').anyOf(kIds).count());
  const eigene = await db.settings.get('settings');
  return {
    data,
    exportedAt: data.exportedAt,
    projekte: pIds.length,
    kontrollen: kIds.length,
    einstellungen: !!data.settings,
    ueberschreibt: vorhanden,
    rueckfrage: vorhanden > 0 || (!!data.settings && !!eigene),
  };
}

/**
 * Importiert Projekte, Kontrollen und auf Wunsch die Einstellungen. Bestehende Einträge mit gleicher ID werden überschrieben.
 * Bei gleicher Projekt-ID bleibt die höhere «letzteBk» (keine Protokollnummer doppelt vergeben).
 */
export async function importSicherung(v: ImportVorschau, o: { einstellungen: boolean }): Promise<{ projekte: number; kontrollen: number }> {
  const data = v.data;
  // Ältere Sicherungen enthalten Fotos noch in «Fotos»-Bausteinen: als eigene Fotos übernehmen
  const fotos: FotoDatei[] = [];
  const kontrollen = (data.kontrollen ?? []).map((k) => {
    const m = fotosAusBausteinen(k);
    if (!m) return k;
    fotos.push(...m.fotos);
    return m.k;
  });
  await db.transaction('rw', [db.projekte, db.kontrollen, db.settings, db.fotos], async () => {
    for (const p of data.projekte ?? []) {
      const alt = await db.projekte.get(p.id);
      await db.projekte.put({ ...p, letzteBk: Math.max(p.letzteBk ?? 0, alt?.letzteBk ?? 0) || undefined });
    }
    if (kontrollen.length) await db.kontrollen.bulkPut(kontrollen);
    if (fotos.length) await db.fotos.bulkPut(fotos);
    if (data.settings && o.einstellungen) await db.settings.put(data.settings);
    else if (data.maengel) {
      // Häufige Mängel aus einem Projekt-Export ergänzen, ohne eigene zu verlieren
      const cur = await db.settings.get('settings');
      if (cur) {
        const m = { ...cur.maengel };
        for (const [id, liste] of Object.entries(data.maengel)) m[id] = [...new Set([...(m[id] ?? []), ...liste])];
        await db.settings.put({ ...cur, maengel: m });
      }
    }
  });
  return { projekte: data.projekte?.length ?? 0, kontrollen: data.kontrollen?.length ?? 0 };
}
