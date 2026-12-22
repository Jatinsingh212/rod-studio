/**
 * Photos and scanned PDFs are kept in this browser's IndexedDB so they survive a reload and can be
 * transcribed later. Every call degrades quietly: without IndexedDB the app works as before.
 */
const DB = 'rod-studio';
const STORE = 'files';
const DAY = 86_400_000;

interface StoredFile {
  blob: Blob;
  at: number;
}

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    opening = null;
    throw e;
  }));
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function putFile(id: string, blob: Blob): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put({ blob, at: Date.now() } satisfies StoredFile, id));
    return true;
  } catch {
    return false;
  }
}

export async function getFile(id: string): Promise<Blob | null> {
  try {
    const row = (await run('readonly', (s) => s.get(id))) as StoredFile | undefined;
    return row?.blob ?? null;
  } catch {
    return null;
  }
}

/** Drop files no saved meeting refers to. Recent ones are spared so an undo can still bring them back. */
export async function pruneFiles(inUse: Set<string>): Promise<void> {
  try {
    const keys = (await run('readonly', (s) => s.getAllKeys())) as string[];
    for (const id of keys) {
      if (inUse.has(id)) continue;
      const row = (await run('readonly', (s) => s.get(id))) as StoredFile | undefined;
      if (row && Date.now() - row.at > DAY) await run('readwrite', (s) => s.delete(id));
    }
  } catch {
    /* housekeeping only */
  }
}
