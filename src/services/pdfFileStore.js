const DB_NAME = 'css_rehbar_files';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      reject(new Error('Could not open browser file storage.'));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not open browser file storage.'));
    request.onblocked = () => reject(new Error('Browser file storage is blocked by another tab.'));
  });
}

async function readFileBytes(file) {
  if (file && typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function putPdfFile(id, file) {
  const data = await readFileBytes(file);
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      id,
      data,
      name: file.name || `${id}.pdf`,
      type: file.type || 'application/pdf',
      size: file.size || data.byteLength,
      storedAt: new Date().toISOString(),
    });
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(new Error('Could not save the PDF file in browser storage.'));
    };
    tx.onabort = () => {
      db.close();
      reject(new Error('Saving the PDF file in browser storage was aborted.'));
    };
  });
}

export async function getPdfFile(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => {
      const record = request.result;
      if (!record || !record.data) {
        resolve(null);
        return;
      }
      resolve(new Blob([record.data], { type: record.type || 'application/pdf' }));
    };
    request.onerror = () => reject(new Error('Could not read the PDF from browser storage.'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(new Error('Could not read the PDF from browser storage.'));
    };
  });
}

export async function deletePdfFile(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(new Error('Could not remove the PDF from browser storage.'));
    };
  });
}

export async function clearPdfFiles() {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(new Error('Could not clear PDF browser storage.'));
    };
  });
}
