// Prüft die Befunde aus dem Testbericht vom 10.12.2026 und die Verbesserungen am Ablauf:
// Polier aus Projekt/Objekt, Senden in Teilen (Android: höchstens 10 Dateien, kein ZIP), Nummern, Revision, Endzeit,
// Sperre erst nach der Polier-Unterschrift, Vorschlag der Beurteilung, Einrichten, Import mit Rückfrage, Auffangnetz.
import { chromium, zurUnterschrift } from './pw.mjs';
import { mkdirSync, copyFileSync } from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || HERE + 'out') + '/befunde';
mkdirSync(out, { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const errors = [];
const step = (s) => console.log('✓', s);
const expect = (c, m) => { if (!c) throw new Error(m); };

// Teilen wie Chrome auf Android (im Emulator beobachtet, Chrome 124): canShare sagt auch bei ZIP Ja, erst share lehnt es ab;
// höchstens 10 Dateien pro Vorgang (sonst NotAllowedError)
async function neu({ viewport = { width: 820, height: 1180 }, leer = false } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => {
    window.__shares = [];
    navigator.canShare = (d) => !!d?.files?.length;
    navigator.share = async (d) => {
      if (window.__ablehnen || d.files.length > 10 || d.files.some((f) => !/^(application\/pdf|image\/)/.test(f.type))) throw new DOMException('Permission denied', 'NotAllowedError');
      window.__shares.push({ t: performance.now(), title: d.title, text: d.text, files: d.files.map((f) => f.name) });
    };
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/__absicht__|The above error|React will try/.test(m.text()) && errors.push('console: ' + m.text()));
  page.downloads = [];
  page.on('download', (d) => page.downloads.push(d.suggestedFilename()));
  await page.goto(B + '#/einstellungen/sicherung');
  if (!leer) {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
    await fc.setFiles(HERE + 'seed3.json');
    await page.getByText(/Importiert/).waitFor();
  }
  return page;
}
const db = (page, table) => page.evaluate((t) => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const q = r.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { res(q.result.map((x) => ({ ...x, blob: undefined, vorschau: undefined }))); r.result.close(); }; }; }), table);
const zeichne = async (page) => {
  const box = await page.locator('canvas.sig-canvas').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 200); await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(box.x + 100 + i * 14, box.y + 200 + Math.sin(i) * 40);
  await page.mouse.up();
};
const start = async (page, objekt, bauteil, mode = 'start') => {
  await page.goto(B + '#/projekt/p1');
  await page.getByRole('button', { name: mode === 'start' ? /Neue Kontrolle/ : /Kontrolle vorbereiten/ }).click();
  await page.getByRole('radio', { name: objekt }).click();
  await page.locator('#nk-bt').fill(bauteil);
  await page.getByRole('dialog').getByRole('button', { name: mode === 'start' ? 'Kontrolle starten' : 'Als Entwurf ablegen' }).click();
  if (mode === 'start') await page.locator('.ed-bar').waitFor(); else await page.getByText(/Als Entwurf abgelegt/).waitFor();
};
const polierText = async (page) => (await page.locator('.sign-polier').innerText()).replace(/\s+/g, ' ').trim();
const unterschreiben = async (page) => {
  // Mit hinterlegter Unterschrift genügt ein Tipp, sonst von Hand
  const hinterlegt = page.locator('.ed-foot').getByRole('button', { name: 'Meine Unterschrift einsetzen' });
  if (await hinterlegt.count()) await hinterlegt.click();
  else {
    await page.locator('.ed-foot').getByRole('button', { name: 'Ich unterschreibe' }).click();
    await zeichne(page);
    await page.getByRole('button', { name: 'Bestätigen' }).click();
  }
  await page.locator('.ed-foot').getByRole('button', { name: 'Polier unterschreibt' }).click();
  await zeichne(page);
  await page.getByRole('button', { name: 'Bestätigen' }).click();
  await page.getByLabel('Unterschriften 2 von 2').waitFor();
};
const abschliessen = async (page) => {
  await page.locator('.ed-foot').getByRole('button', { name: 'Abschliessen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
  await page.locator('.versand').waitFor();
};

// ---------- Polier ----------
let page = await neu();
await start(page, 'Haus 9', 'Wand');
await zurUnterschrift(page);
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
expect((await polierText(page)) === 'Für Haus 9 ist kein Polier erfasst', 'Objekt ohne Polier: ' + (await polierText(page)));
expect((await page.getByRole('checkbox', { name: 'Vertreten durch' }).getAttribute('aria-checked')) === 'true', '«Vertreten durch» nicht verlangt');
step('Polier: Objekt ohne Polier zeigt keinen fremden Polier und verlangt «Vertreten durch»');
await start(page, 'Haus 8', 'Wand 2');
await page.locator('[data-block="projekt"] .block-summary').click();
await page.locator('[data-block="projekt"] select').selectOption('Haus 9');
await page.waitForTimeout(500);
await zurUnterschrift(page);
expect(!(await page.locator('.blatt').innerText()).includes('Gertrud'), 'Blatt nennt nach dem Objektwechsel noch Gertrud');
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
expect(!(await polierText(page)).includes('Gertrud'), 'Objektwechsel: ' + (await polierText(page)));
step('Polier: nach dem Wechsel auf ein Objekt ohne Polier bleibt der alte nicht stehen');
await start(page, 'Haus 8', 'Decke', 'prep');
await page.goto(B + '#/projekt/p1/einstellungen');
await page.getByLabel('Polier').nth(1).fill('Neuer Polier');
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Fertig' }).click();
await page.getByRole('button', { name: 'Starten', exact: true }).click();
await page.locator('.ed-bar').waitFor();
await zurUnterschrift(page);
expect((await page.locator('.blatt').innerText()).includes('Neuer Polier'), 'Blatt zeigt den geänderten Polier nicht');
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
expect((await polierText(page)) === 'Polier: Neuer Polier', 'Polier im Projekt geändert: ' + (await polierText(page)));
step('Polier: eine Änderung im Projekt gilt auch für vorbereitete Kontrollen');
await page.context().close();

// ---------- Hinterlegen aus der Durchsicht, Sperre, Revision ----------
page = await neu();
await start(page, 'Haus 8', 'Decke');
await page.getByRole('button', { name: 'Alles i.O.' }).click();
// Vorschlag der Beurteilung aus der Checkliste
const erg = page.locator('[data-block="erg"]');
expect((await erg.getByRole('radio', { name: /i\.O\./ }).getAttribute('aria-checked')) === 'true' && (await erg.innerText()).includes('Vorschlag aus der Checkliste'), 'kein Vorschlag «i.O.»');
await page.locator('[data-punkt="u3"]').getByRole('button', { name: 'Anmerkung' }).click();
await page.locator('[data-punkt="u3"] textarea').fill('Distanzklötze fehlen');
expect((await erg.getByRole('radio', { name: /mit Mängeln/ }).getAttribute('aria-checked')) === 'true', 'kein Vorschlag «mit Mängeln»');
expect((await erg.getByRole('radio', { name: /Unternehmer garantiert/ }).getAttribute('aria-checked')) === 'false', 'Massnahme wurde vorgeschlagen');
await page.locator('.ed-foot').getByRole('button', { name: 'Zur Unterschrift' }).click();
expect((await page.getByRole('dialog').innerText()).includes('Massnahme nicht gewählt') && !(await page.getByRole('dialog').innerText()).includes('nicht geprüft»'), 'Dialog: ' + (await page.getByRole('dialog').innerText()));
await page.getByRole('button', { name: 'Weiter bearbeiten' }).click();
await page.locator('[data-punkt="u3"]').getByRole('button', { name: 'Kontrolliert' }).click();
expect((await erg.getByRole('radio', { name: /i\.O\./ }).getAttribute('aria-checked')) === 'true', 'Vorschlag folgt der Checkliste nicht');
await erg.getByRole('radio', { name: /i\.O\./ }).click(); // bestätigt den Vorschlag (hebt ihn nicht auf)
expect((await erg.getByRole('radio', { name: /i\.O\./ }).getAttribute('aria-checked')) === 'true' && !(await erg.innerText()).includes('Vorschlag'), 'Bestätigen des Vorschlags');
expect((await page.locator('[data-punkt="u1"] .st-btns').innerText()).replace(/\s+/g, ' ').trim() === 'i.O. Anmerkung entfällt', 'Beschriftung der Checkliste: ' + (await page.locator('[data-punkt="u1"] .st-btns').innerText()));
await page.screenshot({ path: out + '/editor.png' });
step('Beurteilung: Vorschlag aus der Checkliste (ohne Massnahme), Bestätigen per Tipp; Checkliste beschriftet');

await zurUnterschrift(page);
expect((await page.getByRole('dialog').count()) === 0, 'Dialog obwohl alles ausgefüllt ist');
await page.screenshot({ path: out + '/durchsicht.png' });
await page.getByRole('button', { name: 'Hinterlegen' }).click();
await zeichne(page);
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.waitForFunction(() => location.hash.endsWith('/durchsicht'));
step('«Hinterlegen» aus der Durchsicht führt zurück zur Durchsicht');
await page.locator('.ed-foot').getByRole('button', { name: 'Meine Unterschrift einsetzen' }).click();
await page.getByLabel('Unterschriften 1 von 2').waitFor();
// Nur die eigene Unterschrift: zurück in den Editor, er ist nicht gesperrt; eine Änderung entfernt die Unterschrift
await page.getByRole('button', { name: 'Zurück zur Bearbeitung' }).click();
await page.locator('.ed-bar').waitFor();
expect((await page.getByRole('dialog').count()) === 0 && !(await page.getByText('Vom Polier unterschrieben').count()), 'Editor nach eigener Unterschrift gesperrt');
await page.locator('[data-block="projekt"] .block-summary').click();
await page.getByLabel('Bauteil').fill('Decke 2.OG');
await page.getByText('Unterschrift entfernt').waitFor();
await page.waitForTimeout(600);
let ks = await db(page, 'kontrollen');
expect(ks.length === 1 && !ks[0].ing && ks[0].bauteil === 'Decke 2.OG' && !/Rev/.test(ks[0].bk), 'Nach Änderung: ' + JSON.stringify(ks.map((k) => [k.bk, !!k.ing, k.bauteil])));
step('Sperre: die eigene Unterschrift sperrt nicht; eine Änderung entfernt sie, ohne «Rev. 1»');

await zurUnterschrift(page);
await page.locator('.ed-foot').getByRole('button', { name: 'Meine Unterschrift einsetzen' }).click();
await page.locator('.ed-foot').getByRole('button', { name: 'Polier unterschreibt' }).click();
await zeichne(page);
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByLabel('Unterschriften 2 von 2').waitFor();
await page.getByRole('button', { name: 'Zurück zur Bearbeitung' }).click();
await page.getByRole('button', { name: 'Speichern und bearbeiten' }).dblclick();
await page.waitForFunction(() => document.querySelector('.topbar-unter')?.textContent?.includes(' Rev. 1'));
await page.waitForTimeout(500);
ks = await db(page, 'kontrollen');
expect(ks.length === 2 && ks.filter((k) => k.bk.endsWith('Rev. 1')).length === 1, 'Doppeltipp Revision: ' + ks.map((k) => k.bk + ' ' + k.status));
step('Revision: nach der Polier-Unterschrift «Rev. 1»; ein Doppeltipp legt sie nur einmal an');
await page.context().close();

// ---------- Nummern, Doppeltipp, Endzeit ----------
page = await neu();
await page.goto(B + '#/projekt/p1');
await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
await page.getByRole('radio', { name: 'Haus 8' }).click();
await page.locator('#nk-bt').fill('A');
await page.getByRole('dialog').getByRole('button', { name: 'Kontrolle starten' }).dblclick();
await page.locator('.ed-bar').waitFor();
await page.waitForTimeout(400);
ks = await db(page, 'kontrollen');
expect(ks.length === 1, 'Doppeltipp Start: ' + ks.map((k) => k.bk));
step('Doppeltipp auf «Kontrolle starten» legt nur eine Kontrolle an');
// Kontrolle von gestern nachstellen
await page.goto(B + '#/projekt/p1');
await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const tx = r.result.transaction('kontrollen', 'readwrite'); const s = tx.objectStore('kontrollen'); const q = s.getAll(); q.onsuccess = () => { const k = q.result[0]; const d = new Date(Date.now() - 864e5); const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); Object.assign(k, { datum: iso, datumAuto: iso, von: '16:10', vonAuto: '16:10' }); s.put(k); }; tx.oncomplete = () => { r.result.close(); res(); }; }; }));
await page.reload();
await page.locator('.zeile-haupt').click();
await page.locator('.ed-bar').waitFor();
await zurUnterschrift(page);
await unterschreiben(page);
await page.locator('.ed-foot').getByRole('button', { name: 'Abschliessen' }).click();
expect((await page.getByLabel('Ende der Kontrolle').inputValue()) === '' && (await page.getByRole('dialog').innerText()).includes('Die Kontrolle war am'), 'Endzeit bei Kontrolle von gestern nicht leer');
await page.getByLabel('Ende der Kontrolle').fill('17:05');
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.locator('.versand').waitFor();
ks = await db(page, 'kontrollen');
expect(ks[0].bis === '17:05', 'Endzeit: ' + ks[0].bis);
step('Endzeit: im Dialog änderbar; bei einer Kontrolle vom Vortag leer statt «jetzt»');
// Zweite Kontrolle heute: Endzeit vorgeschlagen; abschliessen, löschen, Nummer wird nicht neu vergeben
await start(page, 'Haus 8', 'B');
await zurUnterschrift(page);
await page.getByRole('button', { name: 'Trotzdem zur Unterschrift' }).click().catch(() => {});
await unterschreiben(page);
await page.locator('.ed-foot').getByRole('button', { name: 'Abschliessen' }).click();
expect(/^\d\d:\d\d$/.test(await page.getByLabel('Ende der Kontrolle').inputValue()), 'Endzeit heute nicht vorgeschlagen');
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.locator('.versand').waitFor();
await page.goto(B + '#/projekt/p1');
const zeile = page.locator('.list-item', { hasText: 'BK-002' });
await zeile.getByRole('button', { name: 'Weitere Aktionen' }).click();
await zeile.getByRole('button', { name: 'Löschen', exact: true }).click();
await zeile.locator('.del-frage').getByRole('button', { name: 'Löschen' }).click();
await page.waitForTimeout(6500);
await start(page, 'Haus 8', 'C');
ks = await db(page, 'kontrollen');
expect(ks.map((k) => k.bk).sort().join() === 'P1002-BK-001,P1002-BK-003', 'Nummern: ' + ks.map((k) => k.bk));
step('Protokollnummer: nach dem Löschen von BK-002 folgt BK-003');
await page.context().close();

// ---------- Senden in Teilen (wie Android: kein ZIP, höchstens 10 Dateien) ----------
page = await neu();
await start(page, 'Haus 8', 'Decke');
await page.getByRole('button', { name: 'Alles i.O.' }).click();
await page.getByRole('group', { name: 'Anfügen' }).getByRole('button', { name: 'Fotos' }).click();
const fotos = [];
for (let i = 0; i < 12; i++) { const f = out + `/f${i}.jpg`; copyFileSync(HERE + (i % 2 ? 'foto1.jpg' : 'foto2.jpg'), f); fotos.push(f); }
const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Mediathek' }).click()]);
await fc2.setFiles(fotos);
await page.locator('.fotos-grid figure').nth(11).waitFor();
await zurUnterschrift(page);
await unterschreiben(page);
await abschliessen(page);
const v = page.locator('.versand');
await v.getByRole('checkbox', { name: /Fotos mitsenden/ }).check();
// Standard: alle Fotos als ein PDF, damit reicht ein Vorgang
await v.getByRole('button', { name: 'Senden', exact: false }).filter({ hasNotText: 'Teil' }).first().waitFor();
await page.waitForFunction(() => !document.querySelector('.versand-btn').disabled);
await v.locator('.versand-btn').first().click();
await page.waitForFunction(() => window.__shares.length === 1);
const fp = (await page.evaluate(() => window.__shares))[0];
expect(fp.files.length === 2 && fp.files[1].endsWith('_Fotos.pdf') && fp.text.includes('Fotos im Anhang: ' + fp.files[1]) && fp.text.includes('PDF im Anhang: ' + fp.files[0]), 'Foto-PDF: ' + JSON.stringify(fp));
expect((await db(page, 'fotos')).every((f) => f.gesichertAt), 'Foto-PDF: Fotos nicht als übergeben vermerkt');
step('Senden: 12 Fotos gehen als ein PDF mit dem Protokoll in einem Vorgang (' + fp.files.join(', ') + ')');
await v.getByRole('button', { name: 'Doch nicht abgeschickt?' }).click();
await page.evaluate(() => (window.__shares.length = 0));
await v.getByRole('button', { name: 'Foto-Optionen' }).click();
await v.getByRole('button', { name: 'Einzeln', exact: true }).click();
await v.getByRole('button', { name: 'Senden · Teil 1 von 2' }).waitFor();
await v.getByText('Beim Senden gehen höchstens 10 Dateien und 50 MB auf einmal').waitFor();
await page.screenshot({ path: out + '/senden-teile.png' });
let t0 = await page.evaluate(() => performance.now());
await v.getByRole('button', { name: 'Senden · Teil 1 von 2' }).click();
await page.waitForFunction(() => window.__shares.length === 1);
let sh = await page.evaluate(() => window.__shares);
expect(sh[0].files.length === 10 && sh[0].files[0].endsWith('.pdf') && sh[0].text.includes('(Teil 1 von 2)') && sh[0].text.includes('9 Fotos im Anhang') && !sh[0].text.includes('.zip'), 'Teil 1: ' + JSON.stringify(sh[0]));
expect(sh[0].t - t0 < 1500, 'Teilen kam zu spät nach dem Tipp: ' + Math.round(sh[0].t - t0) + ' ms');
await v.getByText(/An eine App übergeben \d/).waitFor();
let fs = await db(page, 'fotos');
expect(fs.every((f) => !f.gesichertAt), 'Fotos schon nach Teil 1 als gesendet vermerkt');
await v.getByRole('button', { name: 'Senden · Teil 2 von 2' }).click();
await page.waitForFunction(() => window.__shares.length === 2);
sh = await page.evaluate(() => window.__shares);
expect(sh[1].files.length === 3 && sh[1].files.every((f) => f.endsWith('.jpg')) && sh[1].text.includes('(Teil 2 von 2)'), 'Teil 2: ' + JSON.stringify(sh[1]));
await v.getByRole('button', { name: 'Senden · Teil 1 von 2' }).waitFor();
fs = await db(page, 'fotos');
expect(fs.length === 12 && fs.every((f) => f.gesichertAt) && page.downloads.length === 0, 'Nach Teil 2: gesendet ' + fs.filter((f) => f.gesichertAt).length + ', Downloads ' + page.downloads.length);
step(`Senden: 13 Dateien gehen in 2 Teilen (10 + 3), ${Math.round(sh[0].t - t0)} ms nach dem Tipp, ohne Download; Mailtext ohne ZIP, mit «Teil x von 2»`);
// Lehnt der Browser das Teilen ab, gibt es eine Meldung statt eines stillen Downloads
await page.evaluate(() => (window.__ablehnen = true));
await v.getByRole('checkbox', { name: /Fotos mitsenden/ }).uncheck();
await v.getByRole('button', { name: /^Senden/ }).click();
await page.getByText('Teilen hat nicht geklappt').waitFor();
expect(page.downloads.length === 0, 'Download trotz abgelehntem Teilen');
step('Senden: lehnt der Browser ab, erscheint eine Meldung; nichts wird heruntergeladen');
await page.context().close();

// ---------- Startseite: Einrichten, Neues Projekt, Sortieren nach Import, Import mit Rückfrage ----------
page = await neu({ leer: true });
await page.goto(B + '#/');
const ein = page.getByRole('region', { name: 'Einrichten' });
await ein.getByText('noch 5 von 5').waitFor();
await page.screenshot({ path: out + '/start-einrichten.png' });
await ein.getByRole('button', { name: /Eigenen Namen eintragen/ }).click();
await page.getByLabel('Name', { exact: true }).fill('M. Steiner');
await page.waitForTimeout(300);
await page.goto(B + '#/einstellungen/firma');
await page.getByLabel('Firmenname').fill('Muster Ingenieure AG');
await page.getByLabel('Haftungshinweis').fill('Hinweis der Firma.');
await page.waitForTimeout(300);
await page.goto(B + '#/');
await ein.getByText('noch 3 von 5').waitFor();
step('Einrichten: die Startseite zeigt, was fehlt (Name, Firma und Haftungshinweis, Kürzel, Unterschrift, Mail)');
let [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Projekte verwalten' }).click().then(() => page.getByRole('button', { name: 'Importieren' }).click())]);
await fc.setFiles(HERE + 'seed3.json');
// Die Datei enthält Einstellungen, das Gerät hat eigene: Rückfrage, Einstellungen bleiben ohne Häkchen
await page.getByRole('dialog').getByRole('checkbox', { name: /Auch die Einstellungen übernehmen/ }).waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
await page.getByText(/Importiert: 1 Projekt/).waitFor();
expect((await db(page, 'settings'))[0].email === '', 'Einstellungen ohne Häkchen überschrieben');
[fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Projekte verwalten' }).click().then(() => page.getByRole('button', { name: 'Importieren' }).click())]);
await fc.setFiles(HERE + 'seed4.json');
await page.getByText('Anderes Projekt').waitFor();
expect((await page.getByRole('dialog').count()) === 0, 'Rückfrage bei neuem Projekt');
const namen = () => page.locator('.card-main span[style*="font-size: 21px"]').allInnerTexts();
const vor = (await namen()).join('|');
await page.getByRole('button', { name: 'Projekte verwalten' }).click();
await page.getByRole('button', { name: 'Anders anordnen' }).click();
await page.getByRole('button', { name: 'Nach unten' }).first().click();
await page.waitForFunction((v) => [...document.querySelectorAll('.card-main span[style*="font-size: 21px"]')].map((e) => e.textContent).join('|') !== v, vor);
await page.getByRole('button', { name: 'Fertig' }).click();
expect((await page.getByRole('button', { name: 'Neues Projekt' }).count()) === 1, '«Neues Projekt» nicht sichtbar');
step('Import: Rückfrage nur, wenn etwas ersetzt würde; Einstellungen bleiben. Sortieren klappt auch bei gleichem Sortierwert. «Neues Projekt» ist sichtbar');

// ---------- Auffangnetz und Speicherstand ----------
await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('baukontrolle'); r.onsuccess = () => { const tx = r.result.transaction('kontrollen', 'readwrite'); tx.objectStore('kontrollen').put({ id: 'kaputt', projektId: 'p1', bk: 'P1002-BK-900', status: 'entwurf', bauteil: 'X', punkte: {}, bemerkungen: {}, pendenzen: [], createdAt: 1, updatedAt: 1 }); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
errors.length = 0;
await page.goto(B + '#/kontrolle/kaputt');
await page.getByRole('alert').getByText('Etwas ist schiefgelaufen').waitFor();
await page.getByRole('button', { name: 'Zur Startseite' }).click();
await page.getByText('Anderes Projekt').waitFor();
errors.length = 0; // der Absturz war Absicht
step('Auffangnetz: ein Absturz zeigt einen Hinweis mit «Neu laden» und «Zur Startseite» statt einer leeren Seite');
await start(page, 'Haus 8', 'Speichern');
await page.locator('[data-block="projekt"] .block-summary').click();
await page.getByLabel('Bauteil').fill('Speichern 2');
expect((await page.locator('.topbar-status').getAttribute('aria-label')) === 'speichert', 'Stand beim Tippen: ' + (await page.locator('.topbar-status').getAttribute('aria-label')));
await page.waitForFunction(() => document.querySelector('.topbar-status')?.getAttribute('aria-label') === 'gespeichert');
step('Speicherstand: «speichert …» beim Ändern, danach «gespeichert»');
await page.context().close();

// ---------- Durchsicht am Handy ----------
page = await neu({ viewport: { width: 390, height: 844 } });
await start(page, 'Haus 8', 'Decke 1.OG');
await page.getByRole('button', { name: 'Alles i.O.' }).click();
await zurUnterschrift(page);
await page.screenshot({ path: out + '/handy-durchsicht.png', fullPage: true });
const breit = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
expect(!breit && (await page.locator('.ed-foot').getByRole('button', { name: 'Ich unterschreibe' }).isVisible()), 'Handy-Durchsicht: Überlauf oder nächster Schritt fehlt');
step('Handy: Durchsicht als lesbare Liste, nächster Schritt in der Fussleiste');
await page.context().close();

if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } else console.log('Keine Fehler in der Konsole');
await browser.close();
