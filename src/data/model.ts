// Datenmodell der App. Alles wird lokal in IndexedDB gespeichert (siehe db.ts).

export type Mode = 'dunkel' | 'hell' | 'sonnenlicht';
export type EditorLayout = 'einspaltig' | 'geteilt' | 'fokus';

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
  createdAt: number;
}

export type KontrollStatus = 'vorbereitet' | 'entwurf' | 'abgeschlossen';
export type PunktStatus = 'ok' | 'm' | 'nr'; // i.O. / Mangel / nicht relevant
export type Ergebnis = 'gruen' | 'orange';
export type Massnahme = 'beheben' | 'foto' | 'kontrolle';
export type Wetter = 'sonnig' | 'bewoelkt' | 'regen' | 'schnee';

export interface BemerkungsZeile {
  id: string;
  pos: string;
  text: string;
  quelle?: string; // Prüfpunkt-ID, wenn aus der Checkliste gespiegelt
}

export interface Pendenz {
  was: string;
  wer: string;
  bis: string; // ISO-Datum
}

export type BausteinTyp = 'freitext' | 'skizze' | 'fotos';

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

export interface Foto {
  id: string;
  img: string; // JPEG als Data-URL, verkleinert
  text: string;
  at: number;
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
  polier?: string;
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
  bemerkungen: Record<string, string>; // Anmerkung pro Prüfpunkt
  zeilen: BemerkungsZeile[];
  ergebnis?: Ergebnis;
  massnahme?: Massnahme;
  pendenzen: Pendenz[];
  bloecke?: BlockCfg[];
  bausteine?: Record<string, Baustein>; // Inhalte der eingefügten Bausteine, nach Block-ID
  ing?: Unterschrift;
  unt?: Unterschrift;
  sentAt?: number;
  closedAt?: number;
  revVon?: string; // ID des abgeschlossenen Protokolls, das mit dieser Revision korrigiert wird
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
  layout?: EditorLayout;
  logo?: string; // Firmenlogo für Protokoll und PDF (Data-URL)
  unterschrift?: string; // hinterlegte Unterschrift des Ingenieurs (PNG als Data-URL)
  maengel: Record<string, string[]>; // häufige Mängel pro Prüfpunkt
  lastBackup?: number;
}
