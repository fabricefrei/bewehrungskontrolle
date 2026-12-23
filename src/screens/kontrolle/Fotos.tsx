// Fotos zur Kontrolle, am Ende des Editors. Nicht Teil des Protokolls: kein Bild und kein Verweis im PDF.
// Beim Abschliessen wahlweise mitsenden oder speichern («Abschliessen und senden»).

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import type { Kontrolle } from '../../data/model';
import { bilderWaehlen } from '../../lib/bilder';
import { kameraMoeglich } from '../../lib/kamera';
import { fotoHinzufuegen, fotosVon, mb } from '../../lib/fotos';
import { MAX_DATEIEN, fotosEinzeln, teileFuer } from '../../lib/versand';
import { useToast } from '../../ui/Toast';
import { Kamera } from './Kamera';

export function FotosBereich({ k, offen }: { k: Pick<Kontrolle, 'id' | 'fotoGruppe'>; offen: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [kamera, setKamera] = useState(false);
  const fotos = useLiveQuery(() => fotosVon(k), [k.id, k.fotoGruppe]);
  if (!fotos || (!offen && !fotos.length)) return null;

  const hinzu = async (kameraApp: boolean) => {
    const files = await bilderWaehlen({ kamera: kameraApp, mehrere: !kameraApp });
    if (!files.length) return;
    setBusy(true);
    try {
      for (const [i, f] of files.entries()) await fotoHinzufuegen(k, f, Date.now() + i);
    } catch {
      toast('Bild konnte nicht gelesen werden');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-block="fotos" className="block fotos-bereich" aria-label="Fotos" style={{ marginTop: 16 }}>
      <div className="block-head" style={{ cursor: 'default' }}>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 className="block-title">Fotos</h2>
          <span className="muted" style={{ fontSize: 14 }}>
            Nicht Teil des Protokolls. Beim Senden wahlweise mitschicken.
          </span>
        </div>
        {fotos.length > 0 && (
          <span className="muted" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
            {fotos.length} · {mb(fotos.reduce((n, f) => n + f.groesse, 0))}
          </span>
        )}
      </div>
      <div className="block-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {fotos.length >= MAX_DATEIEN && fotosEinzeln() && (
          <div className="auswahl-warnung" role="status" style={{ marginTop: 0 }}>
            <i className="ph ph-info" style={{ fontSize: 20 }} aria-hidden />
            <span>
              Beim Senden gehen höchstens {MAX_DATEIEN} Dateien auf einmal (Grenze des Browsers). Mit {fotos.length} Fotos werden es {teileFuer(fotos.length)} Mails: die erste mit dem Protokoll und{' '}
              {MAX_DATEIEN - 1} Fotos, {teileFuer(fotos.length) === 2 ? (fotos.length === MAX_DATEIEN ? 'die zweite mit dem übrigen Foto' : `die zweite mit den übrigen ${fotos.length - MAX_DATEIEN + 1} Fotos`) : `die weiteren mit je bis zu ${MAX_DATEIEN} Fotos`}.
              Dafür tippst du am Schluss {teileFuer(fotos.length)}-mal auf «Senden».
            </span>
          </div>
        )}
        {fotos.length > 0 && (
          <div className="fotos-grid">
            {fotos.map((f, i) => (
              <figure key={f.id} className="foto">
                <img src={f.vorschau} alt={'Foto ' + (i + 1)} />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="muted" style={{ fontSize: 14 }}>
                    {String(i + 1).padStart(2, '0')} · {mb(f.groesse)}
                  </span>
                  <button
                    className="icon-btn danger-hover"
                    aria-label={`Foto ${i + 1} löschen`}
                    onClick={async () => {
                      await db.fotos.delete(f.id);
                      toast('Foto gelöscht', () => db.fotos.put(f));
                    }}
                  >
                    <i className="ph ph-trash" style={{ fontSize: 22 }} aria-hidden />
                  </button>
                </div>
              </figure>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={busy} style={{ height: 52, gap: 8, padding: '0 18px', fontSize: 16 }} onClick={() => (kameraMoeglich() ? setKamera(true) : hinzu(true))}>
            <i className="ph ph-camera" style={{ fontSize: 20 }} aria-hidden />
            Kamera
          </button>
          <button className="btn btn-secondary" disabled={busy} style={{ height: 52, gap: 8, padding: '0 18px', fontSize: 16 }} onClick={() => hinzu(false)}>
            <i className="ph ph-image" style={{ fontSize: 20 }} aria-hidden />
            Mediathek
          </button>
          {busy && <span className="muted">Wird gespeichert …</span>}
        </div>
      </div>
      {kamera && (
        <Kamera
          onFoto={(f) => fotoHinzufuegen(k, f)}
          onKameraApp={() => {
            setKamera(false);
            hinzu(true);
          }}
          onClose={() => setKamera(false)}
        />
      )}
    </section>
  );
}
