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

export interface Unterschrift {
  img?: string; // PNG als Data-URL
  name?: string;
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
  bis?: string;
  wetter?: Wetter;
  temp?: number;
  betonDatum?: string;
  punkte: Record<string, PunktStatus>;
  bemerkungen: Record<string, string>; // Anmerkung pro Prüfpunkt
  zeilen: BemerkungsZeile[];
  ergebnis?: Ergebnis;
  massnahme?: Massnahme;
  pendenzen: Pendenz[];
  ing?: Unterschrift;
  unt?: Unterschrift;
  sentAt?: number;
  closedAt?: number;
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
  maengel: Record<string, string[]>; // häufige Mängel pro Prüfpunkt
  lastBackup?: number;
}
