import { db, DEFAULT_SETTINGS, fotosAusBausteinen, modus, nachfuehren } from './db';
import { HINWEIS_BEISPIEL } from './catalog';
import { clock, todayIso } from '../lib/format';
import type { FotoDatei } from './model';
import type { Kontrolle, Projekt, Settings } from './model';

// Dateien der App (JSON):
// - Sicherung: alle Daten des Geräts. Wichtig, weil die Daten nur auf dem Tablet liegen.
// - Projekt-Datei: ein Projekt zum Weitergeben (Projektdaten, Objekte, Poliere, Projektlogo, Häufige Mängel), ohne Protokolle.
// - Setup-Datei: Angaben der Firma zum Verteilen (Firmenname, Adresse, Haftungshinweis, Standardlogo, Häufige Mängel).
// Dateien kommen von aussen: Aufbau und Logo werden vor dem Import geprüft.

export interface BackupFile {
  app: 'baukontrolle';
  version: 1;
  typ?: 'sicherung' | 'projekt'; // fehlt in älteren Dateien
  exportedAt: string;
  projekte: Projekt[];
  kontrollen: Kontrolle[];
  settings?: Settings;
  maengel?: Record<string, string[]>; // Projekt-Datei: Häufige Mängel, werden beim Import ergänzt
}

/** Setup-Datei: nichts Persönliches (Name, Mail-Adresse und Unterschrift bleiben pro Gerät) */
export interface SetupFile {
  app: 'baukontrolle';
  typ: 'setup';
  version: 1;
  exportedAt: string;
  firma: string;
  adresse: string;
  hinweis: string; // Haftungshinweis
  logo?: string; // Standardlogo (PNG oder JPEG als Data-URL)
  maengel?: Record<string, string[]>; // Häufige Mängel, werden beim Import ergänzt
  mailGrenzeMb?: number;
}

/** Datum und Uhrzeit für den Dateinamen, z.B. 2026-12-22-153012: so fragt der Browser bei einer zweiten Sicherung am gleichen Tag nicht nach */
const stamp = (d = new Date()) => todayIso() + '-' + clock(d).replace(':', '') + String(d.getSeconds()).padStart(2, '0');
const jsonDatei = (data: unknown, name: string) => new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });

export async function exportAll(): Promise<File> {
  const data: BackupFile = {
    app: 'baukontrolle',
    version: 1,
    typ: 'sicherung',
    exportedAt: new Date().toISOString(),
    projekte: await db.projekte.toArray(),
    kontrollen: await db.kontrollen.toArray(),
    settings: await db.settings.get('settings'),
  };
  return jsonDatei(data, `baukontrolle-sicherung-${stamp()}.json`);
}

/** Projekt als Datei: Projektdaten, Objekte, Poliere, Projektlogo und die Häufigen Mängel (Designentscheid) */
export async function exportProjekt(p: Projekt): Promise<File> {
  const maengel = (await db.settings.get('settings'))?.maengel;
  const data: BackupFile = { app: 'baukontrolle', version: 1, typ: 'projekt', exportedAt: new Date().toISOString(), projekte: [p], kontrollen: [], maengel };
  return jsonDatei(data, `projekt-${p.kurz || p.nr}.json`);
}

/** Setup-Datei aus den Einstellungen dieses Geräts */
export function setupAus(s: Settings): SetupFile {
  return { app: 'baukontrolle', typ: 'setup', version: 1, exportedAt: new Date().toISOString(), firma: s.firma, adresse: s.adresse, hinweis: s.hinweis, logo: s.logo, maengel: s.maengel, mailGrenzeMb: s.mailGrenzeMb };
}

export async function exportSetup(): Promise<File> {
  return jsonDatei(setupAus((await db.settings.get('settings')) ?? DEFAULT_SETTINGS), 'baukontrolle-setup.json');
}

const LOGO_MAX = 700_000; // Zeichen der Data-URL, rund 500 KB

/** Logo aus einer Datei: nur PNG oder JPEG als Data-URL (anderes kann das PDF nicht einbetten) und nicht zu gross */
export function pruefeLogo(v: unknown): string | undefined {
  if (v == null || v === '') return undefined;
  if (typeof v !== 'string' || v.length > LOGO_MAX) throw new Error(typeof v === 'string' ? 'Das Logo in der Datei ist zu gross (höchstens rund 500 KB)' : 'Das Logo in der Datei ist kein Bild');
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(v)) throw new Error('Das Logo in der Datei ist kein PNG- oder JPEG-Bild');
  return v;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function pruefeMaengel(v: unknown): Record<string, string[]> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [id, liste] of Object.entries(v))
    if (Array.isArray(liste)) out[id] = liste.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.slice(0, 200)).slice(0, 50);
  return out;
}

/** Setup-Datei prüfen: nur bekannte Felder, Texte begrenzt, Logo als PNG/JPEG */
export function pruefeSetup(raw: Record<string, unknown>): SetupFile {
  const grenze = Number(raw.mailGrenzeMb);
  return {
    app: 'baukontrolle',
    typ: 'setup',
    version: 1,
    exportedAt: text(raw.exportedAt, 40),
    firma: text(raw.firma, 200),
    adresse: text(raw.adresse, 500),
    hinweis: raw.hinweis === HINWEIS_BEISPIEL ? '' : text(raw.hinweis, 4000),
    logo: pruefeLogo(raw.logo),
    maengel: pruefeMaengel(raw.maengel),
    mailGrenzeMb: grenze > 0 && grenze <= 1000 ? grenze : undefined,
  };
}

function pruefeProjekt(p: Projekt): Projekt {
  if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.objekte)) throw new Error('Die Datei enthält ein unvollständiges Projekt');
  const { logo, ...rest } = p;
  const l = pruefeLogo(logo);
  return l ? { ...rest, logo: l } : rest;
}

/** Inhalt einer Datei vor dem Import, für die Rückfrage */
export type ImportVorschau =
  | {
      art: 'sicherung' | 'projekt';
      data: BackupFile;
      exportedAt?: string;
      projekte: number;
      kontrollen: number;
      einstellungen: boolean; // die Datei enthält Einstellungen (ganze Sicherung)
      ueberschreibt: number; // Projekte und Protokolle, die es auf diesem Gerät schon gibt
      rueckfrage: boolean; // es würde etwas überschrieben: vorher nachfragen
    }
  // Setup-Datei: ersetzt die Firmenangaben des Geräts, darum immer mit Rückfrage
  | { art: 'setup'; setup: SetupFile; rueckfrage: true };

/** Datei lesen und prüfen: Sicherung, Projekt-Datei oder Setup-Datei */
export async function leseDatei(file: File): Promise<ImportVorschau> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw new Error('Die Datei ist keine gültige Datei dieser App');
  }
  if (raw?.app !== 'baukontrolle') throw new Error('Keine Datei dieser App');
  if (raw.typ === 'setup') return { art: 'setup', setup: pruefeSetup(raw), rueckfrage: true };
  const data = raw as unknown as BackupFile;
  data.projekte = (Array.isArray(data.projekte) ? data.projekte : []).map(pruefeProjekt);
  data.kontrollen = Array.isArray(data.kontrollen) ? data.kontrollen : [];
  const pIds = data.projekte.map((p) => p.id);
  const kIds = data.kontrollen.map((k) => k.id);
  const vorhanden = (await db.projekte.where('id').anyOf(pIds).count()) + (await db.kontrollen.where('id').anyOf(kIds).count());
  const eigene = await db.settings.get('settings');
  return {
    art: data.typ === 'projekt' || (!data.typ && !data.settings && !kIds.length && pIds.length > 0) ? 'projekt' : 'sicherung',
    data,
    exportedAt: data.exportedAt,
    projekte: pIds.length,
    kontrollen: kIds.length,
    einstellungen: !!data.settings,
    ueberschreibt: vorhanden,
    rueckfrage: vorhanden > 0 || (!!data.settings && !!eigene),
  };
}

/** Häufige Mängel ergänzen, ohne eigene zu verlieren */
function mitMaengeln(cur: Settings, neu: Record<string, string[]> | undefined): Settings {
  if (!neu) return cur;
  const m = { ...cur.maengel };
  for (const [id, liste] of Object.entries(neu)) m[id] = [...new Set([...(m[id] ?? []), ...liste])];
  return { ...cur, maengel: m };
}

/**
 * Importiert Projekte, Kontrollen und auf Wunsch die Einstellungen. Bestehende Einträge mit gleicher ID werden überschrieben.
 * Das Kürzel für die Protokollnummer bleibt das dieses Geräts: sonst vergäben beide Geräte wieder gleiche Nummern.
 * Bei gleicher Projekt-ID bleibt die höhere «letzteBk» (keine Protokollnummer doppelt vergeben).
 */
export async function importSicherung(v: Extract<ImportVorschau, { data: BackupFile }>, o: { einstellungen: boolean }): Promise<{ projekte: number; kontrollen: number }> {
  const data = v.data;
  // Ältere Sicherungen enthalten Fotos noch in «Fotos»-Bausteinen: als eigene Fotos übernehmen
  const fotos: FotoDatei[] = [];
  const kontrollen = data.kontrollen.map((k) => {
    const m = fotosAusBausteinen(k);
    if (!m) return k;
    fotos.push(...m.fotos);
    return m.k;
  });
  await db.transaction('rw', [db.projekte, db.kontrollen, db.settings, db.fotos], async () => {
    for (const p of data.projekte) {
      const alt = await db.projekte.get(p.id);
      await db.projekte.put({ ...p, letzteBk: Math.max(p.letzteBk ?? 0, alt?.letzteBk ?? 0) || undefined });
    }
    if (kontrollen.length) await db.kontrollen.bulkPut(kontrollen);
    if (fotos.length) await db.fotos.bulkPut(fotos);
    if (data.settings && o.einstellungen) {
      const eigene = await db.settings.get('settings');
      await db.settings.put({ ...data.settings, mode: modus(data.settings.mode), kuerzel: eigene?.kuerzel ?? '', lastBackup: eigene?.lastBackup ?? (Date.parse(data.exportedAt) || undefined), backupSpaeter: undefined });
    }
    // Häufige Mängel aus einer Projekt-Datei ergänzen (auch auf einem frischen Gerät ohne gespeicherte Einstellungen)
    else if (data.maengel) await db.settings.put(mitMaengeln((await db.settings.get('settings')) ?? DEFAULT_SETTINGS, pruefeMaengel(data.maengel)));
  });
  // Protokolle aus einer älteren Sicherung: Projekt- und Firmenangaben festhalten
  await nachfuehren();
  return { projekte: data.projekte.length, kontrollen: data.kontrollen.length };
}

const TAG = 86_400_000;
export const BACKUP_TAGE = 14;

/**
 * Tage seit der letzten Sicherung (ohne Sicherung: seit dem ältesten Protokoll), wenn eine fällig ist, sonst 0.
 * Fällig: seither wurde ein Protokoll erstellt oder geändert, 14 Tage sind um und die Erinnerung ist nicht ausgeblendet.
 */
export function sicherungFaellig(s: Pick<Settings, 'lastBackup' | 'backupSpaeter'>, kontrollen: Pick<Kontrolle, 'createdAt' | 'updatedAt'>[], jetzt = Date.now()): number {
  if (!kontrollen.length || (s.backupSpaeter ?? 0) > jetzt) return 0;
  const seit = s.lastBackup ?? Math.min(...kontrollen.map((k) => k.createdAt));
  if (!kontrollen.some((k) => k.updatedAt >= seit)) return 0;
  const tage = Math.floor((jetzt - seit) / TAG);
  return tage >= BACKUP_TAGE ? tage : 0;
}

/**
 * Setup-Datei übernehmen: Firmenname, Adresse, Haftungshinweis und Logo ersetzen die Angaben des Geräts (leere Felder der Datei ändern nichts),
 * Häufige Mängel werden ergänzt. Name, Mail-Adresse, Unterschrift und Farbmodus bleiben.
 */
export function mitSetup(cur: Settings, s: SetupFile): Settings {
  return {
    ...mitMaengeln(cur, s.maengel),
    ...(s.firma ? { firma: s.firma } : {}),
    ...(s.adresse ? { adresse: s.adresse } : {}),
    ...(s.hinweis ? { hinweis: s.hinweis } : {}),
    ...(s.logo ? { logo: s.logo } : {}),
    ...(s.mailGrenzeMb ? { mailGrenzeMb: s.mailGrenzeMb } : {}),
  };
}

export async function importSetup(s: SetupFile) {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put(mitSetup((await db.settings.get('settings')) ?? DEFAULT_SETTINGS, s));
  });
}
