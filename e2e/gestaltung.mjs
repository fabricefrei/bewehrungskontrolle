// Prüft die Design-Überarbeitung vom 22.12.2026 (UEBERGABE.md, Abschnitt 14).
import { chromium } from './pw.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || HERE + 'out') + '/gestaltung';
mkdirSync(out, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const errors = [];
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };

const seed = JSON.parse(readFileSync(HERE + 'seed3.json', 'utf8'));
const k = (nr, status, extra = {}) => ({ id: 'k' + nr, projektId: 'p1', bk: 'P1002-BK-' + String(nr).padStart(3, '0'), status, objekt: 'Haus 8', bauteil: 'Decke ' + nr, datum: '2026-12-01', von: '08:00', punkte: {}, bemerkungen: {}, zeilen: [], pendenzen: [], createdAt: nr, updatedAt: nr, ...extra });
seed.kontrollen = [
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => k(n, 'abgeschlossen', { ergebnis: 'gruen', closedAt: n, sentAt: n === 7 ? undefined : n })),
  ...[8, 9, 10].map((n) => k(n, 'entwurf')),
  k(11, 'vorbereitet', { datum: undefined, von: undefined }),
];
writeFileSync(out + '/seed.json', JSON.stringify(seed));

async function neu(width, height) {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
  await page.goto(B + '#/einstellungen/sicherung');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
  await fc.setFiles(out + '/seed.json');
  await page.getByText(/Importiert/).waitFor();
  return page;
}

// ---------- Tablet hochkant ----------
let page = await neu(820, 1180);
await page.goto(B + '#/');
const weiter = page.getByRole('region', { name: 'Weiterarbeiten' });
await weiter.getByText('die letzten 3 von 4').waitFor();
expect((await weiter.locator('.zeile').count()) === 3, 'Weiterarbeiten: nicht 3 Zeilen');
await weiter.getByText('Decke 11').click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Haus 8 · Decke 11');
await page.locator('.ed-bar').waitFor();
expect((await page.getByLabel('Datum', { exact: true }).inputValue()) !== '', 'Vorbereitete Kontrolle ohne Datum gestartet');
step('Startseite: «Weiterarbeiten» mit den letzten 3; eine vorbereitete Kontrolle startet mit Datum; Bauteil als Titel');

await page.goto(B + '#/projekt/p1');
const fertig = page.locator('.liste', { has: page.getByRole('heading', { name: 'Abgeschlossen' }) });
await fertig.getByRole('button', { name: 'Alle 7 anzeigen' }).waitFor();
expect((await fertig.locator('.list-item').count()) === 5, 'Abgeschlossen: nicht 5 Zeilen');
expect((await fertig.getByRole('button', { name: 'Senden', exact: true }).count()) === 1, '«Senden» nur beim nicht gesendeten Protokoll');
await fertig.getByRole('button', { name: 'Alle 7 anzeigen' }).click();
expect((await fertig.locator('.list-item').count()) === 7, 'Nach «Alle anzeigen» nicht 7 Zeilen');
await page.getByText('Objekte und Poliere (3)').click();
await page.getByText('Gertrud').waitFor();
step('Projekt: 5 abgeschlossene, dann alle; ein Knopf pro Zeile; Objekte und Poliere aufklappbar');

await page.goto(B + '#/maengel');
expect((await page.getByPlaceholder('Neuer Mangel').count()) === 0, 'Mängel: Eingabefeld ohne aufgeklappten Prüfpunkt');
await page.getByRole('button', { name: /^Anschlussbewehrung/ }).click();
await page.getByPlaceholder('Neuer Mangel').fill('Testmangel');
await page.getByRole('button', { name: 'Hinzufügen' }).click();
await page.getByText('Testmangel', { exact: true }).waitFor();
step('Häufige Mängel: Übersicht, ein Prüfpunkt aufgeklappt, Eintrag ergänzt');

await page.goto(B + '#/');
await page.getByRole('button', { name: 'Einstellungen' }).click();
await page.locator('.einst-zeile', { hasText: 'Firma und Logo' }).click();
await page.getByLabel('Firmenname').waitFor();
await page.goBack();
await page.locator('.einst-zeile', { hasText: 'Firma und Logo' }).waitFor();
step('Einstellungen: Übersicht mit Unterseiten, Zurück-Taste führt zur Übersicht');
await page.context().close();

// ---------- Tablet quer ----------
page = await neu(1180, 820);
await page.goto(B + '#/einstellungen');
await page.getByLabel('Name', { exact: true }).waitFor();
await page.locator('.einst-zeile', { hasText: 'Darstellung' }).click();
await page.getByRole('button', { name: /^Sonnenlicht/ }).waitFor();
expect(await page.locator('.einst-liste').isVisible(), 'Quer: Übersicht nicht neben der Seite');
await page.goto(B + '#/kontrolle/k8');
await page.getByRole('navigation', { name: 'Sprungliste' }).getByRole('button', { name: /Kontrollbeurteilung/ }).click();
expect(await page.getByRole('navigation', { name: 'Sprungliste' }).isVisible(), 'Quer: «Inhalt» nach dem Springen verschwunden');
// Der abgedunkelte Hintergrund eines Dialogs deckt die ganze Breite
await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
const bg = await page.locator('.dialog-backdrop').boundingBox();
expect(bg.x === 0 && bg.width === 1180, 'Dialog-Hintergrund: ' + JSON.stringify(bg));
await page.getByRole('radio', { name: /Haus 9/ }).click();
await page.getByRole('radio', { name: 'Haus 9 Polier offen' }).and(page.locator('[aria-checked="true"], :checked')).waitFor();
step('Quer: Einstellungen zweigeteilt, «Inhalt» fest daneben, Dialog über die ganze Breite');
await page.context().close();

// ---------- Handy ----------
page = await neu(390, 844);
for (const r of ['', 'projekt/p1', 'projekt/p1/einstellungen', 'kontrolle/k8', 'kontrolle/k8/durchsicht', 'kontrolle/k8/unterschrift/unt', 'kontrolle/k7', 'maengel', 'einstellungen', 'einstellungen/profil', 'einstellungen/firma']) {
  await page.goto(B + '#/' + r);
  await page.waitForTimeout(200);
  const kopf = await page.locator('.topbar').boundingBox();
  expect(kopf.height <= 72, `Kopfzeile am Handy ${kopf.height} px hoch: ${r}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Seitlicher Überlauf: ' + r);
}
step('Handy: Kopfzeile in einer Zeile, kein seitlicher Überlauf');
expect(!errors.length, errors.join('\n'));
console.log('Keine Fehler in der Konsole');
await browser.close();
