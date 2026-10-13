import { db, fotosAusBausteinen } from './db';
import type { FotoDatei } from './model';
import type { Kontrolle, Projekt, Settings } from './model';

// Sicherung aller Daten als JSON-Datei. Wichtig, weil die Daten nur auf dem Tablet liegen.

interface BackupFile {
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

/** Importiert Projekte, Kontrollen und Einstellungen. Bestehende Einträge mit gleicher ID werden überschrieben. */
export async function importFile(file: File): Promise<{ projekte: number; kontrollen: number }> {
  const data = JSON.parse(await file.text()) as BackupFile;
  if (data.app !== 'baukontrolle') throw new Error('Keine Sicherungsdatei dieser App');
  // Ältere Sicherungen enthalten Fotos noch in «Fotos»-Bausteinen: als eigene Fotos übernehmen
  const fotos: FotoDatei[] = [];
  const kontrollen = (data.kontrollen ?? []).map((k) => {
    const m = fotosAusBausteinen(k);
    if (!m) return k;
    fotos.push(...m.fotos);
    return m.k;
  });
  await db.transaction('rw', [db.projekte, db.kontrollen, db.settings, db.fotos], async () => {
    if (data.projekte?.length) await db.projekte.bulkPut(data.projekte);
    if (kontrollen.length) await db.kontrollen.bulkPut(kontrollen);
    if (fotos.length) await db.fotos.bulkPut(fotos);
    if (data.settings) await db.settings.put(data.settings);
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
