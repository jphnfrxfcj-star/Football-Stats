const storageKey = 'matchday:proef-code';
export const sharedCode = /^#proef=([0-9a-f-]{36})$/i;

/** Random code per user for the weekend test; a link with the code connects another device. */
export function readTrialCode() {
  const shared = sharedCode.exec(window.location.hash)?.[1];
  try {
    if (shared) localStorage.setItem(storageKey, shared);
    const known = localStorage.getItem(storageKey);
    if (known) return known;
    const fresh = crypto.randomUUID();
    localStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return shared ?? null;
  }
}
/** Takes over the code from a pasted link; the app on a home screen cannot open that link itself. */
export function adoptTrialCode(text: string): boolean {
  const code = /(?:^|proef=)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(text.trim())?.[1];
  if (!code) return false;
  try {
    localStorage.setItem(storageKey, code.toLowerCase());
    return true;
  } catch {
    return false;
  }
}
