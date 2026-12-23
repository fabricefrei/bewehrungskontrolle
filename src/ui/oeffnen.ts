import { db, startWerte } from '../data/db';
import type { Kontrolle } from '../data/model';
import { navigate } from './route';

/** Kontrolle öffnen. Eine vorbereitete wird damit gestartet: Datum und Zeit werden jetzt gesetzt. */
export async function kontrolleOeffnen(k: Kontrolle) {
  if (k.status === 'vorbereitet') await db.kontrollen.update(k.id, { status: 'entwurf', ...(await startWerte()), updatedAt: Date.now() });
  navigate({ name: 'kontrolle', id: k.id });
}
