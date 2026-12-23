# Übergabe – Baukontrolle (Stand 22.12.2026)

Diese Datei fasst alles zusammen, was ein neuer Chat für die Weiterarbeit braucht. Ergänzend: `CLAUDE.md` (Kurzregeln, Befehle, Roadmap) und `design/Designentscheidungen.md` (verbindliche Designvorgaben).

## 1. Worum es geht

- PWA für **Bewehrungskontrollen** auf einem **Samsung-Android-Tablet** mit Stift (Hochformat 820 × 1180 Standard, Querformat möglich), auch am **Handy** voll bedienbar.
- Ablauf: Projekt wählen → Kontrolle starten → Protokoll im Editor erfassen → Durchsicht mit dem Polier und Unterschriften → Abschliessen → PDF über das Android-Teilen-Menü an die eigene Mail-Adresse senden.
- Sprache: Deutsch (Schweiz), **«ss» statt «ß»**, Anführungszeichen «».
- **Kein Backend, keine externen Dienste.** Alle Daten in IndexedDB (Dexie). Sicherung als JSON-Datei. Tablet und Handy haben getrennte Daten.
- **Offline zuerst:** Schrift, Icons, PDF-Bibliotheken sind gebündelt und im Service-Worker-Cache.

## 2. Stand

| Schritt | Inhalt | Stand |
|---|---|---|
| 1 | Grundgerüst: PWA, Projekte, Kontrolle starten/vorbereiten, Häufige Mängel, Einstellungen, Sicherung | ✅ |
| 2 | Protokoll-Editor | ✅ |
| 3 | Unterschriften, Durchsicht, Abschliessen | ✅ |
| 4 | PDF (pdf-lib) + Vorschau (pdf.js) | ✅ |
| 5 | Senden, «Mail an mich einrichten», Revisionen | ✅ |
| 6 | Bausteine Freitext/Skizze, Logo, schlanke Icons | ✅ |
| – | Handy-Format | ✅ |
| – | Abgleich mit Prototyp und `Designentscheidungen.md` | ✅ |
| – | Feedback aus dem ersten Test des Nutzers (10 Punkte + Fotos-Konzept, siehe Abschnitt 10) | ✅ |
| – | Testbericht und Bewertung des Ablaufs vom 10.12.2026 (28 Punkte, siehe Abschnitt 11) | ✅ |
| – | Verteilen: GitHub Pages, Setup-Datei, Projekt-Datei mit Logo, Hinweis Dateigrenze, Kontraste (siehe Abschnitt 12) | ✅ |
| – | Prüfbericht vom 22.12.2026 (25 Punkte, siehe Abschnitt 13) | ✅ |
| 7 | GitHub Pages: live seit 16.12.2026, https://fabricefrei.github.io/bewehrungskontrolle/ | ✅ |
| 8 | Test auf dem echten Tablet mit Stift | ⬜ offen |

- Branch: `claude/fervent-bardeen-qt662i`. Pull Requests im früheren Repo: fabricefrei/Bewehrungskontrolle-Protokoll-#2 (Schritte 2–6, gemergt), fabricefrei/Bewehrungskontrolle-Protokoll-#3 (Handy-Format, Abgleich, Übergabe; gemergt), danach ein neuer PR mit dem Feedback. Ist ein PR gemergt, neue Arbeit auf einem frischen Stand von `main` beginnen und einen neuen PR öffnen.
- Getestet im Browser (Chromium) und am 22.12.2026 im Android-Emulator (Android 15, Tablet und Smartphone; Stand vor den Änderungen aus Abschnitt 13), **nicht auf dem echten Tablet**.

## 3. Befehle

```bash
npm ci
npm run dev          # Entwicklungsserver
npm run build        # Icons generieren (prebuild) + Typprüfung + Build nach dist/
npm run lint         # 2 bekannte Warnungen (react-refresh in Toast.tsx, ObjektEditor.tsx), 0 Fehler
npm test             # Vitest, 52 Unit-Tests (Editor-Logik, PDF, Unterschrift, Versand, Fotos/ZIP, Setup-Datei)
npm run icons        # src/styles/icons.css aus den im Code verwendeten ph-…-Klassen erzeugen
npx vite preview --port 4173 --strictPort   # gebaute App, Voraussetzung für die Browser-Tests
node e2e/design.mjs  # Browser-Tests, siehe e2e/README.md
```

CI (`.github/workflows/ci.yml`): `npm ci`, `lint`, `test`, `build`. Die Browser-Tests laufen nicht in der CI. `pages.yml` macht dasselbe auf `main` und veröffentlicht `dist/` auf GitHub Pages.

## 4. Architektur

- **React 19 + TypeScript + Vite**, `vite-plugin-pwa` (Workbox). Kein Router-Paket: Hash-Routing in `src/ui/route.ts`, damit die Android-Zurück-Taste funktioniert.
- **Dexie** (`src/data/db.ts`), Tabellen `projekte`, `kontrollen`, `settings` (ein Datensatz `id: 'settings'`), seit `version(2)` auch `fotos` (Originaldateien als Blob). Das Upgrade auf Version 2 übernimmt Fotos aus alten «Fotos»-Bausteinen; dasselbe macht der Import alter Sicherungen (`fotosAusBausteinen`).
- **Design-System Nocturne** (`src/styles/nocturne.css`) + `app.css` + Farbmodi Dunkel/Hell (`themes.ts`, CSS-Variablen). Primäre Buttons sind gefüllt (seit 16.12.2026). Touch-Ziele ≥ 48 px.
- **Icons:** Phosphor als generiertes CSS mit SVG-Masken (`src/styles/icons.css`). Neues Icon: `<i className="ph ph-name" />` schreiben, `npm run icons` (läuft auch vor jedem Build). Das Paket `@phosphor-icons/core` liefert die SVGs (devDependency).
- **Schrift:** Inter (nur Latein und Latein erweitert, woff2) über `@fontsource/inter`.
- **PDF:** `pdf-lib` mit Standardschrift Helvetica (WinAnsi; Zeichen ausserhalb werden ersetzt, Emojis weggelassen: `pdfText()`). Vorschau mit `pdfjs-dist` (Android-Chrome zeigt PDFs nicht inline). Beides wird per dynamischem Import nachgeladen; der Worker (`.mjs`) ist im Precache (`vite.config.ts`: `globPatterns` mit `mjs`, `maximumFileSizeToCacheInBytes` 3 MB).

### Dateien

```
src/
  App.tsx                     Kopfzeile, Tabs, Routing → Screens; gesperrte Kontrollen → Durchsicht/Abschluss
  data/model.ts               Datenmodell (siehe unten)
  data/db.ts                  Dexie (+ Fotos-Tabelle, Migration), Einstellungen, nextBk, startWerte, neueRevision, revOf/bkBasis, fotoGruppe
  data/editor.ts              Logik ohne UI: Blöcke (feste Reihenfolge), Bausteine, Stand ●◐○, Anmerkungen/gespiegelte Mängel,
                              offene Punkte, Betonierdatum, nachgetragen, Dateiname/-stamm, Visa, Unterzeichner (i.V.)  (+ editor.test.ts)
  data/catalog.ts             Inhalte: Checkliste (GRUPPEN), Massnahmen, Witterung, Hinweis, Verteiler, Mängel-Vorgaben
  data/backup.ts              JSON-Sicherung; Projekt-Export inkl. Häufiger Mängel, Import ergänzt sie
  lib/signatur.ts             Unterschrift: Striche → zugeschnittenes PNG
  lib/zeichnung.ts            Skizzen: farbige Striche, Radierer, PNG auf Weiss (oben/unten zugeschnitten)
  lib/bilder.ts               Verkleinern (Foto-Vorschau 480 px, komprimiert 2000 px, Logo 800 × 300 PNG), Dateiauswahl/Kamera
  lib/fotos.ts                Fotos: speichern, Namen, komprimieren, ZIP, «gesichert», Löschfrist, Aufräumen beim Start (+ fotos.test.ts)
  lib/zip.ts                  ZIP ohne Kompression (eigener Code, keine Bibliothek)
  lib/share.ts, versand.ts    Teilen/Download (mehrere Dateien), Zwischenablage, Betreff/Mailtext, Auswahl PDF/Fotos, «gesendet»
  pdf/protokoll.ts            PDF-Layout (+ protokoll.test.ts)
  pdf/index.ts                Firmenangaben, Bausteine/Skizzen als Bilder aufbereiten, protokollPdf()
  pdf/vorschau.ts             pdf.js-Rendering (Zoom für Handy)
  screens/ProjekteScreen      Projektliste, Menü (Neues Projekt, Bearbeiten, Anordnen, Importieren, Exportieren, Löschen)
  screens/ProjektScreen       Projektansicht, Zahnrad = Projekt-Einstellungen, Entwürfe/Abgeschlossen
  screens/KontrolleDialog     «Neue Kontrolle» / «Kontrolle vorbereiten»
  screens/KontrolleScreen     Editor (Autosave, Sprungliste, Anfügen unten, Abschliessen-Dialog)
  screens/kontrolle/Bloecke   Blockinhalte (Checkliste mit mehreren Anmerkungen) und Bausteine
  screens/kontrolle/Fotos     Fotos am Ende des Editors (nicht Teil des Protokolls)
  screens/kontrolle/ProtokollBlatt  Protokoll als HTML-Blatt (Durchsicht), gleicher Aufbau wie das PDF
  screens/DurchsichtScreen    Durchsicht/Unterschriften; abgeschlossen: «Abschliessen und senden»
  screens/UnterschriftScreen  Unterschreiben (Ingenieur, Polier, Hinterlegen)
  screens/PdfScreen           PDF-Vorschau
  screens/MailScreen          «Mail an mich einrichten» mit Test-PDF
  screens/MaengelScreen, EinstellungenScreen (inkl. «Speicher (Fotos)»)
  ui/                         route.ts, Toast, Toggle2, Bemerkungsfeld (Text/Zeichnen), SignaturPad, Zeichenfeld,
                              ZoomUmschalter, handy.ts (useHandy), Eingabe.tsx (Textfelder mit Puffer, siehe Stolpersteine)
e2e/                          Browser-Tests (Playwright-Skripte) + Testdaten
design/                       Prototyp (HTML, gebündelt) und Designentscheidungen.md
scripts/icons.mjs             Icon-CSS-Generator
```

### Routen (`src/ui/route.ts`)

`#/` Projekte · `#/projekt/:id[/einstellungen]` · `#/kontrolle/:id` Editor · `…/durchsicht` · `…/unterschrift/ing|unt` · `…/pdf` · `#/maengel` · `#/einstellungen[/unterschrift|/mail]`.
`navigate()` legt Einträge mit `state.app` und dem bisherigen Weg (`state.spur`) an. `goBack(ziel)` springt zum letzten Vorkommen von `ziel` im Weg zurück (`history.go(-n)`), sonst ersetzt es den aktuellen Eintrag durch `ziel`. So führt nach «Zum Projekt» im Abschluss-Screen «Projekte» wirklich zu den Projekten.

### Datenmodell (Kurzfassung, `src/data/model.ts`)

- `Projekt`: nr, name, kurz (für Dateinamen), unt (Unternehmer), planOn, objOn, objekte[{name, polier}], sort.
- `Kontrolle`: bk (z.B. `P1002-BK-014`, Revision `… Rev. 1`), status `vorbereitet | entwurf | abgeschlossen | ersetzt`, objekt, polier, bauteil, plan, planIndex, kontrolleur, datum/von (+ datumAuto/vonAuto → «nachgetragen»), bis, wetter, temp, betonDatum, punkte (`ok | m | nr`), anmerkungen (pro Prüfpunkt eine Liste `{id, text, zeichnung?}`; ältere Daten: bemerkungen + skizzen, werden beim Lesen als eine Zeile übernommen, `anmerkungenOf`), zeilen (Bemerkungszeilen mit optionaler Zeichnung), ergebnis (`gruen | orange`), massnahme (`beheben | foto | kontrolle`), bloecke (Titel, ausgeblendet, angefügte Bausteine; die Reihenfolge der festen Blöcke ist fix), bausteine (Inhalte Freitext/Skizze), ing/unt (Unterschrift: img, name, vertreter, at, status `signed | abwesend | verweigert`), sentAt, closedAt, revVon, abschluss (eingefrorene Firmenangaben), fotoGruppe (Revisionen teilen sich die Fotos), fotosBehalten. `pendenzen` ist ungenutzt (nur für alte Daten).
- `Settings`: Profil, firma, adresse, hinweis, logo, unterschrift (hinterlegt), mode, maengel (Häufige Mängel pro Prüfpunkt), mailTestAt, lastBackup, fotoFrist (Tage, 0 = nie, Standard 30), mailGrenzeMb (Standard 15).
- `FotoDatei` (Tabelle `fotos`): gruppe, blob (Original), typ, groesse, vorschau (480 px), at, gesichertAt.

## 5. Abläufe und Regeln (umgesetzt)

Neuer und vorrangig sind die Abschnitte 11 und 13.

**Editor** (einspaltig, Blöcke in fester Reihenfolge): Projektdaten (zugeklappt) · Datum/Zeit (offen; Datum/Zeit automatisch, Änderung → «nachgetragen am …»; Betonierdatum Heute/Morgen bzw. Montag am Freitag/Datum; Witterung Sonnig/Bewölkt/Regen/Schnee und Temperatur −10…40 mit Slider und ± – beide bei jeder neuen Kontrolle leer) · Checkliste (✓ / Anmerkung / nicht relevant; «Alles i.O.» nur ohne Anmerkungen; pro Prüfpunkt mehrere Anmerkungen, je eine Zeile mit Text oder Skizze, «+ Anmerkung», Löschen mit Rückfrage; ein Chip aus den Häufigen Mängeln füllt die leere Zeile oder gibt eine neue) · Kontrollbemerkungen (zugeklappt; Anmerkungen aus der Checkliste automatisch; eigene Zeilen; Löschen fragt nach, leere Zeilen direkt) · Kontrollbeurteilung (i.O. / mit Mängeln + genau eine Massnahme).
- Ein Tipp auf die Kopfleiste klappt auf/zu. Ein Menü ⋯ haben nur angefügte Bausteine (Ausblenden, Duplizieren, Titel ändern, Löschen); die festen Blöcke haben keines und kein «Pflicht»-Schild. Kein Verschieben (Feedback: der Aufbau ist gut so).
- Ganz unten «Anfügen» mit Symbolen: Freitext (Text/Zeichnen) und Skizze kommen nach der Kontrollbeurteilung dazu und stehen im Protokoll nach den Kontrollbemerkungen. «Fotos» öffnet den Fotobereich (Kamera, Mediathek) – Fotos sind **nicht** Teil des Protokolls.
- Hinweis, Visum und Ablage nur in Vorschau/PDF. Keine Pendenzen, keine Vorlagen.
- Autosave: lokale Kopie, Speichern nach 400 ms und beim Verlassen; vor dem Wechsel zu Durchsicht/Vorschau wird gewartet (`flush`).

**Unterschrift:** «Zur Unterschrift» → Dialog nur bei offenen Punkten (mit «Springen ›») → Durchsicht (Blatt mit Visum-Feldern, ohne Zurück-Knopf oben, Dateiname unten). Der nächste Schritt steht als Hauptknopf in der Fussleiste: «Meine Unterschrift einsetzen» bzw. «Ich unterschreibe» → «Polier unterschreibt» → «Abschliessen»; daneben «Unterschriften n von 2».
- Kontrolle durch: «Hinterlegte Unterschrift» oder «Unterschreiben», **ohne Vertretung** (wer kontrolliert, trägt den eigenen Namen in «Kontrolliert durch» ein). Alte Daten mit `ing.vertreter` werden weiterhin als «… i.V. von …» angezeigt.
- Unternehmer: der Polier aus Projekt/Objekt steht fest (keine Eingabe, keine Auswahl); sonst «Vertreten durch» mit Namen → «Name i.V. von Polier». Ohne erfassten Polier ist «Vertreten durch» Pflicht. Dazu «Nicht anwesend», «Verweigert».
- Unterschriftsfeld: Pointer Events, Stiftdruck, Handballen-Erkennung (nach erstem Stift werden Finger ignoriert), Querformat am Handy als Vollbild.
- Gesperrt ist ein Entwurf erst, wenn der **Polier** unterschrieben hat (`polierUnterschrieben`): dann bleibt die unterschriebene Fassung (Status `ersetzt`), Bearbeitung in neuer Revision `Rev. n`. Hat nur der Ingenieur unterschrieben (oder «nicht anwesend»/«verweigert» vermerkt), bleibt der Editor offen; die erste Änderung entfernt die Visa mit Hinweis (kein `Rev. 1` für einen Tippfehler).
- Abschliessen (Unterschriften 2 von 2): Dialog mit «Ende der Kontrolle» (Vorschlag jetzt, änderbar; bei einer Kontrolle von einem anderen Tag leer), Status `abgeschlossen`, Firmenangaben eingefroren → Screen «Protokoll senden»: Häkchen «Protokoll (PDF)» (Standard an) und «Fotos mitsenden» (Standard aus); unter «Foto-Optionen»: verkleinert 2000 px/JPEG 80 % oder Originalgrösse, «Fotos nicht löschen» (sonst gilt die Frist aus den Einstellungen). Grösse der Auswahl, Warnung über der Mail-Grenze. Nur zwei Aktionen: «Senden» (Teilen-Menü, z.B. Outlook, OneDrive) und «Später senden» (bleibt in der App, zurück zum Projekt, erscheint auf der Startseite unter «Zu senden»). Die Ansicht bleibt nach dem Senden gleich (nochmals senden, Fotos separat, später senden); «Nochmals senden» in der Projektliste öffnet sie wieder. Dazu klein «PDF ansehen» und «Korrigieren» = neue Revision.

**PDF und Vorschau-Blatt** (gleicher Aufbau): A4, Kopf (Logo oder Firmenname, Adresse rechts), Projektangaben zweispaltig mit «Schlüssel: Wert» auf einer Zeile, **keine Checkliste** (nur ihre Anmerkungen in den Kontrollbemerkungen, mehrere pro Prüfpunkt mit «•» untereinander, Skizzen darunter), Freitext/Skizze, dann am Fuss der Seite Kontrollbeurteilung (Kästchen mit Kreuz, nur gewählte Massnahme), Hinweis, Visum, Ablage; Fusszeile Dateiname + «Seite x von y». Keine Fotos. Entwürfe tragen «ENTWURF». Passt der Fussbereich nicht auf Seite 1, beginnt er oben auf Seite 2.

**Dateiname:** `JJJJMMTT_Projekt_Objekt_Bauteil.pdf`, z.B. `20261008_Linden_Haus 8_Decke 1.OG.pdf` (Kürzel ersetzt den Projektnamen; Leerschläge bleiben, nur unzulässige Zeichen `\ / : * ? " < > | _` fallen weg). Fotos: `Linden_Haus 8_Decke 1.OG_01.jpg` …, ZIP `…_Fotos.zip` (ohne Datum).

**Versand:** `navigator.share({ files, title, text })`; eigene Adresse vorher in die Zwischenablage; nach erfolgreichem Teilen `sentAt` (wenn das Protokoll dabei war). Die Dateien werden **vor** dem Tipp aufbereitet (`sendungVorbereiten`: PDF, verkleinerte Fotos), weil der Browser das Teilen nur rund 5 s nach dem Tipp erlaubt. Chrome auf Android teilt keine ZIP-Dateien und höchstens 10 Dateien bzw. 50 MB pro Vorgang: die Fotos gehen einzeln als JPEG mit, bei mehr in mehreren Teilen («Senden · Teil 1 von 2», ein Tipp pro Teil, `pakete()`). Lehnt der Browser ab, erscheint eine Meldung (kein stiller Download). Fallback am PC (kein Teilen): Download von PDF und ZIP.

**Fotos:** Original in IndexedDB, dazu Vorschau. Status pro Foto «nicht gesichert» / «gesichert» (einmal geteilt oder gespeichert). Nach der Frist fragt die Startseite, ob übergebene Fotos gelöscht werden sollen, von selbst löscht die App nichts (Einstellungen → Speicher: 7/14/30/60/90 Tage oder nie), ausser bei «Fotos nicht löschen» (pro Kontrolle, im Abschluss-Screen und in Einstellungen → Speicher); nicht gesicherte nie. Hinweis beim Start, wenn in den nächsten 3 Tagen Fotos gelöscht werden. Listen zeigen z.B. «12 Fotos · werden am 15.11. gelöscht». Einstellungen → Speicher: Gesamtgrösse, Liste pro Kontrolle nach Grösse, Löschen pro Kontrolle, «Alle gesicherten Fotos löschen», Mail-Grenze. Fotos sind nicht in der JSON-Sicherung. Fotos ohne Kontrolle (gelöschter Entwurf, Projekt) räumt der Start auf.

**Handy** (`max-width: 600px`): Bemerkungsfelder nur als Text, ohne Umschalter Text/Stift (gezeichnet wird am Tablet mit dem Stift; eine vorhandene Skizze bleibt und wird erwähnt). Titel in eigener Zeile, Kurztexte (`.nur-handy`/`.nur-gross`), Dialoge im Vollbild, Listenknöpfe unter dem Text, «Vergrössern» für Blatt und PDF; `max-height: 520px` → Unterschrift im Vollbild.

## 6. Bewusste Abweichungen und offene Fragen an den Nutzer

1. **Checkliste im PDF:** entschieden (Feedback): nicht im Protokoll, nur die Anmerkungen in den Kontrollbemerkungen.
2. **Datum/Zeit** sind native Eingabefelder (`type=date/time`) statt Textfelder wie im Prototyp.
3. **Polier** beim Unterschreiben: Eingabefeld mit Vorschlagsliste statt reiner Auswahl.
4. **Zusätzlich zum Prototyp:** «Rückgängig» beim Unterschreiben, Hinweis «Speicher geschützt» (persistenter Speicher), Handy-Anpassungen, «Als Basis für neue Kontrolle».
5. **Revisionen** tragen `_Rev1` im Dateinamen (seit 22.12.2026).
6. **Logo:** im Prototyp ein Platzhalter «Muster»; umgesetzt als Upload, ohne Logo steht der Firmenname.

## 7. Erkenntnisse und Stolpersteine

- `useLiveQuery` liefert beim Routenwechsel kurz das alte Ergebnis → in `App.tsx` nur verwenden, wenn `id` zur Route passt.
- Editor-Autosave: vor Navigation `await flush()`, sonst liest der nächste Screen kurz den alten Stand.
- Dexie `update(id, { feld: undefined })` löscht das Feld (gewollt beim Entfernen von Unterschriften).
- pdf-lib wirft bei Zeichen ausserhalb WinAnsi → immer über `pdfText()`.
- pdf.js-Worker ist `.mjs` → muss in den Workbox-`globPatterns`, sonst funktioniert die Vorschau offline nicht.
- Variablen in Komponenten vor Verwendung deklarieren: ein Fehler dieser Art (TDZ) liess die Durchsicht bei leerer Bemerkungszeile abstürzen und fiel erst im Browser-Test auf.
- Textfelder, die direkt in die Datenbank schreiben (Einstellungen, Projekt), dürfen den Wert nicht sofort aus `useLiveQuery` übernehmen: der Cursor sprang sonst beim Ändern mitten im Text ans Ende. Dafür `Eingabe`/`Textbereich` aus `src/ui/Eingabe.tsx` verwenden (eigener Stand, solange das Feld den Fokus hat). Der Editor hat das Problem nicht (lokale Kopie mit Autosave).
- Chrome auf Android teilt keine ZIP-Dateien, **obwohl `navigator.canShare` es erlaubt** (Emulator-Test): `share` lehnt erst nach dem Tipp ab. Fotos gehen deshalb immer einzeln mit, ein ZIP gibt es nur beim Herunterladen am PC.
- Ein eingefrorener Hintergrund-Tab mit laufender IndexedDB-Transaktion blockiert das Speichern in allen anderen Fenstern. Darum ruht ein verdecktes Fenster (`ui/fenster.ts`), und die Datenbank-Version wird nicht ohne Not erhöht (ein Upgrade würde an einem solchen Tab ebenfalls hängen); neue Felder ergänzt `nachfuehren()` in `db.ts` beim Start und nach dem Import.
- Prettier ist nicht eingerichtet; der Code ist von Hand im Stil von Prettier mit `printWidth` ≈ 200 und einfachen Anführungszeichen formatiert. Nicht automatisch mit Standardbreite formatieren (macht riesige Diffs).
- Testumgebung (Claude Code Cloud): Chromium unter `/opt/pw-browsers`, Playwright global unter `/opt/node22/lib/node_modules/playwright`; `e2e/pw.mjs` findet beides.

## 8. Tests

- **Unit (Vitest, `npm test`):** `src/data/editor.test.ts`, `src/pdf/protokoll.test.ts` (echtes PDF erzeugen und zurücklesen), `src/lib/signatur.test.ts`, `src/lib/versand.test.ts`, `src/lib/fotos.test.ts` (Löschfrist, Listen-Text, CRC des ZIP), `src/data/backup.test.ts`.
- **Browser (`e2e/`):** `design.mjs` prüft die Designentscheide, `feedback.mjs` die Punkte aus dem Feedback (inkl. ZIP-Inhalt, Rückfrage nach der Löschfrist, Migration alter Fotos), `befunde.mjs` die Punkte aus Abschnitt 11 (Polier, Senden in Teilen wie auf Android, Nummern, Revision, Endzeit, Sperre, Vorschlag, Einrichten, Import, Auffangnetz), `pruefbericht.mjs` die Punkte aus Abschnitt 13; `run1`–`run6`, `shots` decken Editor, Unterschriften, PDF/Versand/Offline, Bausteine und Handy ab. Anleitung in `e2e/README.md`.
- Vor jedem Push: `npm run lint && npm test && npm run build`, dann die Browser-Tests gegen `vite preview`.

## 9. Nächste Schritte

1. Nachtest im Android-Emulator (Fotos teilen, Drehsperre, zweites Fenster), danach Test auf dem Samsung-Tablet: PWA installieren, offline (Flugmodus), Stift (Druck, Handballen; **Skizze: senkrechte Striche zeichnen** – siehe Abschnitt 11), Teilen-Menü an die Mail-App (kommt der Betreff an?), Kamera und Fotos (bleibt das Foto, wenn Android die App im Hintergrund beendet? Senden mit 5, 9 und 12 Fotos, Grösse), Cursor in den Textfeldern, Datums-/Zeitformat de-CH, Sonnenlicht-Modus draussen, Sicherung exportieren/importieren.

## 10. Feedback aus dem ersten Test (Feedback.docx) – Umsetzung

| # | Rückmeldung | Umsetzung |
|---|---|---|
| 1 | Nach «Zum Projekt» führte «Projekte» zurück zu «Abschliessen und senden» | `goBack` springt gezielt im Verlauf zurück (`state.spur`) |
| 2 | Dateiname soll Leerschläge abbilden | Leerschläge bleiben (`dateiStamm`) |
| 3 | Checkliste ist nicht Teil des Protokolls | aus Blatt und PDF entfernt |
| 4 | Vorschau-Blatt und PDF sahen verschieden aus, PDF-Aufbau mit kleinerem Kopf besser | Blatt zeigt «Schlüssel: Wert» auf einer Zeile wie das PDF |
| 5 | Ziehen zum Verschieben nicht nötig | Ziehgriff und ↑/↓ entfernt, feste Reihenfolge |
| 6 | Witterung/Temperatur vom letzten Protokoll übernommen | immer leer |
| 7 | Checkliste: pro Bemerkung eine Zeile, im Protokoll mit Punkten untereinander | `anmerkungen` pro Prüfpunkt |
| 8 | Bausteine nur unten, mit Symbolen | «Anfügen» unten: Freitext, Skizze, Fotos |
| 9 | Adressfeld in den Einstellungen springt ans Ende | `Eingabe`/`Textbereich` mit Puffer, auch Projekt- und Objektfelder, Mail-Adresse |
| 10 | Protokoll zur Seite legen und später senden | «Später senden», Startseite «Zu senden» |
| 11 | Fotos (Konzept «Feedback Fotos» und «Fotos löschen») | siehe Abschnitt 5 «Fotos» und «Versand» |
| 12 | (Nachtrag) Am Handy kein Umschalter Text/Stift | Bemerkungsfeld am Handy nur Text |
| 13 | (Nachtrag) Abschluss nur «Senden» (Teilen-Menü) und «Später senden» (in der App), kein Löschen dort, aber «Fotos nicht löschen» | umgesetzt, «Speichern» (Download) entfällt |
| 14 | (Nachtrag) Unterschrift: Ingenieur ohne Vertretung; Polier ohne Auswahl, nur aus Projekt/Objekt oder «Vertreten durch» | umgesetzt |
| 15 | (Nachtrag) Abschluss-Ansicht bleibt nach dem Senden gleich; «Nochmals senden» in der Projektliste öffnet sie | «Senden» und «Später senden» immer sichtbar, nur ein Vermerk «Gesendet …» kommt dazu; «Später senden» setzt `spaeter` → wieder unter «Zu senden» (`zuSenden()`), bis erneut gesendet wird |

Diese Entscheide sind neuer als `design/Designentscheidungen.md` und gehen dort vor, wo sie widersprechen (Checkliste im PDF, Ziehgriff, Baustein «Fotos» mit Folgeseiten, «Vertreten durch» bei beiden Unterschriften).

Offen bzw. bewusst so gelöst: Leerschläge im Dateinamen bleiben echte Leerschläge (im Beispiel des Nutzers stand «Decke-1OG» mit Bindestrich – falls Bindestriche gewünscht sind, nur `dateiStamm` anpassen). Bildtexte alter Fotos gehen bei der Übernahme verloren (Fotos haben keinen Text mehr).

## 11. Testbericht und Bewertung vom 10.12.2026 – Umsetzung

Grundlage: die Projekt-Dokumente «Testbericht 2026-12-10» (Fehler) und «Bewertung Arbeitsablauf und Design 2026-12-10» (Bedienung). Alle Punkte sind umgesetzt; `e2e/befunde.mjs` prüft sie. Diese Entscheide sind neuer als die Abschnitte 5 und 10 und gehen dort vor, wo sie widersprechen (noch neuer: Abschnitt 13).

| Punkt | Umsetzung |
|---|---|
| Senden mit vielen Fotos | Dateien vor dem Tipp aufbereiten; Pakete zu höchstens 10 Dateien / 45 MB, ein Tipp pro Teil; Meldung statt stillem Download; Mailtext ohne ZIP, wenn die Fotos einzeln mitgehen (`lib/versand.ts`) |
| PDF-Fehler nach App-Update | Hinweis «Neue Version bereit – Neu laden» (Service Worker `controllerchange`, `App.tsx`); schlägt das Nachladen fehl, bietet der Screen «Neu laden» an (`ui/Fehler.tsx`, `istLadefehler`) |
| Polier | Bis zum Visum massgebend ist Projekt/Objekt (`polierOf`), nicht der Stand beim Anlegen. Objekt ohne Polier: keiner, «Vertreten durch» ist Pflicht. Ohne Objekte gilt ein Polier (nur einer erfassbar) |
| «Hinterlegen» aus der Durchsicht | führt zurück zur Durchsicht (`zurueck()` in `route.ts`) |
| Endzeit | im Abschliessen-Dialog änderbar; an einem anderen Tag leer |
| Protokollnummern | `kontrolleAnlegen` (Transaktion) merkt sich `Projekt.letzteBk`: keine Wiederverwendung nach dem Löschen, kein Doppel bei zwei Tipps |
| Lange Bemerkung im PDF | Zeile höher als eine Seite wird über mehrere Seiten geführt («(Fortsetzung)») |
| Auffangnetz | `Fehlergrenze` um jeden Screen; Anzeige oben rechts zeigt «speichert …» / «gespeichert» / «nicht gespeichert» (`ui/status.ts`), Autosave fängt Fehler ab und versucht es erneut |
| Doppeltipp | Knöpfe gesperrt, solange gespeichert wird; `neueRevision` liefert einen vorhandenen Entwurf der Revision |
| Sortieren nach Import | Reihenfolge wird neu durchnummeriert |
| Import | Rückfrage, wenn Einträge ersetzt würden; Einstellungen des Geräts bleiben, ausser mit Häkchen (`ui/useImport.tsx`) |
| Feld «Kürzel» | entfernt (ohne Funktion) |
| Begriffe | «Zur Unterschrift» → «Abschliessen» → «Protokoll senden»; «Inhalt» statt «Blöcke»; «Unterschriften n von 2» statt «Visa»; Fotos «noch nicht gesendet» / «gesendet» statt «gesichert» |
| Erste Einrichtung | Liste «Einrichten» auf der Startseite (Name und Firma, Unterschrift, Mail), bis alles erledigt oder ausgeblendet ist |
| Sperre nach Unterschrift | erst nach der Unterschrift des Poliers (siehe Abschnitt 5) |
| Durchsicht | nächster Schritt als Hauptknopf in der Fussleiste; am Handy das Blatt als lesbare Liste (15 px, einspaltig) statt verkleinertes A4, ohne «Vergrössern» |
| Beurteilung | Vorschlag aus der Checkliste (`mitVorschlag`, `Kontrolle.ergebnisAuto`): alles i.O. → «i.O.», Anmerkung → «mit Mängeln» ohne Massnahme (die wird bewusst gewählt); ein Tipp bestätigt den Vorschlag |
| Senden-Screen | ein Häkchen «Fotos mitsenden», Rest unter «Foto-Optionen»; ein Satz, was beim Senden passiert; Link zur Mail-Einrichtung, solange sie fehlt |
| Checkliste | Symbole mit Wort darunter: «i.O.», «Anmerkung», «entfällt» |
| Editor | Menü ⋯ nur bei Bausteinen, kein «Pflicht»-Schild |
| Startseite | «+ Neues Projekt» sichtbar neben ⋯ |
| Meldungen | mittig über der Fussleiste, schmaler |

Nicht in dieser Umgebung prüfbar, am Tablet zu bestätigen:
- **Skizze mit dem Stift:** `touch-action: pan-y` gilt auf Android auch für den Stift. `Zeichenfeld.tsx` unterbindet das Scrollen jetzt, solange ein Strich läuft (`touchstart`/`touchmove` mit `preventDefault`). Ob senkrechte Striche damit sauber gezeichnet werden, zeigt erst das Gerät.
- **Teilen:** Die Grenze von 10 Dateien / 50 MB stammt aus dem Chromium-Quellcode (`kMaxSharedFileCount`, `kMaxSharedFileBytes`); im Test ist sie nachgestellt.
- **Kamera:** Android kann die App im Hintergrund beenden, während die Kamera offen ist.

## 12. Verteilen, Dateigrenze und Design-Durchsicht vom 16.12.2026 – Umsetzung

**Hosting:** `.github/workflows/pages.yml` baut bei jedem Push auf `main` (lint, test, build) und veröffentlicht `dist/` auf GitHub Pages. Eingeschaltet seit 16.12.2026 (Settings → Pages → Source: «GitHub Actions»). Am Build war nichts zu ändern: `base: './'`, Manifest mit `start_url`/`scope` `./` und Hash-Routing laufen in jedem Unterordner (geprüft unter `/bewehrungskontrolle/`, auch offline). Die Daten gehören zur Adresse (Origin): wer von NAS auf Pages wechselt, nimmt sie mit Sicherung exportieren/importieren mit.

**Dateien** (`src/data/backup.ts`, alle mit `app: 'baukontrolle'`; die Datei sagt über `typ`, was sie ist, jeder Import-Knopf nimmt jede):

| Datei | `typ` | Inhalt | Import |
|---|---|---|---|
| Setup-Datei | `setup` | firma, adresse, hinweis (Haftungshinweis), logo (Standardlogo), maengel, mailGrenzeMb | immer mit Rückfrage; ersetzt die Firmenangaben (leere Felder ändern nichts), Mängel werden ergänzt; Name, Mail, Unterschrift, Farbmodus bleiben (`mitSetup`) |
| Projekt-Datei | `projekt` | ein Projekt (inkl. `logo`), maengel, keine Protokolle | Rückfrage nur, wenn es das Projekt schon gibt; Mängel werden ergänzt (auch auf einem frischen Gerät) |
| Sicherung | `sicherung` (ältere ohne `typ`) | alles ausser Fotos | wie bisher |

- Dateien kommen von aussen: `leseDatei` prüft den Aufbau; ein Logo muss PNG oder JPEG als Data-URL sein und höchstens rund 500 KB (`pruefeLogo`), sonst wird die Datei abgelehnt (pdf-lib kann nichts anderes einbetten).
- **Projektlogo:** `Projekt.logo` ersetzt im Protokoll das Standardlogo (`firmaAktuell`/`firmaFuer` in `src/pdf/index.ts`, für Blatt, PDF und den eingefrorenen `abschluss`). Abgeschlossene Protokolle behalten ihr Logo.
- Oberfläche: Einstellungen → «Setup-Datei» (importieren/exportieren); Startseite «Einrichten» → «Setup-Datei der Firma importieren», solange kein Firmenname erfasst ist; Projekt → Einstellungen → «Logo im Protokoll» und «Projekt exportieren».
- Chrome auf Android teilt keine JSON-Dateien (nicht auf der Liste der erlaubten Dateitypen): Exporte werden dort heruntergeladen (Ordner Downloads) und von dort weitergegeben.

**Grenze von 10 Dateien:** am 16.12.2026 nachgeprüft. Chromium (`chrome/browser/webshare/share_service_impl.h`, Stand `main`): `kMaxSharedFileCount = 10`, `kMaxSharedFileBytes = 50 MiB`; die Android-Fassung (`ShareServiceImpl.java`) wird laut Kommentar damit synchron gehalten, liess sich hier aber nicht direkt öffnen. Die App teilt weiterhin in Paketen (`pakete()`), neu mit Hinweis vorab: im Fotobereich des Editors ab 10 Fotos, auf «Protokoll senden» schon vor dem Häkchen «Fotos mitsenden» (`fotosEinzeln()`, `teileFuer()`); nur auf Geräten, die Fotos einzeln teilen.

**Design-Durchsicht** (alle Screens in allen drei Modi, Kontraste nach WCAG und Tippziele gemessen):

| Befund | Umsetzung |
|---|---|
| Umrisse von Knöpfen, Feldern und Karten zu schwach (Hell 1.4:1, Dunkel 2.6:1) | eigene Farbe `--ctl-border`, in allen Modi ≥ 3.5:1; Trennlinien bleiben fein |
| Fortschrittsbalken und Massnahmen-Markierung in Hell/Sonnenlicht blass (2.2:1 bzw. 1.7:1) | `--ok-bar`, dunkleres `--warn` in den hellen Modi; Ring der Beurteilung in Schriftfarbe |
| «entfällt»-Punkte mit 50 % Deckkraft kaum lesbar (2.9:1) | 70 % |
| Tippziele 44 px («Alles i.O.», Mängel-Chips, Umschalter Text/Stift) | 48 px |

Entschieden und umgesetzt (16.12.2026, `design/Designentscheidungen.md` nachgeführt): Hauptknopf gefüllt statt nur mit Kontur (`.btn-primary` in `app.css`; im Modus Sonnenlicht war er schwächer als der Zweitknopf); Farbmodus mit einem Knopf in der Kopfzeile wechselbar (`modus-btn` in `App.tsx`, Dunkel → Hell → Sonnenlicht).

Hinweise zur Dateigrenze sprechen von «Grenze des Browsers» statt «Android»: die Grenze kommt von Chrome (Android und PC). Safari auf iOS hat sie laut Chromium-Fehlerbericht 408128761 nicht; iOS ist ungetestet.

Tests: `src/data/backup.test.ts`, `e2e/setup.mjs`.

## 13. Prüfbericht vom 22.12.2026 – Umsetzung

Grundlage: Durchsicht des Codes und Test im Android-Emulator (Tablet und Smartphone). Diese Entscheide sind neuer als die Abschnitte 5, 10, 11 und 12 und gehen dort vor, wo sie widersprechen. `e2e/pruefbericht.mjs` prüft sie.

| # | Befund | Umsetzung |
|---|---|---|
| 1 | Änderungen am Projekt veränderten abgeschlossene Protokolle | Projekt- und Firmenangaben werden mit der Unterschrift des Poliers (spätestens beim Abschliessen) festgehalten (`abschluss.projekt`, `projektFuer`). Ältere Protokolle erhalten beim ersten Start den heutigen Stand (`nachfuehren`) |
| 2 | Beispieltext als Haftungshinweis im Protokoll | Standard leer, der alte Beispieltext wird geleert; ohne Text fehlt der Abschnitt. «Einrichten» erinnert daran |
| 3, 22 | «i.O.» trotz Anmerkungen, «vollständig» ohne Massnahme | `widerspruch()`: Hinweis im Block und im Dialog vor der Unterschrift; «teilweise», bis eine Massnahme gewählt ist |
| 4 | Gleiche Protokollnummer auf Tablet und Handy | freiwilliges Kürzel pro Gerät (Einstellungen → Profil): `P1002-BK-MS-001`. Leer = Format wie bisher |
| 5 | Gespeicherte Unterschrift unter fremdem Namen | nur, wenn «Kontrolliert durch» der eigene Name ist (`eigeneKontrolle`) |
| 6 | Scrollen verstellte die Temperatur | `TempGriff`: nur Tippen oder waagrechtes Ziehen |
| 7 | «Gesendet» auch ohne Versand, Fotos danach gelöscht | Das Teilen-Menü meldet nur die Übergabe: «An eine App übergeben …» mit «Doch nicht abgeschickt?». Fotos werden **nie mehr von selbst gelöscht**; nach der Frist fragt die Startseite («Alte Fotos») |
| 8 | Ersetzte Fassung mit «ENTWURF» | «ERSETZT DURCH REV. n» (`kennzeichen`) |
| 9 | Massnahme vorausgewählt | nie; sie wird immer bewusst gewählt |
| 10 | Revision mit gleichem Dateinamen | `…_Rev1.pdf` |
| 11, 21 | Keine Erinnerung an die Sicherung, gleiche Dateinamen | Hinweis auf der Startseite nach 14 Tagen; Dateiname mit Uhrzeit; Meldung nennt den Ordner «Downloads» |
| 12 | Ende vor Beginn | Warnung, «Trotzdem abschliessen» bleibt möglich |
| 13 | Projektnummer liess sich leeren | Pflichtfelder springen auf den alten Wert zurück (`Eingabe pflicht`) |
| 14 | «Firma» als Platzhalter im Protokoll | entfällt |
| 15 | Entwicklungswerkzeuge mit bekannten Lücken | aktualisiert (Vitest 5, vite-plugin-pwa 2). Es bleiben 4 mittlere Meldungen zu `glob`/`minimatch` in `workbox-build`, für die es noch keine passende Version gibt; betroffen ist nur der Build, nicht die App |
| 16 | Notizen veraltet | diese Datei, `CLAUDE.md`, `e2e/README.md` |
| 17 | Fotos teilen schlug auf Android fehl | immer einzeln, ZIP nur beim Herunterladen |
| 18 | Speichern konnte hängen | verdecktes Fenster ruht (`Fenster.tsx`, `ui/fenster.ts`); dauert das Speichern über 5 s, erscheint ein Hinweis (`ui/status.ts`). Die Ursache im Emulator liess sich nicht nachstellen, nur der Mechanismus (Abschnitt 7) |
| 19 | Zurück-Taste bei offenem Dialog verliess den Screen | jeder Dialog (`ui/Dialog.tsx`) und «Inhalt» haben einen Verlaufseintrag (`useZurueckTaste`); mit Eingaben fragt der Dialog nach. Neue Dialoge immer mit `Dialog` bauen |
| 20 | Skizze am Handy nicht möglich | Knopf «Finger» (am Handy von Anfang an ein, ein Stift schaltet ihn aus) |
| 23, 24 | Menü ⋯ unter der Tab-Leiste, Titel abgeschnitten | `insBild`; Titel «Durchsicht» |
| 25 | App drehte trotz Drehsperre | `orientation` aus dem Manifest entfernt; wirkt auf installierten Apps erst, wenn Android das Manifest neu geladen hat |

Am Gerät noch zu bestätigen: 17 (Fotos teilen), 18 und 25.

## 14. Design-Überarbeitung vom 22.12.2026

Massstab: pro Seite eine klare Hauptaktion, zuerst die Arbeit, dann das Nachschlagen. Neuer als `design/Designentscheidungen.md` und die Abschnitte 5 und 10–13, geht dort vor. `e2e/gestaltung.mjs` prüft die Punkte.

| Seite | Vorher | Jetzt |
|---|---|---|
| Kopfzeile | Protokollnummer als Titel, am Handy zwei Zeilen, «gespeichert» überall | Bauteil als Titel, Nummer und Projekt klein darunter (`.topbar-unter`); am Handy eine Zeile; «gespeichert» nur im Protokoll |
| Startseite | «Einrichten» mit erledigten Punkten zuoberst; angefangene Kontrolle nur über das Projekt erreichbar | «Weiterarbeiten» (letzte 3) und «Zu senden» zuerst; «Einrichten» zeigt nur, was fehlt |
| Projekt | Projektangaben und Poliere vor der Hauptaktion; bis zu drei Knöpfe pro Zeile | «Neue Kontrolle» zuoberst; Objekte und Poliere aufklappbar; ein Knopf pro Zeile (Öffnen, Starten, Senden oder PDF), Rest im Menü ⋯; 5 abgeschlossene, dann «Alle anzeigen» |
| Neue Kontrolle | Auswahlliste für das Objekt | bis 6 Objekte als Knöpfe mit Polier |
| Editor | Projekt und Bauteil doppelt; Status ◐ kaum sichtbar | Fortschritt in einer Zeile; Status als Icon, «vollständig» zurückhaltend; Anmerkung in Orange statt Violett; zugeklappte Blöcke kompakt |
| Unterschrift | fünf Knöpfe, am Handy auf drei Zeilen | Rückgängig/Löschen am Feld, erst nach dem ersten Strich |
| Senden | «Senden» und «Zum Projekt» beide gefüllt, langer Text, Auswahl auch ohne Fotos | eine Hauptaktion; Auswahl nur mit Fotos |
| Häufige Mängel | 9 Listen mit 9 Eingabefeldern | Übersicht mit Anzahl, ein Prüfpunkt aufgeklappt |
| Einstellungen | eine lange Seite | Übersicht mit heutigem Stand, Unterseiten `#/einstellungen/profil|firma|sicherung|fotos|darstellung`; Mail-Adresse nur unter «Mail an mich» |
| Querformat (ab 1000 px, `useBreit()`) | Inhalt links, rechts leer | Navigation links, Inhalt mittig, «Inhalt» fest neben dem Protokoll, Einstellungen zweigeteilt |
| Modus Hell | Karten kaum vom Grund zu unterscheiden | weisse Karten mit Rand auf hellem Grund |

Unverändert: PDF, Reihenfolge der Blöcke, Begriffe, Violett als Akzent, drei Farbmodi, Dunkel als Standard.

Dabei behoben: Das Protokollblatt stand beim Öffnen kurz ohne Projektangaben da (`App.tsx`, `kBereit`). «Speichern und bearbeiten» konnte auf langsamen Geräten einen Screen zu weit zurückführen, weil Dialog und Navigation je ein «Zurück» auslösten (`route.ts`, `unterwegs`); die Revision war dabei immer gespeichert.

## 15. Rückmeldung vom 23.12.2026

- **Zwei Farbmodi:** Dunkel und Hell. Hell hat jetzt den Kontrast des früheren Modus «Sonnenlicht» (fast schwarze Schrift, 2 px dicke Umrisse) mit weissen Karten. Wer «Sonnenlicht» gewählt hatte, hat Hell (`modus()` in `db.ts`, beim Start und beim Import einer Sicherung).
- **Checkliste:** Stichworte und «Verantwortung bei der Bauleitung» stehen nicht mehr auf der Hauptansicht, sondern hinter dem Knopf «i» beim Prüfpunkt (immer nur einer offen).
- **Mehrere Fotos nacheinander:** «Kamera» öffnet eine Kamera in der App (`Kamera.tsx`, `lib/kamera.ts`): auslösen, so oft man will, dann «Fertig». Jedes Foto wird sofort gespeichert. Die Kamera des Geräts gibt über die Dateiauswahl immer nur ein Foto zurück, deshalb die eigene. Auflösung bis 4000 px (`ImageCapture`), sonst das Bild der Vorschau. Licht, wenn das Gerät es anbietet. Ohne Erlaubnis bleibt der Weg über die Kamera-App.
- Auf einem echten Gerät noch zu prüfen: Bildqualität, Ausrichtung der Fotos im Hoch- und Querformat, Licht, Erlaubnis beim ersten Öffnen.

## 16. Foto-PDF (23.12.2026)

Anlass: Chrome teilt höchstens 10 Dateien, und viele einzelne Bilder sind in einer Mail unhandlich. Abschnitte 10 bis 13 beschreiben noch das Senden einzelner Fotos als Normalfall; das hier geht vor.

- **«Fotos mitsenden» schickt ein eigenes PDF** (`src/pdf/fotos.ts`): Kopf wie das Protokoll, zwei Fotos nebeneinander (bis zu 6 im Querformat pro Seite), darunter Nummer und Zeitpunkt der Aufnahme in der App. Das Protokoll selbst bleibt ohne Fotos. Name: `Linden_Haus 8_Decke 1.OG_Fotos.pdf`.
- **Qualität:** 2000 px, JPEG 80 %, wie beim Senden einzelner Fotos; die JPEG-Daten werden unverändert eingebettet. Das Verkleinern dreht die Bilder auch richtig (pdf-lib wertet die Ausrichtung aus der Kamera nicht aus).
- **Viele Fotos:** Das PDF wird so aufgeteilt, dass jede Mail unter «Höchste Grösse pro Mail» bleibt (Einstellungen → Fotos und Speicher, Standard 15 MB): `…_Fotos 1 von 2.pdf`, ein Tipp pro Teil, Nummern durchgehend. Am PC (Herunterladen) gibt es immer ein einziges PDF.
- **Foto-Optionen:** «Ein PDF» (Standard), «Einzeln» (verkleinert), «Originale». Für einzelne Bilder gelten weiterhin die Grenzen von 10 Dateien und 50 MB; der Hinweis dazu steht nur noch dort, nicht mehr im Editor.
- Lässt sich ein Foto im Browser nicht lesen (z.B. HEIC), geht es als Originaldatei mit, mit Hinweis.
- Geprüft mit 50 künstlichen Fotos zu je 3.4 MB (12 Megapixel): 2 Mails mit 14 und 10 MB. Auf einem echten Gerät noch zu prüfen: Bildqualität, Grösse mit echten Baustellenfotos, Dauer des Verkleinerns.
