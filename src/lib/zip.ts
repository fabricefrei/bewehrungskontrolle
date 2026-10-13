// ZIP-Archiv ohne Kompression («stored»): bündelt Fotos zu einer Datei, damit sie einfach zu teilen sind.
// JPEG lässt sich ohnehin kaum weiter komprimieren. Keine Bibliothek nötig.

const CRC_TABELLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABELLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Datum und Zeit im DOS-Format, wie es ZIP verlangt */
function dosZeit(d: Date): [number, number] {
  const zeit = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const datum = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return [zeit, datum];
}

export async function zipErstellen(dateien: File[], name: string): Promise<File> {
  const teile: BlobPart[] = [];
  const verzeichnis: Uint8Array[] = [];
  let offset = 0;
  const enc = new TextEncoder();
  for (const f of dateien) {
    const daten = new Uint8Array(await f.arrayBuffer());
    const fname = enc.encode(f.name);
    const crc = crc32(daten);
    const [zeit, datum] = dosZeit(new Date(f.lastModified || Date.now()));
    const kopf = new DataView(new ArrayBuffer(30));
    kopf.setUint32(0, 0x04034b50, true);
    kopf.setUint16(4, 20, true); // Version
    kopf.setUint16(6, 0x0800, true); // Dateiname in UTF-8
    kopf.setUint16(8, 0, true); // ohne Kompression
    kopf.setUint16(10, zeit, true);
    kopf.setUint16(12, datum, true);
    kopf.setUint32(14, crc, true);
    kopf.setUint32(18, daten.length, true);
    kopf.setUint32(22, daten.length, true);
    kopf.setUint16(26, fname.length, true);
    kopf.setUint16(28, 0, true);
    teile.push(kopf.buffer, fname, daten);

    const z = new DataView(new ArrayBuffer(46));
    z.setUint32(0, 0x02014b50, true);
    z.setUint16(4, 20, true);
    z.setUint16(6, 20, true);
    z.setUint16(8, 0x0800, true);
    z.setUint16(10, 0, true);
    z.setUint16(12, zeit, true);
    z.setUint16(14, datum, true);
    z.setUint32(16, crc, true);
    z.setUint32(20, daten.length, true);
    z.setUint32(24, daten.length, true);
    z.setUint16(28, fname.length, true);
    z.setUint32(42, offset, true);
    const eintrag = new Uint8Array(46 + fname.length);
    eintrag.set(new Uint8Array(z.buffer), 0);
    eintrag.set(fname, 46);
    verzeichnis.push(eintrag);
    offset += 30 + fname.length + daten.length;
  }
  const vzLaenge = verzeichnis.reduce((n, e) => n + e.length, 0);
  const ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true);
  ende.setUint16(8, dateien.length, true);
  ende.setUint16(10, dateien.length, true);
  ende.setUint32(12, vzLaenge, true);
  ende.setUint32(16, offset, true);
  return new File([...teile, ...verzeichnis, ende.buffer], name, { type: 'application/zip' });
}
