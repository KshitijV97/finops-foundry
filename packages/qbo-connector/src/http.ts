/**
 * Minimal HTTP layer with injectable fetch (so tests never hit the network) and
 * retry with exponential backoff on 429 / 5xx, which QuickBooks returns under load.
 */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface RetryOptions {
  retries: number;
  baseDelayMs: number;
  sleep: (ms: number) => Promise<void>;
}

export const defaultRetry: RetryOptions = {
  retries: 3,
  baseDelayMs: 500,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`HTTP ${status}`);
  }
}

export async function fetchWithRetry(
  fetchFn: FetchLike,
  url: string,
  init: RequestInit,
  retry: RetryOptions = defaultRetry,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchFn(url, init);
    const retryable = res.status === 429 || res.status >= 500;
    if (res.ok || !retryable || attempt >= retry.retries) {
      if (!res.ok) throw new HttpError(res.status, await res.text());
      return res;
    }
    await retry.sleep(retry.baseDelayMs * 2 ** attempt);
  }
}
