import { useState } from 'react';
import { db, uid } from '../data/db';
import { navigate } from '../ui/route';
import { useToast } from '../ui/Toast';
import { Dialog } from '../ui/Dialog';
import { ObjektEditor, cleanObjekte, type ObjektConfig } from './ObjektEditor';

const FIELDS: [keyof Base, string, string][] = [
  ['name', 'Projekt', 'z.B. Überbauung Seefeld'],
  ['nr', 'Projektnummer', 'z.B. P1003'],
  ['unt', 'Unternehmer', 'z.B. Muster Bau AG'],
  ['kurz', 'Projektkürzel · für Dateinamen', 'z.B. Seefeld'],
];
interface Base {
  name: string;
  nr: string;
  unt: string;
  kurz: string;
}

export function NeuesProjektDialog({ onClose, nextSort }: { onClose: () => void; nextSort: number }) {
  const toast = useToast();
  const [base, setBase] = useState<Base>({ name: '', nr: '', unt: '', kurz: '' });
  const [cfg, setCfg] = useState<ObjektConfig>({ planOn: true, objOn: false, objekte: [{ name: '', polier: '' }] });

  const geaendert = Object.values(base).some((v) => v.trim()) || cfg.objOn || !cfg.planOn || cfg.objekte.some((o) => o.name.trim() || o.polier.trim());

  const create = async () => {
    if (!base.name.trim()) return toast('Projektname fehlt');
    if (!base.nr.trim()) return toast('Projektnummer fehlt – sie ist die Basis der Protokollnummer');
    const id = uid();
    await db.projekte.add({
      id,
      name: base.name.trim(),
      nr: base.nr.trim(),
      unt: base.unt.trim(),
      kurz: base.kurz.trim(),
      planOn: cfg.planOn,
      objOn: cfg.objOn,
      objekte: cleanObjekte(cfg),
      sort: nextSort,
      createdAt: Date.now(),
    });
    onClose();
    navigate({ name: 'projekt', id });
  };

  return (
    <Dialog titelId="np-title" onClose={onClose} eingaben={geaendert}>
      <div className="dialog-title" id="np-title">
        Neues Projekt
      </div>
      {FIELDS.map(([k, label, ph]) => (
        <div className="field" key={k}>
          <label htmlFor={'np-' + k}>{label}</label>
          <input id={'np-' + k} className="input big" value={base[k]} placeholder={ph} onChange={(e) => setBase({ ...base, [k]: e.target.value })} />
        </div>
      ))}
      <ObjektEditor value={cfg} onChange={(p) => setCfg({ ...cfg, ...p })} />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-primary btn-big" style={{ minWidth: 220 }} onClick={create}>
          Projekt anlegen
        </button>
        <button className="btn btn-secondary btn-big" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </Dialog>
  );
}
