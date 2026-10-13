// Das Protokoll als Blatt, wie es im PDF erscheint. Vorlage: Screen «pdf»/«signieren» im Prototyp.
// In der Durchsicht stehen in den Visum-Feldern Knöpfe zum Unterschreiben.

import { useMemo } from 'react';
import { MASSNAHMEN, VERTEILER, WETTER } from '../../data/catalog';
import { extrasFuer, skizzenFuer } from '../../pdf';
import type { PdfExtra } from '../../pdf/protokoll';
import { bemerkungsTeile, betonDatumOf, dateiName, gesperrt, gespiegelt, ingUnterzeichner, nachgetragen, untUnterzeichner } from '../../data/editor';
import type { Kontrolle, Projekt, Settings } from '../../data/model';
import { fmtDatum, fmtTimestamp } from '../../lib/format';

const ERG_TXT = { gruen: 'Stichprobenartig kontrolliert, i.O.', orange: 'Stichprobenartig kontrolliert mit Mängeln' };
const UNT_TXT = { abwesend: 'Unternehmer nicht anwesend', verweigert: 'Unterschrift verweigert' };

export interface SignAktionen {
  ingHinterlegt?: () => void; // nur wenn eine Unterschrift hinterlegt ist
  ingUnterschreiben: () => void;
  untUnterschreiben: () => void;
  ingEntfernen: () => void;
  untEntfernen: () => void;
}

export function ProtokollBlatt({ k, p, settings, sign, zoom }: { k: Kontrolle; p?: Projekt; settings: Settings; sign?: SignAktionen; zoom?: boolean }) {
  const wx = WETTER.find(([id]) => id === k.wetter)?.[1];
  const beton = betonDatumOf(k);
  const zeit = (k.von ?? '') + (k.bis ? '–' + k.bis : '') + ' Uhr';
  const links: [string, string][] = [
    ['Projekt', p?.name ?? ''],
    ['Projektnummer', p?.nr ?? ''],
  ];
  const rechts: [string, string][] = [
    ...(p?.objOn ? ([['Objekt', k.objekt || '–']] as [string, string][]) : []),
    ['Bauteil', k.bauteil || '–'],
    ...(p?.planOn ? ([['Plannummer', k.plan ? k.plan + (k.planIndex ? ', Index ' + k.planIndex : '') : '–']] as [string, string][]) : []),
  ];
  // Skizzen vor den Bemerkungen berechnen: der Filter der Zeilen braucht sie
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const skizzen = useMemo(() => skizzenFuer(k), [k.skizzen, k.zeilen, k.punkte]);
  // Die Checkliste selbst steht nicht im Protokoll, nur ihre Anmerkungen (mehrere mit Punkt untereinander)
  const bem = [
    ...gespiegelt(k).map((m) => ({ pos: m.pos, teile: bemerkungsTeile(m.zeilen) })),
    ...k.zeilen.filter((z) => z.pos.trim() || z.text.trim() || skizzen[z.id]).map((z) => ({ pos: z.pos, teile: [{ id: z.id, text: z.text, punkt: false }] })),
  ];
  const massn = MASSNAHMEN.find((m) => m.id === k.massnahme);
  const entwurf = !gesperrt(k);
  // Bilder der Skizzen werden aus den Strichen erzeugt; nur neu rechnen, wenn sich die Bausteine ändern
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const extras = useMemo(() => extrasFuer(k), [k.bausteine, k.bloecke]);
  const zeigeExtra = (e: PdfExtra, i: number) => (
    <div key={i} className="bl-stack">
      <span className="bl-h">{e.titel}:</span>
      {e.text?.trim() && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{e.text}</p>}
      {e.bilder.length > 0 && (
        <div className={'bl-bilder' + (e.bilder.length > 1 ? ' zwei' : '')}>
          {e.bilder.map((b, j) => (
            <figure key={j}>
              <img src={b.src} alt={b.text || e.titel} className={b.rahmen ? 'rahmen' : undefined} />
              {b.text && <figcaption>{b.text}</figcaption>}
            </figure>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className={'blatt-wrap' + (zoom ? ' zoom' : '')}>
      <article className="blatt" aria-label="Protokoll">
        <div className="bl-kopf">
          {settings.logo ? <img className="bl-logo" src={settings.logo} alt={settings.firma || 'Logo'} /> : <span className="bl-firma">{settings.firma || 'Firma'}</span>}
          <span className="bl-adresse">
            {settings.firma}
            {settings.adresse && <br />}
            {settings.adresse}
          </span>
        </div>
        <div className="bl-titel">
          <span>Formular Baukontrolle Bauingenieur</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.6em' }}>
            {entwurf && <span className="bl-entwurf">ENTWURF</span>}
            <span>{k.bk}</span>
          </span>
        </div>

        <div className="bl-stack">
          <div className="bl-2">
            <div>
              {links.map(([a, b]) => (
                <Wert key={a} k={a} v={b} />
              ))}
            </div>
            <div>
              {rechts.map(([a, b]) => (
                <Wert key={a} k={a} v={b} />
              ))}
            </div>
          </div>
          <div className="bl-2">
            <Wert k="Unternehmer" v={p?.unt || '–'} />
            <Wert k="Witterung" v={[wx, k.temp != null ? k.temp + ' °C' : ''].filter(Boolean).join(', ') || '–'} />
          </div>
          <div className="bl-2">
            <Wert k="Datum / Zeit" v={fmtDatum(k.datum) + ' / ' + zeit + (nachgetragen(k) ? ` (nachgetragen am ${fmtDatum(k.datumAuto)})` : '')} />
            <Wert k="Vorgesehenes Betonierdatum" v={beton ? fmtDatum(beton) : '–'} />
          </div>
        </div>

        {bem.length > 0 && (
          <div className="bl-stack">
            <span className="bl-h">Kontrollbemerkungen:</span>
            <table className="bl-table">
              <thead>
                <tr>
                  <th style={{ width: '34%' }}>Bauteil / Position</th>
                  <th>Bemerkung</th>
                </tr>
              </thead>
              <tbody>
                {bem.map((r, i) => (
                  <tr key={i}>
                    <td>{r.pos}</td>
                    <td>
                      {r.teile.map((t, j) => (
                        <div key={j} className={'bl-teil' + (t.punkt ? ' punkt' : '')}>
                          {t.text && <span style={{ whiteSpace: 'pre-wrap' }}>{t.text}</span>}
                          {skizzen[t.id] && <img className="bl-skizze" src={skizzen[t.id]} alt={'Skizze ' + r.pos} />}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {extras.map(zeigeExtra)}

        <div className="bl-fuss-bereich">
        <div className="bl-erg">
          <span className="bl-h">Kontrollbeurteilung:</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5em' }}>
            <div className="bl-check">
              <span className="bl-box">{k.ergebnis ? '✕' : ''}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: '0.2em' }}>
                <span>{k.ergebnis ? ERG_TXT[k.ergebnis] : 'Nicht beurteilt'}</span>
                {k.ergebnis === 'orange' && massn && <span>{massn.text}</span>}
              </span>
            </div>
          </div>
        </div>

        <p className="bl-hinweis">{settings.hinweis}</p>

        <table className="bl-table bl-visum">
          <tbody>
            <tr>
              <td style={{ width: '18%', fontWeight: 700 }}>Kontrolle durch:</td>
              <td style={{ width: '34%' }}>
                {ingUnterzeichner(k)}
                <br />
                <span className="bl-k">{k.ing?.at ? fmtTimestamp(k.ing.at) : '–'}</span>
                {sign && k.ing && (
                  <button className="bl-link" onClick={sign.ingEntfernen}>
                    Entfernen
                  </button>
                )}
              </td>
              <td style={{ width: '10%', fontWeight: 700 }}>Visum:</td>
              <td className="bl-sig">
                {k.ing?.img ? (
                  <img src={k.ing.img} alt="Unterschrift Kontrolle durch" />
                ) : (
                  sign && (
                    <div className="bl-sign-btns">
                      {sign.ingHinterlegt && (
                        <button className="bl-sign-btn" onClick={sign.ingHinterlegt}>
                          <i className="ph ph-pen-nib" aria-hidden />
                          Hinterlegte Unterschrift
                        </button>
                      )}
                      <button className="bl-sign-btn" onClick={sign.ingUnterschreiben}>
                        <i className="ph ph-signature" aria-hidden />
                        Unterschreiben
                      </button>
                    </div>
                  )
                )}
              </td>
            </tr>
            <tr>
              <td style={{ fontWeight: 700 }}>Unternehmer:</td>
              <td>
                {[untUnterzeichner(k), p?.unt].filter(Boolean).join(', ') || '–'}
                <br />
                <span className="bl-k">{k.unt?.at ? fmtTimestamp(k.unt.at) : '–'}</span>
                {sign && k.unt && (
                  <button className="bl-link" onClick={sign.untEntfernen}>
                    Entfernen
                  </button>
                )}
              </td>
              <td style={{ fontWeight: 700 }}>Visum:</td>
              <td className="bl-sig">
                {k.unt?.img ? (
                  <img src={k.unt.img} alt="Unterschrift Unternehmer" />
                ) : k.unt?.status && k.unt.status !== 'signed' ? (
                  <span>{UNT_TXT[k.unt.status]}</span>
                ) : (
                  sign && (
                    <button className="bl-sign-btn" style={{ width: '100%' }} onClick={sign.untUnterschreiben}>
                      <i className="ph ph-signature" aria-hidden />
                      Polier unterschreiben
                    </button>
                  )
                )}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="bl-ablage">
          <span style={{ fontWeight: 700 }}>Ablage:</span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {VERTEILER.map((v) => (
              <span key={v}>- {v}</span>
            ))}
          </div>
        </div>

        </div>

        <div className="bl-fuss">
          <span>{dateiName(k, p)}</span>
          <span>{k.bk}</span>
        </div>
      </article>
    </div>
  );
}

/** «Schlüssel: Wert» in einer Zeile, wie im PDF */
function Wert({ k, v }: { k: string; v: string }) {
  return (
    <span>
      <span className="bl-k">{k}:</span> {v}
    </span>
  );
}
