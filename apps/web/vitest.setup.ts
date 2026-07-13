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

// jsdom does not implement IntersectionObserver either. `RadialGauge` (Task
// 9) uses framer-motion's `whileInView`/`viewport={{ once: true }}`, which
// constructs a real `IntersectionObserver` on mount — without this stand-in,
// mounting the component would throw a ReferenceError in every test. The
// mock reports every observed element as immediately intersecting (via a
// microtask, mirroring the real API's asynchronous callback timing), so
// `whileInView` animations fire shortly after mount instead of waiting on a
// real scroll/layout that jsdom cannot produce.
if (!window.IntersectionObserver) {
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = '';
    readonly thresholds: ReadonlyArray<number> = [];
    private readonly callback: IntersectionObserverCallback;

    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }

    observe(target: Element): void {
      queueMicrotask(() => {
        const entry: IntersectionObserverEntry = {
          target,
          isIntersecting: true,
          intersectionRatio: 1,
          boundingClientRect: target.getBoundingClientRect(),
          intersectionRect: target.getBoundingClientRect(),
          rootBounds: null,
          time: Date.now(),
        };
        this.callback([entry], this);
      });
    }

    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  window.IntersectionObserver = MockIntersectionObserver;
  global.IntersectionObserver = MockIntersectionObserver;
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
