import { chromium } from './pw.mjs';
import { mkdirSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
for (const d of ['', '/app', '/handy2', '/handy3', '/handy']) mkdirSync(out + d, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => { window.__shares = []; navigator.canShare = (d) => !!d?.files?.length; navigator.share = async (d) => { window.__shares.push({ title: d.title, text: d.text, name: d.files[0].name }); }; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };
const draw = async (loc) => {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + 30, b.y + 30); await page.mouse.down();
  for (let i = 0; i < 18; i++) await page.mouse.move(b.x + 30 + i * 14, b.y + 30 + (i % 4) * 10);
  await page.mouse.up();
};
const order = () => page.locator('[data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')));
const title = () => page.locator('.topbar-title').innerText();

await page.goto(B + '#/einstellungen');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed2.json');
await page.getByText('Importiert').waitFor();
const sec = await page.locator('section h3').allInnerTexts();
expect(sec.join('|') === 'Profil|Firma|Versand|Sicherung|Darstellung', 'Einstellungen: ' + sec.join('|'));
expect((await page.getByText('Protokoll-Editor').count()) === 0, 'Layout-Wahl noch vorhanden');
await page.screenshot({ path: out + '/app/50-einstellungen.png' });
step('Einstellungen wie Prototyp: ' + sec.join(', ') + '; keine Layout-Wahl');

// Projektliste
await page.goto(B + '#/');
await page.getByRole('button', { name: 'Projekte verwalten' }).click();
const menu = await page.locator('.list-menu, .content').first().getByRole('button').allInnerTexts();
expect(menu.some((t) => t.includes('Bearbeiten')), 'Menü ohne Bearbeiten: ' + menu);
await page.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
await page.getByText('KV Capuns').click();
await page.getByLabel('Projektname').waitFor();
step('Projektmenü «Bearbeiten» öffnet die Projekt-Einstellungen');
await page.goto(B + '#/');
await page.getByRole('button', { name: 'Projekte verwalten' }).click();
await page.getByRole('button', { name: /Exportieren/ }).click();
const [dl] = await Promise.all([page.waitForEvent('download').catch(() => null), page.getByRole('button', { name: /Export/ }).first().click()]);
await page.waitForFunction(() => window.__shares.length > 0);
step('Projekt-Export über das Teilen-Menü');

// Editor
await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.locator('#nk-obj').selectOption('Haus 8');
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();
await page.getByText(/Punkten geprüft/).waitFor();
expect((await order()).join() === 'projekt,zeit,check,bem,erg', 'Blöcke: ' + (await order()));
expect((await page.getByRole('heading', { name: /Hinweistext|Visum|Ablage/ }).count()) === 0, 'Hinweis/Visum/Ablage im Editor');
expect(await page.locator('[data-block="projekt"] .block-summary').isVisible(), 'Projektdaten nicht zugeklappt');
expect(await page.locator('[data-block="bem"] .block-summary').isVisible(), 'Bemerkungen nicht zugeklappt');
expect(!(await page.locator('[data-block="zeit"] .block-summary').isVisible()), 'Datum/Zeit zugeklappt');
expect((await page.locator('.drag-handle').count()) === 5, 'Ziehgriffe fehlen');
expect((await page.getByText('Pendenz').count()) === 0, 'Pendenzen vorhanden');
step('Editor: 5 Blöcke, Projektdaten und Bemerkungen zu, Datum/Zeit offen, Ziehgriffe, ohne Hinweis/Visum/Ablage und Pendenzen');

// Klick auf Kopfleiste klappt; Ziehen sortiert
await page.locator('[data-block="erg"] .block-title').click();
expect(await page.locator('[data-block="erg"] .block-summary').isVisible(), 'Kopfleiste klappt nicht zu');
await page.locator('[data-block="erg"] .block-title').click();
const h = await page.locator('[data-block="bem"] .drag-handle').boundingBox();
const t = await page.locator('[data-block="zeit"]').boundingBox();
await page.mouse.move(h.x + 20, h.y + 20); await page.mouse.down();
for (let i = 1; i <= 10; i++) await page.mouse.move(h.x + 20, h.y + 20 + ((t.y + 10) - (h.y + 20)) * i / 10);
await page.mouse.up();
expect((await order()).join() === 'projekt,bem,zeit,check,erg', 'Ziehen: ' + (await order()));
step('Tipp auf Kopfleiste klappt; Ziehen am Griff verschiebt «Kontrollbemerkungen» vor «Datum / Zeit»');

// Temperatur ±
await page.getByRole('button', { name: 'Wärmer' }).click();
await page.getByRole('button', { name: 'Wärmer' }).click();
await page.getByRole('button', { name: 'Kälter' }).click();
await page.getByText('Temperatur · 10 °C').waitFor();
step('Temperatur mit ± Schritten (leer → 10 → 11 → 10 °C)');

// Anmerkung mit Skizze
const u3 = page.locator('[data-punkt="u3"]');
await u3.getByRole('button', { name: 'Anmerkung' }).click();
await u3.getByRole('button', { name: 'Zeichenmodus' }).click();
await draw(u3.locator('.zf-flaeche'));
await page.locator('[data-block="bem"] .block-summary').click();
await page.locator('[data-block="bem"]').getByText('mit Skizze').waitFor();
step('Anmerkung im Zeichenmodus; erscheint in den Kontrollbemerkungen «mit Skizze»');

// Bemerkungszeile löschen mit Rückfrage, leere direkt
const bem = page.locator('[data-block="bem"]');
await bem.getByRole('button', { name: '+ Zeile' }).click();
await bem.getByRole('button', { name: 'Zeile löschen' }).click();
expect((await bem.getByLabel('Bauteil / Position').count()) === 0, 'Leere Zeile nicht direkt gelöscht');
await bem.getByRole('button', { name: '+ Zeile' }).click();
await bem.getByLabel('Bauteil / Position').fill('Treppenhaus Achse 2');
await bem.getByRole('button', { name: 'Zeile löschen' }).click();
await bem.getByText('Diese Zeile löschen?').waitFor();
await bem.getByRole('button', { name: 'Abbrechen' }).click();
expect((await bem.getByLabel('Bauteil / Position').count()) === 1, 'Abbrechen löscht');
await bem.getByRole('button', { name: '+ Zeile' }).click(); // leere Zeile bleibt stehen (Regression: Absturz in der Durchsicht)
step('Bemerkungszeilen: leere direkt weg, sonst Rückfrage');

for (const id of ['u1', 'u2', 'u4', 's1', 'e1', 'h1', 'a1', 'd1']) await page.locator(`[data-punkt="${id}"]`).getByRole('button', { name: 'Kontrolliert' }).click();
await page.locator('[data-block="erg"]').getByRole('radio', { name: /mit Mängeln/ }).click();
await page.getByRole('button', { name: 'Protokoll abschliessen' }).click();
await page.getByRole('button', { name: 'Zur Unterschrift' }).click();
await page.locator('.blatt').waitFor();
expect((await page.locator('header .btn-ghost').count()) === 0, 'Durchsicht hat Zurück-Knopf');
expect((await page.locator('.ed-foot').innerText()).includes('_Haus8_Decke1OG.pdf'), 'Dateiname fehlt in Fusszeile');
expect((await page.locator('.blatt img.bl-skizze').count()) === 1, 'Skizze fehlt im Blatt');
step('Durchsicht ohne Zurück-Knopf, Dateiname in der Fusszeile, Skizze im Blatt');

// Ingenieur mit Vertretung
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await page.getByRole('checkbox', { name: 'Vertreten durch' }).click();
await page.getByLabel('Name der Vertretung').fill('A. Muster');
expect((await page.getByRole('checkbox', { name: /hinterlegte Unterschrift/ }).count()) === 0, 'Vertretung würde hinterlegt');
await draw(page.locator('.sig-area'));
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.locator('.blatt').getByText('A. Muster i.V. von M. Steiner, Projektleiter Bauingenieur').waitFor();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await draw(page.locator('.sig-area'));
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByText('Visa 2/2', { exact: true }).waitFor();
step('«Vertreten durch» auch bei «Kontrolle durch»: «A. Muster i.V. von …»');

// Zurück zur Bearbeitung nach Unterschrift → Revision
await page.getByRole('button', { name: 'Zurück zur Bearbeitung' }).click();
await page.getByText('Die unterschriebene Version wird als «P1002-BK-001» gespeichert').waitFor();
await page.getByRole('button', { name: 'Speichern und bearbeiten' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'P1002-BK-001 Rev. 1');
expect(!(await page.getByText('Unterschrieben. Zum Ändern').count()), 'Rev. 1 ist gesperrt');
step('Zurück nach Unterschrift: Version gespeichert, Bearbeitung in «Rev. 1» ohne Unterschriften');
const revUrl = page.url();
await page.goto(B + '#/projekt/p1');
await page.getByText('unterschriebene Fassung · ersetzt durch Revision').waitFor();
const liste = await page.locator('.content').innerText();
expect(liste.includes('unterschriebene Fassung · ersetzt durch Revision') && liste.includes('P1002-BK-001 Rev. 1'), 'Liste: ' + liste.slice(0, 400));
step('Projekt: Rev. 1 als Entwurf, unterschriebene Fassung unter «Abgeschlossen»');

// Rev. 1 abschliessen
await page.goto(revUrl);
await page.getByRole('button', { name: 'Protokoll abschliessen' }).click();
await page.getByRole('button', { name: /zur Unterschrift/i }).click();
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await draw(page.locator('.sig-area'));
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await page.getByRole('button', { name: 'Nicht anwesend' }).click();
await page.getByRole('button', { name: 'Abschliessen', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Abschliessen und senden');
expect((await page.locator('.blatt').count()) === 0, 'Abschluss-Screen zeigt Blatt');
await page.screenshot({ path: out + '/app/51-abschliessen.png' });
step('Nach dem Abschliessen: Screen «Abschliessen und senden» ohne Blatt');
await page.getByRole('button', { name: /Per Mail an mich senden/ }).click();
await page.getByText(/^Gesendet \d/).waitFor();
const sh = await page.evaluate(() => window.__shares.at(-1));
expect(!sh.text.includes('Pendenz'), 'Mailtext mit Pendenzen');
await page.getByRole('button', { name: 'PDF ansehen' }).click();
await page.locator('.pdf-pages[data-seiten="1"]').waitFor({ timeout: 15000 });
await page.locator('.pdf-page').first().screenshot({ path: out + '/app/52-pdf.png' });
step('Senden ohne Pendenzen im Text; PDF eine Seite');

// Einstellungen: Mail eingerichtet
await page.goto(B + '#/einstellungen/mail');
await page.getByRole('button', { name: 'Test-PDF senden' }).click();
await page.goto(B + '#/einstellungen');
await page.getByText('✓ eingerichtet').waitFor();
step('«Mail an mich einrichten» zeigt nach dem Test «eingerichtet»');

// Löschen mit Rückfrage
await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
await page.getByRole('button', { name: 'Löschen', exact: true }).click();
await page.getByText(/löschen\?$/).waitFor();
await page.getByRole('button', { name: 'Abbrechen' }).click();
step('Kontrolle löschen fragt nach');

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
