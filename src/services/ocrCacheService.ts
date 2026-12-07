import type { OcrPageResult } from '../types/ocr';

const DB_NAME = 'pdf-tag-viewer-ocr';
const STORE_NAME = 'pages';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('OCR cache could not be opened'));
  });
}

export function ocrCacheKey(
  documentHash: string,
  pageNumber: number,
  configurationHash: string,
  tenantId = 'default',
): string {
  return [tenantId, documentHash, String(pageNumber), configurationHash].join(':');
}

export async function getCachedOcrPage(
  documentHash: string,
  pageNumber: number,
  configurationHash: string,
  tenantId = 'default',
): Promise<OcrPageResult | null> {
  try {
    const db = await openDb();
    const key = ocrCacheKey(documentHash, pageNumber, configurationHash, tenantId);
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result?.value ?? null);
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function cacheOcrPage(
  result: OcrPageResult,
  tenantId = 'default',
): Promise<void> {
  try {
    const db = await openDb();
    const key = ocrCacheKey(
      result.documentHash,
      result.pageNumber,
      result.configurationHash,
      tenantId,
    );
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put({ key, value: result });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  } catch {
    // Cache failures must never block OCR or preview rendering.
  }
}

export async function clearOcrCache(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}
