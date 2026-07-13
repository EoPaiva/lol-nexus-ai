import "@testing-library/jest-dom/vitest";

// jsdom does not implement matchMedia. Several Hextech effect components
// (KenBurnsSplash, LoadingDagger, PageTransition) probe
// `prefers-reduced-motion` via window.matchMedia in a useEffect — provide a
// minimal, fully-typed stand-in so those components can mount in tests.
if (!window.matchMedia) {
  class MockMediaQueryList implements MediaQueryList {
    readonly matches = false;
    readonly media: string;
    onchange: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null = null;

    constructor(media: string) {
      this.media = media;
    }

    addListener(): void {}
    removeListener(): void {}
    addEventListener(): void {}
    removeEventListener(): void {}
    dispatchEvent(): boolean {
      return false;
    }
  }

  window.matchMedia = (query: string): MediaQueryList => new MockMediaQueryList(query);
}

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
