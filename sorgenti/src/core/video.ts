/** Estrae dalle registrazioni dello schermo solo i fotogrammi diversi tra loro. Il video resta sul telefono e non viene conservato. */
const W = 48, H = 104, MAX = 45, LONG = 240;
/** Quota di punti cambiati tra due miniature in grigio. La fascia in alto, con ora e batteria, non conta. */
export function changed(a: Uint8Array, b: Uint8Array): number { let n = 0; const from = W * 6; for (let i = from; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 14) n++; return n / (a.length - from); }
/** Decide quali istanti tenere: immagine ferma e nuova, oppure un secondo di scorrimento continuo senza fermate. */
export function keeper(step: number) {
  let prev: Uint8Array | null = null, kept: Uint8Array | null = null, since = 0;
  return (g: Uint8Array): boolean => { const still = !!prev && changed(prev, g) < 0.004; const fresh = !kept || changed(kept, g) > 0.012; prev = g; since += step; if (fresh && (still || since >= 1)) { kept = g; since = 0; return true; } if (!fresh) since = 0; return false; };
}
const once = (v: HTMLVideoElement, ok: string, ms: number) => new Promise<void>((done, fail) => { const t = setTimeout(() => end(false), ms); const yes = () => end(true), no = () => end(false); const end = (r: boolean) => { clearTimeout(t); v.removeEventListener(ok, yes); v.removeEventListener('error', no); if (r) done(); else fail(new Error('VIDEO')); }; v.addEventListener(ok, yes); v.addEventListener('error', no); });
export interface Frames { shots: Blob[]; dark: boolean; cut: boolean; seconds: number }
export async function frames(file: Blob, progress: (done: number) => void): Promise<Frames> {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const url = URL.createObjectURL(file); const shots: Blob[] = []; let light = 0, cut = false;
  try {
    const meta = once(v, 'loadedmetadata', 30000); v.src = url; v.load(); await meta;
    if (!Number.isFinite(v.duration)) { const s = once(v, 'seeked', 20000); v.currentTime = 1e7; await s.catch(() => undefined); } const seconds = Number.isFinite(v.duration) ? v.duration : v.currentTime; if (!seconds || !v.videoWidth) throw new Error('VIDEO');
    // Safari disegna fotogrammi neri finche' il video non e' partito almeno una volta.
    await v.play().then(() => v.pause()).catch(() => undefined);
    const end = Math.min(seconds, LONG); cut = seconds > LONG; const step = Math.max(0.25, end / 480); const keep = keeper(step);
    const small = document.createElement('canvas'); small.width = W; small.height = H; const sc = small.getContext('2d', { willReadFrequently: true })!; const big = document.createElement('canvas'); const k = Math.max(1, 1170 / v.videoWidth); big.width = Math.round(v.videoWidth * k); big.height = Math.round(v.videoHeight * k); const bc = big.getContext('2d')!; bc.imageSmoothingQuality = 'high';
    for (let t = 0; t < end; t += step) {
      const at = Math.min(t, seconds - 0.02); if (Math.abs(v.currentTime - at) > 0.001) { const s = once(v, 'seeked', 8000); v.currentTime = at; await s; } sc.drawImage(v, 0, 0, W, H); const d = sc.getImageData(0, 0, W, H).data; const g = new Uint8Array(W * H); let m = 0; for (let i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; m += g[i]; } light = Math.max(light, m / g.length);
      if (keep(g)) { bc.drawImage(v, 0, 0, big.width, big.height); const b = await new Promise<Blob | null>((ok) => big.toBlob(ok, 'image/png')); if (b) shots.push(b); if (shots.length >= MAX) { cut = true; break; } } progress(Math.min(1, t / end));
    }
    return { shots, dark: light < 12, cut, seconds };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
