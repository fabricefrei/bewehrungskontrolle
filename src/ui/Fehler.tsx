import { Component, type ReactNode } from 'react';
import { istLadefehler } from './status';

// Auffangnetz: stürzt ein Screen ab, erscheint statt einer leeren Seite ein Hinweis mit Ausweg.
// Die Daten sind nicht betroffen (sie liegen in der Datenbank des Geräts).

export class Fehlergrenze extends Component<{ children: ReactNode }, { fehler: Error | null }> {
  state = { fehler: null as Error | null };
  static getDerivedStateFromError(fehler: Error) {
    return { fehler };
  }
  render() {
    const f = this.state.fehler;
    if (!f) return this.props.children;
    return (
      <div className="content" role="alert" style={{ gap: 16, maxWidth: 640 }}>
        <h3>{istLadefehler(f) ? 'Neue Version der App' : 'Etwas ist schiefgelaufen'}</h3>
        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5 }}>
          {istLadefehler(f) ? 'Die App wurde aktualisiert. Bitte neu laden.' : 'Dieser Bildschirm konnte nicht angezeigt werden.'} Deine Protokolle sind gespeichert.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ height: 56, padding: '0 20px', fontSize: 18 }} onClick={() => location.reload()}>
            Neu laden
          </button>
          <button
            className="btn btn-secondary"
            style={{ height: 56, padding: '0 20px', fontSize: 17 }}
            onClick={() => {
              location.hash = '#/';
              location.reload();
            }}
          >
            Zur Startseite
          </button>
        </div>
        <span className="muted" style={{ fontSize: 13, wordBreak: 'break-word' }}>
          {f.message}
        </span>
      </div>
    );
  }
}

/** Hinweis mit «Neu laden», wenn nach einem Update ein Teil der App nicht mehr nachgeladen werden kann */
export function NeuLaden({ text, leiste }: { text: string; leiste?: boolean }) {
  return (
    <div className="hint-bar" role="alert" style={leiste ? { margin: 0, borderRadius: 0, borderWidth: '0 0 var(--bw)' } : undefined}>
      <i className="ph ph-arrows-clockwise" style={{ fontSize: 20 }} aria-hidden />
      <span style={{ flex: 1 }}>{text}</span>
      <button className="btn btn-primary btn-48" onClick={() => location.reload()}>
        Neu laden
      </button>
    </div>
  );
}
