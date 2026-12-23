# Baukontrolle App – Designentscheidungen

> Neuer und vorrangig: Überarbeitung vom 22.12.2026 in `UEBERGABE.md`, Abschnitte 14 und 15 (Navigation im Querformat, Einstellungen, Häufige Mängel, Listen, Farbe der Anmerkung).

Stand: 13.10.2026 · Prototyp: `Baukontrolle-v2.dc.html` · Offline-Version: `Baukontrolle Prototyp.html`

## Grundlagen

- Tablet-App für die Bewehrungskontrolle auf der Baustelle. Hochformat ist Standard (820 × 1180), Querformat ist möglich.
- Zielgeräte sind Samsung-Tablets, auch ältere mit One UI 5. Es werden keine iOS-Funktionen wie Kurzbefehle verwendet.
- Design-System Nocturne: dunkler Grund, Schrift Inter, Phosphor-Icons, Akzentfarbe Violett. Primäre Buttons sind gefüllt (Akzentfarbe, Schrift in der Farbe des Grunds); bis 16.12.2026 hatten sie nur eine Kontur und waren im Modus Sonnenlicht schwächer als der Zweitknopf.
- Es gibt nur eine Variante und keine Folien.
- Tippziele sind mindestens 44 px gross, in der Regel 48–56 px.

## Darstellung und Lesbarkeit

- Es gibt zwei Modi: **Dunkel** (Standard, blendarm) und **Hell** (hoher Kontrast, 2 px dicke Umrisse, auch draussen lesbar). «Sonnenlicht» gibt es seit dem 23.12.2026 nicht mehr.
- Der Modus lässt sich auf jedem Screen mit einem Knopf in der Kopfzeile wechseln (ein Tipp: Dunkel ↔ Hell) und weiterhin in den Einstellungen wählen.
- Umrisse von Knöpfen und Feldern haben mindestens 3:1 Kontrast zum Grund; Trennlinien sind feiner.
- Der dunkle Modus ist für den Einsatz im Freien aufgehellt, bleibt aber klar dunkel:
  - Der Hintergrund ist dunkler, die Flächen sind heller.
  - Der Text ist fast weiss, auch Nebentexte sind hell.
  - Trennlinien haben 30 % Deckkraft.
  - Eingabefelder haben einen 1,5 px dicken Rahmen auf eigenem, dunklerem Grund.
  - Der Akzent ist ein helleres Violett.
- Statusfarben sind Grün (i.O.), Gelb/Orange (Mangel/Hinweis) und Rot (kritisch). Sie werden sparsam und nur als Markierung eingesetzt.

## Navigation

- Untere Tab-Leiste mit drei Tabs: **Projekte**, **Häufige Mängel**, **Einstellungen**.
- Die Projekteinstellungen öffnen sich über das Zahnrad-Symbol oben in der Projektansicht, nicht über einen Bereich weiter unten.
- Die Projektliste hat ein Drei-Punkte-Menü mit den Funktionen Neues Projekt, Bearbeiten, Anordnen, Löschen, Exportieren und Importieren.
- Ein Projekt wird als .json-Datei mit Projektdaten, Objekten, Polieren und Häufigen Mängeln exportiert und importiert.
- Einstellungen enthalten das Profil, die Firma (PDF-Fusszeile), den Darstellungsmodus und eine Sicherung zum Exportieren und Importieren.

## Projekte

- Projektdaten sind Projektname, Projektnummer, Unternehmer und Projektkürzel. Das Kürzel wird für den Dateinamen verwendet.
- **Objekte** lassen sich pro Projekt ein- oder ausschalten. Jedes Objekt hat einen eigenen Polier. Ohne Objekte gibt es nur eine Polierliste.
- Die **Plannummer** lässt sich pro Projekt ein- oder ausschalten. Ist sie eingeschaltet, wird sie in der Kontrolle und in der Vorbereitung abgefragt.
- Löschen muss bestätigt werden.
- Beispielprojekte:
  - **Lindenareal 3:** ARGE Muster Bau AG & Beispiel Bau AG; Objekte Haus 5 (Helga), Haus 8 (Gertrud), Haus 11 (Dagmar); ohne Plannummer.
  - **KV Capuns:** Test Bau AG; keine Objekte; Polier Franz Kafka; mit Plannummer.

## Kontrollen anlegen

- Es gibt zwei Wege:
  - **Kontrolle vorbereiten** legt einen Entwurf an. Datum und Zeit werden erst beim Start gesetzt.
  - **Neue Kontrolle** startet sofort.
- Beide Wege fragen dieselben Angaben ab: Objekt (falls aktiv), Etappe/Bauteil (Pflicht) und Plannummer (falls aktiv).
- Es gibt **keine Protokollvorlagen**. Der jetzige Aufbau des Protokolls ist immer der Standard. Bei Bedarf wird es situativ angepasst.

## Protokoll-Editor

- Das Protokoll ist einspaltig und in Blöcke gegliedert.
- **Ein Klick irgendwo auf die Kopfleiste** klappt einen Block auf oder zu. Davon ausgenommen sind die Symbole ganz links und ganz rechts.
- Blöcke tragen einen Status: ● vollständig, ◐ teilweise, ○ leer.
- Als zusätzlicher Block lassen sich nur **Freitext, Skizze und Fotos** einfügen. 

### Projektdaten

- Standardmässig zugeklappt.
- Der Kurztext zeigt Objekt, Bauteil und Kontrolleur.
- Projekt, Projektnummer und Unternehmer werden aus dem Projekt übernommen.

### Datum / Zeit / Witterung

- Standardmässig **aufgeklappt**, weil hier etwas eingegeben werden muss.
- Datum und Uhrzeit werden automatisch gesetzt. Wird nachträglich etwas geändert, steht im PDF «nachgetragen am …».
- Das Betonierdatum wird über drei Schalter gewählt: **Heute / Morgen / Datum …**. Am Freitag heisst «Morgen» stattdessen «Montag».
- Witterung: nur Wetterlagen, die das Betonieren beeinflussen (Sonnig, Bewölkt, Regen, Schnee). Nebel und Wind sind nicht dabei.
- Die Temperatur wird mit einem grossen Slider von −10 bis +40 °C eingestellt, zusätzlich mit ± Schritten.
- Der Kurztext zeigt Datum, Uhrzeit, Witterung und Betonierdatum in Kurzform.

### Checkliste Bewehrungskontrolle

- Die Punkte werden einzeln durchgegangen.
- Die Schaltfläche **«Alles i.O.»** gibt es nur, wenn bisher keine Anmerkungen erfasst sind.
- Jeder Punkt hat drei kleine Schaltflächen:
  - ✓ kontrolliert
  - Kommentar/Anmerkung (bewusst kein X)
  - durchgestrichener Kreis für «nicht relevant»: der Punkt erscheint nicht im Protokoll
- Rubriken:
  - **Bewehrung:** Durchmesser/Abstände/Zulagen, Stösse/Verankerungen, Überdeckung/Distanzklötze/Bindedrähte, Anschlussbewehrung. Obere und untere Bewehrung sind zusammengefasst.
  - **Schalung:** ein Punkt; die Stichworte stehen klein unter dem Haupttext.
  - **Statische Einlagen:** ein Punkt mit Stichworten.
  - **Einlagen Haustechnik:** ein Punkt mit den Stichworten Sanitär, Lüftung, Elektro. Trittschall ist entfernt.
  - **Einlagen Abdichtung:** ein Punkt.
  - **Diverses:** ein Punkt mit Stichworten.
- Eine Anmerkung öffnet ein Textfeld und Chips mit den **Häufigen Mängeln** des jeweiligen Punkts.

### Kontrollbemerkungen

- Standardmässig zugeklappt.
- Die Anmerkungen aus der Checkliste werden hier automatisch übernommen.
- Weitere Zeilen bestehen aus Position und Bemerkung. 
- Die Zeilen sind platzsparend angeordnet. Löschen fragt nach, leere Zeilen werden direkt entfernt.
- Es gibt keinen separaten Bereich für Pendenzen: Pendenzen sind die Anmerkungen bei den Prüfpunkten.

### Kontrollbeurteilung

- Zur Wahl stehen zwei Gesamtbeurteilungen:
  - «Stichprobenartig kontrolliert, i.O.»
  - «Stichprobenartig kontrolliert mit Mängeln»
- Bei Mängeln wird genau eine Massnahme gewählt:
  - Unternehmer garantiert Behebung vor dem Betonieren
  - Fotonachweis vor dem Betonieren
  - Erneute Kontrolle
- Im Protokoll erscheint nur die gewählte Option.

### Nicht im Editor

Diese Inhalte erscheinen nur in der Vorschau und im PDF:

- Haftungsausschluss / Hinweistext (Stichprobe)
- Visum
- Ablage

## Häufige Mängel (Tab)

- Ersetzt die früheren Protokollvorlagen.
- Die Mängel werden pro Rubrik gepflegt, bei der Bewehrung pro Unterpunkt.
- Alles steht untereinander als Liste, nicht als Raster.
- Neue Einträge werden über ein Eingabefeld hinzugefügt und einzeln gelöscht.

## Abschliessen und Unterschrift

1. **Protokoll abschliessen** öffnet eine Bestätigung. Fehlen Angaben, werden die offenen Punkte mit einem Sprung dorthin aufgelistet. Sonst kommt ein allgemeiner Hinweis, damit niemand versehentlich abschliesst.
2. Danach öffnet sich die **PDF-Vorschau «Durchsicht und Unterschrift»**. Dort gehen beide Parteien die Punkte gemeinsam durch und unterschreiben am Ende in den vorgesehenen Feldern.
3. Für **«Kontrolle durch»** gibt es zwei Felder zur Auswahl: **Hinterlegte Unterschrift** oder **Unterschreiben**.
4. **Unternehmer:** Unterschrift von Hand. Möglich sind auch «nicht anwesend» und «verweigert».
5. Bei beiden Unterschriften gibt es **«Vertreten durch»**. Ein Häkchen öffnet ein Freitextfeld für den Namen, im PDF steht dann «Name i.V. von …». Das gilt bei Abwesenheit, Krankheit oder wenn jemand anderes mit dem Tablet unterwegs ist.
6. Vor der Unterschrift kann man jederzeit zurück in die Bearbeitung.
7. Wird nach der Unterschrift zurückgegangen, bleibt die unterschriebene Version gespeichert. Die Bearbeitung läuft in einer neuen Version ohne Unterschriften weiter (Rev. 1, Rev. 2 …).
8. **Korrigieren** führt nach dem Abschluss zurück in den Editor und legt dabei ebenfalls eine neue Revision an.

## PDF-Protokoll

- Das Protokoll hat **nur eine A4-Seite**, eine zweite Seite gibt es nicht. Ausser es gibt zu viele Mängel.
- Projekt- und Kontrollangaben sind kompakt in zwei Spalten angeordnet:
  - links: Projekt, Projektnummer
  - rechts: Objekt (falls aktiv), Bauteil, Plannummer (falls aktiv)
  - zusätzlich: Unternehmer, Datum/Zeit, Betonierdatum, Witterung und Temperatur
- Die Checkliste erscheint ohne die nicht relevanten Punkte.
- Bemerkungen: die Anmerkungen aus der Checkliste plus die zusätzlichen Zeilen.
- Die Kontrollbeurteilung ist nüchtern und ohne Farbe gehalten: ein Kästchen mit einem deutlichen Kreuz, daneben der Text. Darunter steht nur die gewählte Massnahme.
- Am Fuss des Dokuments stehen immer der Hinweistext, das Visum (Kontrolle durch / Unternehmer) und die Firmenadresse.
- Fotos sind **nicht** Teil des Protokolls. Sie werden mit einer separaten Kamera aufgenommen und separat abgelegt. Ausnahme ist der Baustein Fotos, bei welchem diese auf den Folgeseiten angehängt werden

## Dateiname

- Muster: `JJJJMMTT_Projekt_Objekt_Etappe.pdf`, zum Beispiel `20261012_Lindenareal3_Haus8_Decke1OG.pdf`.
- Ist ein Projektkürzel gesetzt, ersetzt es den Projektnamen.
- Das Objekt steht nur im Namen, wenn es vorhanden ist.
- Leerzeichen, Bindestriche und Punkte werden aus Projekt, Objekt und Etappe entfernt.

## Versand

- Versand über das Android-Teilen-Menü an die eigene E-Mail-Adresse. Die Adresse wird automatisch in die Zwischenablage kopiert.
- Eine Anleitung «Mail an mich einrichten» erklärt, wie man die Mail-App im Teilen-Menü anheftet und das Direktziel nutzt.
- Alternativ lässt sich das PDF in «Eigene Dateien» sichern.
- Ein vollautomatischer Versand ohne Teilen-Menü wäre nur mit einem Mail-Dienst oder Server möglich. Er ist nicht Teil dieses ersten Projekts.

## Bewusst nicht umgesetzt

- Protokollvorlagen
- Fotos im Protokoll
- Separate Pendenzenliste
- Beurteilung «Fotos von Mängelbehebung nachreichen»: ersetzt durch die Massnahmen-Auswahl
- iOS-Kurzbefehle
- Wetteroptionen Nebel und Wind
