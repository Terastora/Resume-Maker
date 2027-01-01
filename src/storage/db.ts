/** Thin promise wrapper over the application's IndexedDB database. */
const NAME = 'resume-studio';
const VERSION = 1;

export type StoreName = 'docs' | 'snapshots' | 'presets' | 'assets';

let connection: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('docs', { keyPath: 'id' });
      db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('docId', 'docId');
      db.createObjectStore('presets', { keyPath: 'id' });
      db.createObjectStore('assets', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      // Lets a newer version in another tab upgrade instead of waiting for this one.
      request.result.onversionchange = () => {
        request.result.close();
        connection = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('Storage is unavailable.'));
  });
  connection.catch(() => (connection = undefined));
  return connection;
}

/** The browser types stored values as `any`; callers state what the store holds. */
export const result = <T>(r: IDBRequest): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result as T);
    r.onerror = () => reject(r.error ?? new Error('Storage request failed.'));
  });

/** Runs `work` in one transaction and resolves after it has been committed. */
export async function transact<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (store: (name: StoreName) => IDBObjectStore) => Promise<T> | T,
): Promise<T> {
  const tx = (await open()).transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage transaction was cancelled.'));
  });
  let value: T;
  try {
    value = await work((name) => tx.objectStore(name));
  } catch (error) {
    done.catch(() => undefined);
    try {
      tx.abort();
    } catch {
      // Already finished; the original error is the useful one.
    }
    throw error;
  }
  await done;
  return value;
}

export async function deleteDatabase(): Promise<void> {
  (await connection)?.close();
  connection = undefined;
  await result(indexedDB.deleteDatabase(NAME));
}
