import type { Keeper, Kept } from './store.ts';

/*
 * The demo's place in IndexedDB. A browser that refuses it (a private window
 * in some) still runs the demo, which then lasts until the page closes.
 */
const DATABASE = 'vesper-demo';
const STORE = 'kept';
const KEY = 'site';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB is unavailable.'));
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
  });
}

async function run<T>(ask: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const request = ask(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        resolve(request.result);
      };
      transaction.onabort = transaction.onerror = () => {
        reject(transaction.error ?? new Error('The demo couldn’t be kept.'));
      };
    });
  } finally {
    database.close();
  }
}

export const inThisBrowser: Keeper = {
  read: () => run((store) => store.get(KEY) as IDBRequest<Kept | undefined>),
  write: async (kept) => {
    await run((store) => store.put(kept, KEY));
  },
  clear: async () => {
    await run((store) => store.clear());
  },
};

/** Deletes every database here, the studio's own too: this address is the demo's alone. */
export async function forgetAll(): Promise<void> {
  await Promise.all(
    (await indexedDB.databases()).map(
      ({ name = '' }) =>
        new Promise<void>((resolve) => {
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess =
            request.onerror =
            request.onblocked =
              () => {
                resolve();
              };
        }),
    ),
  );
}
