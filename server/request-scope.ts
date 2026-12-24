import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestScope = {
  /** Netlify keeps the function running for this work after the answer has left. */
  waitUntil?: (work: Promise<unknown>) => void;
  /** Settles when the rate limit has answered; rejects for a visitor over the limit. */
  admitted?: Promise<void>;
};
const storage = new AsyncLocalStorage<RequestScope>();
export const withRequestScope = <T>(scope: RequestScope, work: () => Promise<T>): Promise<T> =>
  storage.run(scope, work);

/**
 * Bookkeeping the visitor does not have to wait for, such as storing a copy for the next
 * one. Background tasks and tests have no visitor: there the work is simply awaited and
 * its errors reach the caller.
 */
export async function afterResponse(name: string, work: () => Promise<unknown>): Promise<void> {
  const waitUntil = storage.getStore()?.waitUntil;
  if (!waitUntil) {
    await work();
    return;
  }
  waitUntil(
    work().catch((error) =>
      console.warn('Work after the response failed', {
        name,
        code: error instanceof Error && 'code' in error ? error.code : 'UNKNOWN',
      }),
    ),
  );
}

/** Reads may start together with the rate limit; locks and source requests wait for it. */
export const requestAdmitted = async (): Promise<void> => storage.getStore()?.admitted;
