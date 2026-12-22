/** 上传插画的 IndexedDB 存储（避免把大图塞进 localStorage）。 */

const DB_NAME = 'mk-odyssey-card-generator';
const STORE = 'art';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putArt(id: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(dataUrl, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** 批量写入（一次事务）；本机个人数据装载时用，62 张插画只开一次库 */
export async function putArts(entries: Record<string, string>): Promise<number> {
  const ids = Object.keys(entries);
  if (!ids.length) return 0;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    for (const id of ids) store.put(entries[id], id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return ids.length;
}

export async function getArt(id: string): Promise<string | undefined> {
  const db = await openDb();
  const result = await new Promise<string | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result ? String(request.result) : undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

export async function getAllArt(): Promise<Record<string, string>> {
  const db = await openDb();
  const result = await new Promise<Record<string, string>>((resolve, reject) => {
    const out: Record<string, string> = {};
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        out[String(cursor.key)] = String(cursor.value);
        cursor.continue();
      } else {
        resolve(out);
      }
    };
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}
