interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (e: unknown) => void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Serialises sync runs per key (e.g. QBO realm id) and collapses bursts (S-05).
 *
 * - Idle key: the run starts at once.
 * - Key already running: the request joins a single follow-up run that starts when the
 *   current one settles (ok or failed). Any number of requests during a run → one follow-up.
 *
 * So two runs for the same key never overlap (no racing cursor writes), and a burst of
 * webhooks costs at most two pulls. State is per process; across serverless instances the
 * cursor-after-persist rule (ADR-0009) keeps overlapping runs safe, just wasteful.
 *
 * Implements the QBO webhook handler's `CdcTrigger` port structurally.
 */
export class SyncCoalescer {
  private readonly keys = new Map<string, { next: Deferred | null }>();

  constructor(private readonly run: (key: string) => Promise<void>) {}

  /** Resolves when a run that started at or after this request has finished. */
  requestSync(key: string): Promise<void> {
    const state = this.keys.get(key);
    if (!state) return this.start(key);
    state.next ??= deferred();
    return state.next.promise;
  }

  /** True while a run for this key is in flight. */
  isRunning(key: string): boolean {
    return this.keys.has(key);
  }

  private start(key: string): Promise<void> {
    const state: { next: Deferred | null } = { next: null };
    this.keys.set(key, state);
    let current: Promise<void>;
    try {
      current = Promise.resolve(this.run(key));
    } catch (e) {
      current = Promise.reject(e);
    }
    const settle = () => {
      this.keys.delete(key);
      const next = state.next;
      if (next) this.start(key).then(next.resolve, next.reject);
    };
    current.then(settle, settle);
    return current;
  }
}
