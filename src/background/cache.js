(function (global) {
  'use strict';

  class TranslationCache {
    constructor(maxEntries = 6000) {
      this.maxEntries = maxEntries;
      this.map = new Map();
    }

    makeKey(engine, targetLang, tone, text) {
      return `${engine}|${targetLang}|${tone || ''}|${text}`;
    }

    get(engine, targetLang, tone, text) {
      const key = this.makeKey(engine, targetLang, tone, text);
      if (!this.map.has(key)) return undefined;
      const value = this.map.get(key);
      // Refresh recency for LRU
      this.map.delete(key);
      this.map.set(key, value);
      return value;
    }

    set(engine, targetLang, tone, text, translated) {
      if (!translated) return;
      const key = this.makeKey(engine, targetLang, tone, text);
      if (this.map.has(key)) {
        this.map.delete(key);
      } else if (this.map.size >= this.maxEntries) {
        const oldestKey = this.map.keys().next().value;
        this.map.delete(oldestKey);
      }
      this.map.set(key, translated);
    }

    clear() {
      this.map.clear();
    }

    get size() {
      return this.map.size;
    }
  }

  global.ZenTranslateCache = TranslationCache;
})(typeof globalThis !== 'undefined' ? globalThis : window);
