import { updateSettings } from '../data/db';
import type { Kontrolle, Projekt, Settings } from '../data/model';
import { todayIso } from '../lib/format';
import { kopieren, shareOrDownload } from '../lib/share';
import { Eingabe } from '../ui/Eingabe';
import { useToast } from '../ui/Toast';

// «Mail an mich einrichten». Vorlage: Screen «mail» im Prototyp.

export function MailScreen({ settings }: { settings: Settings }) {
  const toast = useToast();
  const mail = settings.email || 'deine Adresse';
  const steps: [string, string][] = [
    ['Test-PDF teilen', 'Unten auf «Test-PDF senden» tippen. Im Teilen-Menü die Mail-App wählen, z.B. Samsung E-Mail, Gmail oder Outlook.'],
    ['Eigene Adresse einfügen', `Im Feld «An» lange tippen und «Einfügen» wählen. Die Adresse ${mail} ist bereits kopiert. Dann senden.`],
    ['Mail-App anheften', 'Teilen-Menü erneut öffnen, die Mail-App lange antippen und «Anheften» wählen. Sie steht dann immer zuoberst.'],
    ['Direktziel nutzen', 'Ab der zweiten Mail zeigt Android dich in der obersten Zeile des Teilen-Menüs als Direktziel. Ein Tipp darauf öffnet die Mail an dich mit dem PDF im Anhang.'],
  ];

  const copy = async () => {
    if (!settings.email) return toast('Zuerst die eigene Adresse eintragen');
    toast((await kopieren(settings.email)) ? 'Adresse kopiert' : 'Kopieren nicht möglich');
  };

  const test = async () => {
    const k: Kontrolle = {
      id: 'test',
      projektId: 'test',
      bk: 'TEST-BK-000',
      status: 'entwurf',
      bauteil: 'Testprotokoll',
      kontrolleur: [settings.name, settings.funktion].filter(Boolean).join(', '),
      datum: todayIso(),
      punkte: {},
      bemerkungen: {},
      zeilen: [{ id: 't', pos: 'Test', text: 'Dieses PDF prüft den Versand an die eigene Adresse.' }],
      pendenzen: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const p: Projekt = { id: 'test', nr: 'TEST', name: 'Testprojekt', kurz: 'Test', unt: '', planOn: false, objOn: false, objekte: [], sort: 0, createdAt: 0 };
    const { erzeugePdf } = await import('../pdf/protokoll');
    const bytes = await erzeugePdf(k, p, { firma: settings.firma, adresse: settings.adresse, hinweis: settings.hinweis, logo: settings.logo });
    if (settings.email && (await kopieren(settings.email))) toast('Adresse kopiert – im Mailprogramm einfügen');
    const r = await shareOrDownload(new File([bytes as BlobPart], 'Test-Baukontrolle.pdf', { type: 'application/pdf' }), 'Baukontrolle – Test', { text: 'Test-PDF der App Baukontrolle.' });
    if (r === 'shared') await updateSettings({ mailTestAt: Date.now() });
    if (r === 'downloaded') toast('Teilen nicht verfügbar – Test-PDF heruntergeladen');
  };

  return (
    <div className="content" style={{ maxWidth: 860, gap: 24 }}>
      <div className="field">
        <label htmlFor="mail-adr" style={{ fontWeight: 500 }}>
          Eigene E-Mail-Adresse (Empfänger)
        </label>
        <Eingabe id="mail-adr" className="input big" type="email" value={settings.email} placeholder="name@firma.ch" onWert={(v) => updateSettings({ email: v })} />
      </div>
      <p style={{ margin: 0, fontSize: 18, lineHeight: 1.5 }}>
        Einmal einrichten: Danach erscheinst du im Teilen-Menü von Android als Direktziel. «Per Mail an mich senden» schickt das PDF dann mit zwei Tipps an <strong>{mail}</strong>.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', borderTop: 'var(--bw) solid var(--color-divider)' }}>
        {steps.map(([t, x], i) => (
          <div key={t} style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr)', gap: 16, padding: '18px 0', borderBottom: '1px solid var(--color-divider)' }}>
            <span style={{ fontSize: 36, fontWeight: 500, lineHeight: 1, color: 'var(--color-accent)' }}>{i + 1}</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 19, fontWeight: 500 }}>{t}</span>
              <span style={{ fontSize: 16, lineHeight: 1.5 }}>{x}</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={test} style={{ height: 56, minWidth: 240, justifyContent: 'flex-start', padding: '0 20px', fontSize: 18 }}>
          Test-PDF senden
        </button>
        <button className="btn btn-secondary" onClick={copy} style={{ height: 56, padding: '0 18px', fontSize: 17 }}>
          Adresse kopieren
        </button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 15 }}>
        Funktioniert mit Samsung E-Mail, Gmail und Outlook. Die App kopiert deine Adresse vor jedem Teilen in die Zwischenablage.
      </p>
    </div>
  );
}
