import { exportAll } from '../data/backup';
import { updateSettings } from '../data/db';
import { shareOrDownload } from './share';

/** Sicherung aller Daten teilen oder herunterladen. Ob ein Download wirklich ankam, meldet der Browser nicht: die Meldung nennt darum den Ordner zum Nachsehen. */
export async function sichern(toast: (t: string) => void) {
  const datei = await exportAll();
  const r = await shareOrDownload(datei, 'Sicherung Baukontrolle');
  if (r === 'cancelled') return;
  await updateSettings({ lastBackup: Date.now(), backupSpaeter: undefined });
  toast(r === 'downloaded' ? 'Sicherung wird heruntergeladen, bitte im Ordner «Downloads» prüfen' : 'Sicherung übergeben');
}
