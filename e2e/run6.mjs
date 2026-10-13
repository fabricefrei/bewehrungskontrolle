import { chromium } from './pw.mjs';
import { mkdirSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
for (const d of ['', '/app', '/handy2', '/handy3', '/handy']) mkdirSync(out + d, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => { window.__shares = []; navigator.canShare = (d) => !!d?.files?.length; navigator.share = async (d) => { window.__shares.push(d.files[0].name); }; });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };
const sign = async () => {
  const b = await page.locator('canvas.sig-canvas').boundingBox();
  await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down();
  for (let i = 0; i < 16; i++) await page.mouse.move(b.x + 40 + i * 14, b.y + b.height / 2 + Math.sin(i) * 20);
  await page.mouse.up();
};
const noHScroll = async (w) => expect((await page.evaluate(() => document.documentElement.scrollWidth)) <= w, 'seitlicher Überlauf');

await page.goto(B + '#/einstellungen');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
await page.getByRole('button', { name: 'Mängel', exact: true }).waitFor();
step('Tab «Mängel» (kurz) sichtbar');

await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
const dlg = await page.getByRole('dialog').boundingBox();
expect(dlg.width === 390 && dlg.height >= 840, 'Dialog nicht im Vollbild: ' + JSON.stringify(dlg));
await page.locator('#nk-obj').selectOption('Haus 8');
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();
step('Dialog im Vollbild, Kontrolle gestartet');

expect((await page.getByRole('navigation', { name: 'Sprungliste' }).count()) === 0, 'Geteilt am Handy zeigt feste Sprungliste');
await page.getByRole('button', { name: 'Blöcke' }).click();
await page.getByRole('navigation', { name: 'Sprungliste' }).getByRole('button', { name: /Kontrollbeurteilung/ }).click();
step('Sprungliste per Knopf');
await page.getByRole('button', { name: 'Alles i.O.' }).click();
await page.locator('[data-block="erg"]').getByRole('radio', { name: /i\.O\./ }).click();
await noHScroll(390);
await page.getByRole('button', { name: 'Abschliessen', exact: true }).click();
await page.getByRole('button', { name: 'Zur Unterschrift' }).click();
await page.locator('.blatt').waitFor();
await noHScroll(390);
const w1 = await page.locator('.blatt').evaluate((e) => e.getBoundingClientRect().width);
await page.getByRole('button', { name: 'Vergrössern' }).click();
const w2 = await page.locator('.blatt').evaluate((e) => e.getBoundingClientRect().width);
const sc = await page.locator('.ed-scroll').evaluate((e) => [e.scrollWidth, e.clientWidth]);
expect(w2 > w1 * 1.8 && sc[0] > sc[1], 'Zoom: ' + w1 + '→' + w2 + ' ' + sc);
await page.screenshot({ path: out + '/handy2/20-durchsicht-zoom.png' });
await page.getByRole('button', { name: 'Ganze Seite' }).click();
step('Durchsicht: kein Überlauf; Vergrössern ' + Math.round(w1) + '→' + Math.round(w2) + ' px mit seitlichem Scrollen');

// Unterschrift Ingenieur im Hochformat, Polier im Querformat
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await sign();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await page.setViewportSize({ width: 844, height: 390 });
await page.waitForTimeout(300);
const pad = await page.locator('.sig-area').boundingBox();
const best = await page.getByRole('button', { name: 'Bestätigen' }).boundingBox();
expect(pad.height > 200 && best.y + best.height <= 390, 'Querformat: Feld ' + pad.height + ', Knopf bei ' + (best.y + best.height));
await sign();
await page.screenshot({ path: out + '/handy2/21-sign-quer-gezeichnet.png' });
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.setViewportSize({ width: 390, height: 844 });
await page.getByText('Visa 2/2', { exact: true }).waitFor();
step('Unterschriften: Hochformat und Querformat-Vollbild (Feld ' + Math.round(pad.height) + ' px hoch, Knöpfe sichtbar)');
// Abbrechen im Querformat
await page.getByRole('button', { name: /Polier|Unterschreiben/ }).count();

await page.getByRole('button', { name: 'Abschliessen', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.getByRole('button', { name: /Per Mail an mich senden/ }).click();
await page.waitForFunction(() => window.__shares.length === 1);
await page.getByText(/^Gesendet \d/).waitFor();
await noHScroll(390);
await page.screenshot({ path: out + '/handy2/22-gesendet.png' });
step('Abschliessen und Senden am Handy');

await page.getByRole('button', { name: 'PDF ansehen' }).click();
await page.locator('.pdf-pages[data-seiten="1"]').waitFor();
const c1 = await page.locator('.pdf-page').evaluate((c) => [c.width, c.getBoundingClientRect().width]);
await page.getByRole('button', { name: 'Vergrössern' }).click();
await page.waitForFunction((w) => document.querySelector('.pdf-page')?.width > w * 1.8, c1[0]);
const c2 = await page.locator('.pdf-page').evaluate((c) => [c.width, c.getBoundingClientRect().width]);
await page.screenshot({ path: out + '/handy2/23-pdf-zoom.png' });
expect(c2[1] > 700, 'PDF-Seite nicht breiter: ' + c2);
step('PDF-Vorschau: Vergrössern rendert scharf neu (' + c1.join('/') + ' → ' + c2.join('/') + ' px)');
expect((await page.getByRole('button', { name: 'Senden', exact: true }).count()) === 1, 'Kurzlabel Senden');

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
