// PDF-Erzeugung im Browser mit pdf-lib. Layout wie das Protokollblatt (ProtokollBlatt.tsx).
// Schrift: Helvetica (Standardschrift, muss nicht eingebettet werden, kann Umlaute und «»).

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { MASSNAHMEN, VERTEILER, WETTER } from '../data/catalog';
import { bemerkungsTeile, betonDatumOf, dateiName, gespiegelt, ingUnterzeichner, kennzeichen, nachgetragen, untUnterzeichner } from '../data/editor';
import type { Kontrolle, Projekt } from '../data/model';
import { fmtDatum, fmtTimestamp } from '../lib/format';

/** Firmenangaben, die ins PDF kommen. Ab der Unterschrift des Poliers eingefroren (Kontrolle.abschluss). */
export interface PdfFirma {
  firma: string;
  adresse: string;
  hinweis: string;
  logo?: string; // PNG oder JPEG als Data-URL
}

/** Angefügte Bausteine (Freitext, Skizze), Zeichnungen bereits als Bilder aufbereitet */
export interface PdfExtra {
  titel: string;
  text?: string;
  bilder: { src: string; text?: string; rahmen?: boolean }[];
}

const A4: [number, number] = [595.28, 841.89];
export const M = { l: 48, r: 48, t: 44, b: 58 };
const SIZE = 9;
const LH = 11.6;
const PAD = 4;
const INK = rgb(0.067, 0.067, 0.067);
export const GREY = rgb(0.27, 0.27, 0.27);
const LINE = rgb(0.27, 0.27, 0.27);
const HEAD_BG = rgb(0.93, 0.93, 0.93);
const BLUE = rgb(0.106, 0.165, 0.42);

const ERG_TXT = { gruen: 'Stichprobenartig kontrolliert, i.O.', orange: 'Stichprobenartig kontrolliert mit Mängeln' };
const UNT_TXT = { abwesend: 'Unternehmer nicht anwesend', verweigert: 'Unterschrift verweigert' };

// Zeichen, die Helvetica (WinAnsi) zusätzlich zu Latin-1 kennt
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const ERSATZ: Record<string, string> = { '−': '-', '‐': '-', '→': '->', '←': '<-', '✓': 'v', '✔': 'v', '✕': 'x', '✗': 'x', '×': 'x', '≥': '>=', '≤': '<=', '\t': ' ' };

/** Text auf Zeichen beschränken, die Helvetica darstellen kann */
export function pdfText(s: string): string {
  let out = '';
  for (const ch of s.normalize('NFC')) {
    const c = ch.codePointAt(0)!;
    if (ch === '\n' || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (ERSATZ[ch] != null) out += ERSATZ[ch];
    else if ((c >= 0x300 && c <= 0x36f) || c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f)) continue; // kombinierende Zeichen, Emoji-Verbinder
    else if (c >= 0x1f000 || (c >= 0x2600 && c <= 0x27bf) || (c >= 0x2b00 && c <= 0x2bff)) continue; // Emojis und Symbole weglassen
    else out += '?';
  }
  return out;
}

/** Zeilenumbruch nach Breite. Lange Wörter werden hart getrennt. */
export function umbrechen(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of pdfText(text).split('\n')) {
    let line = '';
    for (const word of para.split(/ +/)) {
      let w = word;
      const cand = line ? line + ' ' + w : w;
      if (font.widthOfTextAtSize(cand, size) <= maxW) {
        line = cand;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      while (font.widthOfTextAtSize(w, size) > maxW && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
        lines.push(w.slice(0, n));
        w = w.slice(n);
      }
      line = w;
    }
    lines.push(line);
  }
  return lines;
}

type Run = { text: string; bold?: boolean; color?: ReturnType<typeof rgb> };

export class Layout {
  doc: PDFDocument;
  page!: PDFPage;
  y = 0;
  reg!: PDFFont;
  bold!: PDFFont;
  images = new Map<string, PDFImage>();
  constructor(doc: PDFDocument) {
    this.doc = doc;
  }
  async init() {
    this.reg = await this.doc.embedFont(StandardFonts.Helvetica);
    this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.newPage();
  }
  get w() {
    return A4[0] - M.l - M.r;
  }
  newPage() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M.t;
  }
  /** Platz sicherstellen, sonst neue Seite. true, wenn umgebrochen wurde. */
  ensure(h: number): boolean {
    if (this.y - h >= M.b) return false;
    this.newPage();
    return true;
  }
  text(s: string, x: number, y: number, o: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb> } = {}) {
    this.page.drawText(pdfText(s), { x, y, size: o.size ?? SIZE, font: o.bold ? this.bold : this.reg, color: o.color ?? INK });
  }
  /** Mehrere Textteile (z.B. grauer Schlüssel + Wert) mit Umbruch. Liefert die Zeilen. */
  runs(parts: Run[], maxW: number, size = SIZE): Run[][] {
    const lines: Run[][] = [[]];
    let lw = 0;
    for (const p of parts) {
      const font = p.bold ? this.bold : this.reg;
      const tokens = pdfText(p.text).split(/(\n| +)/);
      for (const t of tokens) {
        if (t === '') continue;
        if (t === '\n') {
          lines.push([]);
          lw = 0;
          continue;
        }
        const isSpace = /^ +$/.test(t);
        const tw = font.widthOfTextAtSize(t, size);
        if (!isSpace && lw + tw > maxW && lw > 0) {
          lines.push([]);
          lw = 0;
        }
        if (isSpace && lw === 0) continue;
        if (!isSpace && tw > maxW) {
          for (const piece of umbrechen(t, font, size, maxW)) {
            if (lw > 0) lines.push([]);
            lines[lines.length - 1].push({ ...p, text: piece });
            lw = font.widthOfTextAtSize(piece, size);
          }
          continue;
        }
        lines[lines.length - 1].push({ ...p, text: t });
        lw += tw;
      }
    }
    return lines;
  }
  drawRuns(lines: Run[][], x: number, yTop: number, size = SIZE) {
    lines.forEach((line, i) => {
      let cx = x;
      for (const r of line) {
        const font = r.bold ? this.bold : this.reg;
        this.page.drawText(r.text, { x: cx, y: yTop - size - i * (size * 1.29), size, font, color: r.color ?? INK });
        cx += font.widthOfTextAtSize(r.text, size);
      }
    });
  }
  rect(x: number, y: number, w: number, h: number, fill?: ReturnType<typeof rgb>) {
    this.page.drawRectangle({ x, y, width: w, height: h, borderColor: LINE, borderWidth: 0.6, color: fill });
  }
  async image(src: string): Promise<PDFImage | null> {
    if (this.images.has(src)) return this.images.get(src)!;
    try {
      const bytes = dataUrlBytes(src);
      const img = src.startsWith('data:image/png') ? await this.doc.embedPng(bytes) : await this.doc.embedJpg(bytes);
      this.images.set(src, img);
      return img;
    } catch {
      return null;
    }
  }
}

function dataUrlBytes(src: string): Uint8Array {
  const b64 = src.slice(src.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Zelle einer Tabelle: Textteile oder ein eigener Inhalt */
interface Cell {
  runs?: Run[];
  draw?: (x: number, yTop: number, w: number, h: number) => void | Promise<void>;
  minH?: number;
  fill?: ReturnType<typeof rgb>;
}

/** Höhe einer Tabellenzeile, ohne zu zeichnen */
function rowHoehe(L: Layout, widths: number[], cells: Cell[]): number {
  return Math.max(...cells.map((c, i) => Math.max(c.minH ?? 0, (c.runs ? L.runs(c.runs, widths[i] - 2 * PAD).length : 0) * LH + 2 * PAD - 2)));
}

/** Tabellenzeile mit Rahmen; bricht auf die nächste Seite um, wenn sie nicht passt */
export async function row(L: Layout, widths: number[], cells: Cell[], onNewPage?: () => Promise<void>) {
  const x0 = M.l;
  const lines = cells.map((c, i) => (c.runs ? L.runs(c.runs, widths[i] - 2 * PAD) : []));
  const h = Math.max(...cells.map((c, i) => Math.max(c.minH ?? 0, lines[i].length * LH + 2 * PAD - 2)));
  if (L.ensure(h) && onNewPage) await onNewPage();
  let x = x0;
  for (let i = 0; i < cells.length; i++) {
    L.rect(x, L.y - h, widths[i], h, cells[i].fill);
    if (lines[i].length) L.drawRuns(lines[i], x + PAD, L.y - PAD + 1.5);
    if (cells[i].draw) await cells[i].draw!(x, L.y, widths[i], h);
    x += widths[i];
  }
  L.y -= h;
}

function heading(L: Layout, s: string) {
  L.ensure(LH * 3);
  L.y -= 4;
  L.text(s, M.l, L.y - 10.5, { bold: true, size: 10.5 });
  L.y -= 16;
}

async function bildEinpassen(L: Layout, src: string, x: number, yTop: number, maxW: number, maxH: number, align: 'left' | 'center' = 'left') {
  const img = await L.image(src);
  if (!img) return 0;
  const s = Math.min(maxW / img.width, maxH / img.height, 1.5);
  const w = img.width * s;
  const h = img.height * s;
  L.page.drawImage(img, { x: align === 'center' ? x + (maxW - w) / 2 : x, y: yTop - h, width: w, height: h });
  return h;
}

/** Angaben als «Schlüssel: Wert», eine pro Zeile */
export const kv = (pairs: [string, string][]): Run[] => pairs.flatMap(([a, b], i) => [{ text: (i ? '\n' : '') + a + ': ', color: GREY }, { text: b || '–' }]);

export const zeitText = (k: Kontrolle) =>
  fmtDatum(k.datum) + ' / ' + (k.von ?? '') + (k.bis ? '–' + k.bis : '') + ' Uhr' + (nachgetragen(k) ? ` (nachgetragen am ${fmtDatum(k.datumAuto)})` : '');

/** Kopf der ersten Seite, gleich für Protokoll und Foto-PDF: Firma, Titel, Protokollnummer */
export async function zeichneKopf(L: Layout, f: PdfFirma, titel: string, k: Kontrolle) {
  // Kopf: Logo oder Firmenname, rechts Adresse
  const marke = kennzeichen(k);
  let kopfH = 22;
  if (f.logo) kopfH = Math.max(22, await bildEinpassen(L, f.logo, M.l, L.y, 180, 40));
  else if (f.firma) L.text(f.firma, M.l, L.y - 16, { bold: true, size: 17 });
  const adr = L.runs([{ text: [f.firma, f.adresse].filter(Boolean).join('\n'), color: GREY }], 260, 7.5);
  adr.forEach((line, i) => {
    const t = line.map((r) => r.text).join('');
    L.text(t, A4[0] - M.r - L.reg.widthOfTextAtSize(t, 7.5), L.y - 8 - i * 9.5, { size: 7.5, color: GREY });
  });
  L.y -= Math.max(kopfH, adr.length * 9.5) + 12;

  // Titel
  L.text(titel, M.l, L.y - 14, { bold: true, size: 14 });
  const bkW = L.bold.widthOfTextAtSize(pdfText(k.bk), 11);
  L.text(k.bk, A4[0] - M.r - bkW, L.y - 13, { bold: true, size: 11 });
  if (marke) {
    const ew = L.bold.widthOfTextAtSize(marke, 7.5) + 8;
    L.rect(A4[0] - M.r - bkW - ew - 8, L.y - 14, ew, 12);
    L.text(marke, A4[0] - M.r - bkW - ew - 4, L.y - 10.5, { bold: true, size: 7.5 });
  }
  L.y -= 20;
  L.page.drawLine({ start: { x: M.l, y: L.y }, end: { x: A4[0] - M.r, y: L.y }, thickness: 1.5, color: INK });
  L.y -= 12;
}

/** Fusszeile auf allen Seiten: Dateiname und «Seite x von y» */
export function zeichneFusszeilen(L: Layout, name: string) {
  const pages = L.doc.getPages();
  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M.l, y: 40 }, end: { x: A4[0] - M.r, y: 40 }, thickness: 0.6, color: LINE });
    pg.drawText(pdfText(name), { x: M.l, y: 28, size: 7.5, font: L.reg, color: GREY });
    const t = `Seite ${i + 1} von ${pages.length}`;
    pg.drawText(t, { x: A4[0] - M.r - L.reg.widthOfTextAtSize(t, 7.5), y: 28, size: 7.5, font: L.reg, color: GREY });
  });
}

/** skizzen: Bilder (Data-URL) zu Anmerkungen (Prüfpunkt-ID) und Bemerkungszeilen (Zeilen-ID) */
export async function erzeugePdf(k: Kontrolle, p: Projekt | undefined, f: PdfFirma, extras: PdfExtra[] = [], skizzen: Record<string, string> = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfText('Baukontrolle ' + k.bk));
  doc.setAuthor(pdfText(k.kontrolleur ?? ''));
  doc.setSubject(pdfText([p?.name, k.bauteil].filter(Boolean).join(' – ')));
  doc.setCreator('Baukontrolle');
  const L = new Layout(doc);
  await L.init();
  const W = L.w;
  const half = W / 2;

  await zeichneKopf(L, f, 'Formular Baukontrolle Bauingenieur', k);

  // Projektdaten
  const links: [string, string][] = [
    ['Projekt', p?.name ?? ''],
    ['Projektnummer', p?.nr ?? ''],
  ];
  const rechts: [string, string][] = [
    ...(p?.objOn ? ([['Objekt', k.objekt ?? '']] as [string, string][]) : []),
    ['Bauteil', k.bauteil],
    ...(p?.planOn ? ([['Plannummer', k.plan ? k.plan + (k.planIndex ? ', Index ' + k.planIndex : '') : '']] as [string, string][]) : []),
  ];
  const wx = WETTER.find(([id]) => id === k.wetter)?.[1];
  const beton = betonDatumOf(k);
  const zeit = zeitText(k);
  await row(L, [half, half], [{ runs: kv(links) }, { runs: kv(rechts) }]);
  L.y -= 4;
  await row(L, [half, half], [{ runs: kv([['Unternehmer', p?.unt ?? '']]) }, { runs: kv([['Witterung', [wx, k.temp != null ? k.temp + ' °C' : ''].filter(Boolean).join(', ')]]) }]);
  L.y -= 4;
  await row(L, [half, half], [{ runs: kv([['Datum / Zeit', zeit]]) }, { runs: kv([['Vorgesehenes Betonierdatum', beton ? fmtDatum(beton) : '']]) }]);

  // Kontrollbemerkungen. Die Checkliste selbst gehört nicht ins Protokoll, nur ihre Anmerkungen (mehrere mit Punkt untereinander).
  // Skizzen erscheinen unter dem jeweiligen Text.
  type Teil = { text: string; punkt?: boolean; bild?: string };
  const bem: { pos: string; teile: Teil[] }[] = [
    ...gespiegelt(k).map((m) => ({ pos: m.pos, teile: bemerkungsTeile(m.zeilen).map((t) => ({ text: t.text, punkt: t.punkt, bild: skizzen[t.id] })) })),
    ...k.zeilen.filter((z) => z.pos.trim() || z.text.trim() || skizzen[z.id]).map((z) => ({ pos: z.pos, teile: [{ text: z.text, bild: skizzen[z.id] }] })),
  ];
  if (bem.length) {
    heading(L, 'Kontrollbemerkungen:');
    const bw = [W * 0.34, W * 0.66];
    const tw = bw[1] - 2 * PAD;
    const einzug = L.reg.widthOfTextAtSize('•  ', SIZE);
    const kopfZellen: Cell[] = [{ runs: [{ text: 'Bauteil / Position', bold: true }], fill: HEAD_BG }, { runs: [{ text: 'Bemerkung', bold: true }], fill: HEAD_BG }];
    const kopf = async () => row(L, bw, kopfZellen);
    // Platz für eine Zeile auf einer frischen Seite (unter dem Tabellenkopf)
    const seitenH = A4[1] - M.t - M.b - rowHoehe(L, bw, kopfZellen);
    await kopf();
    for (const r of bem) {
      const plan = await Promise.all(
        r.teile.map(async (t) => {
          const ein = t.punkt ? einzug : 0;
          const lines = t.text.trim() ? L.runs([{ text: t.text }], tw - ein) : [];
          const img = t.bild ? await L.image(t.bild) : null;
          const ih = img ? Math.min(90, (img.height / img.width) * (tw - ein)) : 0;
          return { t, ein, lines, ih, h: lines.length * LH + (img ? ih + (lines.length ? 2 : 0) : 0) };
        }),
      );
      const ABSTAND = 3;
      const inhaltH = plan.reduce((n, p) => n + p.h, 0) + ABSTAND * (plan.length - 1);
      const rand = 2 * PAD - 2;
      if (inhaltH + rand > seitenH) {
        // Die Zeile ist höher als eine Seite (sehr langer Text, viele Skizzen): in Textzeilen und Bilder zerlegen
        // und über mehrere Seiten führen, statt über den Seitenrand zu laufen.
        const stuecke: { h: number; draw: (x: number, y: number) => void | Promise<void> }[] = [];
        plan.forEach((pl, pi) => {
          pl.lines.forEach((line, li) =>
            stuecke.push({
              h: LH,
              draw: (x, y) => {
                if (li === 0 && pl.t.punkt) L.text('•', x + PAD, y - SIZE);
                L.drawRuns([line], x + PAD + pl.ein, y);
              },
            }),
          );
          if (pl.ih)
            stuecke.push({
              h: pl.ih + 2,
              draw: async (x, y) => {
                await bildEinpassen(L, pl.t.bild!, x + PAD + pl.ein, y - 2, tw - pl.ein, pl.ih);
              },
            });
          if (pi < plan.length - 1) stuecke.push({ h: ABSTAND, draw: () => {} });
        });
        let i = 0;
        while (i < stuecke.length) {
          let frei = L.y - M.b - rand;
          if (frei < Math.max(3 * LH, stuecke[i].h)) {
            L.newPage();
            await kopf();
            frei = L.y - M.b - rand;
          }
          const von = i;
          let h = 0;
          while (i < stuecke.length && (i === von || h + stuecke[i].h <= frei)) h += stuecke[i++].h;
          const teil = stuecke.slice(von, i);
          await row(L, bw, [
            { runs: [von === 0 ? { text: r.pos } : { text: '(Fortsetzung)', color: GREY }] },
            {
              minH: h + rand,
              draw: async (x, yTop) => {
                let y = yTop - PAD + 1.5;
                for (const s of teil) {
                  await s.draw(x, y);
                  y -= s.h;
                }
              },
            },
          ]);
        }
        continue;
      }
      await row(
        L,
        bw,
        [
          { runs: [{ text: r.pos }] },
          {
            minH: inhaltH + 2 * PAD - 2,
            draw: async (x, yTop) => {
              let y = yTop - PAD + 1.5;
              for (const p of plan) {
                if (p.t.punkt) L.text('•', x + PAD, y - SIZE);
                L.drawRuns(p.lines, x + PAD + p.ein, y);
                y -= p.lines.length * LH;
                if (p.ih) {
                  if (p.lines.length) y -= 2;
                  await bildEinpassen(L, p.t.bild!, x + PAD + p.ein, y - (p.lines.length ? 0 : 1.5), tw - p.ein, p.ih);
                  y -= p.ih;
                }
                y -= ABSTAND;
              }
            },
          },
        ],
        kopf,
      );
    }
  }

  // Angefügte Bausteine Freitext und Skizze im Fluss
  const zeichneExtra = async (e: PdfExtra) => {
    // Überschrift nicht allein am Seitenende stehen lassen: mit der ersten Zeile bzw. dem ersten Bild zusammenhalten
    const erstesBild = e.bilder[0] && (await L.image(e.bilder[0].src));
    const ersteH = e.text?.trim() ? LH * 2 : erstesBild ? Math.min(e.bilder.length > 1 ? 220 : 320, (erstesBild.height / erstesBild.width) * (e.bilder.length > 1 ? (W - 12) / 2 : W)) : 0;
    L.ensure(ersteH + 24);
    heading(L, e.titel + ':');
    if (e.text?.trim()) {
      const lines = L.runs([{ text: e.text }], W);
      for (const line of lines) {
        L.ensure(LH);
        L.drawRuns([line], M.l, L.y);
        L.y -= LH;
      }
      L.y -= 4;
    }
    const cols = e.bilder.length > 1 ? 2 : 1;
    const gap = 12;
    const cw = (W - gap * (cols - 1)) / cols;
    for (let i = 0; i < e.bilder.length; i += cols) {
      const reihe = e.bilder.slice(i, i + cols);
      const imgs = await Promise.all(reihe.map((b) => L.image(b.src)));
      const hs = imgs.map((img) => (img ? Math.min(cols === 1 ? 320 : 220, (img.height / img.width) * cw) : 0));
      const capH = reihe.some((b) => b.text) ? LH * 2 : 0;
      const h = Math.max(...hs) + capH + 6;
      L.ensure(h);
      for (let j = 0; j < reihe.length; j++) {
        const x = M.l + j * (cw + gap);
        const ih = await bildEinpassen(L, reihe[j].src, x, L.y, cw, hs[j]);
        if (reihe[j].rahmen && imgs[j]) {
          const iw = Math.min(cw, (imgs[j]!.width / imgs[j]!.height) * ih);
          L.page.drawRectangle({ x, y: L.y - ih, width: iw, height: ih, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.5 });
        }
        if (reihe[j].text) L.drawRuns(L.runs([{ text: reihe[j].text!, color: GREY }], cw, 8).slice(0, 2), x, L.y - ih - 2, 8);
      }
      L.y -= h;
    }
  };
  for (const e of extras) await zeichneExtra(e);

  // Fussbereich: Kontrollbeurteilung, Hinweistext, Visum und Ablage stehen am Fuss der Seite (Designentscheid)
  const ergRuns: Run[] = [{ text: k.ergebnis ? ERG_TXT[k.ergebnis] : 'Nicht beurteilt' }];
  const massn = MASSNAHMEN.find((m) => m.id === k.massnahme);
  if (k.ergebnis === 'orange' && massn) ergRuns.push({ text: '\n' + massn.text });
  const ergX = M.l + W * 0.3;
  const ergLines = L.runs(ergRuns, W * 0.7 - 18);
  const hin = L.runs([{ text: f.hinweis, color: GREY }], W, 7.5);
  const vw = [W * 0.18, W * 0.34, W * 0.1, W * 0.38];
  const sig = (src?: string, txt?: string): Cell => ({
    minH: 46,
    draw: async (x, yTop, w, h) => {
      if (src) await bildEinpassen(L, src, x + PAD, yTop - PAD, w - 2 * PAD, h - 2 * PAD);
      else if (txt) L.text(txt, x + PAD, yTop - PAD - SIZE, { color: BLUE });
    },
  });
  const zeitTxt = (at?: number) => '\n' + (at ? fmtTimestamp(at) : '–');
  const untSt = k.unt?.status;
  const visum: Cell[][] = [
    [{ runs: [{ text: 'Kontrolle durch:', bold: true }] }, { runs: [{ text: ingUnterzeichner(k) || '–' }, { text: zeitTxt(k.ing?.at), color: GREY }] }, { runs: [{ text: 'Visum:', bold: true }] }, sig(k.ing?.img)],
    [
      { runs: [{ text: 'Unternehmer:', bold: true }] },
      { runs: [{ text: [untUnterzeichner(k, p), p?.unt].filter(Boolean).join(', ') || '–' }, { text: zeitTxt(k.unt?.at), color: GREY }] },
      { runs: [{ text: 'Visum:', bold: true }] },
      sig(k.unt?.img, untSt && untSt !== 'signed' ? UNT_TXT[untSt] : undefined),
    ],
  ];
  const abl = VERTEILER.map((v) => '- ' + v);
  const ergH = 12 + Math.max(LH, ergLines.length * LH) + 6;
  const hinH = 4 + hin.length * 9.7 + 8;
  const visH = visum.reduce((n, cells) => n + rowHoehe(L, vw, cells), 0);
  const ablH = 10 + abl.length * LH;
  const fussH = ergH + hinH + visH + ablH;
  // Passt er nicht mehr auf die Seite, beginnt er oben auf der nächsten (statt unter viel Leerraum)
  if (L.y - fussH < M.b) L.newPage();
  else L.y = M.b + fussH;

  L.y -= 12;
  L.text('Kontrollbeurteilung:', M.l, L.y - 10.5, { bold: true, size: 10.5 });
  L.rect(ergX, L.y - 10.5, 9, 9);
  if (k.ergebnis) {
    L.page.drawLine({ start: { x: ergX + 1.5, y: L.y - 9 }, end: { x: ergX + 7.5, y: L.y - 3 }, thickness: 1.2, color: INK });
    L.page.drawLine({ start: { x: ergX + 1.5, y: L.y - 3 }, end: { x: ergX + 7.5, y: L.y - 9 }, thickness: 1.2, color: INK });
  }
  L.drawRuns(ergLines, ergX + 16, L.y + 1);
  L.y -= Math.max(LH, ergLines.length * LH) + 6;

  L.y -= 4;
  L.drawRuns(hin, M.l, L.y, 7.5);
  L.y -= hin.length * 9.7 + 8;

  for (const cells of visum) await row(L, vw, cells);

  L.y -= 10;
  L.text('Ablage:', M.l, L.y - SIZE, { bold: true });
  abl.forEach((v, i) => L.text(v, M.l + W * 0.18, L.y - SIZE - i * LH));
  L.y -= abl.length * LH;

  zeichneFusszeilen(L, dateiName(k, p));

  return doc.save();
}
