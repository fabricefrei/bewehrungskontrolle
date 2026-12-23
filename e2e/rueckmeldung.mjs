// Prüft die Rückmeldung vom 23.12.2026: zwei Farbmodi, Checkliste mit «i», mehrere Fotos nacheinander (Kamera von Chromium simuliert).
import { chromium } from './pw.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || HERE + 'out') + '/rueckmeldung';
mkdirSync(out, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const start = (args) => chromium.launch({ args, ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let browser = await start(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
const errors = [];
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };

const seed = JSON.parse(readFileSync(HERE + 'seed3.json', 'utf8'));
seed.kontrollen = [{ id: 'k1', projektId: 'p1', bk: 'P1002-BK-001', status: 'entwurf', objekt: 'Haus 8', bauteil: 'Decke', datum: '2026-12-01', von: '08:00', punkte: {}, bemerkungen: {}, zeilen: [], pendenzen: [], createdAt: 1, updatedAt: 1 }];
seed.settings = { ...seed.settings, mode: 'sonnenlicht' }; // Modus aus einer älteren Sicherung
writeFileSync(out + '/seed.json', JSON.stringify(seed));

async function neu(viewport) {
  const page = await (await browser.newContext({ viewport, hasTouch: true })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  await page.goto(B + '#/einstellungen/sicherung');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
  await fc.setFiles(out + '/seed.json');
  await page.getByText(/Importiert/).waitFor();
  return page;
}

for (const [name, viewport] of [['tablet', { width: 820, height: 1180 }], ['handy', { width: 390, height: 844 }], ['quer', { width: 1180, height: 820 }]]) {
  const page = await neu(viewport);
  await page.waitForFunction(() => document.documentElement.style.colorScheme === 'light');
  await page.goto(B + '#/einstellungen/darstellung');
  await page.getByRole('button', { name: /^Hell/ }).waitFor();
  expect((await page.getByText('Sonnenlicht').count()) === 0, '«Sonnenlicht» noch vorhanden');

  await page.goto(B + '#/kontrolle/k1');
  const punkt = page.locator('[data-punkt="e1"]');
  expect((await punkt.getByText('Querkraftdorne').count()) === 0, 'Angaben ohne Tipp auf «i» sichtbar');
  expect((await page.locator('[data-punkt="u1"]').getByRole('button', { name: /Angaben/ }).count()) === 0, '«i» ohne Angaben');
  await punkt.getByRole('button', { name: 'Angaben zu Statische Einlagen' }).click();
  await punkt.getByText('Querkraftdorne').waitFor();
  await page.screenshot({ path: `${out}/${name}-checkliste.png` });
  await page.getByRole('button', { name: 'Angaben zu Schalung' }).click();
  await page.locator('[data-punkt="s1"]').getByText('* Verantwortung bei der Bauleitung').waitFor();
  expect((await punkt.getByText('Querkraftdorne').count()) === 0, 'Zwei Angaben gleichzeitig offen');

  await page.locator('.anfuegen').getByRole('button', { name: 'Fotos' }).click();
  await page.locator('[data-block="fotos"]').getByRole('button', { name: 'Kamera' }).click();
  const kamera = page.getByRole('dialog', { name: 'Fotos aufnehmen' });
  for (const n of ['1 Foto', '2 Fotos', '3 Fotos']) {
    await kamera.getByRole('button', { name: 'Foto aufnehmen' }).click();
    await kamera.getByText(n, { exact: true }).waitFor();
  }
  await page.screenshot({ path: `${out}/${name}-kamera.png` });
  const box = await kamera.boundingBox();
  expect(box.x === 0 && box.y === 0 && box.width === viewport.width && box.height === viewport.height, 'Kamera nicht im Vollbild: ' + JSON.stringify(box));
  const spur = await page.evaluateHandle(() => document.querySelector('.kamera-bild').srcObject.getTracks()[0]);
  await kamera.getByRole('button', { name: 'Fertig' }).click();
  await kamera.waitFor({ state: 'detached' });
  expect((await spur.evaluate((t) => t.readyState)) === 'ended', 'Kamera läuft nach «Fertig» weiter');
  expect((await page.locator('[data-block="fotos"] figure img').count()) === 3, 'Nicht 3 Fotos gespeichert');
  // Die Zurück-Taste schliesst nur die Kamera
  await page.waitForFunction(() => history.state?.dialog == null);
  await page.locator('[data-block="fotos"]').getByRole('button', { name: 'Kamera' }).click();
  await kamera.waitFor();
  await page.goBack();
  await kamera.waitFor({ state: 'detached' });
  await page.locator('.ed-bar').waitFor();
  step(name + ': «Sonnenlicht» wird zu Hell, Angaben über «i», 3 Fotos nacheinander, Zurück schliesst die Kamera');
  await page.context().close();
}

// ---------- Kamera nicht erlaubt: Weg über die Kamera-App ----------
await browser.close();
browser = await start([]);
const page = await neu({ width: 390, height: 844 });
await page.goto(B + '#/kontrolle/k1');
await page.locator('.anfuegen').getByRole('button', { name: 'Fotos' }).click();
await page.locator('[data-block="fotos"]').getByRole('button', { name: 'Kamera' }).click();
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Kamera-App öffnen' }).click()]);
await fc.setFiles(HERE + 'foto1.jpg');
await page.locator('[data-block="fotos"] figure img').waitFor();
expect((await page.getByRole('dialog').count()) === 0, 'Kamera bleibt offen');
step('Ohne Erlaubnis: Hinweis und Kamera-App als Ausweg');

expect(!errors.length, errors.join('\n'));
console.log('Keine Fehler in der Konsole');
await browser.close();
