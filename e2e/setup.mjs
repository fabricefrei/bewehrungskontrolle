// Prüft das Verteilen: Setup-Datei (Firma, Haftungshinweis, Standardlogo) importieren/exportieren, Projekt-Datei mit eigenem Logo,
// Logo im Protokoll (Projektlogo ersetzt das Standardlogo) und den Hinweis zur Grenze von 10 Dateien beim Teilen.
import { chromium, zurUnterschrift } from './pw.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || HERE + 'out') + '/setup';
mkdirSync(out, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const errors = [];
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };

// Teilen wie Chrome auf Android: nur PDF und Bilder (kein ZIP, kein JSON), höchstens 10 Dateien pro Vorgang
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => {
  window.__shares = [];
  navigator.canShare = (d) => !!d?.files?.length && d.files.every((f) => /^(application\/pdf|image\/)/.test(f.type));
  navigator.share = async (d) => {
    if (d.files.length > 10) throw new DOMException('Permission denied', 'NotAllowedError');
    window.__shares.push(d.files.map((f) => f.name));
  };
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const db = (table) => page.evaluate((t) => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { res(q.result.map((x) => ({ ...x, blob: undefined, vorschau: undefined }))); r.result.close(); }; }; }), table);
const datei = (name, inhalt) => { const p = out + '/' + name; writeFileSync(p, typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt)); return p; };
const waehle = async (knopf, pfad) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), knopf.click()]); await fc.setFiles(pfad); };
const laden = async (knopf) => { const [dl] = await Promise.all([page.waitForEvent('download'), knopf.click()]); const p = out + '/' + dl.suggestedFilename(); await dl.saveAs(p); return [dl.suggestedFilename(), JSON.parse(readFileSync(p, 'utf8'))]; };
const zeichne = async () => {
  const box = await page.locator('canvas.sig-canvas').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 200); await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(box.x + 100 + i * 14, box.y + 200 + Math.sin(i) * 40);
  await page.mouse.up();
};

await page.goto(B);
// Zwei unterscheidbare Logos als PNG
const logo = (farbe) => page.evaluate((f) => { const c = document.createElement('canvas'); c.width = 120; c.height = 40; const x = c.getContext('2d'); x.fillStyle = f; x.fillRect(0, 0, 120, 40); return c.toDataURL('image/png'); }, farbe);
const LOGO_FIRMA = await logo('#c00000');
const LOGO_PROJEKT = await logo('#0040c0');
const SETUP = { app: 'baukontrolle', typ: 'setup', version: 1, exportedAt: '2026-12-16T08:00:00Z', firma: 'Test Ingenieure AG', adresse: 'Testweg 1, 3000 Bern', hinweis: 'Haftungshinweis aus der Setup-Datei.', logo: LOGO_FIRMA, maengel: { u1: ['Mangel aus Setup'] }, name: 'darf nicht übernommen werden' };

// ---------- Setup-Datei: Import auf einem frischen Gerät, von der Startseite aus ----------
await page.getByRole('button', { name: 'Setup-Datei der Firma importieren' }).waitFor();
// Ein Logo, das kein PNG/JPEG ist, wird abgelehnt (das PDF könnte es nicht einbetten)
await waehle(page.getByRole('button', { name: 'Setup-Datei der Firma importieren' }), datei('setup-svg.json', { ...SETUP, logo: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }));
await page.getByText(/Import fehlgeschlagen: Das Logo in der Datei ist kein PNG- oder JPEG-Bild/).waitFor();
expect((await db('settings')).length === 0, 'abgelehnte Datei hat Einstellungen geschrieben');
await waehle(page.getByRole('button', { name: 'Setup-Datei der Firma importieren' }), datei('fremd.json', '{"app":"anderes"}'));
await page.getByText(/Import fehlgeschlagen: Keine Datei dieser App/).waitFor();
step('Setup: fremde Datei und Logo im falschen Format werden abgelehnt');

await waehle(page.getByRole('button', { name: 'Setup-Datei der Firma importieren' }), datei('setup.json', SETUP));
const dlg = page.getByRole('dialog');
await dlg.getByText('Setup-Datei importieren?').waitFor();
const dlgText = (await dlg.innerText()).replace(/\s+/g, ' ');
expect(dlgText.includes('Test Ingenieure AG') && dlgText.includes('Enthält: Firmenname, Adresse, Haftungshinweis, Logo, Häufige Mängel (1)'), 'Setup-Dialog: ' + dlgText);
expect((await dlg.locator('.logo-box img').getAttribute('src')) === LOGO_FIRMA, 'Logo-Vorschau im Dialog fehlt');
await page.screenshot({ path: out + '/01-setup-dialog.png' });
await dlg.getByRole('button', { name: 'Importieren' }).click();
await page.getByText('Setup importiert: Test Ingenieure AG').waitFor();
let [s] = await db('settings');
expect(s.firma === SETUP.firma && s.adresse === SETUP.adresse && s.hinweis === SETUP.hinweis && s.logo === LOGO_FIRMA, 'Firmenangaben nicht übernommen');
expect(s.name === '' && !s.unterschrift && s.email === '', 'Persönliches wurde verändert: ' + s.name);
expect(s.maengel.u1.includes('Mangel aus Setup') && s.maengel.u1.includes('Abstände zu gross') && s.maengel.s1.length > 0, 'Häufige Mängel nicht ergänzt: ' + JSON.stringify(s.maengel.u1));
step('Setup: Import von der Startseite mit Rückfrage; Firma, Adresse, Haftungshinweis, Logo übernommen, Mängel ergänzt, Persönliches unberührt');

// ---------- Setup-Datei: Export in den Einstellungen ----------
await page.goto(B + '#/einstellungen/profil');
await page.getByLabel('Name', { exact: true }).fill('P. Tester');
await page.goto(B + '#/einstellungen/mail');
await page.getByLabel('Eigene E-Mail-Adresse (Empfänger)').fill('p.tester@test.example');
await page.waitForTimeout(300);
await page.goto(B + '#/einstellungen/firma');
await page.getByLabel('Firmenname').click();
await page.waitForTimeout(300);
await page.getByRole('heading', { name: 'Setup-Datei' }).scrollIntoViewIfNeeded();
await page.screenshot({ path: out + '/02-einstellungen.png' });
const [sName, sDatei] = await laden(page.getByRole('button', { name: 'Setup exportieren' }));
expect(sName === 'baukontrolle-setup.json' && sDatei.typ === 'setup' && sDatei.firma === SETUP.firma && sDatei.logo === LOGO_FIRMA && sDatei.hinweis === SETUP.hinweis, 'Setup-Export: ' + sName);
expect(!JSON.stringify(sDatei).includes('Tester') && !('unterschrift' in sDatei) && !('email' in sDatei), 'Setup-Export enthält Persönliches');
step('Setup: Export als ' + sName + ' (Download, weil Android keine JSON-Dateien teilt), ohne Name/Mail/Unterschrift');

// Erneuter Import in den Einstellungen: der Haftungshinweis der Datei ersetzt einen geänderten Text
await page.locator('#st-hinweis').fill('Von Hand geändert');
await page.getByLabel('Firmenname').click();
await page.waitForTimeout(300);
await waehle(page.getByRole('button', { name: 'Setup importieren' }), out + '/' + sName);
await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
await page.getByText(/Setup importiert/).waitFor();
[s] = await db('settings');
expect(s.hinweis === SETUP.hinweis && s.name === 'P. Tester' && s.email === 'p.tester@test.example', 'Erneuter Setup-Import: ' + s.hinweis + ' / ' + s.name);
step('Setup: erneuter Import in den Einstellungen ersetzt den Haftungshinweis, Name und Mail bleiben');

// ---------- Projekt-Datei mit eigenem Logo ----------
const PROJEKT = { app: 'baukontrolle', version: 1, typ: 'projekt', exportedAt: '2026-12-16T08:00:00Z', kontrollen: [], maengel: { u2: ['Mangel aus Projekt'] },
  projekte: [{ id: 'px', nr: 'P2001', name: 'Testareal', kurz: 'TA', unt: 'Test Bau AG', planOn: false, objOn: false, objekte: [{ name: '', polier: 'Franz Kafka' }], sort: 0, createdAt: 1, logo: LOGO_PROJEKT }] };
await page.goto(B);
await page.getByRole('button', { name: 'Projekte verwalten' }).click();
await waehle(page.getByRole('button', { name: 'Importieren' }), datei('projekt.json', PROJEKT));
await page.getByText('Importiert: 1 Projekt(e), 0 Protokoll(e)').waitFor();
let [p] = await db('projekte');
expect(p.logo === LOGO_PROJEKT && p.objekte[0].polier === 'Franz Kafka', 'Projekt nicht vollständig importiert');
expect((await db('settings'))[0].maengel.u2.includes('Mangel aus Projekt'), 'Häufige Mängel der Projekt-Datei nicht ergänzt');
// Nochmals importieren: es gibt das Projekt schon → Rückfrage mit passendem Titel
await page.getByRole('button', { name: 'Projekte verwalten' }).click();
await waehle(page.getByRole('button', { name: 'Importieren' }), out + '/projekt.json');
await page.getByRole('dialog').getByText('Projekt importieren?').waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
// goto ändert die Adresse an der App vorbei: erst weiter, wenn der Eintrag des Dialogs aus dem Verlauf weg ist
await page.waitForFunction(() => history.state?.dialog == null);
step('Projekt-Datei: Import mit Polier, eigenem Logo und Häufigen Mängeln; beim zweiten Mal Rückfrage «Projekt importieren?»');

await page.goto(B + '#/projekt/px/einstellungen');
const feld = page.locator('.field', { hasText: 'Logo im Protokoll' });
await feld.scrollIntoViewIfNeeded();
expect((await feld.locator('.logo-box img').getAttribute('src')) === LOGO_PROJEKT && (await feld.innerText()).includes('Eigenes Logo dieses Projekts'), 'Projekt-Einstellungen zeigen das eigene Logo nicht');
await page.screenshot({ path: out + '/03-projekt-logo.png' });
await feld.getByRole('button', { name: 'Standardlogo verwenden' }).click();
await page.waitForFunction((l) => document.querySelector('.field .logo-box img')?.getAttribute('src') === l, LOGO_FIRMA);
expect(!('logo' in (await db('projekte'))[0]) && (await feld.innerText()).includes('Standardlogo aus den Einstellungen'), 'Standardlogo: Projektlogo nicht entfernt');
await page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click();
await page.waitForFunction((l) => document.querySelector('.field .logo-box img')?.getAttribute('src') === l, LOGO_PROJEKT);
const [pName, pDatei] = await laden(page.getByRole('button', { name: 'Projekt exportieren' }));
expect(pName === 'projekt-TA.json' && pDatei.typ === 'projekt' && pDatei.projekte[0].logo === LOGO_PROJEKT && pDatei.kontrollen.length === 0 && !pDatei.settings, 'Projekt-Export: ' + pName);
step('Projekt: eigenes Logo sichtbar, «Standardlogo verwenden» mit Rückgängig, Export als ' + pName + ' mit Logo, ohne Protokolle und Einstellungen');

// ---------- Logo im Protokoll und Hinweis zur Dateigrenze ----------
await page.getByRole('button', { name: 'Fertig' }).click();
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.getByRole('dialog').getByRole('button', { name: 'Kontrolle starten' }).click();
await page.locator('.ed-bar').waitFor();
await page.getByRole('button', { name: 'Alles i.O.' }).click();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const fotos = (n, ab = 0) => Array.from({ length: n }, (_, i) => ({ name: `f${ab + i}.png`, mimeType: 'image/png', buffer: PNG }));
await page.locator('.anfuegen').getByRole('button', { name: 'Fotos' }).click();
const fo = page.locator('[data-block="fotos"]');
await waehle(fo.getByRole('button', { name: 'Mediathek' }), fotos(9));
await fo.locator('figure img').nth(8).waitFor();
expect((await fo.locator('.auswahl-warnung').count()) === 0, 'Hinweis schon bei 9 Fotos (Protokoll + 9 = 10 Dateien gehen in einem Vorgang)');
await waehle(fo.getByRole('button', { name: 'Mediathek' }), fotos(3, 9));
await fo.locator('figure img').nth(11).waitFor();
const hinweis = (await fo.locator('.auswahl-warnung').innerText()).replace(/\s+/g, ' ');
expect(hinweis.includes('höchstens 10 Dateien auf einmal') && hinweis.includes('Mit 12 Fotos werden es 2 Mails: die erste mit dem Protokoll und 9 Fotos, die zweite mit den übrigen 3 Fotos'), 'Hinweis im Fotobereich: ' + hinweis);
await fo.scrollIntoViewIfNeeded();
await page.screenshot({ path: out + '/04-fotos-hinweis.png' });
step('Fotos: kein Hinweis bei 9, ab 10 Fotos Hinweis «höchstens 10 Dateien … 2 Mails: Protokoll und 9 Fotos, dann die übrigen 3»');

await zurUnterschrift(page);
expect((await page.locator('.blatt .bl-logo').getAttribute('src')) === LOGO_PROJEKT, 'Blatt zeigt nicht das Projektlogo');
expect((await page.locator('.blatt .bl-hinweis').innerText()) === SETUP.hinweis, 'Blatt zeigt nicht den Haftungshinweis aus dem Setup');
await page.locator('.ed-foot').getByRole('button', { name: 'Ich unterschreibe' }).click();
await zeichne();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.locator('.ed-foot').getByRole('button', { name: 'Polier unterschreibt' }).click();
await zeichne();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.locator('.ed-foot').getByRole('button', { name: 'Abschliessen' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.locator('.versand').waitFor();
const [k] = await db('kontrollen');
expect(k.abschluss.logo === LOGO_PROJEKT && k.abschluss.hinweis === SETUP.hinweis && k.abschluss.firma === SETUP.firma, 'Abschluss friert nicht Projektlogo und Setup-Angaben ein');
step('Protokoll: Projektlogo ersetzt das Standardlogo (Blatt und eingefrorener Abschluss), Haftungshinweis aus dem Setup');

// Das Standardlogo ändern oder das Projektlogo entfernen ändert das abgeschlossene Protokoll nicht
await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const st = r.result.transaction('projekte', 'readwrite').objectStore('projekte'); const q = st.get('px'); q.onsuccess = () => { const x = q.result; delete x.logo; st.put(x).onsuccess = () => { r.result.close(); res(); }; }; }; }));
expect((await db('kontrollen'))[0].abschluss.logo === LOGO_PROJEKT, 'abgeschlossenes Protokoll hat sein Logo verloren');

const zeile = page.locator('.auswahl-zeile', { hasText: 'Fotos mitsenden' });
expect((await zeile.innerText()).replace(/\s+/g, ' ').includes('ergibt mit dem Protokoll 2 Mails (höchstens 10 Dateien auf einmal)'), 'Senden: kein Hinweis vor dem Häkchen: ' + (await zeile.innerText()));
await zeile.locator('input').check();
await page.getByRole('button', { name: /Senden · Teil 1 von 2/ }).waitFor();
const warn = (await page.locator('.versand .auswahl-warnung').innerText()).replace(/\s+/g, ' ');
expect(warn.includes('höchstens 10 Dateien und 50 MB auf einmal') && warn.includes('Darum werden es 2 Mails'), 'Senden: Hinweis: ' + warn);
await page.screenshot({ path: out + '/05-senden-hinweis.png' });
await page.getByRole('button', { name: /Senden · Teil 1 von 2/ }).click();
await page.getByRole('button', { name: /Senden · Teil 2 von 2/ }).click();
await page.waitForFunction(() => window.__shares.length === 2);
const shares = await page.evaluate(() => window.__shares);
expect(shares[0].length === 10 && shares[1].length === 3 && shares[0][0].endsWith('.pdf'), 'Teile: ' + shares.map((x) => x.length));
step('Senden: Hinweis schon vor dem Häkchen, danach «Teil 1 von 2»; geteilt werden 10 + 3 Dateien');

// ---------- Hauptknopf gefüllt, Farbmodus in der Kopfzeile ----------
const farben = () => page.evaluate(() => { const b = document.querySelector('.btn-primary'); const s = getComputedStyle(b); const r = getComputedStyle(document.documentElement); return { bg: s.backgroundColor, fg: s.color, mode: document.documentElement.style.colorScheme, akzent: r.getPropertyValue('--color-accent').trim() }; });
const f1 = await farben();
expect(f1.bg !== 'rgba(0, 0, 0, 0)' && f1.bg !== f1.fg, 'Hauptknopf ist nicht gefüllt: ' + JSON.stringify(f1));
await page.getByRole('button', { name: /^Darstellung: Dunkel/ }).click();
await page.getByRole('button', { name: /^Darstellung: Hell/ }).waitFor();
expect((await db('settings'))[0].mode === 'hell' && (await farben()).mode === 'light', 'Farbmodus wechselt nicht auf Hell');
await page.getByRole('button', { name: /^Darstellung: Hell/ }).click();
await page.getByRole('button', { name: /^Darstellung: Sonnenlicht/ }).waitFor();
const f3 = await farben();
expect((await db('settings'))[0].mode === 'sonnenlicht' && f3.bg !== f1.bg && f3.bg !== 'rgba(0, 0, 0, 0)', 'Sonnenlicht: ' + JSON.stringify(f3));
await page.screenshot({ path: out + '/06-sonnenlicht.png' });
await page.getByRole('button', { name: /^Darstellung: Sonnenlicht/ }).click();
await page.getByRole('button', { name: /^Darstellung: Dunkel/ }).waitFor();
step('Hauptknopf gefüllt; Knopf in der Kopfzeile wechselt Dunkel → Hell → Sonnenlicht → Dunkel und speichert die Wahl');

expect(errors.length === 0, 'Fehler in der Konsole: ' + errors.join(' | '));
console.log('keine Fehler');
await browser.close();
