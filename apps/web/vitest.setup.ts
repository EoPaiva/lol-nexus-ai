import "@testing-library/jest-dom/vitest";

// Mock localStorage if not available
if (!global.localStorage) {
  const localStorageStore: Record<string, string> = {};

  global.localStorage = {
    getItem: (key: string) => localStorageStore[key] ?? null,
    setItem: (key: string, value: string) => {
      localStorageStore[key] = value;
    },
    removeItem: (key: string) => {
      delete localStorageStore[key];
    },
    clear: () => {
      for (const key in localStorageStore) {
        delete localStorageStore[key];
      }
    },
    get length() {
      return Object.keys(localStorageStore).length;
    },
    key: (index: number) => {
      const keys = Object.keys(localStorageStore);
      return keys[index] ?? null;
    },
  } as Storage;
}
