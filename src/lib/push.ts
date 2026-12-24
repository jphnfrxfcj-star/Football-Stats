/** What this browser can do with notifications at the moment. */
export type PushState = 'install' | 'unsupported' | 'blocked' | 'off' | 'on';

const iPhone = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  // iPadOS presents itself as a Mac with a touch screen.
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia('(display-mode: standalone)').matches;

export async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    // Safari on iPhone only offers notifications to an app on the home screen.
    return iPhone() && !installed() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  return subscription && Notification.permission === 'granted' ? 'on' : 'off';
}

const send = (method: 'POST' | 'DELETE', subscription: PushSubscription) =>
  fetch('/proef/melding', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(subscription),
    signal: AbortSignal.timeout(20000),
  });

/** Must start from a tap: browsers only show the question then. */
export async function turnOn(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== 'granted') return pushState();
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const reply = await fetch('/proef/melding', { signal: AbortSignal.timeout(15000) });
  if (!reply.ok) throw Error();
  const { key } = (await reply.json()) as { key: string };
  // An old subscription may belong to an earlier key.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  const saved = await send('POST', subscription);
  if (!saved.ok) {
    await subscription.unsubscribe();
    throw Error();
  }
  return 'on';
}
export async function turnOff(): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    // The server forgets a dead subscription by itself, so this may fail.
    await send('DELETE', subscription).catch(() => null);
    await subscription.unsubscribe();
  }
  return pushState();
}
