// Where the locked box is kept on this device. Only the encrypted vault text
// (and small non-secret settings) is ever stored here.

export interface VaultStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export const VAULT_KEY = 'vault';

/** For tests. */
export class MemoryStore implements VaultStore {
  readonly data = new Map<string, string>();
  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async set(key: string, value: string) {
    this.data.set(key, value);
  }
  async delete(key: string) {
    this.data.delete(key);
  }
}

const DB_NAME = 'password-vault';
const STORE = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class IndexedDbStore implements VaultStore {
  private db: Promise<IDBDatabase> | null = null;

  private async tx(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    this.db ??= openDb();
    return (await this.db).transaction(STORE, mode).objectStore(STORE);
  }

  private wrap<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async get(key: string): Promise<string | null> {
    const value = await this.wrap((await this.tx('readonly')).get(key));
    return typeof value === 'string' ? value : null;
  }

  async set(key: string, value: string): Promise<void> {
    await this.wrap((await this.tx('readwrite')).put(value, key));
  }

  async delete(key: string): Promise<void> {
    await this.wrap((await this.tx('readwrite')).delete(key));
  }
}

/** Ask the browser not to clear our storage when space runs low (best effort). */
export async function requestPersistentStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* not supported; fine */
  }
}
