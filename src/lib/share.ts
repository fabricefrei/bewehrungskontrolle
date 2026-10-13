// Teilen über das Android-Teilen-Menü (Web Share API mit Dateien).
// Nur so lässt sich ein PDF als Anhang an eine Mail-App übergeben – mailto: kann keine Anhänge.
// Fallback (z.B. am PC): Datei herunterladen.

export async function shareOrDownload(file: File, title?: string, o: { text?: string; nurDownload?: boolean } = {}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!o.nurDownload && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: title ?? file.name, ...(o.text ? { text: o.text } : {}) });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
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
