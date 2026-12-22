import { useEffect, useState } from 'react';
import { db } from '../data/db';

// Die App kann mehrfach offen sein: installiert und dazu in Chrome-Tabs. Chrome friert Tabs im Hintergrund nach einigen Minuten ein.
// Geschieht das mitten in einem Datenbankzugriff (jede Änderung löst ihn auch in den anderen Fenstern aus), wartet das Speichern im sichtbaren Fenster.
// Darum arbeitet nur, was sichtbar ist: wird ein Fenster sichtbar, geben die verdeckten ihre Verbindung zur Datenbank frei und ruhen.
// Beim Zurückkehren laden sie den aktuellen Stand neu und überschreiben so auch nichts mit einem alten.

/** true, solange dieses Fenster verdeckt ist und ein anderes benutzt wird: dann nichts anzeigen und nichts aus der Datenbank lesen */
export function useRuht(): boolean {
  const [ruht, setRuht] = useState(false);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const kanal = new BroadcastChannel('baukontrolle-fenster');
    let zu: number | undefined;
    const melden = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(zu);
      kanal.postMessage('sichtbar');
      setRuht(false);
    };
    kanal.onmessage = () => {
      if (document.visibilityState === 'visible') return; // geteilter Bildschirm: beide sichtbar, keines wird eingefroren
      setRuht(true);
      // Kurz warten: was beim Verdecken noch gespeichert wird, soll fertig werden. Beim nächsten Zugriff öffnet sich die Datenbank von selbst.
      window.clearTimeout(zu);
      zu = window.setTimeout(() => db.close({ disableAutoOpen: false }), 500);
    };
    melden();
    document.addEventListener('visibilitychange', melden);
    return () => {
      window.clearTimeout(zu);
      document.removeEventListener('visibilitychange', melden);
      kanal.close();
    };
  }, []);
  return ruht;
}
