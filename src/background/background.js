(function () {
  'use strict';

  const Shared = globalThis.ZenTranslateShared;
  const Engines = globalThis.ZenTranslateEngines;
  const TranslationCache = globalThis.ZenTranslateCache;

  const cache = new TranslationCache(6000);
  let settings = { ...Shared.DEFAULT_SETTINGS };

  const MENU_IDS = {
    SELECTION: 'zen-translate-selection',
    FULL_PAGE: 'zen-translate-full-page',
    SUMMARIZE_PAGE: 'zen-summarize-page',
    SUMMARIZE_SELECTION: 'zen-summarize-selection',
    BILINGUAL: 'zen-toggle-bilingual',
  };

  const CONTENT_SCRIPT_FILES = [
    'src/shared/constants.js',
    'src/content/dom-walker.js',
    'src/content/popover.js',
    'src/content/summarizer.js',
    'src/content/page-translator.js',
    'src/content/content.js',
  ];

  // Track per-tab translation status for badges & popup
  const tabStates = new Map();

  async function loadSettings() {
    try {
      const stored = await browser.storage.local.get('zenTranslateSettings');
      if (stored && stored.zenTranslateSettings) {
        settings = { ...Shared.DEFAULT_SETTINGS, ...stored.zenTranslateSettings };
      }
    } catch (err) {
      console.warn('[ZenTranslate] Failed to load settings:', err);
    }
    rebuildContextMenus();
  }

  async function saveSettings(patch) {
    const prevKey = (settings.vertexApiKey || '').trim();
    settings = { ...settings, ...patch };
    const nextKey = (settings.vertexApiKey || '').trim();

    // Auto-select Vertex AI Gemini 3.1 Flash Lite when user enters their API key for the first time
    if (!prevKey && nextKey && !patch.engine && settings.engine === Shared.ENGINES.FAST_NMT) {
      settings.engine = Shared.ENGINES.VERTEX_FLASH_LITE;
    }

    await browser.storage.local.set({ zenTranslateSettings: settings });
    rebuildContextMenus();
    return settings;
  }

  function rebuildContextMenus() {
    const langLabel = Shared.getLanguageShort(settings.targetLang);
    const sumLangLabel = Shared.getLanguageShort(settings.summaryLang || 'en');
    browser.contextMenus.removeAll().then(() => {
      browser.contextMenus.create({
        id: MENU_IDS.SELECTION,
        title: `Translate Selection → ${langLabel}`,
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_SELECTION,
        title: `Summarize Selection → ${sumLangLabel}`,
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.FULL_PAGE,
        title: `Translate Full Page → ${langLabel}`,
        contexts: ['page', 'frame', 'selection', 'link'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_PAGE,
        title: `Summarize Full Page → ${sumLangLabel}`,
        contexts: ['page', 'frame', 'link'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.BILINGUAL,
        title: 'Toggle Bilingual View (Original + Translated)',
        contexts: ['page', 'frame'],
      });
    }).catch((err) => {
      console.warn('[ZenTranslate] contextMenus setup error:', err);
    });
  }

  function updateTabBadge(tabId, status) {
    if (typeof tabId !== 'number') return;
    if (status === 'translating') {
      browser.browserAction.setBadgeText({ tabId, text: '...' }).catch(() => {});
      browser.browserAction.setBadgeBackgroundColor({ tabId, color: '#8E6CFF' }).catch(() => {});
    } else if (status === 'translated') {
      browser.browserAction.setBadgeText({ tabId, text: 'ON' }).catch(() => {});
      browser.browserAction.setBadgeBackgroundColor({ tabId, color: '#10B981' }).catch(() => {});
    } else {
      browser.browserAction.setBadgeText({ tabId, text: '' }).catch(() => {});
    }
  }

  /**
   * Ensures content scripts are loaded into already-open tabs (no refresh needed after install).
   */
  async function sendToTabEnsureInjected(tabId, message) {
    try {
      return await browser.tabs.sendMessage(tabId, message);
    } catch {
      // Content script not present in this tab yet — inject sequentially and retry
      for (const file of CONTENT_SCRIPT_FILES) {
        await browser.tabs.executeScript(tabId, { file, allFrames: false });
      }
      return await browser.tabs.sendMessage(tabId, message);
    }
  }

  // Context menu click handler
  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab || typeof tab.id !== 'number') return;

    try {
      if (info.menuItemId === MENU_IDS.SELECTION) {
        await sendToTabEnsureInjected(tab.id, {
          type: 'TRANSLATE_SELECTION',
          selectionText: info.selectionText || '',
          settings,
        });
      } else if (info.menuItemId === MENU_IDS.FULL_PAGE) {
        await sendToTabEnsureInjected(tab.id, {
          type: 'TOGGLE_FULL_PAGE',
          settings,
        });
      } else if (info.menuItemId === MENU_IDS.SUMMARIZE_PAGE) {
        await sendToTabEnsureInjected(tab.id, {
          type: 'SUMMARIZE_PAGE',
          settings,
        });
      } else if (info.menuItemId === MENU_IDS.SUMMARIZE_SELECTION) {
        await sendToTabEnsureInjected(tab.id, {
          type: 'SUMMARIZE_SELECTION',
          selectionText: info.selectionText || '',
          settings,
        });
      } else if (info.menuItemId === MENU_IDS.BILINGUAL) {
        const nextMode = settings.displayMode === 'bilingual' ? 'replace' : 'bilingual';
        await saveSettings({ displayMode: nextMode });
        await sendToTabEnsureInjected(tab.id, {
          type: 'SET_DISPLAY_MODE',
          displayMode: nextMode,
          settings,
        });
      }
    } catch (err) {
      console.error('[ZenTranslate] Context menu action failed:', err);
    }
  });

  // Keyboard shortcuts
  browser.commands.onCommand.addListener(async (command) => {
    try {
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab || typeof tab.id !== 'number') return;

      if (command === 'translate-full-page') {
        await sendToTabEnsureInjected(tab.id, {
          type: 'TOGGLE_FULL_PAGE',
          settings,
        });
      } else if (command === 'translate-selection') {
        await sendToTabEnsureInjected(tab.id, {
          type: 'TRANSLATE_SELECTION',
          selectionText: '',
          settings,
        });
      } else if (command === 'summarize-page') {
        await sendToTabEnsureInjected(tab.id, {
          type: 'SUMMARIZE_PAGE',
          settings,
        });
      }
    } catch (err) {
      console.error('[ZenTranslate] Shortcut command failed:', err);
    }
  });

  // Clean up tab state on navigation or close
  browser.tabs.onRemoved.addListener((tabId) => {
    tabStates.delete(tabId);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      tabStates.delete(tabId);
      updateTabBadge(tabId, 'idle');
    }
  });

  // Helper: pick effective engine
  function getEffectiveEngine(requestedEngine) {
    const eng = requestedEngine || settings.engine;
    const isVertex =
      eng === Shared.ENGINES.VERTEX_FLASH_LITE || eng === Shared.ENGINES.VERTEX_FLASH;
    if (isVertex && !(settings.vertexApiKey || '').trim()) {
      return { engine: eng, missingVertexKey: true };
    }
    return { engine: eng, missingVertexKey: false };
  }

  // Port-based streaming bridge for ultrafast selection, full-page & summary streaming
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === 'zen-selection-stream') {
      handleSelectionPort(port);
    } else if (port.name === 'zen-page-stream') {
      handlePagePort(port);
    } else if (port.name === 'zen-summary-stream') {
      handleSummaryPort(port);
    }
  });

  function handleSummaryPort(port) {
    let activeController = null;
    let disconnected = false;

    const safePost = (msg) => {
      if (!disconnected) {
        try {
          port.postMessage(msg);
        } catch {
          disconnected = true;
        }
      }
    };

    port.onDisconnect.addListener(() => {
      disconnected = true;
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    });

    port.onMessage.addListener(async (msg) => {
      if (msg.type !== 'summarize') return;

      if (activeController) {
        activeController.abort();
      }
      activeController = new AbortController();
      const signal = activeController.signal;

      const summaryLang = msg.summaryLang || settings.summaryLang || 'en';
      const style = msg.style || settings.summaryStyle || 'keypoints';
      const question = (msg.question || '').trim();
      const runEngine =
        settings.engine === Shared.ENGINES.VERTEX_FLASH
          ? Shared.ENGINES.VERTEX_FLASH
          : Shared.ENGINES.VERTEX_FLASH_LITE;

      const cacheId = msg.cacheKey || msg.url || (msg.text || '').slice(0, 120);
      const cacheKeyText = `summary|${style}|${cacheId}`;

      if (!question && !msg.forceRefresh && settings.cacheEnabled) {
        const hit = cache.get(runEngine, summaryLang, settings.viTone, cacheKeyText);
        if (hit) {
          safePost({
            type: 'delta',
            chunk: hit,
            fullText: hit,
            engine: runEngine,
            summaryLang,
            style,
            cached: true,
          });
          safePost({
            type: 'done',
            fullText: hit,
            engine: runEngine,
            summaryLang,
            style,
            latencyMs: 0,
            cached: true,
          });
          return;
        }
      }

      const started = Date.now();
      try {
        const fullText = await Engines.streamVertexSummary({
          title: msg.title || '',
          url: msg.url || '',
          text: msg.text || '',
          targetLang: summaryLang,
          style,
          question,
          engine: runEngine,
          apiKey: settings.vertexApiKey,
          viTone: settings.viTone,
          signal,
          onDelta: (chunk, accumulated) => {
            safePost({
              type: 'delta',
              chunk,
              fullText: accumulated,
              engine: runEngine,
              summaryLang,
              style,
              cached: false,
            });
          },
        });

        if (!question && settings.cacheEnabled && fullText) {
          cache.set(runEngine, summaryLang, settings.viTone, cacheKeyText, fullText);
        }

        safePost({
          type: 'done',
          fullText,
          engine: runEngine,
          summaryLang,
          style,
          latencyMs: Date.now() - started,
          cached: false,
        });
      } catch (err) {
        if (err?.name === 'AbortError' || disconnected) return;
        safePost({
          type: 'error',
          message: err?.message || 'Summarization failed.',
        });
      }
    });
  }

  function handleSelectionPort(port) {
    let activeController = null;
    let disconnected = false;

    const safePost = (msg) => {
      if (!disconnected) {
        try {
          port.postMessage(msg);
        } catch {
          disconnected = true;
        }
      }
    };

    port.onDisconnect.addListener(() => {
      disconnected = true;
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    });

    port.onMessage.addListener(async (msg) => {
      if (msg.type !== 'translate') return;

      if (activeController) {
        activeController.abort();
      }
      activeController = new AbortController();
      const signal = activeController.signal;

      const text = (msg.text || '').trim();
      if (!text) {
        safePost({ type: 'error', message: 'No text selected.' });
        return;
      }

      const rawTarget = msg.targetLang || settings.targetLang;
      const resolvedTarget = Shared.resolveTargetLang(rawTarget, text);
      const { engine, missingVertexKey } = getEffectiveEngine(msg.engine);

      // If Vertex selected without a key, auto-fallback to Fast NMT with a gentle notice
      const runEngine = missingVertexKey ? Shared.ENGINES.FAST_NMT : engine;
      const fallbackNotice = missingVertexKey
        ? 'Using Fast Free NMT (add Vertex API key in Settings for Gemini 3.1)'
        : '';

      const started = Date.now();

      if (settings.cacheEnabled) {
        const cached = cache.get(runEngine, resolvedTarget, settings.viTone, text);
        if (cached) {
          safePost({
            type: 'delta',
            chunk: cached,
            fullText: cached,
            resolvedTarget,
            engine: runEngine,
            fallbackNotice,
            cached: true,
          });
          safePost({
            type: 'done',
            fullText: cached,
            resolvedTarget,
            engine: runEngine,
            fallbackNotice,
            latencyMs: 0,
            cached: true,
          });
          return;
        }
      }

      try {
        let finalTranslation = '';
        let detectedLang = '';

        if (
          runEngine === Shared.ENGINES.VERTEX_FLASH_LITE ||
          runEngine === Shared.ENGINES.VERTEX_FLASH
        ) {
          finalTranslation = await Engines.streamVertexSelection({
            text,
            context: msg.context || '',
            targetLang: resolvedTarget,
            engine: runEngine,
            apiKey: settings.vertexApiKey,
            viTone: settings.viTone,
            signal,
            onDelta: (chunk, fullText) => {
              safePost({
                type: 'delta',
                chunk,
                fullText,
                resolvedTarget,
                engine: runEngine,
                fallbackNotice,
                cached: false,
              });
            },
          });
        } else {
          const res = await Engines.streamFastNmtSelection({
            text,
            targetLang: resolvedTarget,
            signal,
            onDelta: (chunk, fullText, detected) => {
              detectedLang = detected || '';
              safePost({
                type: 'delta',
                chunk,
                fullText,
                resolvedTarget,
                detectedLang,
                engine: runEngine,
                fallbackNotice,
                cached: false,
              });
            },
          });
          finalTranslation = res.translated;
          detectedLang = res.detectedLang || '';
        }

        if (settings.cacheEnabled && finalTranslation) {
          cache.set(runEngine, resolvedTarget, settings.viTone, text, finalTranslation);
        }

        safePost({
          type: 'done',
          fullText: finalTranslation,
          resolvedTarget,
          detectedLang,
          engine: runEngine,
          fallbackNotice,
          latencyMs: Date.now() - started,
          cached: false,
        });
      } catch (err) {
        if (err?.name === 'AbortError' || disconnected) return;
        safePost({
          type: 'error',
          message: err?.message || 'Translation failed.',
        });
      }
    });
  }

  function handlePagePort(port) {
    let disconnected = false;
    const controllers = new Set();
    const queue = [];
    let activeWorkers = 0;

    const safePost = (msg) => {
      if (!disconnected) {
        try {
          port.postMessage(msg);
        } catch {
          disconnected = true;
        }
      }
    };

    const abortAll = () => {
      queue.length = 0;
      for (const ctrl of controllers) {
        ctrl.abort();
      }
      controllers.clear();
    };

    port.onDisconnect.addListener(() => {
      disconnected = true;
      abortAll();
    });

    function pumpQueue() {
      const maxConcurrency = Math.max(1, Math.min(8, Number(settings.concurrency) || 6));
      while (!disconnected && activeWorkers < maxConcurrency && queue.length > 0) {
        const job = queue.shift();
        activeWorkers++;
        runBatchJob(job).finally(() => {
          activeWorkers--;
          pumpQueue();
        });
      }
    }

    async function runBatchJob(job) {
      const { batchId, items, targetLang } = job;
      const { engine, missingVertexKey } = getEffectiveEngine();
      const runEngine = missingVertexKey ? Shared.ENGINES.FAST_NMT : engine;

      const uncached = [];
      for (const item of items) {
        if (settings.cacheEnabled) {
          const hit = cache.get(runEngine, targetLang, settings.viTone, item.text);
          if (hit) {
            safePost({ type: 'item', batchId, id: item.id, translated: hit, cached: true });
            continue;
          }
        }
        uncached.push(item);
      }

      if (!uncached.length) {
        safePost({ type: 'batchDone', batchId, engine: runEngine });
        return;
      }

      const controller = new AbortController();
      controllers.add(controller);

      const handleItem = (id, translated) => {
        if (disconnected) return;
        if (settings.cacheEnabled) {
          const orig = uncached.find((it) => it.id === id);
          if (orig) {
            cache.set(runEngine, targetLang, settings.viTone, orig.text, translated);
          }
        }
        safePost({ type: 'item', batchId, id, translated, cached: false });
      };

      try {
        if (
          runEngine === Shared.ENGINES.VERTEX_FLASH_LITE ||
          runEngine === Shared.ENGINES.VERTEX_FLASH
        ) {
          await Engines.streamVertexBatch({
            items: uncached,
            targetLang,
            engine: runEngine,
            apiKey: settings.vertexApiKey,
            viTone: settings.viTone,
            signal: controller.signal,
            onItem: handleItem,
          });
        } else {
          await Engines.streamFastNmtBatch({
            items: uncached,
            targetLang,
            signal: controller.signal,
            onItem: handleItem,
          });
        }
        safePost({
          type: 'batchDone',
          batchId,
          engine: runEngine,
          fallbackNotice: missingVertexKey
            ? 'Using Fast Free NMT (add Vertex API key in Settings for Gemini 3.1)'
            : '',
        });
      } catch (err) {
        if (err?.name === 'AbortError' || disconnected) return;
        safePost({
          type: 'batchError',
          batchId,
          message: err?.message || 'Batch translation error',
        });
      } finally {
        controllers.delete(controller);
      }
    }

    port.onMessage.addListener((msg) => {
      if (msg.type === 'cancel') {
        abortAll();
        return;
      }
      if (msg.type === 'translateBatch') {
        // Priority 0 batches go to the front of the queue (viewport-first!)
        if (msg.priority === 0) {
          queue.unshift(msg);
        } else {
          queue.push(msg);
        }
        pumpQueue();
      }
    });
  }

  // Standard RPC message handler (popup & content script coordination)
  browser.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || !msg.type) return undefined;

    switch (msg.type) {
      case 'GET_SETTINGS':
        return Promise.resolve({
          settings,
          cacheSize: cache.size,
        });

      case 'SAVE_SETTINGS':
        return saveSettings(msg.patch || {}).then((updated) => ({
          settings: updated,
          cacheSize: cache.size,
        }));

      case 'CLEAR_CACHE':
        cache.clear();
        return Promise.resolve({ cacheSize: 0 });

      case 'TEST_VERTEX':
        return Engines.testVertexConnection({
          apiKey: msg.apiKey ?? settings.vertexApiKey,
          engine: msg.engine ?? settings.engine,
        }).catch((err) => ({
          ok: false,
          error: err?.message || 'Connection failed',
        }));

      case 'REPORT_TAB_STATE': {
        const tabId = sender?.tab?.id;
        if (typeof tabId === 'number') {
          tabStates.set(tabId, {
            status: msg.status || 'idle',
            translatedCount: msg.translatedCount || 0,
            totalCount: msg.totalCount || 0,
            firstPaintMs: msg.firstPaintMs || null,
            resolvedTarget: msg.resolvedTarget || '',
            displayMode: msg.displayMode || settings.displayMode,
            engineUsed: msg.engineUsed || settings.engine,
          });
          updateTabBadge(tabId, msg.status);
        }
        return Promise.resolve({ ok: true });
      }

      case 'GET_TAB_STATE': {
        const tabId = msg.tabId;
        const state = tabStates.get(tabId) || {
          status: 'idle',
          translatedCount: 0,
          totalCount: 0,
          firstPaintMs: null,
          resolvedTarget: '',
          displayMode: settings.displayMode,
          engineUsed: settings.engine,
        };
        return Promise.resolve({
          state,
          settings,
          cacheSize: cache.size,
        });
      }

      case 'POPUP_ACTION': {
        const tabId = msg.tabId;
        if (typeof tabId !== 'number') return Promise.resolve({ ok: false, error: 'No active tab' });
        return sendToTabEnsureInjected(tabId, {
          type: msg.action,
          displayMode: msg.displayMode,
          targetLang: msg.targetLang,
          settings,
        })
          .then((res) => ({ ok: true, ...(res || {}) }))
          .catch((err) => ({
            ok: false,
            error: err?.message || 'Cannot translate this browser page (restricted URL).',
          }));
      }

      default:
        return undefined;
    }
  });

  loadSettings();
})();
