# Baukontrolle – Projektnotizen

PWA zum Erfassen von Bewehrungskontrollen auf einem **Android-Tablet** (mit Stift), auch am **Handy** voll bedienbar, Versand des Protokolls als PDF per Mail an sich selbst. Sprache der App: Deutsch (Schweiz, «ss» statt «ß»).

## Grundsätze

- **Kein Backend.** Alle Daten liegen lokal in IndexedDB (Dexie). Sicherung über JSON-Export/-Import (Einstellungen → Sicherung).
- **Offline zuerst.** Alles (Schriften, Icons) wird lokal gebündelt, kein CDN. Service Worker via `vite-plugin-pwa`.
- **Versand über das Android-Teilen-Menü** (`navigator.share({ files })`). `mailto:` kann keine Anhänge. Fallback am PC: Download.
- **Datenschutz:** keine Tracker, keine externen Dienste. Spracheingabe über die Tastatur des Geräts (z.B. FUTO Keyboard), nicht über die Web Speech API.
- **Design-Vorlage:** `design/Baukontrolle_Prototyp.html` (Claude Design, gebündelt). Screens dort: kontrollen, neu, editor, signieren, unterschreiben, abschliessen, pdf, maengel, einstellungen, mail. Die Inhalte (Checkliste, Massnahmen, Texte) stehen in `src/data/catalog.ts`.
- Touch-Ziele mindestens 48 px. Drei Farbmodi: Dunkel, Hell, Sonnenlicht (`src/styles/themes.ts`).
- **Handy:** Breakpoint `max-width: 600px` (CSS in `app.css`, Hook `useHandy()` in `src/ui/handy.ts`). Kurz-/Langtexte mit `.nur-handy` / `.nur-gross`. Am Handy: Titel in eigener Zeile, Dialoge im Vollbild, Listenknöpfe unter dem Text, Layout «geteilt» wird einspaltig, Blatt und PDF mit «Vergrössern». `max-height: 520px` (Handy quer): Unterschrift im Vollbild. Tablet und Handy haben getrennte Daten (Sicherung exportieren/importieren).

## Struktur

- `src/data/` – Modell (`model.ts`), Datenbank (`db.ts`), Vorlageninhalte (`catalog.ts`), Sicherung (`backup.ts`), Editor-Logik ohne UI (`editor.ts`, mit Tests)
- `src/screens/` – ein Screen pro Datei; Blöcke des Protokoll-Editors in `src/screens/kontrolle/`
- `src/ui/` – Routing (Hash, damit die Android-Zurück-Taste funktioniert; `#/kontrolle/:id/durchsicht`, `…/unterschrift/ing|unt`), Toast, Toggle, Bemerkungsfeld, SignaturPad
- `src/lib/` – Formatierung, Teilen/Download, Versand (Betreff/Text), Unterschrift (Striche → PNG)
- `src/pdf/` – PDF-Erzeugung und -Vorschau (beide per dynamischem Import geladen)
- `src/styles/` – `nocturne.css` (Design-System aus Claude Design), `app.css`, `themes.ts`, `icons.css` (generiert)

## Befehle

- `npm run dev` – Entwicklungsserver
- `npm run build` – Typprüfung + Build nach `dist/`
- `npm run lint`
- `npm test` – Unit-Tests (Vitest)
- `npm run icons` – `src/styles/icons.css` aus den im Code verwendeten `ph-…`-Klassen erzeugen (neue Icons: Klasse verwenden, dann ausführen)

## Stand / Roadmap

1. ✅ Grundgerüst: PWA, Speicher, Projekte (anlegen, bearbeiten, sortieren, exportieren, importieren, löschen), Kontrolle starten/vorbereiten, Entwürfe/Abgeschlossen-Listen, Häufige Mängel, Einstellungen, Sicherung
2. ✅ Protokoll-Editor: Blöcke (Projektdaten inkl. Objekt/Plan, Datum/Zeit mit Witterung und Betonierdatum, Checkliste, Kontrollbemerkungen mit Spiegelung der Mängel, Beurteilung + Massnahme, Pendenzen; fest: Hinweis, Visum, Ablage), Sprungliste, Blöcke verschieben/umbenennen/ausblenden, Layouts (einspaltig/geteilt/fokus, Einstellungen), Autosave, Abschliessen-Dialog mit offenen Punkten
3. ✅ Unterschriften: Durchsicht als Protokollblatt (`ProtokollBlatt.tsx`, Vorlage fürs PDF) mit Visum-Feldern, Unterschreiben mit Stift (Pointer Events, Druck, Handballen-Erkennung), Ingenieur-Unterschrift hinterlegen (Einstellungen), Polier mit Vertretung / nicht anwesend / verweigert, Änderungen entfernen Unterschriften, Abschliessen → schreibgeschützt
4. ✅ PDF-Erzeugung im Browser (`src/pdf/protokoll.ts`, pdf-lib, Helvetica, Seitenumbruch, Fusszeile «Seite x von y») + PDF-Vorschau mit pdf.js (`src/pdf/vorschau.ts`, nachgeladen, offline im Cache)
5. ✅ Abschliessen und senden (Teilen-Menü mit Betreff/Text, Adresse in Zwischenablage, «gesendet»-Vermerk), PDF speichern, «Mail an mich einrichten» mit Test-PDF, Revisionen (Rev. 1, …, Original bleibt), Firmenangaben beim Abschluss eingefroren, «Als Basis für neue Kontrolle»
6. ✅ Bausteine pro Protokoll («+ Baustein»): Freitext (mit Zeichnung), Skizze (Farben, Dicke, Radierer, + Platz; Stift zeichnet, Finger scrollt), Fotos (Kamera/Mediathek, verkleinert auf 1600 px JPEG, Bildtext) – im Blatt und im PDF; Logo-Upload (Einstellungen → Firma); Icons als generiertes CSS (`npm run icons`, läuft vor jedem Build) statt Icon-Schrift; Inter nur Latein
7. ⬜ Hosting (privates Repo → Cloudflare Pages oder Netlify) und Test auf dem Tablet
