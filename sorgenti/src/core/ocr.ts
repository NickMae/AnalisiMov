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
