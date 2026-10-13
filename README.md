# Baukontrolle

Web-App (PWA) für Bewehrungskontrollen auf dem Android-Tablet: Projekte anlegen, Kontrolle vor Ort ausfüllen, unterschreiben lassen und das Protokoll als PDF per Mail versenden. Läuft offline, alle Daten bleiben auf dem Gerät.

## Lokal starten

```bash
npm install
npm run dev
```

Dann im Browser http://localhost:5173 öffnen.

## Auf dem Tablet installieren

Die App braucht eine HTTPS-Adresse (Hosting siehe `CLAUDE.md`). Adresse in Chrome öffnen → Menü → «Zum Startbildschirm hinzufügen».

## Daten sichern

Einstellungen → Sicherung → «Sicherung exportieren». Die Daten liegen nur auf dem Tablet. Wer Chrome-Daten löscht, löscht auch die Protokolle.
