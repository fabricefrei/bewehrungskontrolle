# Browser-Tests (Playwright)

Durchklick-Tests der gebauten App im Chromium, Tablet hochkant 820 × 1180 (`run6`, `shots`: Handy 390 × 844).
Sie sind bewusst einfache Skripte (kein Test-Runner) und brechen beim ersten Fehler mit einer Meldung ab.

```bash
npm run build
npx vite preview --port 4173 --strictPort &   # App unter http://localhost:4173/
node e2e/design.mjs        # Designentscheide (wichtigster Lauf)
node e2e/feedback.mjs      # Punkte aus dem Feedback: Navigation, Dateiname, Blatt, Anmerkungen, Cursor, Später senden, Fotos einzeln bzw. ZIP, Rückfrage nach der Löschfrist
node e2e/befunde.mjs       # Testbericht 10.12.2026: Polier, Senden in Teilen (wie Android), Nummern, Revision, Endzeit, Sperre, Vorschlag, Einrichten, Import, Auffangnetz
node e2e/pruefbericht.mjs  # Prüfbericht 22.12.2026: Zurück-Taste, Temperatur, Skizze mit Finger, Beurteilung, festgehaltene Angaben, Revision, Kürzel, Sicherung, zweites Fenster
node e2e/setup.mjs         # Verteilen: Setup-Datei, Projekt-Datei mit Logo, Logo im Protokoll, Hinweis zur Grenze von 10 Dateien
node e2e/rueckmeldung.mjs  # Rückmeldung vom 23.12.2026: zwei Farbmodi, «i» in der Checkliste, mehrere Fotos (simulierte Kamera)
node e2e/gestaltung.mjs    # Design vom 22.12.2026: Weiterarbeiten, Listen, Einstellungen, Mängel, Querformat, Handy
node e2e/run1.mjs          # Editor, Speichern, Sprungliste, Farbmodi
node e2e/run2.mjs          # Polier folgt Objekt, Ausblenden/Einblenden, Titel
node e2e/run3.mjs          # Unterschriften (Stift, Handballen, Vertretung, Sperre, Abschluss)
node e2e/run4.mjs          # PDF, Teilen (gestubbt), Revision, Offline (Service Worker)
node e2e/run5.mjs          # Bausteine Freitext/Skizze, Fotos (nicht im Protokoll), Logo, PDF
node e2e/run6.mjs          # Ganzer Ablauf am Handy
node e2e/shots.mjs         # Screenshots aller Screens am Handy, prüft seitlichen Überlauf
```

- Screenshots landen in `e2e/out/` (nicht im Repo).
- Testdaten: `seed.json` (1 Projekt mit Plannummer und Kürzel), `seed2.json` (Beispielprojekte aus den Designentscheidungen). `seed3.json` (Objekt ohne Polier, mit Mail-Adresse) und `seed4.json` (zweites Projekt mit gleichem Sortierwert) gehören zu `befunde.mjs`. Sie werden über «Sicherung importieren» geladen.
- Playwright: lokal installiert (`npm i -D playwright`) oder global (Claude-Code-Umgebung). Eigener Browser: `CHROMIUM=/pfad/zu/chromium`. Andere Adresse: `BASE=http://…/`.
- `navigator.share` gibt es im Test-Chromium nicht; die Läufe ersetzen es durch einen Stub, der die geteilten Dateien mitschreibt. Der Stub muss sich wie Chrome auf Android verhalten: `canShare` erlaubt dort ein ZIP, `share` lehnt es ab.
- Die Läufe sind voneinander unabhängig und können gleichzeitig laufen, z.B. 3 aufs Mal: `ls e2e/*.mjs | grep -v pw.mjs | xargs -P3 -n1 node`.
