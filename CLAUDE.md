# Baukontrolle – Projektnotizen

PWA zum Erfassen von Bewehrungskontrollen auf einem **Android-Tablet** (mit Stift), auch am **Handy** voll bedienbar, Versand des Protokolls als PDF per Mail an sich selbst. Sprache der App: Deutsch (Schweiz, «ss» statt «ß»).

**Für einen neuen Chat zuerst `UEBERGABE.md` lesen** (Stand, Architektur, Abläufe, offene Fragen, Stolpersteine).

## Grundsätze

- **Kein Backend.** Alle Daten liegen lokal in IndexedDB (Dexie). Sicherung über JSON-Export/-Import (Einstellungen → Sicherung).
- **Keine Firmendaten im Repo** (öffentlich). Firmenname, Haftungshinweis und Logo kommen als Setup-Datei, Projekte als Projekt-Datei (beides JSON, `src/data/backup.ts`).
- **Offline zuerst.** Alles (Schriften, Icons) wird lokal gebündelt, kein CDN. Service Worker via `vite-plugin-pwa`.
- **Versand über das Android-Teilen-Menü** (`navigator.share({ files })`). `mailto:` kann keine Anhänge. Fallback am PC: Download.
- **Datenschutz:** keine Tracker, keine externen Dienste. Spracheingabe über die Tastatur des Geräts (z.B. FUTO Keyboard), nicht über die Web Speech API.
- **Design-Vorlage:** `design/Designentscheidungen.md` (verbindliche Zusammenfassung, geht bei Widersprüchen vor; neuer und vorrangig sind die Feedback-Entscheide in `UEBERGABE.md`, Abschnitte 10 bis 15) und `design/Baukontrolle_Prototyp.html` (Claude Design, gebündelt). Screens dort: kontrollen, neu, editor, signieren, unterschreiben, abschliessen, pdf, maengel, einstellungen, mail. Die Inhalte (Checkliste, Massnahmen, Texte) stehen in `src/data/catalog.ts`.
- Touch-Ziele mindestens 48 px. Zwei Farbmodi: Dunkel und Hell (hoher Kontrast; `src/styles/themes.ts`). Umrisse von Knöpfen und Feldern nutzen `--ctl-border` (mindestens 3:1 zum Grund), Trennlinien `--color-divider`.
- **Handy:** Breakpoint `max-width: 600px` (CSS in `app.css`, Hook `useHandy()` in `src/ui/handy.ts`). Kurz-/Langtexte mit `.nur-handy` / `.nur-gross`. Am Handy: Kopfzeile in einer Zeile («Zurück» nur als Pfeil), Prüfpunkt-Knöpfe über die ganze Breite, Dialoge im Vollbild, Durchsicht als lesbare Liste (kein verkleinertes A4), PDF mit «Vergrössern». **Querformat/PC:** ab `min-width: 1000px` (Hook `useBreit()`). `max-height: 520px` (Handy quer): Unterschrift im Vollbild. Tablet und Handy haben getrennte Daten (Sicherung exportieren/importieren).

## Struktur

- `src/data/` – Modell (`model.ts`), Datenbank (`db.ts`), Vorlageninhalte (`catalog.ts`), Sicherung (`backup.ts`), Editor-Logik ohne UI (`editor.ts`, mit Tests)
- `src/screens/` – ein Screen pro Datei; Blöcke des Protokoll-Editors in `src/screens/kontrolle/`
- `src/ui/` – Routing (Hash, damit die Android-Zurück-Taste funktioniert; `#/kontrolle/:id/durchsicht`, `…/unterschrift/ing|unt`), Toast, Toggle, Bemerkungsfeld, SignaturPad, Fehlergrenze (`Fehler.tsx`), Speicherstand (`status.ts`), Dialog mit Zurück-Taste (`Dialog.tsx`, für jeden Dialog verwenden), ruhendes Zweitfenster (`fenster.ts`), Import mit Rückfrage (`useImport.tsx`)
- `src/lib/` – Formatierung, Teilen/Download, Versand (Betreff/Text), Unterschrift (Striche → PNG)
- `src/pdf/` – PDF-Erzeugung und -Vorschau (beide per dynamischem Import geladen)
- `e2e/` – Browser-Tests (Playwright-Skripte, Anleitung in `e2e/README.md`)
- `src/styles/` – `nocturne.css` (Design-System aus Claude Design), `app.css`, `themes.ts`, `icons.css` (generiert)

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm run build` – Typprüfung + Build nach `dist/`
- `npm run lint`
- `npm test` – Unit-Tests (Vitest)
- `node e2e/design.mjs` usw. – Browser-Tests gegen `npx vite preview --port 4173`
- `npm run icons` – `src/styles/icons.css` aus den im Code verwendeten `ph-…`-Klassen erzeugen (neue Icons: Klasse verwenden, dann ausführen)

## Stand / Roadmap

1. ✅ Grundgerüst: PWA, Speicher, Projekte (anlegen, bearbeiten, sortieren, exportieren, importieren, löschen), Kontrolle starten/vorbereiten, Entwürfe/Abgeschlossen-Listen, Häufige Mängel, Einstellungen, Sicherung
2. ✅ Protokoll-Editor (einspaltig, feste Reihenfolge): Projektdaten (zu), Datum/Zeit mit Witterung, Temperatur (Slider ±, beide bei jeder Kontrolle leer) und Betonierdatum (offen), Checkliste (mehrere Anmerkungen pro Prüfpunkt, Text oder Skizze), Kontrollbemerkungen (zu, Löschen mit Rückfrage), Beurteilung + Massnahme; Sprungliste, Blöcke umbenennen/ausblenden, Autosave, Abschliessen-Dialog. Keine Pendenzen; Hinweis, Visum und Ablage nur in Vorschau/PDF
3. ✅ Unterschriften: Durchsicht als Protokollblatt (`ProtokollBlatt.tsx`, Vorlage fürs PDF) mit Visum-Feldern, Unterschreiben mit Stift (Pointer Events, Druck, Handballen-Erkennung), Ingenieur-Unterschrift hinterlegen (Einstellungen), Polier fest aus Projekt/Objekt oder «Vertreten durch» (Ingenieur ohne Vertretung), Polier nicht anwesend / verweigert; nach dem Unterschreiben zurück in die Bearbeitung → unterschriebene Fassung bleibt (Status «ersetzt»), weiter in Rev. n; Abschliessen → schreibgeschützt
4. ✅ PDF-Erzeugung im Browser (`src/pdf/protokoll.ts`, pdf-lib, Helvetica, Seitenumbruch, Fusszeile «Seite x von y») + PDF-Vorschau mit pdf.js (`src/pdf/vorschau.ts`, nachgeladen, offline im Cache)
5. ✅ Abschliessen: «Senden» (Teilen-Menü mit Betreff/Text, Adresse in Zwischenablage, Vermerk «An eine App übergeben») oder «Später senden» (in der App ablegen), «Mail an mich einrichten» mit Test-PDF, Revisionen (Rev. 1, …, Original bleibt), Firmenangaben beim Abschluss eingefroren, «Als Basis für neue Kontrolle»
6. ✅ Bausteine unten anfügen (Symbole): Freitext (Text/Zeichnen), Skizze (Farben, Dicke, Radierer, + Platz; Stift zeichnet, Finger scrollt) – im Protokoll nach den Kontrollbemerkungen; Logo-Upload (Einstellungen → Firma); Icons als generiertes CSS (`npm run icons`, läuft vor jedem Build) statt Icon-Schrift; Inter nur Latein
6b. ✅ Feedback aus dem ersten Test (UEBERGABE.md, Abschnitt 10): Checkliste nicht im Protokoll, mehrere Anmerkungen pro Prüfpunkt, feste Blockreihenfolge, «Später senden»/«Zu senden», Fotos separat (nicht im PDF; beim Abschliessen wahlweise einzeln mitsenden, ZIP nur beim Herunterladen am PC, «Fotos nicht löschen», sonst fragt die Startseite nach der Löschfrist, Einstellungen → Speicher)
6c. ✅ Testbericht und Bewertung vom 10.12.2026 (UEBERGABE.md, Abschnitt 11): Senden in Teilen (Android: höchstens 10 Dateien), Polier aus Projekt/Objekt, Sperre erst nach der Polier-Unterschrift, Endzeit änderbar, Nummern ohne Wiederverwendung, Hinweis bei neuer Version, Auffangnetz, Einrichten-Liste, Vorschlag der Beurteilung, klarere Begriffe («Zur Unterschrift» → «Abschliessen» → «Protokoll senden»)
6d. ✅ Verteilen (UEBERGABE.md, Abschnitt 12): GitHub Pages über `.github/workflows/pages.yml`, Setup-Datei (Firma, Haftungshinweis, Standardlogo), Projekt-Datei mit eigenem Logo, Hinweis zur Grenze von 10 Dateien beim Teilen, Kontraste und Tippziele nachgemessen
6e. ✅ Prüfbericht vom 22.12.2026 (UEBERGABE.md, Abschnitt 13): Angaben mit der Polier-Unterschrift festgehalten, Fotos nie von selbst gelöscht, Zurück-Taste schliesst Dialoge, Skizze mit dem Finger, Kürzel pro Gerät, Erinnerung an die Sicherung, verdecktes Fenster ruht
6f. ✅ Design überarbeitet am 22.12.2026 (UEBERGABE.md, Abschnitt 14): Startseite mit «Weiterarbeiten», Einstellungen als Übersicht mit Unterseiten, Querformat (Navigation links, «Inhalt» fest daneben), pro Zeile nur ein Knopf
6g. ✅ Rückmeldung vom 23.12.2026 (UEBERGABE.md, Abschnitt 15): nur noch Dunkel und Hell, Angaben zu den Prüfpunkten über «i», Kamera in der App für mehrere Fotos nacheinander
6g. ✅ Foto-PDF (UEBERGABE.md, Abschnitt 16): Fotos gehen standardmässig als ein PDF mit, bei vielen auf mehrere Mails verteilt
7. ✅ GitHub Pages: https://fabricefrei.github.io/bewehrungskontrolle/ (seit 16.12.2026, Veröffentlichung bei jedem Push auf `main`)
8. ⬜ Nachtest im Android-Emulator, Test auf dem echten Tablet mit Stift
