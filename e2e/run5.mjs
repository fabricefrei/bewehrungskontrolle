import { chromium } from './pw.mjs';
import { mkdirSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
for (const d of ['', '/app', '/handy2', '/handy3', '/handy']) mkdirSync(out + d, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };
const draw = async (loc, dy = 0) => {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + 40, b.y + 40 + dy); await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(b.x + 40 + i * 15, b.y + 40 + dy + (i % 5) * 12);
  await page.mouse.up();
};

await page.goto(B + '#/einstellungen');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
// Logo
const [lc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Logo wählen' }).click()]);
await lc.setFiles(HERE + '../public/icon-512.png');
await page.getByAltText('Firmenlogo').waitFor();
const logoDims = await page.getByAltText('Firmenlogo').evaluate((i) => [i.naturalWidth, i.naturalHeight]);
expect(logoDims[1] <= 300, 'Logo nicht verkleinert');
step('Logo gewählt und auf ' + logoDims.join('×') + ' px verkleinert');
await page.screenshot({ path: out + '/40-einstellungen.png' });

await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.locator('#nk-obj').selectOption('Haus 8');
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();

// Freitext nach den Bemerkungen
const addAfter = (id) => page.locator(`[data-block="${id}"] + .add-baustein`);
await addAfter('bem').click();
await page.getByRole('dialog').getByRole('button', { name: /^Freitext/ }).click();
const ft = page.locator('[data-block^="freitext-"]');
await ft.waitFor();
await ft.getByLabel('Freitext', { exact: true }).fill('Bewehrung Treppenlauf nachträglich kontrolliert.');
await ft.getByRole('button', { name: 'Zeichenmodus' }).click();
await draw(ft.locator('.zf-flaeche'));
step('Freitext mit Text und Zeichnung');

// Skizze nach Freitext, rot und dick
const ftId = await ft.getAttribute('data-block');
await addAfter(ftId).click();
await page.getByRole('dialog').getByRole('button', { name: /^Skizze/ }).click();
const sk = page.locator('[data-block^="skizze-"]');
await sk.getByRole('button', { name: 'Rot' }).click();
await sk.getByRole('button', { name: 'Dick' }).click();
await draw(sk.locator('.zf-flaeche'));
const h1 = (await sk.locator('.zf-flaeche').boundingBox()).height;
await sk.getByRole('button', { name: '+ Platz' }).click();
const h2 = (await sk.locator('.zf-flaeche').boundingBox()).height;
expect(h2 > h1 + 50, 'Platz: ' + h1 + ' → ' + h2);
await draw(sk.locator('.zf-flaeche'), 200);
await sk.getByRole('button', { name: /Rückgängig/ }).click();
// Finger (touch) zeichnet nicht
const before = await sk.locator('canvas').evaluate((c) => c.toDataURL().length);
await sk.locator('canvas').evaluate((c) => {
  const r = c.getBoundingClientRect();
  const f = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: r.left + x, clientY: r.top + y, isPrimary: true }));
  f('pointerdown', 300, 100); for (let i = 0; i < 10; i++) f('pointermove', 300 + i * 10, 100 + i * 5); f('pointerup', 400, 150);
});
expect((await sk.locator('canvas').evaluate((c) => c.toDataURL().length)) === before, 'Finger hat gezeichnet');
step('Skizze: Farbe, Dicke, + Platz (' + Math.round(h1) + '→' + Math.round(h2) + ' px), Rückgängig, Finger zeichnet nicht');

// Fotos am Schluss
await addAfter('erg').click();
await page.getByRole('dialog').getByRole('button', { name: /^Fotos/ }).click();
const fo = page.locator('[data-block^="fotos-"]');
const [pc] = await Promise.all([page.waitForEvent('filechooser'), fo.getByRole('button', { name: 'Mediathek' }).click()]);
await pc.setFiles([HERE + 'foto1.jpg', HERE + 'foto2.jpg']);
await fo.locator('figure img').nth(1).waitFor();
await fo.getByLabel('Bildtext Foto 1').fill('Feld C–D, Distanzklötze');
const fDims = await fo.locator('figure img').first().evaluate((i) => [i.naturalWidth, i.naturalHeight, i.src.slice(0, 15)]);
expect(fDims[2] === 'data:image/jpeg', 'kein JPEG');
step('Fotos aus der Mediathek: 2 Bilder als JPEG ' + fDims[0] + '×' + fDims[1] + ', Bildtext');
await page.screenshot({ path: out + '/41-bausteine.png' });

// Duplizieren und Löschen mit Rückgängig
await sk.locator('.block-head').getByRole('button', { name: 'Block-Menü' }).click();
await sk.getByRole('button', { name: 'Duplizieren' }).click();
expect((await page.locator('[data-block^="skizze-"]').count()) === 2, 'Duplizieren');
expect((await page.locator('[data-block^="skizze-"] h2').nth(1).innerText()) === 'Skizze (Kopie)', 'Kopie-Titel');
const kopie = page.locator('[data-block^="skizze-"]').nth(1);
await kopie.locator('.block-head').getByRole('button', { name: 'Block-Menü' }).click();
await kopie.getByRole('button', { name: 'Löschen' }).click();
expect((await page.locator('[data-block^="skizze-"]').count()) === 1, 'Löschen');
await page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click();
expect((await page.locator('[data-block^="skizze-"]').count()) === 2, 'Rückgängig');
await page.locator('[data-block^="skizze-"]').nth(1).locator('.block-head').getByRole('button', { name: 'Block-Menü' }).click();
await page.locator('[data-block^="skizze-"]').nth(1).getByRole('button', { name: 'Löschen' }).click();
step('Duplizieren, Löschen, Rückgängig');

// Neu laden: alles gespeichert
await page.waitForTimeout(600);
await page.reload();
await page.locator('[data-block^="fotos-"] figure img').nth(1).waitFor();
expect((await page.locator('[data-block^="freitext-"]').getByLabel('Freitext', { exact: true }).inputValue()).startsWith('Bewehrung Treppenlauf'), 'Freitext verloren');
const order = await page.locator('[data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block').split('-')[0]));
expect(order.join() === 'projekt,zeit,check,bem,freitext,skizze,erg,fotos', 'Reihenfolge: ' + order);
const skPx = await page.locator('[data-block^="skizze-"] canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
expect(skPx > 100, 'Skizze nach Reload leer');
step('Nach Neuladen: Reihenfolge, Text, Skizze (' + skPx + ' Pixel), Fotos vorhanden');

// Protokollblatt und PDF
await page.getByRole('button', { name: 'Alles i.O.' }).click().catch(() => {});
await page.getByRole('button', { name: 'Protokoll abschliessen' }).click();
await page.screenshot({ path: out + '/dbg.png' });
await page.getByRole('button', { name: /zur Unterschrift/i }).click();
await page.locator('.blatt').first().waitFor();
expect((await page.locator('.blatt').nth(1).innerText()).includes('Fotos:'), 'Fotos nicht auf der Folgeseite');
expect(await page.locator('.blatt .bl-logo').first().isVisible(), 'Logo fehlt im Blatt');
const blattTxt = (await page.locator('.blatt').allInnerTexts()).join('\n');
expect(blattTxt.includes('Freitext:') && blattTxt.includes('Skizze:') && blattTxt.includes('Fotos:') && blattTxt.includes('Feld C–D, Distanzklötze'), 'Bausteine fehlen im Blatt');
expect((await page.locator('.blatt .bl-bilder img').count()) === 4, 'Bilder im Blatt: ' + (await page.locator('.blatt .bl-bilder img').count()));
await page.screenshot({ path: out + '/42-blatt.png', fullPage: true });
step('Protokollblatt: Logo, Freitext, Skizze, 2 Fotos');
await page.goto(page.url().replace('/durchsicht', '/pdf'));
await page.locator('.pdf-pages[data-seiten]:not([data-seiten=""])').waitFor({ timeout: 20000 });
const seiten = await page.locator('.pdf-pages').getAttribute('data-seiten');
await page.locator('.pdf-page').nth(0).screenshot({ path: out + '/43-pdf-s1.png' });
await page.locator('.pdf-page').nth(1).screenshot({ path: out + '/44-pdf-s2.png' }).catch(() => {});
step('PDF mit Bausteinen: ' + seiten + ' Seiten');

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
