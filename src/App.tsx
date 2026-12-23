import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, nachfuehren, requestPersistence, updateSettings } from './data/db';
import type { Mode } from './data/model';
import { fotosAufraeumen } from './lib/fotos';
import { useToast } from './ui/Toast';
import { applyTheme } from './styles/themes';
import { BEREICH_TITEL, goBack as routeBack, navigate, useRoute, zurueck, type Route } from './ui/route';
import { Fehlergrenze, NeuLaden } from './ui/Fehler';
import { useSpeicherStand } from './ui/status';
import { ProjekteScreen } from './screens/ProjekteScreen';
import { ProjektScreen } from './screens/ProjektScreen';
import { KontrolleScreen } from './screens/KontrolleScreen';
import { DurchsichtScreen } from './screens/DurchsichtScreen';
import { gesperrt, projektFuer } from './data/editor';
import { UnterschriftScreen } from './screens/UnterschriftScreen';
import { PdfScreen } from './screens/PdfScreen';
import { MailScreen } from './screens/MailScreen';
import { MaengelScreen } from './screens/MaengelScreen';
import { EinstellungenScreen } from './screens/EinstellungenScreen';
import { useBreit } from './ui/handy';

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true),
      down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

/** Meldet, wenn im Hintergrund eine neue Version der App aktiv wurde (nicht bei der ersten Installation) */
function useNeueVersion() {
  const [neu, setNeu] = useState(false);
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    let hatte = !!sw.controller;
    const on = () => {
      if (hatte) setNeu(true);
      hatte = true;
    };
    sw.addEventListener('controllerchange', on);
    return () => sw.removeEventListener('controllerchange', on);
  }, []);
  return neu;
}

let aufgeraeumt = false;

/** Farbmodi in der Reihenfolge des Wechsels, mit Symbol und Name */
const MODI: [Mode, string, string][] = [
  ['dunkel', 'ph-moon', 'Dunkel'],
  ['hell', 'ph-sun-dim', 'Hell'],
  ['sonnenlicht', 'ph-sun', 'Sonnenlicht'],
];

export default function App() {
  const route = useRoute();
  const toast = useToast();
  const online = useOnline();
  const breit = useBreit();
  const neueVersion = useNeueVersion();
  const speicher = useSpeicherStand();
  const settings = useLiveQuery(() => db.settings.get('settings'), []) ?? DEFAULT_SETTINGS;
  const projektQ = useLiveQuery(() => (route.name === 'projekt' ? db.projekte.get(route.id) : undefined), [route]);
  const projekt = route.name === 'projekt' && projektQ?.id === route.id ? projektQ : undefined;
  const kontrolleQ = useLiveQuery(() => (route.name === 'kontrolle' ? db.kontrollen.get(route.id) : undefined), [route]);
  // useLiveQuery liefert beim Wechsel kurz noch das vorherige Ergebnis: nur die Kontrolle der aktuellen Route verwenden
  const kontrolle = route.name === 'kontrolle' && kontrolleQ?.id === route.id ? kontrolleQ : undefined;
  const pid = kontrolle?.projektId;
  const kProjektQ = useLiveQuery(async () => (pid ? { pid, projekt: await db.projekte.get(pid) } : undefined), [pid]);
  // Erst zeigen, wenn das Projekt geladen ist: sonst stünde das Protokoll kurz ohne Projektangaben da
  const kBereit = !!pid && kProjektQ?.pid === pid;
  const kProjektJetzt = kBereit ? kProjektQ.projekt : undefined;
  // Unterschriebene Protokolle zeigen die festgehaltenen Projektangaben. Gleiches Objekt, solange sich nichts ändert (sonst entstünde das PDF neu).
  const stand = JSON.stringify(kontrolle?.abschluss?.projekt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kProjekt = useMemo(() => (kontrolle ? projektFuer(kontrolle, kProjektJetzt) : undefined), [stand, kontrolle?.id, kProjektJetzt]);

  useEffect(() => applyTheme(settings.mode), [settings.mode]);
  useEffect(() => {
    requestPersistence();
    // Einmal beim Start: ältere Daten nachführen, Fotos ohne Kontrolle entfernen
    if (aufgeraeumt) return;
    aufgeraeumt = true;
    nachfuehren()
      .then(fotosAufraeumen)
      .catch((e) => console.warn('Aufräumen beim Start', e));
  }, []);

  const tab = route.name === 'maengel' || route.name === 'einstellungen' ? route.name : 'projekte';
  const tabsOn = route.name !== 'kontrolle' && !(route.name === 'einstellungen' && route.unterschrift);

  let title = 'Projekte';
  // Zweite Zeile im Titel, z.B. Protokollnummer und Projekt
  let unter = '';
  // Zurück-Knopf: Ziel und Beschriftung; «schritt» geht genau einen Schritt zurück (dorthin, woher man kam)
  let back: [Route, string, 'schritt'?] | null = null;
  let body: React.ReactNode = null;

  switch (route.name) {
    case 'projekte':
      body = <ProjekteScreen />;
      break;
    case 'projekt':
      title = projekt?.name ?? '';
      if (projekt) unter = route.settings ? 'Projekt-Einstellungen' : [projekt.nr, projekt.unt].filter(Boolean).join(' · ');
      back = [{ name: 'projekte' }, 'Projekte'];
      body = projekt ? <ProjektScreen projekt={projekt} settingsOpen={!!route.settings} /> : null;
      break;
    case 'kontrolle': {
      // Abgeschlossene und ersetzte Protokolle sind schreibgeschützt: Abschluss-Screen bzw. Durchsicht, oder PDF
      const closed = !!kontrolle && gesperrt(kontrolle);
      const view = closed && route.view !== 'pdf' ? 'durchsicht' : route.view;
      const editor: Route = { name: 'kontrolle', id: route.id };
      const projektBack: [Route, string] = kontrolle ? [{ name: 'projekt', id: kontrolle.projektId }, 'Projekt'] : [{ name: 'projekte' }, 'Projekte'];
      // Das Bauteil sagt mehr als die Nummer: es steht gross, die Nummer mit dem Projekt darunter
      title = kontrolle ? [kProjekt?.objOn && kontrolle.objekt, kontrolle.bauteil || 'Bauteil offen'].filter(Boolean).join(' · ') : '';
      const nummer = kontrolle?.bk ?? '';
      unter = [nummer, kProjekt?.name].filter(Boolean).join(' · ');
      back = projektBack;
      if (!kontrolle || !kBereit) break;
      if (view === 'pdf') {
        title = 'PDF-Vorschau';
        back = closed ? [editor, 'Protokoll'] : [editor, 'Bearbeiten'];
        body = <PdfScreen kontrolle={kontrolle} projekt={kProjekt} settings={settings} />;
      } else if (view === 'durchsicht') {
        if (kontrolle.status === 'abgeschlossen') title = 'Protokoll senden';
        else if (!closed) {
          // Wie im Prototyp ohne Zurück-Knopf: zurück nur über «Zurück zur Bearbeitung»
          title = 'Durchsicht';
          back = null;
        }
        body = <DurchsichtScreen kontrolle={kontrolle} projekt={kProjekt} settings={settings} />;
      } else if (view === 'sign-ing' || view === 'sign-unt') {
        title = 'Unterschrift';
        back = [{ ...editor, view: 'durchsicht' }, 'Protokoll'];
        body = <UnterschriftScreen key={view} wer={view === 'sign-ing' ? 'ing' : 'unt'} kontrolle={kontrolle} projekt={kProjekt} settings={settings} />;
      } else body = <KontrolleScreen key={kontrolle.id} kontrolle={kontrolle} projekt={kProjekt} settings={settings} />;
      break;
    }
    case 'maengel':
      title = 'Häufige Mängel';
      body = <MaengelScreen settings={settings} />;
      break;
    case 'einstellungen':
      if (route.unterschrift) {
        title = 'Unterschrift hinterlegen';
        // Erreichbar aus den Einstellungen und aus der Durchsicht: zurück dorthin, woher man kam
        back = [{ name: 'einstellungen' }, 'Zurück', 'schritt'];
        body = <UnterschriftScreen wer="hinterlegen" settings={settings} />;
        break;
      }
      if (route.mail) {
        title = 'Mail an mich einrichten';
        back = [{ name: 'einstellungen' }, 'Einstellungen'];
        body = <MailScreen settings={settings} />;
        break;
      }
      title = route.bereich && !breit ? BEREICH_TITEL[route.bereich] : 'Einstellungen';
      if (route.bereich && !breit) back = [{ name: 'einstellungen' }, 'Einstellungen'];
      body = <EinstellungenScreen settings={settings} bereich={route.bereich} />;
      break;
  }

  const modusNr = Math.max(0, MODI.findIndex(([m]) => m === settings.mode));
  const modus = MODI[modusNr];
  const modusDanach = MODI[(modusNr + 1) % MODI.length];
  const modusWechseln = async () => {
    await updateSettings({ mode: modusDanach[0] });
    toast('Darstellung: ' + modusDanach[2]);
  };

  const goBack = () => {
    if (!back) return;
    if (back[2]) zurueck(back[0]);
    else routeBack(back[0]);
  };

  return (
    <div className={'app' + (tabsOn ? ' mit-tabs' : '')}>
      <header className={'topbar' + (back ? ' mit-zurueck' : '')}>
        {back && (
          <button className="btn btn-ghost zurueck-btn" aria-label={back[1]} onClick={goBack}>
            <i className="ph ph-caret-left" style={{ fontSize: 24 }} aria-hidden />
            <span className="nur-gross">{back[1]}</span>
          </button>
        )}
        <div className="topbar-text">
          <div className="topbar-title">{title}</div>
          {unter && <div className="topbar-unter muted">{unter}</div>}
        </div>
        <button className="modus-btn" aria-label={`Darstellung: ${modus[2]}. Tippen wechselt zu ${modusDanach[2]}`} title={`Darstellung: ${modus[2]}`} onClick={modusWechseln}>
          <i className={'ph ' + modus[1]} aria-hidden />
        </button>
        {!online && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 12px', borderRadius: 'var(--radius-md)', background: 'var(--offline-bg)', color: 'var(--on-fill)', fontSize: 14, fontWeight: 500 }}>
            <i className="ph ph-wifi-slash" style={{ fontSize: 18 }} aria-hidden />
            <span className="nur-gross">Offline</span>
          </span>
        )}
        {speicher === 'fehler' ? (
          <span className="topbar-status" title="Die letzte Änderung konnte nicht gespeichert werden" aria-label="nicht gespeichert" role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 500, color: 'var(--bad-ink)' }}>
            <i className="ph ph-warning" style={{ fontSize: 18 }} aria-hidden />
            <span className="nur-gross">nicht gespeichert</span>
          </span>
        ) : (
          // Ausserhalb des Protokolls gibt es im Normalfall nichts zu melden
          (route.name === 'kontrolle' || speicher === 'speichert') && (
          <span className="muted topbar-status" title="Alles lokal gespeichert" aria-label={speicher === 'speichert' ? 'speichert' : 'gespeichert'} role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
            <i className={'ph ' + (speicher === 'speichert' ? 'ph-dots-three' : 'ph-check')} style={{ fontSize: 18 }} aria-hidden />
            <span className="nur-gross">{speicher === 'speichert' ? 'speichert …' : 'gespeichert'}</span>
          </span>
          )
        )}
      </header>

      {neueVersion && <NeuLaden leiste text="Eine neue Version der App ist bereit. Deine Eingaben sind gespeichert." />}
      {/* key: nach einem Fehler setzt der Wechsel auf einen anderen Screen das Auffangnetz zurück */}
      <Fehlergrenze key={route.name + ('id' in route ? route.id : '')}>{body}</Fehlergrenze>

      {tabsOn && (
        <nav className="tabbar">
          <button className={'tab' + (tab === 'projekte' ? ' active' : '')} onClick={() => navigate({ name: 'projekte' })}>
            <i className="ph ph-clipboard-text" aria-hidden />
            Projekte
          </button>
          <button className={'tab' + (tab === 'maengel' ? ' active' : '')} onClick={() => navigate({ name: 'maengel' })}>
            <i className="ph ph-list-checks" aria-hidden />
            <span className="nur-gross">Häufige Mängel</span>
            <span className="nur-handy">Mängel</span>
          </button>
          <button className={'tab' + (tab === 'einstellungen' ? ' active' : '')} onClick={() => navigate({ name: 'einstellungen' })}>
            <i className="ph ph-sliders-horizontal" aria-hidden />
            Einstellungen
          </button>
        </nav>
      )}
    </div>
  );
}
