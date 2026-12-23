import { chromium } from './pw.mjs';
import { mkdirSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
for (const d of ['', '/app', '/handy2', '/handy3', '/handy']) mkdirSync(out + d, { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'de-CH' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);

await page.goto(process.env.BASE || 'http://localhost:4173/');
// Sicherung importieren über Einstellungen
await page.getByRole('button', { name: 'Einstellungen' }).click();
await page.locator('.einst-zeile', { hasText: 'Sicherung' }).click();
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
await page.getByText('Importiert: 1 Projekt(e)').waitFor();
step('Sicherung importiert');

await page.getByRole('button', { name: 'Projekte', exact: true }).click();
await page.getByText('Lindenareal 3').first().click();
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('radio', { name: 'Haus 8' }).click();
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.locator('#nk-plan').fill('PL-201');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();
await page.getByText('0 von 9 Punkten geprüft').waitFor();
step('Kontrolle gestartet, Editor offen');
await page.screenshot({ path: out + '/01-editor.png' });

// Projektblock ist zugeklappt (Bauteil gesetzt) – Zusammenfassung prüfen
const sum = await page.locator('[data-block="projekt"] .block-summary').innerText();
if (!sum.includes('Haus 8') || !sum.includes('Decke 1.OG') || !sum.includes('PL-201') || !sum.includes('M. Steiner')) throw new Error('Zusammenfassung falsch: ' + sum);
step('Projektdaten-Zusammenfassung: ' + sum.split('\n')[0]);

// Checkliste: u1 ok, u3 Anmerkung mit Chip, s1 n.r.
const item = (id) => page.locator(`[data-punkt="${id}"]`);
await item('u1').getByRole('button', { name: 'Kontrolliert' }).click();
await item('u3').getByRole('button', { name: 'Anmerkung' }).click();
await item('u3').getByRole('button', { name: '+ Distanzklötze ergänzen' }).click();
await item('u3').locator('textarea').pressSequentially(' Feld C–D', { delay: 5 });
await item('s1').getByRole('button', { name: 'Nicht relevant' }).click();
await page.getByText('3 von 9 Punkten geprüft').waitFor();
const ta = await item('u3').locator('textarea').inputValue();
if (ta !== 'Distanzklötze ergänzen. Feld C–D') throw new Error('Bemerkung: ' + ta);
step('Checkliste bedient, Bemerkung mit Chip: «' + ta + '»');
// Toggle: nochmals i.O. → wieder offen
await item('u1').getByRole('button', { name: 'Kontrolliert' }).click();
await page.getByText('2 von 9 Punkten geprüft').waitFor();
await item('u1').getByRole('button', { name: 'Kontrolliert' }).click();
step('Erneuter Tipp hebt Status auf');

// Spiegelung in Kontrollbemerkungen
const bem = page.locator('[data-block="bem"]');
await bem.locator('.block-summary').click();
await bem.getByText('aus Checkliste').waitFor();
if (!(await bem.innerText()).includes('Distanzklötze ergänzen. Feld C–D')) throw new Error('Spiegelung fehlt');
await bem.getByRole('button', { name: '+ Zeile' }).click();
await bem.getByLabel('Bauteil / Position').fill('Treppenhaus Achse 2');
await bem.getByLabel('Bemerkung', { exact: true }).fill('Aussparung Lüftung verschoben');
step('Spiegelung und eigene Zeile');

// «Alles i.O.» ist ausgeblendet, solange ein Mangel existiert
if (await page.getByRole('button', { name: 'Alles i.O.' }).count()) throw new Error('Alles i.O. trotz Mangel sichtbar');

// Beurteilung orange → Massnahme
const erg = page.locator('[data-block="erg"]');
await erg.getByRole('radio', { name: /mit Mängeln/ }).click();
if ((await erg.getByRole('radio', { name: /Unternehmer garantiert/ }).getAttribute('aria-checked')) !== 'false') throw new Error('Massnahme vorausgewählt');
await erg.getByRole('radio', { name: /Fotonachweis/ }).click();
step('Beurteilung, Massnahme');

// Datum/Zeit: Witterung, Temperatur, Betonierdatum
const zeit = page.locator('[data-block="zeit"]');
await zeit.getByRole('button', { name: 'Regen' }).click();
await zeit.getByLabel('Temperatur in °C').fill('12');
await zeit.getByRole('button', { name: 'Heute' }).click();
await zeit.getByLabel('Datum', { exact: true }).fill('2026-10-12');
await zeit.getByText('nachgetragen am').waitFor();
await page.screenshot({ path: out + '/02-zeit.png' });
step('Datum/Zeit: ' + (await zeit.getByText(/Betonierdatum ·/).innerText()) + ', ' + (await zeit.getByText(/Temperatur ·/).innerText()));

// Abschliessen-Dialog: offene Punkte und Springen
await page.locator('.ed-foot').getByRole('button', { name: 'Zur Unterschrift' }).click();
const dlg = page.getByRole('dialog');
const dTxt = await dlg.innerText();
if (!dTxt.includes('6 Prüfpunkte nicht geprüft')) throw new Error('Dialog: ' + dTxt);
await page.screenshot({ path: out + '/03-abschliessen.png' });
await dlg.getByRole('button', { name: 'Springen ›' }).click();
await page.waitForTimeout(700);
const top = await page.locator('[data-block="check"]').evaluate((el) => el.getBoundingClientRect().top - el.closest('[data-editor-scroller]').getBoundingClientRect().top);
if (Math.abs(top) > 30) throw new Error('Nicht zur Checkliste gesprungen: ' + top);
step('Abschliessen-Dialog listet offene Punkte, Springen scrollt zur Checkliste');

// Feste Blöcke haben kein Menü (kein Verschieben, Ausblenden oder Umbenennen) und kein «Pflicht»-Schild
if (await page.locator('[data-block="bem"] .block-head').getByRole('button', { name: /Menü/ }).count()) throw new Error('Fester Block hat ein Menü');
if (await page.locator('.ed-blocks .badge', { hasText: 'Pflicht' }).count()) throw new Error('«Pflicht»-Schild noch da');
await page.waitForTimeout(600); // Autosave
// Neu laden: alles muss gespeichert sein
await page.reload();
await page.getByText('3 von 9 Punkten geprüft').waitFor().catch(() => {});
const prog = await page.getByText(/von 9 Punkten geprüft/).innerText();
if (prog !== '3 von 9 Punkten geprüft') throw new Error('Nach Reload: ' + prog);
const order = await page.locator('[data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')));
if (order.join() !== 'projekt,zeit,check,bem,erg') throw new Error('Reihenfolge: ' + order);
if ((await item('u3').locator('textarea').inputValue()) !== 'Distanzklötze ergänzen. Feld C–D') throw new Error('Bemerkung verloren');
if ((await page.locator('[data-block="erg"]').getByRole('radio', { name: /Fotonachweis/ }).getAttribute('aria-checked')) !== 'true') throw new Error('Massnahme verloren');
if ((await page.locator('[data-block="zeit"]').getByLabel('Datum', { exact: true }).inputValue()) !== '2026-10-12') throw new Error('Datum verloren');
step('Nach Neuladen alles gespeichert (Fortschritt, Reihenfolge, Bemerkung, Massnahme, Datum)');

// Sprungliste (einspaltig)
await page.getByRole('button', { name: 'Inhalt', exact: true }).click();
await page.screenshot({ path: out + '/04-sprungliste.png' });
await page.getByRole('navigation', { name: 'Sprungliste' }).getByRole('button', { name: /Kontrollbeurteilung/ }).click();
await page.waitForTimeout(700);
if (await page.getByRole('navigation', { name: 'Sprungliste' }).count()) throw new Error('Sprungliste nicht geschlossen');
step('Sprungliste springt und schliesst');

const kUrl = page.url();
// Hell & Sonnenlicht
await page.goto((process.env.BASE || 'http://localhost:4173/') + '#/einstellungen/darstellung');
await page.getByRole('button', { name: /^Sonnenlicht/ }).click();
await page.goto(kUrl);
await page.getByText(/von 9 Punkten geprüft/).waitFor();
await page.screenshot({ path: out + '/06-sonnenlicht.png', fullPage: false });

// Querformat
await page.setViewportSize({ width: 1180, height: 820 });
await page.screenshot({ path: out + '/07-quer.png' });

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }
else console.log('Keine Fehler in der Konsole');
await browser.close();
