/** OCR sul dispositivo: motore e lingua sono file dell'app, l'immagine non esce. */
export async function readImages(files: Blob[], progress: (done: number) => void): Promise<string[]> {
  const { createWorker } = await import('tesseract.js');
  const base = new URL('./ocr/', document.baseURI).href;
  const worker = await createWorker('ita', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, gzip: false, cacheMethod: 'none', errorHandler: () => undefined });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' as never, preserve_interword_spaces: '1' });
    const out: string[] = [];
    for (const f of files) { out.push((await worker.recognize(f)).data.text); progress(out.length); }
    return out;
  } finally { await worker.terminate(); }
}
/** Testo scuro su fondo bianco anche dove l'originale e' colorato o grigio chiaro: serve per importi rossi e verdi e date grigie. */
async function sharpen(f: Blob): Promise<{ png: Blob; tint: (x0: number, y0: number, x1: number, y1: number) => number }> {
  const im = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, c.width, c.height); const p = d.data; const raw = new Uint8ClampedArray(p); const w = c.width;
  let sum = 0; for (let i = 0; i < p.length; i += 4 * 97) sum += p[i] + p[i + 1] + p[i + 2]; const dark = sum / Math.ceil(p.length / (4 * 97)) / 3 < 100;
  for (let i = 0; i < p.length; i += 4) { const v = dark ? 255 - Math.max(p[i], p[i + 1], p[i + 2]) : Math.min(p[i], p[i + 1], p[i + 2]); const o = v < 175 ? 0 : v > 235 ? 255 : ((v - 175) * 255) / 60; p[i] = p[i + 1] = p[i + 2] = o; } x.putImageData(d, 0, 0);
  const png = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('IMMAGINE'))), 'image/png'));
  /** -1 se il testo e' rosso, 1 se e' verde, 0 se e' senza colore. */
  const tint = (x0: number, y0: number, x1: number, y1: number) => { let r = 0, g = 0, n = 0; for (let y = y0; y < y1; y += 2) for (let k = x0; k < x1; k += 2) { const i = (y * w + k) * 4; const a = raw[i], b = raw[i + 1], e = raw[i + 2]; n++; if (a - b > 70 && a - e > 70) r++; else if (b - a > 45 && b - e > 45) g++; } return r > n * 0.03 && r > 3 * g ? -1 : g > n * 0.03 && g > 3 * r ? 1 : 0; };
  return { png, tint };
}
/** L'importo in fondo alla riga, anche quando il motore lo attacca alla descrizione. */
const EUR = /^(.*?)(?:^|\s)([-+−–—]?)\s?((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*(?:€.{0,3})?\s*[>)›]?$/;
/** Lettura delle liste di movimenti: testo sparso, riga per riga. Il segno viene controllato anche dal colore. */
export async function readLists(files: Blob[], progress: (done: number) => void): Promise<string[]> {
  const { createWorker } = await import('tesseract.js'); const base = new URL('./ocr/', document.baseURI).href;
  const worker = await createWorker('ita', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, gzip: false, cacheMethod: 'none', errorHandler: () => undefined });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '11' as never, preserve_interword_spaces: '1' }); const out: string[] = [];
    for (const f of files) {
      const { png, tint } = await sharpen(f); const { data } = await worker.recognize(png, {}, { text: true, blocks: true }); const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).sort((a, b) => a.bbox.y0 + a.bbox.y1 - b.bbox.y0 - b.bbox.y1); // Dall'alto in basso: il motore non garantisce l'ordine.
      out.push(!lines.length ? data.text : lines.map((l) => { const t = l.text.trim(); const m = EUR.exec(t); if (!m) return t; const w = l.words.filter((x) => /\d,\d{2}/.test(x.text)).at(-1)?.bbox ?? l.bbox; const k = tint(w.x0, w.y0, w.x1, w.y1); return `${m[1].trim() ? m[1].trim() + '\n' : ''}${k < 0 ? '-' : k > 0 ? '+' : m[2]}${m[3]} €`; }).join('\n')); progress(out.length);
    }
    return out;
  } finally { await worker.terminate(); }
}
