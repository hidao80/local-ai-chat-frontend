import type { IDBPDatabase, IDBPObjectStore, IDBPTransaction } from "idb";

/** The object store passed to a {@link runInStore} callback. */
type Store<Mode extends IDBTransactionMode> = IDBPObjectStore<
  unknown,
  [string],
  string,
  Mode
>;

/**
 * Create `name` in an upgrade callback unless it already exists, so the same
 * upgrade also works when a later version bump reopens an existing database.
 */
export function ensureObjectStore(
  db: IDBPDatabase,
  name: string,
  options?: IDBObjectStoreParameters,
) {
  if (!db.objectStoreNames.contains(name)) {
    db.createObjectStore(name, options);
  }
}

/** How long a request (open + transaction) may take before it is given up. */
const REQUEST_TIMEOUT_MS = 5_000;

/** The last queued task per queue (an object used as its identity). */
const queues = new WeakMap<object, Promise<unknown>>();

/**
 * Run `task` once every task queued earlier on `queue` has settled. A failed
 * task does not stop the queue. A task must not wait for a later task on the
 * same queue.
 */
export function runInOrder<T>(
  queue: object,
  task: () => Promise<T>,
): Promise<T> {
  const previous = queues.get(queue) ?? Promise.resolve();
  const result = previous.then(task, task);
  queues.set(queue, result);
  return result;
}

/**
 * Run `operate` against an object store in its own transaction.
 * Resolves with its result once the transaction commits; rejects on open
 * failure, a failed `operate`, or abort. The DB is always closed.
 * `operate` must await nothing but requests to `store`: the transaction
 * commits by itself as soon as it has no pending request.
 *
 * Requests to the same database run one at a time in call order, so they
 * complete in that order: each opens its own connection, and without the
 * queue an older write could land after a newer write or delete of the same
 * key (Quint models, `SERIALIZED_DB`). A failed request does not stop the queue.
 *
 * A request that does not finish within `timeoutMs` (e.g. the open is blocked
 * by another tab) is given up without effect: its transaction is aborted, and
 * it rejects with a `TimeoutError` DOMException so the queue moves on (Quint
 * models, `TIMEOUTS`).
 */
export function runInStore<T, Mode extends IDBTransactionMode>(
  open: () => Promise<IDBPDatabase>,
  storeName: string,
  mode: Mode,
  operate: (store: Store<Mode>) => Promise<T>,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  return runInOrder(open, () =>
    runInStoreNow(open, storeName, mode, operate, timeoutMs),
  );
}

const timeoutError = () =>
  new DOMException("IndexedDB request timed out", "TimeoutError");

async function runInStoreNow<T, Mode extends IDBTransactionMode>(
  open: () => Promise<IDBPDatabase>,
  storeName: string,
  mode: Mode,
  operate: (store: Store<Mode>) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timedOut = false;
  let tx: IDBPTransaction<unknown, [string], Mode> | undefined;
  let giveUpOpening = () => {};
  const openTimeout = new Promise<never>((_, reject) => {
    giveUpOpening = () => reject(timeoutError());
  });
  const timer = setTimeout(() => {
    if (!tx) {
      timedOut = true;
      giveUpOpening();
      return;
    }
    try {
      tx.abort();
      timedOut = true;
    } catch {
      // Already finished: tx.done settles the promise
    }
  }, timeoutMs);

  try {
    const opening = open();
    // Close a connection that opens after the timeout; the race below reports failures
    opening.then(
      (db) => timedOut && db.close(),
      () => {},
    );
    const db = await Promise.race([opening, openTimeout]);
    try {
      tx = db.transaction(storeName, mode);
      // When operate fails, its error is reported instead of this one
      tx.done.catch(() => {});
      const result = await operate(tx.objectStore(storeName));
      await tx.done;
      return result;
    } finally {
      db.close();
    }
  } catch (e) {
    throw timedOut ? timeoutError() : e;
  } finally {
    clearTimeout(timer);
  }
}
