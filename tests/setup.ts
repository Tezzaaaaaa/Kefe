import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { createMockContext, createFakeStream } from './helpers/canvas';

// Give async UI assertions room under parallel load; an autosave wait is
// 600 ms plus a real IndexedDB transaction.
configure({ asyncUtilTimeout: 3000 });

// jsdom does not implement canvas rendering. Returning a stub keeps every
// canvas-based module exercised by the real code paths that call it.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  configurable: true,
  value(this: HTMLCanvasElement, contextId: string) {
    if (contextId !== '2d') return null;
    const ctx = createMockContext();
    (ctx as unknown as { canvas: HTMLCanvasElement }).canvas = this;
    return ctx;
  },
});

// jsdom does not implement media playback. The library previews call play()
// when a card scrolls into view, so give every test a resolved, silent stub.
Object.defineProperty(HTMLMediaElement.prototype, 'play', {
  configurable: true,
  writable: true,
  value: () => Promise.resolve(),
});

Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
  configurable: true,
  writable: true,
  value: () => undefined,
});

Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
  configurable: true,
  value(callback: (blob: Blob | null) => void) {
    callback(new Blob(['png'], { type: 'image/png' }));
  },
});

Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
  configurable: true,
  value() {
    return createFakeStream();
  },
});

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Assign directly (not via vi.stubGlobal) so `vi.unstubAllGlobals()` in a test
// does not remove the stub that every later render relies on.
Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  writable: true,
  value: ResizeObserverStub,
});

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

Object.defineProperty(window, 'scrollTo', { configurable: true, value: () => undefined });

// Radix Select leans on pointer capture and scroll-into-view, which jsdom
// does not implement; without these the listbox never opens in tests.
if (typeof Element.prototype.hasPointerCapture !== 'function') {
  Object.defineProperty(Element.prototype, 'hasPointerCapture', {
    configurable: true,
    value: () => false,
  });
  Object.defineProperty(Element.prototype, 'setPointerCapture', {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(Element.prototype, 'releasePointerCapture', {
    configurable: true,
    value: () => undefined,
  });
}
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: () => undefined,
  });
}

// jsdom's File does not implement the Blob.text() helper.
if (typeof File.prototype.text !== 'function') {
  Object.defineProperty(File.prototype, 'text', {
    configurable: true,
    value(this: Blob) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
        reader.readAsText(this);
      });
    },
  });
}

if (typeof Blob.prototype.arrayBuffer !== 'function') {
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    configurable: true,
    value(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the blob.'));
        reader.readAsArrayBuffer(this);
      });
    },
  });
}

if (typeof Blob.prototype.text !== 'function') {
  Object.defineProperty(Blob.prototype, 'text', {
    configurable: true,
    value(this: Blob) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('Could not read the blob.'));
        reader.readAsText(this);
      });
    },
  });
}

if (!('requestAnimationFrame' in window)) {
  // jsdom provides rAF in recent versions; keep a fallback for safety.
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    writable: true,
    value: (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16),
  });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', {
    configurable: true,
    writable: true,
    value: (id: number) => clearTimeout(id),
  });
}

afterEach(() => {
  cleanup();
});
