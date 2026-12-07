import type { Storage } from 'redux-persist';

const memoryFallback = new Map<string, string>();

let mmkvInstance: {
  set: (key: string, value: string) => void;
  getString: (key: string) => string | undefined;
  remove?: (key: string) => void;
  delete?: (key: string) => void;
} | null = null;

function getMmkv() {
  if (mmkvInstance) return mmkvInstance;
  if (process.env.JEST_WORKER_ID !== undefined) return null;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV, MMKV } = require('react-native-mmkv');
    if (typeof createMMKV === 'function') {
      mmkvInstance = createMMKV({ id: 'devmeet-secure-storage' });
    } else if (typeof MMKV === 'function') {
      mmkvInstance = new MMKV({ id: 'devmeet-secure-storage' });
    }
  } catch {
    mmkvInstance = null;
  }

  return mmkvInstance;
}

export const mmkvStorage: Storage = {
  setItem: (key: string, value: string) => {
    const store = getMmkv();
    if (store) {
      store.set(key, value);
    } else {
      memoryFallback.set(key, value);
    }
    return Promise.resolve(true);
  },
  getItem: (key: string) => {
    const store = getMmkv();
    if (store) {
      return Promise.resolve(store.getString(key) ?? null);
    }
    return Promise.resolve(memoryFallback.get(key) ?? null);
  },
  removeItem: (key: string) => {
    const store = getMmkv();
    if (store) {
      if (typeof store.remove === 'function') {
        store.remove(key);
      } else if (typeof store.delete === 'function') {
        store.delete(key);
      }
    } else {
      memoryFallback.delete(key);
    }
    return Promise.resolve();
  },
};
