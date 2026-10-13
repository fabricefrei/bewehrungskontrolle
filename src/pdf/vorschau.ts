// PDF-Vorschau mit pdf.js: Chrome auf Android kann PDFs nicht direkt in der Seite anzeigen.
// Dieses Modul wird erst bei Bedarf geladen (dynamischer Import), damit der App-Start schlank bleibt.

import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/** Rendert alle Seiten (zoom 2: doppelte Breite, zum seitlichen Scrollen am Handy) als Canvas in den Container. Liefert die Seitenzahl. */
export async function renderPdf(bytes: Uint8Array, container: HTMLElement, isCancelled: () => boolean, zoom = 1): Promise<number> {
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.min(container.clientWidth, 900) * zoom;
  const canvases: HTMLCanvasElement[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    if (isCancelled()) break;
    const page = await doc.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (width / vp1.width) * dpr });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    c.style.width = width + 'px';
    c.className = 'pdf-page';
    c.setAttribute('aria-label', `Seite ${i} von ${doc.numPages}`);
    await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
    canvases.push(c);
  }
  if (!isCancelled()) container.replaceChildren(...canvases);
  const n = doc.numPages;
  await doc.destroy();
  return n;
}
