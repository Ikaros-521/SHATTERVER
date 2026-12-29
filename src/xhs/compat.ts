// Chrome 61 understands ES2017 but predates these runtime helpers.
if (typeof globalThis === 'undefined') Object.defineProperty(window, 'globalThis', { value: window });
if (!Object.fromEntries) {
  Object.defineProperty(Object, 'fromEntries', {
    configurable: true,
    writable: true,
    value(entries: Iterable<[PropertyKey, unknown]>) {
      const result = {};
      for (const [key, value] of entries) {
        Object.defineProperty(result, key, { value, configurable: true, enumerable: true, writable: true });
      }
      return result;
    },
  });
}
if (!Array.prototype.flatMap) {
  Object.defineProperty(Array.prototype, 'flatMap', {
    configurable: true,
    writable: true,
    value(
      this: unknown[],
      map: (item: unknown, index: number, list: unknown[]) => unknown,
      context?: unknown,
    ) {
      return ([] as unknown[]).concat(...this.map(map, context));
    },
  });
}
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...nodes) {
    this.textContent = '';
    this.append(...nodes);
  };
}
if (!HTMLImageElement.prototype.decode) {
  HTMLImageElement.prototype.decode = function () {
    return new Promise((resolve, reject) => {
      const done = () => (this.naturalWidth ? resolve() : reject(new Error('Image unavailable')));
      if (this.complete) done();
      else {
        this.addEventListener('load', done, { once: true });
        this.addEventListener('error', done, { once: true });
      }
    });
  };
}
export {};
