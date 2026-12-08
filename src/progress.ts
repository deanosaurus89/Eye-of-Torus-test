// Fortschrittsanzeige unten links (neben dem Navigationswürfel): Balken, Prozent, aktueller Schritt und Schritt i/n.
// Für alle längeren Operationen; ohne Prozentangabe läuft der Balken unbestimmt.
export interface ProgressInfo { frac?: number; step?: number; steps?: number; label?: string; }
let el: HTMLDivElement | null = null, depth = 0, t0 = 0, title = '';
export function initProgress(host: HTMLElement) {
  el = document.createElement('div'); el.id = 'progress'; el.className = 'hidden'; el.setAttribute('role', 'progressbar');
  el.innerHTML = '<div class="pg-t"><span class="pg-l"></span><span class="pg-s"></span><span class="pg-p"></span><button type="button" class="pg-x" title="Cancel">Cancel</button></div><div class="pg-bar"><i></i></div>';
  el.querySelector<HTMLButtonElement>('.pg-x')!.onclick = () => { cancelled = true; cancelCb?.(); };
  host.appendChild(el);
}
let cancelCb: (() => void) | null = null;
let cancelled = false;
export function setProgressCancel(fn: () => void) { cancelCb = fn; }
export function progressCancelled() { return cancelled; }
/** Operation beginnen (verschachtelt zulässig: nur die äußerste zählt). */
export function progressBegin(name: string, info: ProgressInfo = {}) { if (!el) return; if (depth++ === 0) { cancelled = false; title = name; t0 = performance.now(); el.className = 'indet'; } progressUpdate(info); }
export function progressUpdate(info: ProgressInfo) {
  if (!el || !depth) return;
  const f = info.frac; el.className = f === undefined ? 'indet' : '';
  el.querySelector<HTMLElement>('.pg-l')!.textContent = info.label ?? title;
  el.querySelector<HTMLElement>('.pg-s')!.textContent = info.steps && info.steps > 1 ? `Step ${info.step ?? 1}/${info.steps}` : '';
  el.querySelector<HTMLElement>('.pg-p')!.textContent = f === undefined ? '' : `${Math.round(100 * Math.min(1, Math.max(0, f)))} %`;
  (el.querySelector('.pg-bar i') as HTMLElement).style.width = f === undefined ? '' : `${(100 * Math.min(1, Math.max(0, f))).toFixed(1)}%`;
  el.setAttribute('aria-valuenow', f === undefined ? '' : String(Math.round(100 * f)));
}
export function progressEnd() { if (!el || !depth) return; if (--depth === 0) { el.className = 'hidden'; void t0; } }
/** Paint the bar before the next synchronous chunk. One forced layout, then the frame that draws it. */
export function progressPaint(): Promise<void> {
  if (el) void el.offsetHeight;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 16);
  return new Promise((resolve) => raf(() => raf(() => resolve())));
}
/** Promise mit Fortschrittsanzeige umschließen. */