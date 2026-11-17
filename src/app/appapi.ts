/** Playwright/e2e debug surface on `window.__app`.
 *  Only on local hosts — never on Cursor-hosted production. */
export function appApiAllowed(): boolean {
  if (typeof location === 'undefined') return false;
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || (__OFFLINE__ && h === '');
}

/** Returns the `__app` object when allowed, otherwise null (no global created). */
export function mwApp(): Record<string, any> | null {
  if (!appApiAllowed()) return null;
  const w = window as any;
  return (w.__app ??= {});
}

export function assignMwApp(partial: Record<string, unknown>): void {
  const a = mwApp();
  if (a) Object.assign(a, partial);
}
