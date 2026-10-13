# Übergabe – Baukontrolle (Stand 13.10.2026)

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
| 6 | Bausteine Freitext/Skizze/Fotos, Logo, schlanke Icons | ✅ |
| – | Handy-Format | ✅ |
| – | Abgleich mit Prototyp und `Designentscheidungen.md` | ✅ |
| 7 | Hosting (Cloudflare Pages oder Netlify, privates Repo) und Test auf dem echten Tablet | ⬜ offen |

- Branch: `claude/fervent-bardeen-qt662i`. Pull Requests: fabricefrei/Bewehrungskontrolle-Protokoll-#2 (Schritte 2–6, gemergt), fabricefrei/Bewehrungskontrolle-Protokoll-#3 (Handy-Format, Abgleich mit den Designentscheidungen, Übergabe; offen). Ist ein PR gemergt, neue Arbeit auf einem frischen Stand von `main` beginnen und einen neuen PR öffnen.
- **Nächster Schritt laut Nutzer:** Er testet die App selbst und formuliert danach konkrete Anpassungen. Alles bisher ist nur im Browser (Chromium) getestet, **nicht auf dem echten Tablet**.

## 3. Befehle

```bash
npm ci
npm run dev          # Entwicklungsserver
npm run build        # Icons generieren (prebuild) + Typprüfung + Build nach dist/
npm run lint         # 2 bekannte Warnungen (react-refresh in Toast.tsx, ObjektEditor.tsx), 0 Fehler
npm test             # Vitest, 26 Unit-Tests (Editor-Logik, PDF, Unterschrift, Versand)
npm run icons        # src/styles/icons.css aus den im Code verwendeten ph-…-Klassen erzeugen
npx vite preview --port 4173 --strictPort   # gebaute App, Voraussetzung für die Browser-Tests
node e2e/design.mjs  # Browser-Tests, siehe e2e/README.md
```

CI (`.github/workflows/ci.yml`): `npm ci`, `lint`, `test`, `build`. Die Browser-Tests laufen nicht in der CI.

## 4. Architektur

- **React 19 + TypeScript + Vite**, `vite-plugin-pwa` (Workbox). Kein Router-Paket: Hash-Routing in `src/ui/route.ts`, damit die Android-Zurück-Taste funktioniert.
- **Dexie** (`src/data/db.ts`), Tabellen `projekte`, `kontrollen`, `settings` (ein Datensatz `id: 'settings'`). Nur nicht indexierte Felder wurden ergänzt, deshalb gibt es weiterhin nur `version(1)`.
- **Design-System Nocturne** (`src/styles/nocturne.css`) + `app.css` + Farbmodi Dunkel/Hell/Sonnenlicht (`themes.ts`, CSS-Variablen). Primäre Buttons haben Kontur, keine Füllung. Touch-Ziele ≥ 48 px.
- **Icons:** Phosphor als generiertes CSS mit SVG-Masken (`src/styles/icons.css`). Neues Icon: `<i className="ph ph-name" />` schreiben, `npm run icons` (läuft auch vor jedem Build). Das Paket `@phosphor-icons/core` liefert die SVGs (devDependency).
- **Schrift:** Inter (nur Latein und Latein erweitert, woff2) über `@fontsource/inter`.
- **PDF:** `pdf-lib` mit Standardschrift Helvetica (WinAnsi; Zeichen ausserhalb werden ersetzt, Emojis weggelassen: `pdfText()`). Vorschau mit `pdfjs-dist` (Android-Chrome zeigt PDFs nicht inline). Beides wird per dynamischem Import nachgeladen; der Worker (`.mjs`) ist im Precache (`vite.config.ts`: `globPatterns` mit `mjs`, `maximumFileSizeToCacheInBytes` 3 MB).

### Dateien

```
src/
  App.tsx                     Kopfzeile, Tabs, Routing → Screens; gesperrte Kontrollen → Durchsicht/Abschluss
  data/model.ts               Datenmodell (siehe unten)
  data/db.ts                  Dexie, Einstellungen, nextBk, startWerte, neueRevision, revOf/bkBasis
  data/editor.ts              Logik ohne UI: Blöcke, Bausteine, Stand ●◐○, gespiegelte Mängel, offene Punkte,
                              Betonierdatum, nachgetragen, Dateiname, Visa, Unterzeichner (i.V.)  (+ editor.test.ts)
  data/catalog.ts             Inhalte: Checkliste (GRUPPEN), Massnahmen, Witterung, Hinweis, Verteiler, Mängel-Vorgaben
  data/backup.ts              JSON-Sicherung; Projekt-Export inkl. Häufiger Mängel, Import ergänzt sie
  lib/signatur.ts             Unterschrift: Striche → zugeschnittenes PNG
  lib/zeichnung.ts            Skizzen: farbige Striche, Radierer, PNG auf Weiss (oben/unten zugeschnitten)
  lib/bilder.ts               Fotos (1600 px JPEG) und Logo (800 × 300 PNG) verkleinern, Dateiauswahl/Kamera
  lib/share.ts, versand.ts    Teilen/Download, Zwischenablage, Betreff/Mailtext, «gesendet» vermerken
  pdf/protokoll.ts            PDF-Layout (+ protokoll.test.ts)
  pdf/index.ts                Firmenangaben, Bausteine/Skizzen als Bilder aufbereiten, protokollPdf()
  pdf/vorschau.ts             pdf.js-Rendering (Zoom für Handy)
  screens/ProjekteScreen      Projektliste, Menü (Neues Projekt, Bearbeiten, Anordnen, Importieren, Exportieren, Löschen)
  screens/ProjektScreen       Projektansicht, Zahnrad = Projekt-Einstellungen, Entwürfe/Abgeschlossen
  screens/KontrolleDialog     «Neue Kontrolle» / «Kontrolle vorbereiten»
  screens/KontrolleScreen     Editor (Autosave, Ziehgriff, Sprungliste, Bausteine, Abschliessen-Dialog)
  screens/kontrolle/Bloecke   Blockinhalte und Bausteine
  screens/kontrolle/ProtokollBlatt  Protokoll als HTML-Blatt (Durchsicht), gleicher Aufbau wie das PDF
  screens/DurchsichtScreen    Durchsicht/Unterschriften; abgeschlossen: «Abschliessen und senden»
  screens/UnterschriftScreen  Unterschreiben (Ingenieur, Polier, Hinterlegen)
  screens/PdfScreen           PDF-Vorschau
  screens/MailScreen          «Mail an mich einrichten» mit Test-PDF
  screens/MaengelScreen, EinstellungenScreen
  ui/                         route.ts, Toast, Toggle2, Bemerkungsfeld (Text/Zeichnen), SignaturPad, Zeichenfeld,
                              ZoomUmschalter, handy.ts (useHandy)
e2e/                          Browser-Tests (Playwright-Skripte) + Testdaten
design/                       Prototyp (HTML, gebündelt) und Designentscheidungen.md
scripts/icons.mjs             Icon-CSS-Generator
```

### Routen (`src/ui/route.ts`)

`#/` Projekte · `#/projekt/:id[/einstellungen]` · `#/kontrolle/:id` Editor · `…/durchsicht` · `…/unterschrift/ing|unt` · `…/pdf` · `#/maengel` · `#/einstellungen[/unterschrift|/mail]`.
`navigate()` legt Einträge mit `state.app` an; `goBack(fallback)` nutzt `history.back()` nur für eigene Einträge.

### Datenmodell (Kurzfassung, `src/data/model.ts`)

- `Projekt`: nr, name, kurz (für Dateinamen), unt (Unternehmer), planOn, objOn, objekte[{name, polier}], sort.
- `Kontrolle`: bk (z.B. `P1002-BK-014`, Revision `… Rev. 1`), status `vorbereitet | entwurf | abgeschlossen | ersetzt`, objekt, polier, bauteil, plan, planIndex, kontrolleur, datum/von (+ datumAuto/vonAuto → «nachgetragen»), bis, wetter, temp, betonDatum, punkte (`ok | m | nr`), bemerkungen + skizzen (pro Prüfpunkt), zeilen (Bemerkungszeilen mit optionaler Zeichnung), ergebnis (`gruen | orange`), massnahme (`beheben | foto | kontrolle`), bloecke (Reihenfolge, Titel, ausgeblendet, eingefügte Bausteine), bausteine (Inhalte), ing/unt (Unterschrift: img, name, vertreter, at, status `signed | abwesend | verweigert`), sentAt, closedAt, revVon, abschluss (eingefrorene Firmenangaben). `pendenzen` ist ungenutzt (nur für alte Daten).
- `Settings`: Profil, firma, adresse, hinweis, logo, unterschrift (hinterlegt), mode, maengel (Häufige Mängel pro Prüfpunkt), mailTestAt, lastBackup.

## 5. Abläufe und Regeln (umgesetzt)

**Editor** (einspaltig, Blöcke): Projektdaten (zugeklappt) · Datum/Zeit (offen; Datum/Zeit automatisch, Änderung → «nachgetragen am …»; Betonierdatum Heute/Morgen bzw. Montag am Freitag/Datum; Witterung Sonnig/Bewölkt/Regen/Schnee; Temperatur −10…40 mit Slider und ±) · Checkliste (✓ / Anmerkung / nicht relevant; «Alles i.O.» nur ohne Anmerkungen; Anmerkung mit Chips aus den Häufigen Mängeln, Text oder Skizze) · Kontrollbemerkungen (zugeklappt; Anmerkungen aus der Checkliste automatisch; eigene Zeilen; Löschen fragt nach, leere Zeilen direkt) · Kontrollbeurteilung (i.O. / mit Mängeln + genau eine Massnahme).
- Ein Tipp auf die Kopfleiste klappt auf/zu, ausser auf Ziehgriff ⠿ (links) und Menü ⋯ (rechts). Menü: Ausblenden (nicht bei Pflichtblöcken), Duplizieren/Löschen (Bausteine), Titel ändern, ↑/↓.
- «+ Baustein»: nur Freitext (Text/Zeichnen), Skizze, Fotos. Freitext/Skizze im PDF nach den Bemerkungen, Fotos als Anhang auf Folgeseiten.
- Hinweis, Visum und Ablage nur in Vorschau/PDF. Keine Pendenzen, keine Vorlagen.
- Autosave: lokale Kopie, Speichern nach 400 ms und beim Verlassen; vor dem Wechsel zu Durchsicht/Vorschau wird gewartet (`flush`).

**Unterschrift:** «Protokoll abschliessen» → Dialog (offene Punkte mit «Springen ›») → Durchsicht (Blatt mit Visum-Feldern, ohne Zurück-Knopf oben, Dateiname unten).
- Kontrolle durch: «Hinterlegte Unterschrift» oder «Unterschreiben»; Unternehmer: Unterschrift, «Nicht anwesend», «Verweigert»; bei beiden «Vertreten durch» → «Name i.V. von …».
- Unterschriftsfeld: Pointer Events, Stiftdruck, Handballen-Erkennung (nach erstem Stift werden Finger ignoriert), Querformat am Handy als Vollbild.
- Zurück zur Bearbeitung nach dem Unterschreiben: unterschriebene Fassung bleibt (Status `ersetzt`), Bearbeitung in neuer Revision `Rev. n`. Ein unterschriebener Entwurf ist im Editor gesperrt.
- Abschliessen (Visa 2/2): Status `abgeschlossen`, Endzeit, Firmenangaben eingefroren → Screen «Abschliessen und senden» (Per Mail an mich senden, PDF speichern, PDF ansehen, Korrigieren = neue Revision).

**PDF:** A4, Kopf (Logo oder Firmenname, Adresse rechts), Projektangaben zweispaltig, Checkliste ohne nicht relevante Punkte, Kontrollbemerkungen (mit Skizzen), Freitext/Skizze, dann am Fuss der Seite Kontrollbeurteilung (Kästchen mit Kreuz, nur gewählte Massnahme), Hinweis, Visum, Ablage; Fotos auf Folgeseiten; Fusszeile Dateiname + «Seite x von y». Entwürfe tragen «ENTWURF». Passt der Fussbereich nicht auf Seite 1, beginnt er oben auf Seite 2.

**Dateiname:** `JJJJMMTT_Projekt_Objekt_Bauteil.pdf` (Kürzel ersetzt den Projektnamen; Leerzeichen, Bindestriche, Punkte entfernt).

**Versand:** `navigator.share({ files, title, text })`; eigene Adresse vorher in die Zwischenablage; nach erfolgreichem Teilen `sentAt`. Fallback am PC: Download.

**Handy** (`max-width: 600px`): Titel in eigener Zeile, Kurztexte (`.nur-handy`/`.nur-gross`), Dialoge im Vollbild, Listenknöpfe unter dem Text, «Vergrössern» für Blatt und PDF; `max-height: 520px` → Unterschrift im Vollbild.

## 6. Bewusste Abweichungen und offene Fragen an den Nutzer

1. **Checkliste im PDF:** Prototyp zeigt sie nicht, `Designentscheidungen.md` verlangt sie → umgesetzt nach Designentscheidungen.
2. **Datum/Zeit** sind native Eingabefelder (`type=date/time`) statt Textfelder wie im Prototyp.
3. **Polier** beim Unterschreiben: Eingabefeld mit Vorschlagsliste statt reiner Auswahl.
4. **Zusätzlich zum Prototyp:** «Rückgängig» beim Unterschreiben, ↑/↓ im Blockmenü, Hinweis «Speicher geschützt» (persistenter Speicher), Handy-Anpassungen, «Als Basis für neue Kontrolle».
5. **Revisionen** haben denselben Dateinamen wie das Original (Frage offen: Suffix `_Rev1`?).
6. **Logo:** im Prototyp ein Platzhalter «Muster»; umgesetzt als Upload, ohne Logo steht der Firmenname.

## 7. Erkenntnisse und Stolpersteine

- `useLiveQuery` liefert beim Routenwechsel kurz das alte Ergebnis → in `App.tsx` nur verwenden, wenn `id` zur Route passt.
- Editor-Autosave: vor Navigation `await flush()`, sonst liest der nächste Screen kurz den alten Stand.
- Dexie `update(id, { feld: undefined })` löscht das Feld (gewollt beim Entfernen von Unterschriften).
- pdf-lib wirft bei Zeichen ausserhalb WinAnsi → immer über `pdfText()`.
- pdf.js-Worker ist `.mjs` → muss in den Workbox-`globPatterns`, sonst funktioniert die Vorschau offline nicht.
- Variablen in Komponenten vor Verwendung deklarieren: ein Fehler dieser Art (TDZ) liess die Durchsicht bei leerer Bemerkungszeile abstürzen und fiel erst im Browser-Test auf.
- Prettier ist nicht eingerichtet; der Code ist von Hand im Stil von Prettier mit `printWidth` ≈ 200 und einfachen Anführungszeichen formatiert. Nicht automatisch mit Standardbreite formatieren (macht riesige Diffs).
- Testumgebung (Claude Code Cloud): Chromium unter `/opt/pw-browsers`, Playwright global unter `/opt/node22/lib/node_modules/playwright`; `e2e/pw.mjs` findet beides.

## 8. Tests

- **Unit (Vitest, `npm test`):** `src/data/editor.test.ts`, `src/pdf/protokoll.test.ts` (echtes PDF erzeugen und zurücklesen), `src/lib/signatur.test.ts`, `src/lib/versand.test.ts`.
- **Browser (`e2e/`):** `design.mjs` prüft die Designentscheide; `run1`–`run6`, `shots` decken Editor, Unterschriften, PDF/Versand/Offline, Bausteine und Handy ab. Anleitung in `e2e/README.md`.
- Vor jedem Push: `npm run lint && npm test && npm run build`, dann die Browser-Tests gegen `vite preview`.

## 9. Nächste Schritte

1. Rückmeldungen des Nutzers aus seinem Test umsetzen.
2. Schritt 7: Hosting (Cloudflare Pages oder Netlify; Build `npm run build`, Ausgabe `dist/`, `base: './'`), danach Test auf dem Samsung-Tablet: PWA installieren, offline (Flugmodus), Stift (Druck, Handballen), Teilen-Menü an die Mail-App (kommt der Betreff an?), Kamera im Fotos-Baustein, Datums-/Zeitformat de-CH, Sonnenlicht-Modus draussen, Sicherung exportieren/importieren.
