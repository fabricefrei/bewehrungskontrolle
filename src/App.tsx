import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, requestPersistence } from './data/db';
import { applyTheme } from './styles/themes';
import { navigate, useRoute, type Route } from './ui/route';
import { ProjekteScreen } from './screens/ProjekteScreen';
import { ProjektScreen } from './screens/ProjektScreen';
import { KontrolleScreen } from './screens/KontrolleScreen';
import { MaengelScreen } from './screens/MaengelScreen';
import { EinstellungenScreen } from './screens/EinstellungenScreen';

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

export default function App() {
  const route = useRoute();
  const online = useOnline();
  const settings = useLiveQuery(() => db.settings.get('settings'), []) ?? DEFAULT_SETTINGS;
  const projekt = useLiveQuery(() => (route.name === 'projekt' ? db.projekte.get(route.id) : undefined), [route]);
  const kontrolle = useLiveQuery(() => (route.name === 'kontrolle' ? db.kontrollen.get(route.id) : undefined), [route]);
  const kProjekt = useLiveQuery(() => (kontrolle ? db.projekte.get(kontrolle.projektId) : undefined), [kontrolle?.projektId]);

  useEffect(() => applyTheme(settings.mode), [settings.mode]);
  useEffect(() => {
    requestPersistence();
  }, []);

  const tab = route.name === 'maengel' || route.name === 'einstellungen' ? route.name : 'projekte';
  const tabsOn = route.name !== 'kontrolle';

  let title = 'Projekte';
  let back: [Route, string] | null = null;
  let body: React.ReactNode = null;

  switch (route.name) {
    case 'projekte':
      body = <ProjekteScreen />;
      break;
    case 'projekt':
      title = projekt?.name ?? '';
      back = [{ name: 'projekte' }, 'Projekte'];
      body = projekt ? <ProjektScreen projekt={projekt} settingsOpen={!!route.settings} /> : null;
      break;
    case 'kontrolle':
      title = kontrolle?.bk ?? '';
      back = kontrolle ? [{ name: 'projekt', id: kontrolle.projektId }, 'Projekt'] : [{ name: 'projekte' }, 'Projekte'];
      body = kontrolle ? <KontrolleScreen key={kontrolle.id} kontrolle={kontrolle} projekt={kProjekt} settings={settings} /> : null;
      break;
    case 'maengel':
      title = 'Häufige Mängel';
      body = <MaengelScreen settings={settings} />;
      break;
    case 'einstellungen':
      title = 'Einstellungen';
      body = <EinstellungenScreen settings={settings} />;
      break;
  }

  const goBack = () => {
    if (!back) return;
    // Zurück in der History, wenn wir von dort kamen – sonst gezielt navigieren
    if (history.length > 1 && history.state !== null) history.back();
    else navigate(back[0]);
  };

  return (
    <div className="app">
      <header className="topbar">
        {back && (
          <button className="btn btn-ghost" onClick={goBack} style={{ height: 48, fontSize: 17, padding: '0 10px', gap: 4 }}>
            <i className="ph ph-caret-left" style={{ fontSize: 22 }} aria-hidden />
            {back[1]}
          </button>
        )}
        <div className="topbar-title">{title}</div>
        {!online && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 12px', borderRadius: 'var(--radius-md)', background: 'var(--offline-bg)', color: 'var(--on-fill)', fontSize: 14, fontWeight: 500 }}>
            <i className="ph ph-wifi-slash" style={{ fontSize: 18 }} aria-hidden />
            Offline
          </span>
        )}
        <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <i className="ph ph-check" style={{ fontSize: 18 }} aria-hidden />
          gespeichert
        </span>
      </header>

      {body}

      {tabsOn && (
        <nav className="tabbar">
          <button className={'tab' + (tab === 'projekte' ? ' active' : '')} onClick={() => navigate({ name: 'projekte' })}>
            <i className="ph ph-clipboard-text" aria-hidden />
            Projekte
          </button>
          <button className={'tab' + (tab === 'maengel' ? ' active' : '')} onClick={() => navigate({ name: 'maengel' })}>
            <i className="ph ph-list-checks" aria-hidden />
            Häufige Mängel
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
