(function (global) {
  'use strict';

  const Shared = global.ZenTranslateShared;
  const { DomExtractor } = global.ZenTranslateDom;

  const PILL_STYLES = `
    :host {
      all: initial;
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 2147483646;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    .pill {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 11px;
      border-radius: 999px;
      background: rgba(18, 18, 26, 0.92);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
      color: #F4F4F8;
      font-size: 12px;
      animation: zenSlideUp 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes zenSlideUp {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10B981;
      flex-shrink: 0;
    }
    .dot.busy {
      background: #8E6CFF;
      animation: zenPulse 0.9s infinite;
    }
    .dot.paused {
      background: #9CA3AF;
    }
    @keyframes zenPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.4); opacity: 0.5; }
    }
    .label {
      color: #E4E4F0;
      font-weight: 500;
      white-space: nowrap;
    }
    .btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #E8E8F4;
      font-size: 11px;
      font-weight: 500;
      font-family: inherit;
      padding: 3px 8px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 120ms;
    }
    .btn:hover {
      background: rgba(142, 108, 255, 0.28);
    }
    .btn.active {
      background: rgba(142, 108, 255, 0.34);
      border-color: rgba(142, 108, 255, 0.6);
      color: #FFFFFF;
    }
    .close {
      background: transparent;
      border: none;
      color: #9A9AB2;
      font-size: 15px;
      line-height: 1;
      cursor: pointer;
      padding: 0 3px;
    }
    .close:hover { color: #FFFFFF; }
  `;

  class PageTranslator {
    constructor() {
      this.extractor = new DomExtractor();
      this.port = null;
      this.status = 'idle'; // 'idle' | 'translating' | 'translated'
      this.showingOriginal = false;
      this.displayMode = 'replace';
      this.resolvedTarget = 'en';
      this.engineUsed = Shared.ENGINES.FAST_NMT;
      this.settings = { ...Shared.DEFAULT_SETTINGS };

      this.originalTitle = '';
      this.translatedTitle = '';

      this.batchSeq = 1;
      this.inFlightBatches = 0;
      this.translatedCount = 0;
      this.totalCount = 0;
      this.startedAt = 0;
      this.firstPaintMs = null;

      this.io = null;
      this.mo = null;
      this.observedMap = new WeakMap(); // Element -> Array<block>
      this.lazyPendingBlocks = new Set();
      this.lazyFlushTimer = null;
      this.mutationTimer = null;
      this.pendingMutationRoots = new Set();

      this.pillHost = null;
      this.pillShadow = null;
    }

    getState() {
      return {
        status: this.status,
        showingOriginal: this.showingOriginal,
        translatedCount: this.translatedCount,
        totalCount: this.totalCount,
        firstPaintMs: this.firstPaintMs,
        resolvedTarget: this.resolvedTarget,
        displayMode: this.displayMode,
        engineUsed: this.engineUsed,
      };
    }

    toggle(settings) {
      if (this.status !== 'idle') {
        this.restore();
        return this.getState();
      }
      this.start(settings);
      return this.getState();
    }

    start(settings) {
      this.restore();

      this.settings = { ...Shared.DEFAULT_SETTINGS, ...(settings || {}) };
      this.displayMode = this.settings.displayMode || 'replace';
      this.showingOriginal = false;
      this.startedAt = performance.now();
      this.firstPaintMs = null;
      this.translatedCount = 0;
      this.totalCount = 0;
      this.inFlightBatches = 0;
      this.status = 'translating';

      // Determine whether Vertex AI inline markers should be used
      const hasVertexKey = Boolean((this.settings.vertexApiKey || '').trim());
      const wantsVertex =
        this.settings.engine === Shared.ENGINES.VERTEX_FLASH_LITE ||
        this.settings.engine === Shared.ENGINES.VERTEX_FLASH;
      const useInlineMarkers = wantsVertex && hasVertexKey;
      this.engineUsed = useInlineMarkers ? this.settings.engine : Shared.ENGINES.FAST_NMT;

      // Collect all translatable blocks across the document
      const blocks = this.extractor.collect(document.body, { useInlineMarkers });

      // Detect target language (supports Auto EN <-> VI!) using visible text sample
      const sampleText = blocks
        .slice(0, 15)
        .map((b) => b.payloadText)
        .join(' ')
        .slice(0, 1200);
      this.resolvedTarget = Shared.resolveTargetLang(
        this.settings.targetLang,
        sampleText || document.title,
      );

      // Save document.title for translation
      this.originalTitle = document.title;
      this.translatedTitle = '';

      this.totalCount = blocks.length;
      this._openPort();
      this._setupObservers(useInlineMarkers);
      this._showPill();
      this._reportState();

      // Translate page title alongside Priority 0
      if (this.originalTitle && this.originalTitle.trim()) {
        this._dispatchBatch(
          [{ id: 0, text: this.originalTitle.trim() }],
          0,
        );
      }

      if (!blocks.length) {
        this.status = 'translated';
        this._updatePill();
        this._reportState();
        return;
      }

      this._scheduleBlocksByViewport(blocks, useInlineMarkers);
    }

    _openPort() {
      if (this.port) {
        try {
          this.port.disconnect();
        } catch {}
      }
      const port = browser.runtime.connect({ name: 'zen-page-stream' });
      this.port = port;

      port.onMessage.addListener((msg) => {
        if (this.status === 'idle') return;

        if (msg.type === 'item') {
          if (msg.id === 0) {
            this.translatedTitle = msg.translated;
            if (!this.showingOriginal) {
              document.title = msg.translated;
            }
            return;
          }

          const block = this.extractor.blocksById.get(msg.id);
          if (!block) return;

          if (this.firstPaintMs === null) {
            this.firstPaintMs = Math.round(performance.now() - this.startedAt);
          }

          if (block.state !== 'done') {
            this.translatedCount++;
          }
          if (this.showingOriginal) {
            block.translatedPayload = msg.translated;
            block.state = 'done';
          } else {
            this.extractor.applyTranslation(block, msg.translated, this.displayMode);
          }
          this._updatePill();
        } else if (msg.type === 'batchDone') {
          this.inFlightBatches = Math.max(0, this.inFlightBatches - 1);
          if (msg.engine) this.engineUsed = msg.engine;
          if (this.inFlightBatches === 0) {
            this.status = 'translated';
          }
          this._updatePill();
          this._reportState();
        } else if (msg.type === 'batchError') {
          this.inFlightBatches = Math.max(0, this.inFlightBatches - 1);
          console.warn('[ZenTranslate] Batch error:', msg.message);
          if (this.inFlightBatches === 0) {
            this.status = 'translated';
          }
          this._updatePill(msg.message);
          this._reportState();
        }
      });
    }

    _setupObservers(useInlineMarkers) {
      // Viewport IntersectionObserver: translates off-screen content smoothly 900px BEFORE it enters screen!
      this.io = new IntersectionObserver(
        (entries) => {
          if (this.status === 'idle') return;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const blocks = this.observedMap.get(entry.target);
            this.io.unobserve(entry.target);
            if (!blocks) continue;
            for (const b of blocks) {
              if (b.state === 'pending') {
                this.lazyPendingBlocks.add(b);
              }
            }
          }
          if (this.lazyPendingBlocks.size > 0 && !this.lazyFlushTimer) {
            this.lazyFlushTimer = setTimeout(() => {
              this.lazyFlushTimer = null;
              const ready = Array.from(this.lazyPendingBlocks).filter((b) => b.state === 'pending');
              this.lazyPendingBlocks.clear();
              if (ready.length > 0) {
                this.status = 'translating';
                this._batchAndDispatch(ready, 1, 1600, 18);
                this._updatePill();
              }
            }, 40);
          }
        },
        { rootMargin: '900px 0px 900px 0px', threshold: 0 },
      );

      // Dynamic SPA MutationObserver (Reddit, X/Twitter, YouTube comments, infinite scroll)
      if (this.settings.observeDynamic) {
        this.mo = new MutationObserver((mutations) => {
          if (this.status === 'idle') return;
          for (const m of mutations) {
            for (const added of m.addedNodes) {
              if (added.nodeType !== Node.ELEMENT_NODE) continue;
              if (
                added.hasAttribute('data-zen-translate-ui') ||
                added.hasAttribute('data-zen-bilingual')
              ) {
                continue;
              }
              this.pendingMutationRoots.add(added);
            }
          }
          if (this.pendingMutationRoots.size > 0 && !this.mutationTimer) {
            this.mutationTimer = setTimeout(() => {
              this.mutationTimer = null;
              const roots = Array.from(this.pendingMutationRoots);
              this.pendingMutationRoots.clear();
              const newlyFound = [];
              for (const root of roots) {
                if (!root.isConnected) continue;
                const found = this.extractor.collect(root, { useInlineMarkers });
                for (const b of found) newlyFound.push(b);
              }
              if (newlyFound.length > 0) {
                this.totalCount += newlyFound.length;
                this._scheduleBlocksByViewport(newlyFound, useInlineMarkers);
                this._updatePill();
              }
            }, 180);
          }
        });

        this.mo.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }
    }

    _scheduleBlocksByViewport(blocks, useInlineMarkers) {
      const vh = window.innerHeight || 900;
      const inViewport = [];
      const nearViewport = [];
      const farBlocks = [];

      for (const block of blocks) {
        const el = block.anchorEl;
        if (!el || !el.isConnected) continue;
        const rect = el.getBoundingClientRect();
        // Skip hidden 0x0 elements unless they might appear later
        if (rect.width === 0 && rect.height === 0) continue;

        if (rect.bottom >= -100 && rect.top <= vh + 150) {
          inViewport.push(block);
        } else if (rect.bottom >= -vh * 1.2 && rect.top <= vh * 2.2) {
          nearViewport.push(block);
        } else {
          farBlocks.push(block);
        }
      }

      // Priority 0: Immediate visible screen — small fast batches for sub-500ms first paint!
      const p0MaxChars = useInlineMarkers ? 850 : 1200;
      const p0MaxItems = useInlineMarkers ? 9 : 14;
      if (inViewport.length > 0) {
        this._batchAndDispatch(inViewport, 0, p0MaxChars, p0MaxItems);
      }

      // Priority 1: Immediately above/below viewport
      const p1MaxChars = useInlineMarkers ? 1500 : 2000;
      const p1MaxItems = useInlineMarkers ? 16 : 24;
      if (nearViewport.length > 0) {
        this._batchAndDispatch(nearViewport, 1, p1MaxChars, p1MaxItems);
      }

      // Priority 2: Lazy-translate as user scrolls via IntersectionObserver
      for (const block of farBlocks) {
        const el = block.anchorEl;
        if (!el) continue;
        let list = this.observedMap.get(el);
        if (!list) {
          list = [];
          this.observedMap.set(el, list);
          this.io.observe(el);
        }
        list.push(block);
      }

      if (inViewport.length === 0 && nearViewport.length === 0 && this.inFlightBatches === 0) {
        this.status = 'translated';
        this._updatePill();
        this._reportState();
      }
    }

    _batchAndDispatch(blocks, priority, maxChars, maxItems) {
      let current = [];
      let chars = 0;

      const flush = () => {
        if (!current.length) return;
        this._dispatchBatch(
          current.map((b) => ({ id: b.id, text: b.payloadText })),
          priority,
        );
        current = [];
        chars = 0;
      };

      for (const block of blocks) {
        if (block.state !== 'pending') continue;
        block.state = 'queued';
        const len = block.payloadText.length;

        if (current.length > 0 && (chars + len > maxChars || current.length >= maxItems)) {
          flush();
        }
        current.push(block);
        chars += len;
      }
      flush();
    }

    _dispatchBatch(items, priority) {
      if (!this.port || !items.length) return;
      this.inFlightBatches++;
      this.port.postMessage({
        type: 'translateBatch',
        batchId: this.batchSeq++,
        priority,
        items,
        targetLang: this.resolvedTarget,
      });
    }

    setDisplayMode(displayMode) {
      this.displayMode = displayMode;
      if (this.status !== 'idle' && !this.showingOriginal) {
        this.extractor.setAllDisplayMode(displayMode);
      }
      this._updatePill();
      this._reportState();
    }

    toggleOriginalView() {
      if (this.status === 'idle') return;
      this.showingOriginal = !this.showingOriginal;
      if (this.showingOriginal) {
        this.extractor.showOriginalAll();
        if (this.originalTitle) document.title = this.originalTitle;
      } else {
        this.extractor.setAllDisplayMode(this.displayMode);
        if (this.translatedTitle) document.title = this.translatedTitle;
      }
      this._updatePill();
    }

    restore() {
      if (this.port) {
        try {
          this.port.postMessage({ type: 'cancel' });
          this.port.disconnect();
        } catch {}
        this.port = null;
      }
      if (this.io) {
        this.io.disconnect();
        this.io = null;
      }
      if (this.mo) {
        this.mo.disconnect();
        this.mo = null;
      }
      if (this.lazyFlushTimer) {
        clearTimeout(this.lazyFlushTimer);
        this.lazyFlushTimer = null;
      }
      if (this.mutationTimer) {
        clearTimeout(this.mutationTimer);
        this.mutationTimer = null;
      }

      this.lazyPendingBlocks.clear();
      this.pendingMutationRoots.clear();
      this.observedMap = new WeakMap();

      if (this.originalTitle && this.status !== 'idle') {
        document.title = this.originalTitle;
      }

      this.extractor.restoreAndClearAll();
      this.status = 'idle';
      this.showingOriginal = false;
      this.inFlightBatches = 0;
      this.translatedCount = 0;
      this.totalCount = 0;
      this.firstPaintMs = null;

      this._hidePill();
      this._reportState();
    }

    _showPill() {
      this._hidePill();
      const host = document.createElement('div');
      host.id = 'zen-translate-pill-host';
      host.setAttribute('data-zen-translate-ui', '1');
      const shadow = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = PILL_STYLES;
      shadow.appendChild(style);

      const pill = document.createElement('div');
      pill.className = 'pill';
      pill.innerHTML = `
        <span class="dot busy" id="pill-dot"></span>
        <span class="label" id="pill-label">Translating…</span>
        <button class="btn" id="pill-orig-btn" title="Instant toggle original / translated">Original</button>
        <button class="btn" id="pill-bi-btn" title="Switch Replace / Bilingual">Bilingual</button>
        <button class="btn" id="pill-sum-btn" title="Summarize this page (Alt+S)">Summarize</button>
        <button class="close" id="pill-close-btn" title="Restore original & close">×</button>
      `;
      shadow.appendChild(pill);
      document.documentElement.appendChild(host);

      this.pillHost = host;
      this.pillShadow = shadow;

      shadow.getElementById('pill-orig-btn').addEventListener('click', () => {
        this.toggleOriginalView();
      });

      shadow.getElementById('pill-bi-btn').addEventListener('click', () => {
        const nextMode = this.displayMode === 'bilingual' ? 'replace' : 'bilingual';
        this.setDisplayMode(nextMode);
        browser.runtime
          .sendMessage({ type: 'SAVE_SETTINGS', patch: { displayMode: nextMode } })
          .catch(() => {});
      });

      shadow.getElementById('pill-sum-btn').addEventListener('click', () => {
        window.dispatchEvent(new CustomEvent('zen-translate-request-summary'));
      });

      shadow.getElementById('pill-close-btn').addEventListener('click', () => {
        this.restore();
      });

      this._updatePill();
    }

    _updatePill(errorMsg) {
      if (!this.pillShadow) return;
      const dot = this.pillShadow.getElementById('pill-dot');
      const label = this.pillShadow.getElementById('pill-label');
      const origBtn = this.pillShadow.getElementById('pill-orig-btn');
      const biBtn = this.pillShadow.getElementById('pill-bi-btn');

      const langShort = Shared.getLanguageShort(this.resolvedTarget);

      dot.className = 'dot';
      if (this.showingOriginal) {
        dot.classList.add('paused');
        label.textContent = `Original shown`;
      } else if (errorMsg) {
        label.textContent = errorMsg.slice(0, 48);
      } else if (this.status === 'translating') {
        dot.classList.add('busy');
        label.textContent = `→ ${langShort} (${this.translatedCount}/${this.totalCount})`;
      } else {
        const ms = this.firstPaintMs !== null ? ` · ${this.firstPaintMs}ms` : '';
        label.textContent = `→ ${langShort}${ms}`;
      }

      origBtn.textContent = this.showingOriginal ? 'Translated' : 'Original';
      origBtn.classList.toggle('active', this.showingOriginal);
      biBtn.classList.toggle('active', this.displayMode === 'bilingual');
    }

    _hidePill() {
      if (this.pillHost) {
        this.pillHost.remove();
        this.pillHost = null;
        this.pillShadow = null;
      }
    }

    _reportState() {
      browser.runtime
        .sendMessage({
          type: 'REPORT_TAB_STATE',
          ...this.getState(),
        })
        .catch(() => {});
    }
  }

  global.ZenTranslatePage = PageTranslator;
})(typeof globalThis !== 'undefined' ? globalThis : window);
