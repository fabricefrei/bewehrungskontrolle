// Prüft die Anpassungen aus dem Feedback (Feedback.docx, Oktober 2026), Punkt für Punkt.
import { chromium, zurUnterschrift } from './pw.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
const HERE = new URL('.', import.meta.url).pathname;
const out = process.argv[2] || HERE + 'out';
mkdirSync(out + '/feedback', { recursive: true });
const B = process.env.BASE || 'http://localhost:4173/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
// Teilen-Stub: schreibt die geteilten Dateien mit ; ein ZIP lehnt er erst beim Teilen ab (wie Chrome auf Android). window.__keinTeilen: kein Teilen-Menü (PC).
await ctx.addInitScript(() => {
  window.__shares = [];
  navigator.canShare = (d) => !!d?.files?.length && !window.__keinTeilen;
  navigator.share = async (d) => {
    if (d.files.some((f) => f.name.endsWith('.zip'))) throw new DOMException('Permission denied', 'NotAllowedError');
    const files = d.files.map((f) => ({ name: f.name, type: f.type, size: f.size }));
    window.__shares.push({ title: d.title, text: d.text, files });
  };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const step = (s) => console.log('✓', s);
const expect = (c, m) => {
  if (!c) throw new Error(m);
};
const title = () => page.locator('.topbar-title').innerText();
const lastShare = () => page.evaluate(() => window.__shares.slice(-1)[0]);
/** Einträge eines ZIP (Name, Inhalt) – liest das zentrale Verzeichnis */
const zipEintraege = (buf) => {
  const ende = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(ende + 10);
  let o = buf.readUInt32LE(ende + 16);
  const r = [];
  for (let i = 0; i < n; i++) {
    const methode = buf.readUInt16LE(o + 10);
    const groesse = buf.readUInt32LE(o + 20);
    const nl = buf.readUInt16LE(o + 28);
    const name = buf.subarray(o + 46, o + 46 + nl).toString('utf8');
    const lh = buf.readUInt32LE(o + 42);
    const start = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
    const daten = buf.subarray(start, start + groesse);
    r.push({ name, methode, daten: methode ? inflateRawSync(daten) : daten });
    o += 46 + nl + buf.readUInt16LE(o + 30) + buf.readUInt16LE(o + 32);
  }
  return r;
};

await page.goto(B + '#/einstellungen/sicherung');
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc.setFiles(HERE + 'seed.json');
await page.getByText('Importiert').waitFor();
await page.goto(B + '#/einstellungen/firma');

// 9: Cursor springt beim Ändern nicht ans Ende (Firmenadresse, Projektname)
const adr = page.getByLabel('Adresse (PDF-Fusszeile)');
await adr.fill('Strasse 1, 3000 Bern');
await page.waitForTimeout(300);
await adr.click();
await page.keyboard.press('Home');
for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
await page.keyboard.type('nweg', { delay: 60 });
await page.waitForTimeout(400);
expect((await adr.inputValue()) === 'Strassenweg 1, 3000 Bern', 'Adresse: ' + (await adr.inputValue()));
await page.locator('body').click({ position: { x: 5, y: 300 } });
await page.reload();
await page.waitForTimeout(500);
expect((await page.getByLabel('Adresse (PDF-Fusszeile)').inputValue()) === 'Strassenweg 1, 3000 Bern', 'Adresse nicht gespeichert: ' + (await page.getByLabel('Adresse (PDF-Fusszeile)').inputValue()));
await page.goto(B + '#/projekt/p1/einstellungen');
const pn = page.getByLabel('Projektname');
await pn.click();
await page.keyboard.press('Home');
await page.keyboard.type('Neu ', { delay: 60 });
await page.waitForTimeout(400);
expect((await pn.inputValue()) === 'Neu Lindenareal 3', 'Projektname: ' + (await pn.inputValue()));
for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
await page.waitForTimeout(400);
expect((await pn.inputValue()) === 'Lindenareal 3', 'Projektname zurück: ' + (await pn.inputValue()));
await page.getByRole('button', { name: 'Fertig' }).click();
step('9: Tippen mitten im Text (Adresse, Projektname): Cursor bleibt, Wert gespeichert');

// Neue Kontrolle mit Witterung
const neueKontrolle = async (objekt, bauteil) => {
  await page.goto(B + '#/projekt/p1');
  await page.getByRole('button', { name: /Neue Kontrolle/ }).click();
  await page.getByRole('radio', { name: objekt }).click();
  await page.locator('#nk-bt').fill(bauteil);
  await page.getByRole('button', { name: 'Kontrolle starten' }).click();
  await page.locator('.ed-bar').waitFor();
};
await neueKontrolle('Haus 8', 'Decke 1.OG');
await page.getByRole('button', { name: 'Regen' }).click();
await page.getByRole('button', { name: 'Wärmer' }).click();
await page.getByText('Temperatur · 10 °C').waitFor();
await page.waitForTimeout(600);
const erste = page.url();
await neueKontrolle('Haus 5', 'Wand EG');
const zeitTxt = await page.locator('[data-block="zeit"]').innerText();
expect(zeitTxt.includes('Witterung · –') && zeitTxt.includes('Temperatur · nicht erfasst'), 'Witterung/Temperatur vorausgefüllt: ' + zeitTxt.replace(/\n/g, ' | '));
step('6: Zweite Kontrolle am selben Tag: Witterung und Temperatur leer');

// 5 und 8: keine Ziehgriffe, Bausteine nur unten als Symbole
await page.goto(erste);
await page.getByText(/Punkten geprüft/).waitFor();
expect((await page.locator('.drag-handle').count()) === 0 && (await page.locator('.add-baustein').count()) === 0, 'Ziehgriff oder Einfügen zwischen Blöcken');
const anf = await page.locator('.anfuegen button').allInnerTexts();
expect(anf.map((t) => t.trim()).join() === 'Freitext,Skizze,Fotos', 'Anfügen: ' + anf);
expect((await page.locator('[data-block="bem"] .block-head').getByRole('button', { name: /Menü/ }).count()) === 0 && (await page.getByRole('button', { name: /Nach oben|Nach unten/ }).count()) === 0, 'Menü oder Verschieben bei festem Block');
await page.locator('.anfuegen').getByRole('button', { name: 'Freitext' }).click();
await page.locator('[data-block^="freitext-"]').getByLabel('Freitext', { exact: true }).fill('Zusatz am Schluss');
const order = await page.locator('[data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block').split('-')[0]));
expect(order.join() === 'projekt,zeit,check,bem,erg,freitext', 'Reihenfolge: ' + order);
step('5/8: Kein Ziehen/Verschieben; Freitext, Skizze, Fotos unten als Symbole; Freitext landet nach der Beurteilung');

// 7: Mehrere Anmerkungen pro Prüfpunkt
const u1 = page.locator('[data-punkt="u1"]');
await u1.getByRole('button', { name: 'Anmerkung' }).click();
expect(await u1.getByRole('button', { name: '+ Anmerkung' }).isDisabled(), '+ Anmerkung bei leerer Zeile aktiv');
await u1.getByLabel(/^Anmerkung 1 /).fill('Zulagen gem. Plan ergänzen (Pos 119 fehlt)');
await u1.getByRole('button', { name: '+ Anmerkung' }).click();
await u1.getByLabel(/^Anmerkung 2 /).fill('Zusätzlich Eckzulagen bei Öffnung');
const chips = u1.locator('.chip');
if (await chips.count()) await chips.first().click();
const nAnm = await u1.locator('.anm-zeile').count();
expect(nAnm === ((await chips.count()) ? 3 : 2), 'Anmerkungen: ' + nAnm);
const s1 = page.locator('[data-punkt="s1"]');
await s1.getByRole('button', { name: 'Anmerkung' }).click();
await s1.getByLabel(/^Anmerkung 1 /).fill('Durchstanzleisten festbinden');
await page.locator('[data-block="bem"] .block-summary').click();
const bemTxt = await page.locator('[data-block="bem"]').innerText();
expect(bemTxt.includes('Zulagen gem. Plan ergänzen') && bemTxt.includes('Eckzulagen') && bemTxt.includes('Durchstanzleisten'), 'Bemerkungen: ' + bemTxt);
// Löschen mit Rückfrage
await u1.getByRole('button', { name: 'Anmerkung löschen' }).last().click();
await u1.getByText('Diese Anmerkung löschen?').waitFor();
await u1.getByRole('button', { name: 'Löschen', exact: true }).click();
expect((await u1.locator('.anm-zeile').count()) === nAnm - 1, 'Anmerkung nicht gelöscht');
await page.waitForTimeout(600);
await page.reload();
await page.getByText(/Punkten geprüft/).waitFor();
expect((await page.locator('[data-punkt="u1"] .anm-zeile').count()) === nAnm - 1, 'Anmerkungen nach Neuladen');
step('7: Mehrere Anmerkungen pro Prüfpunkt (+ Anmerkung, Chip als neue Zeile, Löschen mit Rückfrage), gespiegelt und gespeichert');

// 11: Fotos im Editor (nicht Teil des Protokolls)
await page.locator('.anfuegen').getByRole('button', { name: 'Fotos' }).click();
const fo = page.locator('[data-block="fotos"]');
const [pc] = await Promise.all([page.waitForEvent('filechooser'), fo.getByRole('button', { name: 'Mediathek' }).click()]);
await pc.setFiles([HERE + 'foto1.jpg', HERE + 'foto2.jpg']);
await fo.locator('figure img').nth(1).waitFor();
await fo.getByText('Nicht Teil des Protokolls').waitFor();
await page.screenshot({ path: out + '/feedback/fotos-editor.png' });

// 3 und 4: Durchsicht ohne Checkliste, Kopf kompakt wie im PDF, Anmerkungen mit Punkten
await page.getByRole('button', { name: 'Alles i.O.' }).click().catch(() => {});
for (const id of ['u2', 'u3', 'u4', 'e1', 'h1', 'a1', 'd1']) await page.locator(`[data-punkt="${id}"]`).getByRole('button', { name: 'Kontrolliert' }).click();
await page.locator('[data-block="erg"]').getByRole('radio', { name: /mit Mängeln/ }).click();
await zurUnterschrift(page);
const blatt = page.locator('.blatt');
await blatt.waitFor();
const bt = await blatt.innerText();
expect(!bt.includes('Checkliste Bewehrungskontrolle') && !bt.includes('kontrolliert\n'), 'Checkliste im Blatt');
const punkte = await blatt.locator('.bl-teil.punkt').count();
await blatt.screenshot({ path: out + '/feedback/blatt.png' });
expect(punkte === (nAnm - 1 > 1 ? nAnm - 1 : 0), 'Punkte im Blatt: ' + punkte + ' bei ' + (nAnm - 1) + ' Anmerkungen');
expect((await blatt.locator('.bl-folgeseite').count()) === 0 && !bt.includes('Fotos'), 'Fotos im Blatt');
const unt = blatt.locator('.bl-2 span', { hasText: 'Unternehmer:' }).first();
expect((await unt.evaluate((el) => el.getClientRects().length)) === 1, 'Unternehmer nicht auf einer Zeile');
await blatt.screenshot({ path: out + '/feedback/blatt.png' });
step('3/4: Blatt ohne Checkliste, «Schlüssel: Wert» auf einer Zeile wie im PDF, Anmerkungen mit Punkten, keine Fotos');

// Unterschreiben und abschliessen
const draw = async (loc) => {
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + 30, b.y + 30);
  await page.mouse.down();
  for (let i = 0; i < 18; i++) await page.mouse.move(b.x + 30 + i * 14, b.y + 30 + (i % 4) * 10);
  await page.mouse.up();
};
await page.getByRole('button', { name: 'Unterschreiben', exact: true }).click();
await draw(page.locator('.sig-area'));
await page.getByRole('button', { name: 'Bestätigen' }).click();
await page.getByRole('button', { name: 'Polier unterschreiben' }).click();
await page.getByRole('button', { name: 'Nicht anwesend' }).click();
await page.getByRole('button', { name: 'Abschliessen', exact: true }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Abschliessen' }).click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Protokoll senden');

// 11: Auswahl Protokoll / Fotos, Grösse, Warnung
const v = page.locator('.versand');
const pdfBox = v.getByRole('checkbox', { name: /Protokoll \(PDF\)/ });
const fotoBox = v.getByRole('checkbox', { name: /Fotos mitsenden/ });
expect((await pdfBox.isChecked()) && !(await fotoBox.isChecked()), 'Standard: nur Protokoll');
const knoepfe = (await v.locator('.versand-btn .versand-btn-title').allInnerTexts()).map((t) => t.trim());
expect(knoepfe.join() === 'Senden,Später senden', 'Versand-Knöpfe: ' + knoepfe);
expect((await v.getByRole('button', { name: /Speichern/ }).count()) === 0, 'Speichern noch vorhanden');
await v.getByRole('button', { name: 'Foto-Optionen' }).click();
await v.getByRole('checkbox', { name: /Fotos nicht löschen/ }).click();
await page.waitForFunction(() => [...document.querySelectorAll('.auswahl-unter input')].some((i) => i.checked));
await v.getByRole('checkbox', { name: /Fotos nicht löschen/ }).click();
await v.getByText('2 Fotos · noch nicht gesendet').waitFor();
await v.locator('.auswahl-total strong').filter({ hasText: /MB/ }).waitFor();
await page.screenshot({ path: out + '/feedback/versand.png' });
await fotoBox.check();
await v.getByRole('button', { name: 'Originale' }).click();
await v.locator('.auswahl-total strong').filter({ hasText: /MB/ }).waitFor();
await v.getByRole('button', { name: 'Einzeln' }).click();
await v.locator('.auswahl-total strong').filter({ hasText: /MB/ }).waitFor();
await pdfBox.uncheck();
await fotoBox.uncheck();
expect(await v.getByRole('button', { name: /^Senden/ }).isDisabled(), 'Senden ohne Auswahl möglich');
await pdfBox.check();
step('11: Nur «Senden» und «Später senden»; «Fotos nicht löschen»; Auswahl mit Häkchen (Standard nur Protokoll), Fotos komprimiert/Original, Grösse der Auswahl');

// 10: Später senden → zurück zum Projekt, Liste «Zu senden»
await v.getByRole('button', { name: 'Später senden' }).click();
await page.waitForFunction(() => location.hash === '#/projekt/p1');
await page.getByText('Abgelegt unter «Zu senden»').waitFor();
await page.getByText('2 Fotos · noch nicht gesendet').first().waitFor();
// 1: «Projekte» führt danach zu den Projekten (nicht zurück zum Abschluss)
await page.locator('header').getByRole('button', { name: 'Projekte' }).click();
await page.waitForFunction(() => location.hash === '#/' || location.hash === '');
expect((await title()) === 'Projekte', 'Titel: ' + (await title()));
const zs = page.getByRole('region', { name: 'Zu senden' });
await zs.getByText('Decke 1.OG').waitFor();
await page.screenshot({ path: out + '/feedback/zu-senden.png' });
step('10: «Später senden» legt ab, Startseite zeigt «Zu senden»; 1: danach führt «Projekte» zu den Projekten');
await zs.getByText('Decke 1.OG').click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Protokoll senden');
await page.getByRole('button', { name: 'Zum Projekt' }).click();
await page.waitForFunction(() => location.hash === '#/projekt/p1');
await page.locator('header').getByRole('button', { name: 'Projekte' }).click();
await page.waitForFunction(() => location.hash === '#/' || location.hash === '');
step('1: «Zum Projekt» im Abschluss-Screen, dann «Projekte» → Projektliste');

// 11: Ohne Teilen-Menü (PC): PDF und Fotos als ZIP herunterladen, Namen wie das Protokoll ohne Datum, durchnummeriert
await page.evaluate(() => (window.__keinTeilen = true));
await zs.getByText('Decke 1.OG').click();
const stamm = 'Linden_Haus 8_Decke 1.OG';
await page.locator('.versand').getByRole('checkbox', { name: /Fotos mitsenden/ }).check();
await page.locator('.versand').getByRole('button', { name: 'Foto-Optionen' }).click();
await page.locator('.versand').getByRole('button', { name: 'Einzeln', exact: true }).click();
const [zipDl] = await Promise.all([page.waitForEvent('download', (d) => d.suggestedFilename().endsWith('.zip')), page.locator('.versand').getByRole('button', { name: /^Senden/ }).click()]);
expect(zipDl.suggestedFilename() === stamm + '_Fotos.zip', 'ZIP heisst ' + zipDl.suggestedFilename());
await zipDl.saveAs(out + '/feedback/fotos.zip');
const ein = zipEintraege(readFileSync(out + '/feedback/fotos.zip'));
expect(ein.map((e) => e.name).join() === stamm + '_01.jpg,' + stamm + '_02.jpg' && ein.every((e) => e.methode === 0 && e.daten[0] === 0xff && e.daten[1] === 0xd8), 'ZIP: ' + ein.map((e) => e.name));
step('11: Ohne Teilen-Menü: PDF und ' + zipDl.suggestedFilename() + ' heruntergeladen (' + ein.map((e) => e.name).join(', ') + ', gültige JPEG)');
await page.evaluate(() => (window.__keinTeilen = false));
await page.goto(B + '#/');
await page.getByRole('region', { name: 'Zu senden' }).getByText('Decke 1.OG').click();
// Mit Teilen-Menü: Fotos standardmässig als ein PDF, auf Wunsch einzeln, nie als ZIP
await page.locator('.versand').getByRole('checkbox', { name: /Fotos mitsenden/ }).check();
await page.locator('.versand').getByRole('button', { name: 'Foto-Optionen' }).click();
await page.locator('.versand').getByRole('button', { name: 'Einzeln', exact: true }).click();
await page.locator('.versand').getByRole('button', { name: /^Senden/ }).click();
await page.getByText(/An eine App übergeben \d/).waitFor();
let sh = await lastShare();
expect(/^\d{8}_Linden_Haus 8_Decke 1\.OG\.pdf$/.test(sh.files[0].name) && sh.files.slice(1).map((f) => f.name).join() === stamm + '_01.jpg,' + stamm + '_02.jpg', 'Dateien: ' + JSON.stringify(sh.files.map((f) => f.name)));
expect(sh.text.includes('2 Fotos im Anhang'), 'Mailtext: ' + sh.text);
await page.locator('.versand').getByRole('checkbox', { name: /Fotos mitsenden/ }).check();
await page.locator('.versand').getByRole('button', { name: 'Originale' }).click();
const nachSenden = (await page.locator('.versand .versand-btn .versand-btn-title').allInnerTexts()).map((t) => t.trim());
expect(nachSenden.join() === 'Senden,Später senden', 'Nach dem Senden: ' + nachSenden);
await page.locator('.versand').getByRole('button', { name: /^Senden/ }).click();
await page.waitForFunction(() => window.__shares.length === 2);
sh = await lastShare();
expect(sh.files.map((f) => f.name).slice(1).join() === stamm + '_01.jpg,' + stamm + '_02.jpg', 'Einzeln: ' + sh.files.map((f) => f.name));
expect(sh.files[1].size === readFileSync(HERE + 'foto1.jpg').length, 'Original nicht unverändert: ' + sh.files[1].size);
// Nach dem Senden bleibt die Ansicht gleich: «Später senden» legt es wieder unter «Zu senden»
await page.locator('.versand').getByRole('button', { name: /^Später senden/ }).click();
await page.waitForFunction(() => location.hash === '#/projekt/p1');
await page.locator('.list-item', { hasText: 'Decke 1.OG' }).getByText('noch nicht gesendet', { exact: true }).waitFor();
await page.locator('.list-item', { hasText: 'Decke 1.OG' }).locator('.zeile-haupt').click();
await page.waitForFunction(() => document.querySelector('.topbar-title')?.textContent === 'Protokoll senden');
await page.locator('.versand').getByRole('checkbox', { name: /Fotos mitsenden/ }).waitFor();
await page.goto(B + '#/');
await page.getByRole('region', { name: 'Zu senden' }).getByText('Decke 1.OG').click();
await page.locator('.versand').getByRole('button', { name: /^Senden/ }).click();
await page.waitForFunction(() => window.__shares.length === 3);
await page.goto(B + '#/');
await page.waitForTimeout(400);
expect((await page.getByRole('region', { name: 'Zu senden' }).count()) === 0, '«Zu senden» nach erneutem Senden nicht leer');
await page.goto(erste);
step('Nach dem Senden gleiche Ansicht (Senden, Später senden); «Später senden» legt es wieder unter «Zu senden»; «Nochmals senden» in der Liste öffnet die Ansicht');
step('11: Beim Teilen gehen die Fotos einzeln mit; «Originale» = unveränderte Datei');

// Status gesichert, Löschdatum, Behalten, Warnung bei Grösse
const loesch = new Date(Date.now() + 30 * 86400000);
const datum = loesch.getDate() + '.' + (loesch.getMonth() + 1) + '.';
await page.locator('.versand').getByText('2 Fotos · übergeben, löschen ab ' + datum).waitFor();
await page.goto(B + '#/projekt/p1');
await page.getByText('2 Fotos · übergeben, löschen ab ' + datum).waitFor();
await page.goto(B + '#/einstellungen/fotos');
const sp = page.locator('.speicher-zeile').first();
await sp.getByText('P1002-BK-001 · Decke 1.OG').waitFor();
await sp.getByRole('checkbox', { name: 'Nicht löschen' }).click();
await sp.getByText('übergeben, bleiben gespeichert').waitFor();
await sp.getByRole('checkbox', { name: 'Nicht löschen' }).click();
await sp.getByText(/löschen ab/).waitFor();
await page.getByLabel('Höchste Grösse pro Mail (MB)').fill('0.01');
await page.waitForTimeout(300);
await page.screenshot({ path: out + '/feedback/speicher.png', fullPage: true });
await page.goto(erste);
await page.locator('.versand').getByRole('checkbox', { name: /Fotos mitsenden/ }).check();
await page.getByRole('alert').getByText('Könnte für eine Mail zu gross sein').waitFor();
await page.goto(B + '#/einstellungen/fotos');
await page.getByLabel('Höchste Grösse pro Mail (MB)').fill('15');
step('11: Übergeben → «löschen ab ' + datum + '» in Versand und Liste; Speicher: «Nicht löschen»; Warnung über der Mail-Grenze');

// Löschen nach Ablauf der Frist: übergeben vor 31 Tagen → Rückfrage; nicht übergebene bleiben
await neueKontrolle('Haus 5', 'Stütze 2');
await page.locator('.anfuegen').getByRole('button', { name: 'Fotos' }).click();
const [pc2] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-block="fotos"]').getByRole('button', { name: 'Mediathek' }).click()]);
await pc2.setFiles([HERE + 'foto1.jpg']);
await page.locator('[data-block="fotos"] figure img').waitFor();
await page.evaluate(
  () =>
    new Promise((res, rej) => {
      const r = indexedDB.open('baukontrolle');
      r.onsuccess = () => {
        const tx = r.result.transaction('fotos', 'readwrite');
        const st = tx.objectStore('fotos');
        st.getAll().onsuccess = (e) => {
          for (const f of e.target.result) if (f.gesichertAt) st.put({ ...f, gesichertAt: Date.now() - 31 * 86400000 });
        };
        tx.oncomplete = () => (r.result.close(), res());
        tx.onerror = rej;
      };
    }),
);
await page.goto(B + '#/');
await page.reload();
// Nichts wird von selbst gelöscht: die Startseite fragt
const alt = page.getByRole('region', { name: 'Alte Fotos' });
await alt.getByText('2 ältere Fotos löschen?').waitFor();
await alt.getByRole('button', { name: 'Löschen' }).click();
await page.getByText('Fotos gelöscht').waitFor();
await page.goto(B + '#/einstellungen/fotos');
await page.getByText('1 Foto', { exact: true }).waitFor();
expect((await page.locator('.speicher-zeile').count()) === 1, 'Speicher-Zeilen: ' + (await page.locator('.speicher-zeile').count()));
await page.locator('.speicher-zeile').getByText('noch nicht gesendet').waitFor();
step('11: Nach der Frist fragt die Startseite, bevor übergebene Fotos gelöscht werden; nicht übergebene bleiben');

// Ältere Sicherung mit «Fotos»-Baustein: Fotos werden übernommen, nicht mehr im Protokoll
const seed = JSON.parse(readFileSync(HERE + 'seed.json', 'utf8'));
const img = 'data:image/jpeg;base64,' + readFileSync(HERE + 'foto2.jpg').toString('base64');
seed.settings = undefined;
seed.kontrollen = [
  {
    id: 'alt1', projektId: 'p1', bk: 'P1002-BK-050', status: 'entwurf', objekt: 'Haus 8', bauteil: 'Alt mit Fotos', punkte: {}, bemerkungen: {}, zeilen: [], pendenzen: [], createdAt: 1, updatedAt: 1, datum: '2026-10-01', von: '08:00',
    bloecke: [{ id: 'fotos-x', typ: 'fotos' }], bausteine: { 'fotos-x': { fotos: [{ id: 'f1', img, text: 'alt', at: 1 }] } },
  },
];
writeFileSync(out + '/feedback/alt.json', JSON.stringify(seed));
await page.goto(B + '#/einstellungen/sicherung');
const [fc3] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Sicherung importieren' }).click()]);
await fc3.setFiles(out + '/feedback/alt.json');
// Das Projekt gibt es schon: der Import fragt nach, bevor er es ersetzt
await page.getByRole('dialog').getByText('1 Eintrag gibt es auf diesem Gerät schon').waitFor();
await page.getByRole('dialog').getByRole('button', { name: 'Importieren' }).click();
await page.getByText('Importiert').waitFor();
await page.goto(B + '#/kontrolle/alt1');
await page.locator('[data-block="fotos"] figure img').waitFor();
expect((await page.locator('[data-block^="fotos-"]').count()) === 0, 'alter Fotos-Baustein noch da');
step('11: Ältere Sicherung: Rückfrage vor dem Ersetzen; Fotos-Baustein wird zu Fotos der Kontrolle');

await page.setViewportSize({ width: 390, height: 844 });
await neueKontrolle('Haus 8', 'Handy');
await page.locator('[data-punkt="u1"]').getByRole('button', { name: 'Anmerkung' }).click();
expect((await page.locator('[data-punkt="u1"] .bem-umschalter').count()) === 0, 'Handy: Umschalter Text/Stift sichtbar');
await page.locator('.anfuegen').getByRole('button', { name: 'Freitext' }).click();
expect((await page.locator('[data-block^="freitext-"] .bem-umschalter').count()) === 0 && (await page.locator('[data-block^="freitext-"] textarea').count()) === 1, 'Handy: Freitext mit Umschalter');
await page.setViewportSize({ width: 820, height: 1180 });
// Die Ansicht stellt nach dem Wechsel der Breite um: darauf warten, statt sofort zu zählen (sonst schlägt der Test gelegentlich fehl)
await page.locator('[data-punkt="u1"] .bem-umschalter').waitFor({ timeout: 5000 }).catch(() => {});
expect((await page.locator('[data-punkt="u1"] .bem-umschalter').count()) === 1, 'Tablet: Umschalter fehlt');
await page.setViewportSize({ width: 390, height: 844 });
step('Handy: kein Umschalter Text/Stift (Anmerkung, Freitext), am Tablet weiterhin');
await page.goto(erste);
await page.locator('.versand').waitFor();
await page.screenshot({ path: out + '/feedback/versand-handy.png', fullPage: true });
const ueber = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
expect(ueber <= 0, 'Handy: seitlicher Überlauf ' + ueber);
step('Handy: Abschliessen und senden ohne seitlichen Überlauf');

if (errors.length) {
  console.log(errors.join('\n'));
  process.exitCode = 1;
} else console.log('Keine Fehler in der Konsole');
await browser.close();
