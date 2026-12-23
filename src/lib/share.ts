// Teilen über das Android-Teilen-Menü (Web Share API mit Dateien).
// Nur so lässt sich ein PDF als Anhang an eine Mail-App übergeben – mailto: kann keine Anhänge.
// Fallback (z.B. am PC): Dateien herunterladen.

type Nav = Navigator & { canShare?: (d: ShareData) => boolean };

/**
 * Hat das Gerät ein Teilen-Menü für diese Dateien?
 * Die Antwort ist nicht verlässlich für alle Dateitypen: Chrome auf Android sagt auch bei ZIP Ja und lehnt erst das Teilen ab
 * (Test im Emulator, Chrome 124, 22.12.2026). Darum nur PDF und Bilder teilen, nie ein ZIP.
 */
export function kannTeilen(files: File[]): boolean {
  const nav = navigator as Nav;
  try {
    return !!nav.share && !!nav.canShare?.({ files });
  } catch {
    return false;
  }
}

export function herunterladen(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function shareOrDownload(file: File | File[], title?: string, o: { text?: string; nurDownload?: boolean } = {}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const files = Array.isArray(file) ? file : [file];
  if (!o.nurDownload && kannTeilen(files)) {
    try {
      await navigator.share({ files, title: title ?? files[0].name, ...(o.text ? { text: o.text } : {}) });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  for (const [i, f] of files.entries()) {
    // Mehrere Downloads kurz nacheinander: sonst blockiert der Browser die weiteren
    if (i) await new Promise((r) => setTimeout(r, 400));
    herunterladen(f);
  }
  return 'downloaded';
}

/**
 * Dateien über das Teilen-Menü teilen, ohne Ausweichen auf den Download.
 * «failed»: der Browser hat das Teilen abgelehnt (z.B. zu viele oder zu grosse Dateien, oder zu spät nach dem Tipp).
 */
export async function teilen(files: File[], title: string, text?: string): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await navigator.share({ files, title, ...(text ? { text } : {}) });
    return 'shared';
  } catch (e) {
    return (e as DOMException).name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

/** Text in die Zwischenablage. Liefert false, wenn der Browser es nicht erlaubt. */
export async function kopieren(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
