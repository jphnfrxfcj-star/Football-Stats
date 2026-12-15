import { getJson } from './http';

const values = new Map<string, { value: unknown; expires: number }>();
const pending = new Map<string, Promise<unknown>>();
const limit = 32;

/** Prefer the requested resource when available. Only join an alternative in flight. */
export function pendingAlternative(path: string, alternative: string) {
  const cached = values.get(path);
  if (pending.has(path) || (cached && cached.expires > Date.now())) return;
  return pending.get(alternative);
}

/** Tab-local successful reads; caller cancellation does not cancel other readers. */
export async function cachedRead<T>(
  path: string,
  signal?: AbortSignal,
  refresh = false,
  ttlMs = 5 * 60000,
  onLoad?: (value: T) => void,
): Promise<T> {
  signal?.throwIfAborted();
  const cached = values.get(path);
  if (!refresh && cached && cached.expires > Date.now()) {
    values.delete(path);
    values.set(path, cached);
    return cached.value as T;
  }
  let request = pending.get(path);
  if (!request) {
    request = getJson<T>(path)
      .then((value) => {
        onLoad?.(value);
        values.delete(path);
        values.set(path, { value, expires: Date.now() + ttlMs });
        while (values.size > limit) values.delete(values.keys().next().value!);
        return value;
      })
      .finally(() => pending.delete(path));
    pending.set(path, request);
  }
  const value = await request;
  signal?.throwIfAborted();
  return value as T;
}

/** Store a value another read already delivered, so screens that share it skip a request. */
export function seedRead(path: string, value: unknown, ttlMs = 5 * 60000) {
  if (pending.has(path)) return;
  values.delete(path);
  values.set(path, { value, expires: Date.now() + ttlMs });
  while (values.size > limit) values.delete(values.keys().next().value!);
}
