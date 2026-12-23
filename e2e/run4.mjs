import { chromium, zurUnterschrift } from './pw.mjs';
import { mkdirSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
for (const d of ['', '/app', '/handy2', '/handy3', '/handy']) mkdirSync(out + d, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => {
  window.__shares = [];
  navigator.canShare = (d) => !!d?.files?.length;
  navigator.share = async (d) => { window.__shares.push({ title: d.title, text: d.text, files: d.files.map((f) => ({ name: f.name, type: f.type, size: f.size })) }); };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };
const sign = async () => {
  const box = await page.locator('canvas.sig-canvas').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 200); await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(box.x + 100 + i * 14, box.y + 200 + Math.sin(i) * 40);
  await page.mouse.up();
};

await page.goto(B + '#/einstellungen/sicherung');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
await page.goto(B + '#/einstellungen');
await page.getByRole('button', { name: /^Mail an mich/ }).click();
await page.getByLabel('Eigene E-Mail-Adresse (Empfänger)').fill('ich@firma.ch');
await page.getByRole('button', { name: 'Test-PDF senden' }).click();
await page.waitForFunction(() => window.__shares.length === 1);
let sh = await page.evaluate(() => window.__shares[0]);
expect(sh.files[0].name === 'Test-Baukontrolle.pdf' && sh.files[0].size > 1000, 'Test-PDF: ' + JSON.stringify(sh));
expect((await page.evaluate(() => navigator.clipboard.readText())) === 'ich@firma.ch', 'Adresse nicht kopiert');
step('Mail einrichten: Adresse gespeichert, Test-PDF geteilt (' + sh.files[0].size + ' B), Adresse in Zwischenablage');

await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('radio', { name: 'Haus 8' }).click();
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.locator('#nk-plan').fill('PL-201');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();
await page.locator('[data-punkt="u3"]').getByRole('button', { name: 'Anmerkung' }).click();
await page.locator('[data-punkt="u3"] textarea').fill('Distanzklötze im Feld C–D fehlen, Überdeckung unten ca. 20 mm statt 30 mm. 👷');
await page.getByRole('button', { name: 'Alles i.O.' }).count();
for (const id of ['u1', 'u2', 'u4', 's1', 'e1', 'h1', 'a1', 'd1']) await page.locator(`[data-punkt="${id}"]`).getByRole('button', { name: 'Kontrolliert' }).click();
const erg = page.locator('[data-block="erg"]');
await erg.getByRole('radio', { name: /mit Mängeln/ }).click();
await erg.getByRole('radio', { name: /Unternehmer garantiert/ }).click();
await page.getByRole('button', { name: 'Vorschau' }).click();
await page.locator('.pdf-pages[data-seiten="1"]').waitFor({ timeout: 15000 });
await page.screenshot({ path: out + '/30-pdf-entwurf.png' });
step('Vorschau aus dem Editor: PDF erzeugt und mit pdf.js gerendert (1 Seite)');
await page.getByRole('button', { name: 'Zurück', exact: true }).click();
await zurUnterschrift(page);
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await sign();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await sign();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByLabel('Unterschriften 2 von 2').waitFor();
await page.getByRole('button', { name: 'Abschliessen' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.getByRole('button', { name: /^Senden/ }).waitFor();
await page.screenshot({ path: out + '/31-abgeschlossen.png' });
step('Abgeschlossen: Versandbereich sichtbar');

await page.getByRole('button', { name: /^Senden/ }).click();
await page.getByText(/An eine App übergeben \d/).waitFor();
sh = await page.evaluate(() => window.__shares[1]);
expect(sh.files[0].name.match(/^\d{8}_Linden_Haus 8_Decke 1\.OG\.pdf$/) && sh.files[0].type === 'application/pdf', 'Datei: ' + JSON.stringify(sh.files));
expect(sh.title.startsWith('Baukontrolle Lindenareal 3 – Haus 8 Decke 1.OG – '), 'Betreff: ' + sh.title);
expect(sh.text.includes('Fotonachweis') === false && sh.text.includes('Unternehmer garantiert Behebung') && !sh.text.includes('Pendenz'), 'Text: ' + sh.text);
await page.screenshot({ path: out + '/32-gesendet.png' });
step('Senden: PDF ' + sh.files[0].name + ', Betreff «' + sh.title + '», Vermerk «übergeben»');

const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF ansehen' }).click().then(() => page.locator('.pdf-pages[data-seiten]').filter({ hasNot: page.locator('[data-seiten=""]') }).first().waitFor()).then(() => page.getByRole('button', { name: 'PDF speichern' }).click())]);
const path = await dl.path();
const fs = await import('node:fs');
const head = fs.readFileSync(path).subarray(0, 5).toString();
expect(head === '%PDF-', 'Download ist kein PDF');
fs.copyFileSync(path, out + '/protokoll.pdf');
await page.screenshot({ path: out + '/33-pdf-final.png' });
step('PDF ansehen + speichern: Download ' + dl.suggestedFilename() + ' ist ein gültiges PDF');

// Firmenangaben sind eingefroren
const kUrl = page.url().replace('/pdf', '');
await page.goto(B + '#/einstellungen/firma');
await page.getByLabel('Firmenname').fill('Andere Firma GmbH');
const firmaGespeichert = await page.evaluate((id) => new Promise((res) => {
  const r = indexedDB.open('baukontrolle');
  r.onsuccess = () => { const g = r.result.transaction('kontrollen').objectStore('kontrollen').get(id); g.onsuccess = () => res(g.result.abschluss?.firma); };
}), kUrl.split('/kontrolle/')[1]);
expect(firmaGespeichert === 'Muster Ingenieure AG', 'Firma nicht eingefroren: ' + firmaGespeichert);
await page.goto(kUrl);
step('Firmenangaben beim Abschluss eingefroren (spätere Änderung wirkt nicht)');

// Revision
await page.getByRole('button', { name: 'Korrigieren (Rev. 1)' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-unter')?.textContent?.includes(' Rev. 1'));
expect(page.url().match(/#\/kontrolle\/[^/]+$/), 'Editor nicht geöffnet');
expect((await page.locator('.topbar-unter').innerText()).includes('-BK-001 Rev. 1'), 'Titel: ' + (await page.locator('.topbar-title').innerText()));
await page.goto(B + '#/projekt/p1');
await page.locator('.list-item', { hasText: 'Rev. 1' }).first().waitFor();
const listTxt = await page.locator('.content').innerText();
const heads = await page.locator('.section-head').allInnerTexts();
expect(heads.map((h) => h.replace(/\s+/g, ' ')).join('|') === 'Entwürfe 1|Abgeschlossen 1', 'Liste: ' + heads.join('|'));
step('Korrigieren: Rev. 1 als Entwurf, Original bleibt abgeschlossen');

// Liste: Senden und Als Basis
await page.getByRole('button', { name: 'Weitere Aktionen' }).last().click();
await page.getByRole('button', { name: 'Nochmals senden' }).click();
await page.locator('.versand').getByRole('button', { name: /^Senden/ }).waitFor();
await page.goBack();
await page.getByRole('button', { name: 'Weitere Aktionen' }).last().waitFor();
await page.getByRole('button', { name: 'Weitere Aktionen' }).last().click();
await page.getByRole('button', { name: 'Als Basis für neue Kontrolle' }).click();
await page.getByText(/Als Entwurf vorbereitet: P1002-BK-002/).waitFor();
step('Liste: «Nochmals senden» öffnet den Abschluss-Screen; Als Basis für neue Kontrolle (P1002-BK-002 vorbereitet)');

// Offline: Service Worker liefert pdf.js und pdf-lib aus dem Cache
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForFunction(() => !!navigator.serviceWorker.controller);
await ctx.setOffline(true);
await page.goto(kUrl + '/pdf');
await page.reload();
await page.locator('.pdf-pages[data-seiten="1"]').waitFor({ timeout: 15000 });
await page.getByText('Offline').first().waitFor();
step('Offline: App lädt neu und rendert die PDF-Vorschau');
await ctx.setOffline(false);

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
