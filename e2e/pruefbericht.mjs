// Prüft die Befunde aus dem Prüfbericht vom 22.12.2026 (Nummern wie dort), soweit sie sich im Browser nachstellen lassen.
// Fotos senden (17) prüfen befunde.mjs und feedback.mjs. Drehsperre (25) und echtes Teilen brauchen ein Gerät.
import { chromium, zurUnterschrift } from './pw.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || HERE + 'out') + '/pruefbericht';
mkdirSync(out, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const errors = [];
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };

const seed = JSON.parse(readFileSync(HERE + 'seed3.json', 'utf8'));
seed.settings.unterschrift = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
writeFileSync(out + '/seed.json', JSON.stringify(seed));

async function neu({ viewport = { width: 820, height: 1180 }, leer = false } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => {
    navigator.canShare = (d) => !!d?.files?.length && d.files.every((f) => /^(application\/pdf|image\/)/.test(f.type));
    navigator.share = async () => {};
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  await page.goto(B + '#/einstellungen/sicherung');
  if (!leer) {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
    await fc.setFiles(out + '/seed.json');
    await page.getByText(/Importiert/).waitFor();
  }
  return page;
}
const db = (page, table) => page.evaluate((t) => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { res(q.result.map((x) => ({ ...x, blob: undefined }))); r.result.close(); }; }; }), table);
const aendern = (page, table, patch) => page.evaluate(([t, p]) => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const tx = r.result.transaction(t, 'readwrite'); const s = tx.objectStore(t); const q = s.getAll(); q.onsuccess = () => q.result.forEach((x) => s.put({ ...x, ...p })); tx.oncomplete = () => { r.result.close(); res(); }; }; }), [table, patch]);
const zeichne = async (page) => {
  const box = await page.locator('canvas.sig-canvas').boundingBox();
  await page.mouse.move(box.x + 60, box.y + 120); await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(box.x + 60 + i * 12, box.y + 120 + Math.sin(i) * 40);
  await page.mouse.up();
};
const dialogAuf = async (page) => {
  await page.goto(B + '#/projekt/p1');
  await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
  await page.getByRole('dialog').waitFor();
};
const start = async (page, bauteil) => {
  await dialogAuf(page);
  await page.getByRole('radio', { name: 'Haus 8' }).click();
  await page.locator('#nk-bt').fill(bauteil);
  await page.getByRole('dialog').getByRole('button', { name: 'Kontrolle starten' }).click();
  await page.locator('.ed-bar').waitFor();
};
const fuss = (page) => page.locator('.ed-foot');
const polier = async (page) => {
  await fuss(page).getByRole('button', { name: 'Polier unterschreibt' }).click();
  await zeichne(page);
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('Unterschriften 2 von 2').waitFor();
};
const pfad = (page) => page.evaluate(() => location.hash);
const offen = (page) => page.getByRole('dialog').count();

// ---------- 19: Zurück-Taste und Tippen neben den Dialog ----------
let page = await neu();
await page.goto(B + '#/');
await page.getByText('Lindenareal 3').click();
await page.waitForFunction(() => location.hash === '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('dialog').waitFor();
await page.goBack();
await page.getByRole('dialog').waitFor({ state: 'detached' });
expect((await pfad(page)) === '#/projekt/p1', 'Zurück bei offenem Dialog: ' + (await pfad(page)));
await page.goBack();
await page.waitForFunction(() => location.hash === '#/');
step('19: Zurück schliesst zuerst den Dialog, erst danach geht es zur Projektliste');
await page.getByText('Lindenareal 3').click();
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.locator('#nk-bt').fill('Eingabe');
await page.goBack();
await page.getByText('Eingaben verwerfen?').waitFor();
await page.getByRole('button', { name: 'Weiter bearbeiten' }).click();
expect((await page.locator('#nk-bt').inputValue()) === 'Eingabe', 'Eingabe nach «Zurück» weg');
await page.mouse.click(10, 600);
await page.getByText('Eingaben verwerfen?').waitFor();
await page.screenshot({ path: out + '/19-verwerfen.png' });
await page.getByRole('button', { name: 'Weiter bearbeiten' }).click();
await page.goBack();
await page.getByRole('button', { name: 'Verwerfen' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
await page.waitForTimeout(200);
await page.goBack();
await page.waitForFunction(() => location.hash === '#/');
step('19: Mit Eingaben fragen «Zurück» und ein Tipp daneben nach; nach «Verwerfen» stimmt der Verlauf');
// Abbrechen und aus dem Dialog starten: der Verlauf enthält keine leeren Schritte
await page.getByText('Lindenareal 3').click();
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
await page.waitForTimeout(200);
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('radio', { name: 'Haus 8' }).click();
await page.locator('#nk-bt').fill('Decke');
await page.getByRole('dialog').getByRole('button', { name: 'Kontrolle starten' }).click();
await page.locator('.ed-bar').waitFor();
await page.getByRole('button', { name: 'Inhalt' }).click();
await page.locator('.jump').waitFor();
await page.goBack();
await page.locator('.jump').waitFor({ state: 'detached' });
expect((await pfad(page)).startsWith('#/kontrolle/'), '«Inhalt»: Zurück verliess die Kontrolle');
await page.getByRole('button', { name: 'Inhalt' }).click();
await page.locator('.jump-btn').nth(3).click();
await page.waitForTimeout(300);
await zurUnterschrift(page);
await page.goBack();
await page.locator('.ed-bar').waitFor();
await page.goBack();
await page.waitForFunction(() => location.hash === '#/projekt/p1');
await page.goBack();
await page.waitForFunction(() => location.hash === '#/');
step('19: «Inhalt» schliesst per Zurück; Durchsicht → Editor → Projekt → Projekte ohne leere Schritte');

// ---------- 6: Temperatur ----------
await page.goto(B + '#/projekt/p1');
await page.locator('.zeile-haupt').click();
await page.locator('.ed-bar').waitFor();
const cdp = await page.context().newCDPSession(page);
const wisch = async (von, nach) => {
  const n = 12;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: von[0], y: von[1] }] });
  for (let i = 1; i <= n; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: von[0] + ((nach[0] - von[0]) * i) / n, y: von[1] + ((nach[1] - von[1]) * i) / n }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
};
const temp = async () => (await page.getByText(/^Temperatur ·/).innerText()).replace('Temperatur · ', '');
let g = await page.locator('.temp-griff').boundingBox();
const vorher = await page.locator('.ed-scroll').evaluate((e) => e.scrollTop);
await wisch([g.x + g.width * 0.8, g.y + 24], [g.x + g.width * 0.8 + 3, g.y - 250]);
expect((await temp()) === 'nicht erfasst', 'Scrollen setzte ' + (await temp()));
expect((await page.locator('.ed-scroll').evaluate((e) => e.scrollTop)) > vorher + 50, 'Wischen über den Regler scrollte nicht');
// Regler in die Mitte holen (sonst liegt er je nach Schwung unter der Kopfzeile) und warten, bis das Scrollen ausgelaufen ist
await page.locator('.temp-griff').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
for (let alt = NaN; g.y !== alt; ) {
  alt = g.y;
  await page.waitForTimeout(300);
  g = await page.locator('.temp-griff').boundingBox();
}
await wisch([g.x + g.width * 0.5, g.y + 24], [g.x + 26 + (g.width - 52) * 0.7, g.y + 24]);
expect((await temp()) === '25 °C', 'Ziehen: ' + (await temp()));
await page.touchscreen.tap(g.x + 26 + (g.width - 52) * 0.4, g.y + 24);
await page.waitForTimeout(200);
expect((await temp()) === '10 °C', 'Tipp: ' + (await temp()));
step('6: Wischen über den Temperatur-Regler scrollt und setzt nichts; Ziehen und Tippen stellen ein');

// ---------- 20: Skizze mit dem Finger ----------
await page.locator('.anfuegen').getByRole('button', { name: 'Skizze' }).click();
await page.waitForTimeout(700);
const feld = page.locator('.zeichenfeld');
const striche = async () => { await page.waitForTimeout(600); return Object.values((await db(page, 'kontrollen'))[0].bausteine ?? {})[0]?.zeichnung?.striche.length ?? 0; };
await feld.scrollIntoViewIfNeeded();
let c = await feld.locator('canvas').boundingBox();
await wisch([c.x + 200, c.y + 60], [c.x + 400, c.y + 90]);
expect((await striche()) === 0, 'Tablet: der Finger zeichnet ohne «Finger»');
await feld.getByRole('button', { name: 'Mit Finger zeichnen' }).click();
c = await feld.locator('canvas').boundingBox();
await wisch([c.x + 200, c.y + 30], [c.x + 210, c.y + 100]);
expect((await striche()) === 1, 'Finger zeichnet nicht: ' + (await striche()));
await page.setViewportSize({ width: 390, height: 844 });
await page.reload();
await feld.waitFor();
expect((await feld.getByRole('button', { name: 'Mit Finger zeichnen' }).getAttribute('aria-pressed')) === 'true', 'Handy: Finger nicht von Anfang an ein');
await feld.scrollIntoViewIfNeeded();
await page.screenshot({ path: out + '/20-skizze-handy.png' });
await page.setViewportSize({ width: 820, height: 1180 });
step('20: Skizze mit dem Finger (Tablet einschaltbar, Handy von Anfang an)');

// ---------- 3, 9, 22: Beurteilung ----------
await start(page, 'Beurteilung');
const erg = page.locator('[data-block="erg"]');
await erg.getByRole('radio', { name: /i\.O\./ }).click();
await page.locator('[data-punkt="u1"]').getByRole('button', { name: 'Anmerkung' }).click();
await page.locator('[data-punkt="u1"] textarea').fill('Zulagen fehlen');
await erg.getByText('Stimmt «i.O.» trotzdem?').waitFor();
await fuss(page).getByRole('button', { name: 'Zur Unterschrift' }).click();
await page.getByRole('dialog').getByText('Beurteilung «i.O.», aber die Checkliste enthält Anmerkungen').waitFor();
await page.getByRole('button', { name: 'Weiter bearbeiten' }).click();
await erg.getByRole('radio', { name: /mit Mängeln/ }).click();
expect((await erg.getByRole('radio', { checked: true }).count()) === 1, 'Massnahme vorausgewählt');
expect((await erg.locator('.block-head').innerText()).includes('teilweise'), 'Stand ohne Massnahme: ' + (await erg.locator('.block-head').innerText()));
await erg.getByRole('radio', { name: /Fotonachweis/ }).click();
expect((await erg.locator('.block-head').innerText()).includes('vollständig'), 'Stand mit Massnahme');
step('3, 9, 22: Widerspruch gemeldet, keine Massnahme vorausgewählt, «vollständig» erst mit Massnahme');

// ---------- 5: gespeicherte Unterschrift nur beim eigenen Namen ----------
await page.locator('[data-block="projekt"] .block-summary').click();
await page.getByLabel('Kontrolliert durch').fill('A. Andere');
await zurUnterschrift(page);
await page.getByText('Kontrolliert durch A. Andere: bitte von Hand unterschreiben').waitFor();
expect((await page.getByRole('button', { name: /Meine Unterschrift einsetzen|Hinterlegte Unterschrift/ }).count()) === 0, 'Eigene Unterschrift bei fremdem Namen angeboten');
await page.getByRole('button', { name: 'Zurück zur Bearbeitung' }).click();
await page.locator('.ed-bar').waitFor();
await page.locator('[data-block="projekt"]').getByLabel('Kontrolliert durch').or(page.locator('[data-block="projekt"] .block-summary')).first().click();
await page.getByRole('button', { name: 'Kontrolliert durch zurücksetzen' }).click();
await zurUnterschrift(page);
await fuss(page).getByRole('button', { name: 'Meine Unterschrift einsetzen' }).click();
step('5: Die gespeicherte Unterschrift gibt es nur beim eigenen Namen');

// ---------- 1, 8, 10, 12: festgehaltene Angaben, ersetzte Fassung, Dateiname, Endzeit ----------
await polier(page);
const url = page.url().replace(/\/durchsicht$/, '');
await page.goto(B + '#/projekt/p1/einstellungen');
await page.getByLabel('Unternehmer').fill('GANZ ANDERE AG');
await page.getByLabel('Projektname').fill('Neuer Name');
await page.waitForTimeout(400);
await page.goto(B + '#/einstellungen/firma');
await page.getByLabel('Firmenname').fill('Andere Firma');
await page.waitForTimeout(400);
await page.goto(url + '/durchsicht');
let blatt = await page.locator('.blatt').innerText();
expect(blatt.includes('ARGE Muster Bau AG') && blatt.includes('Lindenareal 3') && blatt.includes('Muster Ingenieure AG') && !/GANZ ANDERE|Neuer Name|Andere Firma/.test(blatt), 'Unterschriebenes Blatt änderte sich: ' + blatt.slice(0, 300));
step('1: Nach der Unterschrift des Poliers ändern Projekt und Firma das Protokoll nicht mehr');
await page.getByRole('button', { name: 'Zurück zur Bearbeitung' }).click();
await page.getByRole('button', { name: 'Speichern und bearbeiten' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-unter')?.textContent?.includes(' Rev. 1'));
await page.goBack();
await page.waitForTimeout(300);
await page.goto(url);
blatt = await page.locator('.blatt').innerText();
expect(blatt.includes('ERSETZT DURCH REV. 1') && !blatt.includes('ENTWURF') && blatt.includes('ARGE Muster Bau AG'), 'Ersetzte Fassung: ' + blatt.slice(0, 200));
await page.screenshot({ path: out + '/08-ersetzt.png' });
step('8: Die ersetzte Fassung trägt «ERSETZT DURCH REV. 1» statt «ENTWURF»');
await page.goto(B + '#/projekt/p1');
await page.locator('.list-item', { hasText: 'Rev. 1' }).locator('.zeile-haupt').click();
await page.locator('.ed-bar').waitFor();
await zurUnterschrift(page);
blatt = await page.locator('.blatt').innerText();
expect(blatt.includes('GANZ ANDERE AG'), 'Die Revision nimmt die aktuellen Projektangaben nicht');
expect((await page.locator('.foot-datei').innerText()).endsWith('_Rev1.pdf'), 'Dateiname: ' + (await page.locator('.foot-datei').innerText()));
await fuss(page).getByRole('button', { name: 'Meine Unterschrift einsetzen' }).click();
await polier(page);
await aendern(page, 'kontrollen', { von: '19:01', vonAuto: '19:01' });
await page.reload();
await fuss(page).getByRole('button', { name: 'Abschliessen' }).click();
await page.getByLabel('Ende der Kontrolle').fill('00:01');
await page.getByRole('dialog').getByRole('alert').getByText('Das Ende liegt vor dem Beginn').waitFor();
await page.getByRole('button', { name: 'Trotzdem abschliessen' }).click();
await page.locator('.versand').waitFor();
step('10, 12: Revision mit «_Rev1» im Dateinamen; Ende vor Beginn wird gemeldet');

// ---------- 7: Vermerk zurücknehmen ----------
await page.locator('.versand').getByRole('button', { name: /^Senden/ }).click();
await page.getByText(/An eine App übergeben \d/).waitFor();
await page.screenshot({ path: out + '/07-uebergeben.png' });
await page.getByRole('button', { name: 'Doch nicht abgeschickt?' }).click();
await page.getByText('Steht wieder unter «Zu senden»').waitFor();
await page.goto(B + '#/');
await page.getByRole('region', { name: 'Zu senden' }).getByText('Beurteilung').waitFor();
step('7: «Übergeben» statt «Gesendet»; der Vermerk lässt sich zurücknehmen');

// ---------- 13, 4: Projektnummer, Kürzel ----------
await page.goto(B + '#/projekt/p1/einstellungen');
await page.getByLabel('Projektnummer').fill('');
await page.getByLabel('Projektname').click();
expect((await page.getByLabel('Projektnummer').inputValue()) === 'P1002' && (await db(page, 'projekte'))[0].nr === 'P1002', 'Projektnummer liess sich leeren');
await page.getByLabel('Projektnummer').click();
for (let i = 0; i < 6; i++) await page.keyboard.press('Backspace');
await page.getByLabel('Projektname').click();
await page.waitForTimeout(300);
expect((await db(page, 'projekte'))[0].nr === 'P1002', 'Nummer nach Löschen mit der Tastatur: ' + (await db(page, 'projekte'))[0].nr);
await page.goto(B + '#/einstellungen/profil');
await page.getByLabel('Kürzel in der Protokollnummer').fill('ms-t');
await page.getByText('P1002-BK-MST-001').waitFor();
await page.waitForTimeout(300);
await start(page, 'Mit Kürzel');
const ks = await db(page, 'kontrollen');
expect(ks.some((k) => /^P1002-BK-MST-\d{3}$/.test(k.bk)), 'Nummern: ' + ks.map((k) => k.bk));
step('4, 13: Kürzel in der Protokollnummer; die Projektnummer lässt sich nicht leeren');
await page.screenshot({ path: out + '/04-kuerzel.png' });

// ---------- 11, 21: Sicherung ----------
await aendern(page, 'kontrollen', { createdAt: Date.now() - 20 * 864e5 });
await aendern(page, 'settings', { lastBackup: undefined });
await page.goto(B + '#/');
await page.reload();
const si = page.getByRole('region', { name: 'Sicherung' });
await si.getByText('Noch keine Sicherung').waitFor();
await page.screenshot({ path: out + '/11-sicherung.png' });
const [d1] = await Promise.all([page.waitForEvent('download'), si.getByRole('button', { name: 'Jetzt sichern' }).click()]);
await si.waitFor({ state: 'detached' });
await page.goto(B + '#/einstellungen/sicherung');
await page.waitForTimeout(1100);
const [d2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sicherung exportieren' }).click()]);
await page.getByText('Sicherung wird heruntergeladen').waitFor();
expect(/^baukontrolle-sicherung-\d{4}-\d\d-\d\d-\d{6}\.json$/.test(d1.suggestedFilename()) && d1.suggestedFilename() !== d2.suggestedFilename(), 'Dateinamen: ' + d1.suggestedFilename() + ', ' + d2.suggestedFilename());
step('11, 21: Erinnerung an die Sicherung; zwei Sicherungen am gleichen Tag heissen verschieden');

// ---------- 23, 24 ----------
await page.setViewportSize({ width: 390, height: 844 });
for (let i = 0; i < 4; i++) await start(page, 'Liste ' + i);
await page.goto(B + '#/projekt/p1');
const letzte = page.locator('.list-item').last();
await letzte.scrollIntoViewIfNeeded();
await letzte.getByRole('button', { name: 'Weitere Aktionen' }).click();
await page.waitForTimeout(700);
const m = await page.locator('.list-menu').boundingBox();
const leiste = await page.locator('.tabbar').boundingBox();
expect(m.y + m.height <= leiste.y + 1, `Menü bis ${m.y + m.height}, sichtbar bis ${leiste.y}`);
await page.goto(B + '#/projekt/p1');
await page.locator('.list-item').first().locator('.zeile-haupt').click();
await zurUnterschrift(page);
expect(await page.locator('.topbar-title').evaluate((e) => e.scrollWidth <= e.clientWidth), 'Titel am Handy abgeschnitten');
step('23, 24: Das Menü ⋯ geht im sichtbaren Bereich auf; der Titel passt am Handy');
await page.context().close();

// ---------- 2, 14: ohne Firma und Haftungshinweis ----------
page = await neu({ leer: true });
await page.goto(B + '#/');
await page.getByRole('region', { name: 'Einrichten' }).getByText('Firma und Haftungshinweis eintragen').waitFor();
await page.getByRole('button', { name: 'Neues Projekt' }).click();
await page.getByLabel('Projekt', { exact: true }).fill('Test');
await page.getByLabel('Projektnummer').fill('P1');
await page.getByRole('button', { name: 'Projekt anlegen' }).click();
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.locator('#nk-bt').fill('Decke');
await page.getByRole('dialog').getByRole('button', { name: 'Kontrolle starten' }).click();
await page.locator('.ed-bar').waitFor();
await zurUnterschrift(page);
blatt = await page.locator('.blatt').innerText();
expect(!blatt.includes('Beispieltext') && !/^Firma$/m.test(blatt), 'Platzhalter im Blatt: ' + blatt.slice(0, 100));
step('2, 14: Ohne Angaben keine Platzhalter im Protokoll; «Einrichten» nennt den Haftungshinweis');

// ---------- 18: zweites Fenster ----------
const zweites = await page.context().newPage();
await zweites.goto(B + '#/');
await zweites.locator('.app').waitFor();
expect((await page.locator('.app').count()) === 1, 'Sichtbares Fenster ruht');
const verdeckt = (p, ja) => p.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, ja);
await verdeckt(page, true);
await verdeckt(zweites, false);
await page.locator('.app').waitFor({ state: 'detached' });
await zweites.getByText('Test', { exact: true }).click();
await zweites.locator('.list-item').locator('.zeile-haupt').click();
await zweites.locator('[data-block="projekt"] .block-summary').click();
await zweites.getByLabel('Bauteil').fill('Im zweiten Fenster');
await zweites.waitForTimeout(700);
await verdeckt(zweites, true);
await verdeckt(page, false);
await page.locator('.blatt').getByText('Im zweiten Fenster').first().waitFor();
await zweites.locator('.app').waitFor({ state: 'detached' });
step('18: Ein verdecktes Fenster ruht, solange ein anderes benutzt wird, und zeigt danach den aktuellen Stand');
await page.context().close();

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
