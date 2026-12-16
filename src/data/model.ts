// Datenmodell der App. Alles wird lokal in IndexedDB gespeichert (siehe db.ts).

export type Mode = 'dunkel' | 'hell' | 'sonnenlicht';

export interface Objekt {
  name: string; // leer, wenn das Projekt keine Objekte nutzt (nur Poliere)
  polier: string;
}

export interface Projekt {
  id: string;
  nr: string; // Projektnummer, z.B. P1002 – Basis der Protokollnummer
  name: string;
  kurz: string; // Projektkürzel für Dateinamen
  unt: string; // Unternehmer
  planOn: boolean; // Plannummer und Index erfassen
  objOn: boolean; // Objekte (Häuser, Baufelder) im Protokoll
  objekte: Objekt[];
  sort: number;
  letzteBk?: number; // höchste vergebene Protokollnummer: gelöschte Nummern werden nicht neu vergeben
  logo?: string; // eigenes Logo für dieses Projekt (Data-URL); ersetzt im Protokoll das Standardlogo aus den Einstellungen
  createdAt: number;
}

/** ersetzt: unterschriebene Fassung, die nach dem Zurückgehen in die Bearbeitung durch eine Revision ersetzt wurde */
export type KontrollStatus = 'vorbereitet' | 'entwurf' | 'abgeschlossen' | 'ersetzt';
export type PunktStatus = 'ok' | 'm' | 'nr'; // i.O. / Mangel / nicht relevant
export type Ergebnis = 'gruen' | 'orange';
export type Massnahme = 'beheben' | 'foto' | 'kontrolle';
export type Wetter = 'sonnig' | 'bewoelkt' | 'regen' | 'schnee';

export interface BemerkungsZeile {
  id: string;
  pos: string;
  text: string;
  quelle?: string; // Prüfpunkt-ID, wenn aus der Checkliste gespiegelt
  zeichnung?: Zeichnung; // Skizze zur Bemerkung (Zeichenmodus)
}

/** Anmerkung zu einem Prüfpunkt der Checkliste. Pro Prüfpunkt sind mehrere möglich (je eine Zeile). */
export interface AnmerkungsZeile {
  id: string;
  text: string;
  zeichnung?: Zeichnung;
}

export interface Pendenz {
  was: string;
  wer: string;
  bis: string; // ISO-Datum
}

/** Freitext und Skizze gehören zum Protokoll. Alte Daten kennen noch «fotos» (wird beim Öffnen der Datenbank zu FotoDatei). */
export type BausteinTyp = 'freitext' | 'skizze';

/** Anordnung der Blöcke im Editor, pro Protokoll */
export interface BlockCfg {
  id: string; // Block-ID, z.B. 'check'; bei Bausteinen eindeutig, z.B. 'skizze-…'
  typ?: BausteinTyp; // nur bei eingefügten Bausteinen
  titel?: string; // eigener Titel, sonst Standardtitel
  hidden?: boolean;
}

/** Freihand-Zeichnung. Koordinaten relativ zur Breite (0…1), Höhe ebenfalls relativ zur Breite. */
export interface Zeichnung {
  hoehe: number;
  striche: { farbe: string; breite: number; radierer?: boolean; punkte: [number, number, number][] }[];
}

/** Foto in einem Baustein: nur noch in alten Daten, wird beim Öffnen der Datenbank zu FotoDatei */
export interface Foto {
  id: string;
  img: string; // JPEG als Data-URL, verkleinert
  text: string;
  at: number;
}

/**
 * Foto zu einer Kontrolle. Nicht Teil des Protokolls: wird beim Abschliessen wahlweise separat geteilt oder gespeichert.
 * Revisionen teilen sich die Fotos (gleiche «gruppe»).
 */
export interface FotoDatei {
  id: string;
  gruppe: string; // Kontrolle.fotoGruppe bzw. ID der ersten Fassung
  blob: Blob; // Originaldatei
  typ: string; // MIME-Typ, z.B. image/jpeg
  groesse: number; // Bytes
  vorschau: string; // kleines JPEG als Data-URL für die Anzeige
  at: number;
  gesichertAt?: number; // einmal geteilt oder gespeichert
}

/** Inhalt eines eingefügten Bausteins */
export interface Baustein {
  text?: string;
  zeichnung?: Zeichnung;
  fotos?: Foto[];
}

export interface Unterschrift {
  img?: string; // PNG als Data-URL, transparent, auf die Schrift zugeschnitten
  name?: string;
  vertreter?: string; // unterschreibt in Vertretung von «name»
  at?: number;
  status?: 'signed' | 'abwesend' | 'verweigert';
}

export interface Kontrolle {
  id: string;
  projektId: string;
  bk: string; // Protokollnummer, z.B. P1002-BK-014
  status: KontrollStatus;
  objekt?: string;
  polier?: string; // Stand beim Anlegen; massgebend ist bis zur Unterschrift der Polier aus Projekt/Objekt (polierOf)
  bauteil: string;
  plan?: string;
  planIndex?: string;
  kontrolleur?: string;
  datum?: string; // ISO-Datum, wird beim Start gesetzt
  von?: string; // HH:MM
  datumAuto?: string; // beim Start gesetzt; weicht «datum» ab, gilt die Kontrolle als nachgetragen
  vonAuto?: string;
  bis?: string;
  wetter?: Wetter;
  temp?: number;
  betonDatum?: string; // ISO-Datum; leer = nächster Arbeitstag
  punkte: Record<string, PunktStatus>;
  anmerkungen?: Record<string, AnmerkungsZeile[]>; // Anmerkungen pro Prüfpunkt
  bemerkungen: Record<string, string>; // ältere Form: eine Anmerkung pro Prüfpunkt (wird beim Bearbeiten in «anmerkungen» übernommen)
  skizzen?: Record<string, Zeichnung>; // ältere Form: Skizze zur Anmerkung pro Prüfpunkt
  zeilen: BemerkungsZeile[];
  ergebnis?: Ergebnis;
  ergebnisAuto?: boolean; // Beurteilung ist ein Vorschlag aus der Checkliste (noch nicht von Hand gewählt)
  massnahme?: Massnahme;
  pendenzen: Pendenz[]; // nicht mehr verwendet (Designentscheid: keine separate Pendenzenliste), für alte Daten behalten
  bloecke?: BlockCfg[];
  bausteine?: Record<string, Baustein>; // Inhalte der eingefügten Bausteine, nach Block-ID
  ing?: Unterschrift;
  unt?: Unterschrift;
  sentAt?: number;
  spaeter?: boolean; // «Später senden» gewählt: steht unter «Zu senden», bis wieder gesendet wird
  closedAt?: number;
  revVon?: string; // ID des abgeschlossenen Protokolls, das mit dieser Revision korrigiert wird
  fotoGruppe?: string; // Schlüssel der Fotos (FotoDatei.gruppe); fehlt er, gilt die eigene ID
  fotosBehalten?: boolean; // gesicherte Fotos nicht automatisch löschen
  /** Firmenangaben beim Abschliessen eingefroren, damit das PDF später gleich bleibt */
  abschluss?: { firma: string; adresse: string; hinweis: string; logo?: string };
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  id: 'settings';
  name: string;
  funktion: string;
  kuerzel: string;
  email: string;
  firma: string;
  adresse: string;
  hinweis: string;
  mode: Mode;
  mailTestAt?: number; // Test-PDF über «Mail an mich einrichten» geteilt
  logo?: string; // Firmenlogo für Protokoll und PDF (Data-URL)
  unterschrift?: string; // hinterlegte Unterschrift des Ingenieurs (PNG als Data-URL)
  maengel: Record<string, string[]>; // häufige Mängel pro Prüfpunkt
  lastBackup?: number;
  fotoFrist?: number; // gesicherte Fotos nach so vielen Tagen löschen; 0 = nie (Standard 30)
  mailGrenzeMb?: number; // Warnung, wenn der Versand grösser ist (Standard 15)
  einrichtenAus?: boolean; // Liste «Einrichten» auf der Startseite ausgeblendet
}
