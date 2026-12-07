import type { Storage } from 'redux-persist';

const memoryFallback = new Map<string, string>();

export const mmkvStorage: Storage = {
  setItem: (key: string, value: string) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
        return Promise.resolve(true);
      }
    } catch {
      // ignore quota/private-mode storage errors
    }
    memoryFallback.set(key, value);
    return Promise.resolve(true);
  },
  getItem: (key: string) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return Promise.resolve(window.localStorage.getItem(key));
      }
    } catch {
      // ignore storage read errors
    }
    return Promise.resolve(memoryFallback.get(key) ?? null);
  },
  removeItem: (key: string) => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
        return Promise.resolve();
      }
    } catch {
      // ignore storage delete errors
    }
    memoryFallback.delete(key);
    return Promise.resolve();
  },
};
