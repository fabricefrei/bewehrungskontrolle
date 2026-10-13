import { db } from './db';
import type { Kontrolle, Projekt, Settings } from './model';

// Sicherung aller Daten als JSON-Datei. Wichtig, weil die Daten nur auf dem Tablet liegen.

interface BackupFile {
  app: 'baukontrolle';
  version: 1;
  exportedAt: string;
  projekte: Projekt[];
  kontrollen: Kontrolle[];
  settings?: Settings;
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

export async function exportProjekt(p: Projekt): Promise<File> {
  const data: BackupFile = { app: 'baukontrolle', version: 1, exportedAt: new Date().toISOString(), projekte: [p], kontrollen: [] };
  return new File([JSON.stringify(data, null, 2)], `projekt-${p.kurz || p.nr}.json`, { type: 'application/json' });
}

/** Importiert Projekte, Kontrollen und Einstellungen. Bestehende Einträge mit gleicher ID werden überschrieben. */
export async function importFile(file: File): Promise<{ projekte: number; kontrollen: number }> {
  const data = JSON.parse(await file.text()) as BackupFile;
  if (data.app !== 'baukontrolle') throw new Error('Keine Sicherungsdatei dieser App');
  await db.transaction('rw', db.projekte, db.kontrollen, db.settings, async () => {
    if (data.projekte?.length) await db.projekte.bulkPut(data.projekte);
    if (data.kontrollen?.length) await db.kontrollen.bulkPut(data.kontrollen);
    if (data.settings) await db.settings.put(data.settings);
  });
  return { projekte: data.projekte?.length ?? 0, kontrollen: data.kontrollen?.length ?? 0 };
}
