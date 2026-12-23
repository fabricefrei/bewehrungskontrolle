import { chromium, zurUnterschrift } from './pw.mjs';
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
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const visa = () => page.getByText(/^Visa \d\/2$/).innerText();

await page.goto(B + '#/einstellungen/sicherung');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
await page.goto(B + '#/einstellungen/profil');
await page.getByText('Keine hinterlegt').waitFor();
await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('radio', { name: 'Haus 8' }).click();
await page.locator('#nk-bt').fill('Decke 1.OG');
await page.getByRole('button', { name: 'Kontrolle starten' }).click();
await page.getByRole('button', { name: 'Alles i.O.' }).click();
await page.locator('[data-block="erg"]').getByRole('radio', { name: /i\.O\./ }).click();
// Alles ausgefüllt: ohne Dialog direkt zur Durchsicht
await zurUnterschrift(page);
expect((await page.getByRole('dialog').count()) === 0, 'Dialog trotz vollständigem Protokoll');
await page.getByText('Durchsicht').waitFor();
await page.getByLabel('Unterschriften 0 von 2').waitFor({ timeout: 3000 });
expect((await page.getByRole('button', { name: 'Abschliessen' }).count()) === 0 && (await page.locator('.ed-foot').getByRole('button', { name: 'Ich unterschreibe' }).count()) === 1, 'Fussleiste: nächster Schritt ist nicht die eigene Unterschrift');
expect(await page.getByText('ENTWURF').isVisible(), 'ENTWURF fehlt');
expect(await page.getByRole('button', { name: 'Hinterlegte Unterschrift' }).count() === 0, 'Hinterlegt-Knopf ohne Hinterlegung');
await page.screenshot({ path: out + '/20-durchsicht-leer.png' });
step('Editor → Durchsicht ohne Dialog (Unterschriften 0 von 2, nächster Schritt «Ich unterschreibe», ENTWURF)');

// Ingenieur: Stift + Handballen
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await page.getByText('Unterschrift Kontrolle durch').waitFor();
expect(await page.getByRole('button', { name: 'Bestätigen' }).isDisabled(), 'Bestätigen ohne Strich aktiv');
const canvas = page.locator('canvas.sig-canvas');
await canvas.evaluate((c) => {
  const r = c.getBoundingClientRect();
  const fire = (type, x, y, pointerType, id, pressure) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType, clientX: r.left + x, clientY: r.top + y, pressure, isPrimary: true }));
  // Stift-Strich mit steigendem Druck
  fire('pointerdown', 80, 200, 'pen', 7, 0.2);
  for (let i = 1; i <= 30; i++) fire('pointermove', 80 + i * 12, 200 + Math.sin(i / 3) * 40, 'pen', 7, 0.2 + i / 40);
  fire('pointerup', 440, 200, 'pen', 7, 0);
  // Handballen (Touch) danach – muss ignoriert werden
  fire('pointerdown', 300, 300, 'touch', 9, 0.5);
  fire('pointermove', 350, 320, 'touch', 9, 0.5);
  fire('pointerup', 350, 320, 'touch', 9, 0);
});
await page.screenshot({ path: out + '/21-pad.png' });
await page.getByRole('button', { name: 'Rückgängig' }).click();
expect(await page.getByRole('button', { name: 'Bestätigen' }).isDisabled(), 'Handballen wurde als Strich gezählt');
step('Stift zeichnet, Handballen wird ignoriert (nach einmal Rückgängig ist die Fläche leer)');
// Neu zeichnen mit Maus und bestätigen (Checkbox «hinterlegen» ist an)
const box = await canvas.boundingBox();
await page.mouse.move(box.x + 100, box.y + 220); await page.mouse.down();
for (let i = 0; i < 25; i++) await page.mouse.move(box.x + 100 + i * 15, box.y + 220 + Math.cos(i / 2) * 50);
await page.mouse.up();
expect((await page.getByRole('checkbox', { name: /hinterlegte Unterschrift speichern/ }).getAttribute('aria-checked')) === 'true', 'Checkbox nicht vorausgewählt');
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByText('Durchsicht').waitFor();
await page.getByAltText('Unterschrift Kontrolle durch').waitFor();
await page.getByLabel('Unterschriften 1 von 2').waitFor({ timeout: 3000 });
const dims = await page.getByAltText('Unterschrift Kontrolle durch').evaluate((i) => [i.naturalWidth, i.naturalHeight]);
step('Ingenieur unterschrieben, PNG zugeschnitten ' + dims.join('×') + ' px');

// Polier mit Vertretung
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
expect((await page.getByLabel('Polier', { exact: true }).innerText()).trim() === 'Polier: Gertrud', 'Polier nicht aus dem Objekt');
expect((await page.locator('.sign-kopf input:not([aria-label="Name der Vertretung"]), .sign-kopf select, .sign-kopf datalist').count()) === 0, 'Polier als Eingabe/Auswahl');
await page.getByRole('checkbox', { name: 'Vertreten durch' }).click();
await page.getByLabel('Name der Vertretung').fill('Max Muster');
await page.mouse.move(box.x + 150, box.y + 200); await page.mouse.down();
for (let i = 0; i < 20; i++) await page.mouse.move(box.x + 150 + i * 12, box.y + 200 + (i % 4) * 15);
await page.mouse.up();
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByAltText('Unterschrift Unternehmer').waitFor();
await page.getByLabel('Unterschriften 2 von 2').waitFor({ timeout: 3000 });
expect(await page.getByText('Max Muster i.V. von Gertrud, ARGE Muster Bau AG').isVisible(), 'Vertretung nicht im Blatt');
expect(!(await page.getByRole('button', { name: 'Abschliessen' }).isDisabled()), 'Abschliessen gesperrt bei 2/2');
await page.screenshot({ path: out + '/22-durchsicht-signiert.png', fullPage: true });
step('Polier in Vertretung unterschrieben, Unterschriften 2 von 2');

// Ingenieur entfernen → hinterlegte Unterschrift einsetzen
await page.locator('.bl-visum tr').first().getByRole('button', { name: 'Entfernen' }).click();
await page.getByLabel('Unterschriften 1 von 2').waitFor({ timeout: 3000 });
await page.getByRole('button', { name: 'Hinterlegte Unterschrift' }).click();
await page.getByAltText('Unterschrift Kontrolle durch').waitFor();
await page.getByLabel('Unterschriften 2 von 2').waitFor({ timeout: 3000 });
step('Entfernen und hinterlegte Unterschrift per Tipp einsetzen');

// Unterschriebenen Entwurf im Editor öffnen (z.B. mit der Android-Zurück-Taste): gesperrt
const sigUrl = page.url();
await page.goto(sigUrl.replace('/durchsicht', ''));
await page.getByText('Vom Polier unterschrieben. Zum Ändern wird eine neue Version').waitFor();
expect(await page.locator('[data-punkt="u1"]').getByRole('button', { name: 'Kontrolliert' }).isDisabled(), 'Editor nicht gesperrt');
step('Vom Polier unterschriebener Entwurf ist im Editor gesperrt');
await page.goto(sigUrl);

// Hinterlegt + Polier nicht anwesend → abschliessen
await page.locator('.bl-visum tr').first().getByRole('button', { name: 'Entfernen' }).click();
await page.getByRole('button', { name: 'Hinterlegte Unterschrift' }).click();
await page.locator('.bl-visum tr').nth(1).getByRole('button', { name: 'Entfernen' }).click();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await page.getByRole('button', { name: 'Nicht anwesend' }).click();
await page.getByText('Unternehmer nicht anwesend').first().waitFor();
await page.getByLabel('Unterschriften 2 von 2').waitFor({ timeout: 3000 });
await page.getByRole('button', { name: 'Abschliessen' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Protokoll senden');
expect((await page.getByRole('button', { name: /Unterschreiben|Entfernen/ }).count()) === 0, 'Knöpfe nach Abschluss');
await page.screenshot({ path: out + '/23-abgeschlossen.png' });
step('Abschliessen: «Protokoll senden», schreibgeschützt');

// Editor-URL bleibt schreibgeschützt; Liste öffnet den Abschluss-Screen
const id = page.url().split('/kontrolle/')[1].split('/')[0];
await page.goto(B + '#/kontrolle/' + id);
await page.locator('.versand').getByText(/abgeschlossen/).waitFor();
expect((await page.getByRole('button', { name: 'Alles i.O.' }).count()) === 0, 'Editor bei abgeschlossenem Protokoll');
await page.goto(B + '#/projekt/p1');
await page.getByText('Decke 1.OG').last().click();
await page.locator('.versand').getByText(/abgeschlossen/).waitFor();
step('Abgeschlossenes Protokoll öffnet nur schreibgeschützt, auch über die Liste');

// Einstellungen: hinterlegte Unterschrift sichtbar, Neu zeichnen, Zurück-Knopf
await page.goto(B + '#/einstellungen/profil');
await page.getByAltText('Hinterlegte Unterschrift').waitFor();
await page.getByRole('button', { name: 'Neu zeichnen' }).click();
await page.getByText('Eigene Unterschrift hinterlegen').waitFor();
await page.getByRole('button', { name: 'Zurück', exact: true }).click();
await page.getByAltText('Hinterlegte Unterschrift').waitFor();
step('Einstellungen: Unterschrift sichtbar, Neu zeichnen, Zurück');

// Querformat-Pad
await page.setViewportSize({ width: 1180, height: 820 });
await page.goto(B + '#/einstellungen/unterschrift');
await page.getByText('Eigene Unterschrift hinterlegen').waitFor();
expect(!(await page.getByText('Querformat empfohlen').isVisible()), 'Hinweis im Querformat');
await page.screenshot({ path: out + '/24-pad-quer.png' });
step('Querformat ohne Dreh-Hinweis');

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
