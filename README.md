# Baukontrolle

Web-App (PWA) für Bewehrungskontrollen auf dem Android-Tablet: Projekte anlegen, Kontrolle vor Ort ausfüllen, unterschreiben lassen und das Protokoll als PDF per Mail versenden. Läuft offline, alle Daten bleiben auf dem Gerät.

## Lokal starten

```bash
npm install
npm run dev
```

Dann im Browser http://localhost:5173 öffnen.

## Veröffentlichen (GitHub Pages)

Der Workflow `.github/workflows/pages.yml` baut die App bei jedem Push auf `main` und veröffentlicht sie unter `https://<konto>.github.io/<repo>/`. Einmalig im Repo einschalten: Settings → Pages → Source: «GitHub Actions». Die Seite ist öffentlich; sie enthält nur die App, keine Daten. Firmenangaben und Projekte kommen als Dateien dazu (siehe unten).

Die App läuft in jedem Unterordner und auf jedem statischen Hosting (`npm run build`, Inhalt von `dist/`).

## Auf dem Tablet installieren

Die App braucht eine HTTPS-Adresse (z.B. die Adresse von GitHub Pages). Adresse in Chrome öffnen → Menü → «Zum Startbildschirm hinzufügen».

## Verteilen: Setup-Datei und Projekt-Datei

Im Repo stehen keine Firmendaten. Wer die App nutzt, bekommt sie als JSON-Datei:

- **Setup-Datei** (`baukontrolle-setup.json`): Firmenname, Adresse, Haftungshinweis, Standardlogo, Häufige Mängel. Erstellen: Einstellungen ausfüllen → «Setup exportieren». Übernehmen: Startseite → «Setup-Datei der Firma importieren» oder Einstellungen → «Setup importieren». Name, Unterschrift und Mail-Adresse sind nicht darin.
- **Projekt-Datei** (`projekt-<Kürzel>.json`): Projektdaten, Objekte, Poliere, Häufige Mängel und auf Wunsch ein eigenes Logo, das im Protokoll dieses Projekts das Standardlogo ersetzt (Projekt → Einstellungen → «Logo im Protokoll»). Erstellen: Projekt → Einstellungen → «Projekt exportieren». Übernehmen: Startseite → ⋯ → «Importieren».

Aufbau der Dateien: `src/data/backup.ts` (`SetupFile`, `BackupFile`). Logos sind als PNG oder JPEG eingebettet (Data-URL).

## Daten sichern

Einstellungen → Sicherung → «Sicherung exportieren». Die Daten liegen nur auf dem Tablet. Wer Chrome-Daten löscht, löscht auch die Protokolle.
