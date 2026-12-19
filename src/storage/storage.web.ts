let database: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  if (!database) database = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable. Local changes cannot be saved.')); return; }
    const request = indexedDB.open('relay-local', 1);
    let abandoned = false;
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => {
      if (abandoned) { request.result.close(); return; }
      request.result.onversionchange = () => { request.result.close(); database = undefined; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { abandoned = true; reject(new Error('Storage upgrade blocked. Close other RELAY tabs.')); };
  }).catch(error => { database = undefined; throw error; });
  return database;
}
export async function readSnapshot(): Promise<string | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readonly');
    const request = tx.objectStore('state').get('snapshot');
    tx.oncomplete = () => resolve(typeof request.result === 'string' ? request.result : null);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Storage read aborted.'));
  });
}
export async function writeSnapshot(value: string): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('state', 'readwrite');
    tx.objectStore('state').put(value, 'snapshot');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Storage write aborted.'));
  });
}
