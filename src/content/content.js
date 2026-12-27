(function () {
  'use strict';

  if (window.__ZEN_TRANSLATE_CONTENT_LOADED__) return;
  window.__ZEN_TRANSLATE_CONTENT_LOADED__ = true;

  const Shared = globalThis.ZenTranslateShared;
  const { extractArticleContent } = globalThis.ZenTranslateDom;
  const Popover = new globalThis.ZenTranslatePopover();
  const Summarizer = new globalThis.ZenTranslateSummarizer();
  const Page = new globalThis.ZenTranslatePage();

  let currentSettings = { ...Shared.DEFAULT_SETTINGS };
  let lastPointer = { x: 120, y: 120 };

  // Track pointer position for rock-solid popover placement on right-click
  document.addEventListener(
    'contextmenu',
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
    },
    true,
  );

  // Load initial settings for optional floating selection FAB
  browser.runtime
    .sendMessage({ type: 'GET_SETTINGS' })
    .then((res) => {
      if (res?.settings) {
        currentSettings = { ...Shared.DEFAULT_SETTINGS, ...res.settings };
      }
    })
    .catch(() => {});

  // Optional mini selection translate pill on mouseup (disabled by default; toggle in Settings)
  document.addEventListener('mouseup', (e) => {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('[data-zen-translate-ui]')) return;

    if (!currentSettings.showSelectionFab) {
      Popover.hideSelectionFab();
      return;
    }

    setTimeout(() => {
      const selInfo = captureSelection();
      if (selInfo.text && selInfo.text.length >= 2 && selInfo.text.length <= 2000) {
        Popover.showSelectionFab(e.clientX, e.clientY, () => {
          triggerSelectionTranslate(selInfo.text, currentSettings);
        });
      } else {
        Popover.hideSelectionFab();
      }
    }, 10);
  });

  document.addEventListener('mousedown', (e) => {
    if (e.target && e.target.closest && e.target.closest('[data-zen-translate-ui]')) return;
    Popover.hideSelectionFab();
  });

  function captureSelection(fallbackSelectionText = '') {
    // 1. Check active input / textarea selection
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'TEXTAREA' ||
        (active.tagName === 'INPUT' &&
          /^(text|search|url|tel|email|password)$/i.test(active.type || 'text')))
    ) {
      const start = active.selectionStart;
      const end = active.selectionEnd;
      if (typeof start === 'number' && typeof end === 'number' && end > start) {
        const text = active.value.slice(start, end).trim();
        if (text) {
          return {
            text,
            context: active.value.slice(Math.max(0, start - 120), Math.min(active.value.length, end + 120)),
            rect: active.getBoundingClientRect(),
            range: null,
            editable: { el: active, start, end },
          };
        }
      }
    }

    // 2. Standard DOM window selection
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const text = sel.toString().trim();
      if (text) {
        const range = sel.getRangeAt(0).cloneRange();
        const rect = range.getBoundingClientRect();
        let context = '';
        const container = range.commonAncestorContainer;
        const blockEl =
          container.nodeType === Node.ELEMENT_NODE
            ? container.closest('p, li, td, blockquote, article, div')
            : container.parentElement?.closest('p, li, td, blockquote, article, div');
        if (blockEl) {
          const fullBlock = (blockEl.innerText || blockEl.textContent || '').trim();
          if (fullBlock.length > text.length && fullBlock.length <= 1200) {
            context = fullBlock;
          }
        }
        return { text, context, rect, range, editable: null };
      }
    }

    // 3. Fallback to Firefox contextMenus info.selectionText (e.g. inside cross-origin iframe)
    const fallback = (fallbackSelectionText || '').trim();
    return {
      text: fallback,
      context: '',
      rect: null,
      range: null,
      editable: null,
    };
  }

  function triggerSelectionTranslate(fallbackText, settingsOverride) {
    if (settingsOverride) {
      currentSettings = { ...currentSettings, ...settingsOverride };
    }
    const sel = captureSelection(fallbackText);
    if (!sel.text) return;

    Popover.open({
      text: sel.text,
      context: sel.context,
      rect: sel.rect,
      fallbackPoint: lastPointer,
      targetLang: currentSettings.targetLang,
      range: sel.range,
      editable: sel.editable,
    });
  }

  window.addEventListener('zen-translate-request-summary', () => {
    const article = extractArticleContent(24000);
    Summarizer.open({
      article,
      summaryLang: currentSettings.summaryLang || 'en',
      style: currentSettings.summaryStyle || 'keypoints',
    });
  });

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return undefined;

    if (msg.settings) {
      currentSettings = { ...currentSettings, ...msg.settings };
    }

    switch (msg.type) {
      case 'TRANSLATE_SELECTION':
        triggerSelectionTranslate(msg.selectionText || '', msg.settings);
        return Promise.resolve({ ok: true });

      case 'SUMMARIZE_PAGE': {
        const article = extractArticleContent(24000);
        Summarizer.open({
          article,
          summaryLang: msg.summaryLang || currentSettings.summaryLang || 'en',
          style: msg.summaryStyle || currentSettings.summaryStyle || 'keypoints',
        });
        return Promise.resolve({ ok: true });
      }

      case 'SUMMARIZE_SELECTION': {
        const sel = captureSelection(msg.selectionText || '');
        const text = sel.text;
        if (!text) return Promise.resolve({ ok: false, error: 'No text selected.' });
        const wordCount = (text.match(/\S+/g) || []).length;
        Summarizer.open({
          article: {
            title: document.title || 'Selected Text',
            url: window.location.href,
            text,
            wordCount,
            readMinutes: Math.max(1, Math.round(wordCount / 220)),
            isSelection: true,
          },
          summaryLang: msg.summaryLang || currentSettings.summaryLang || 'en',
          style: msg.summaryStyle || currentSettings.summaryStyle || 'keypoints',
        });
        return Promise.resolve({ ok: true });
      }

      case 'TOGGLE_FULL_PAGE':
        return Promise.resolve({ ok: true, state: Page.toggle(currentSettings) });

      case 'START_FULL_PAGE':
        if (msg.targetLang) currentSettings.targetLang = msg.targetLang;
        if (msg.displayMode) currentSettings.displayMode = msg.displayMode;
        Page.start(currentSettings);
        return Promise.resolve({ ok: true, state: Page.getState() });

      case 'RESTORE_FULL_PAGE':
        Page.restore();
        return Promise.resolve({ ok: true, state: Page.getState() });

      case 'SET_DISPLAY_MODE':
        if (msg.displayMode) {
          currentSettings.displayMode = msg.displayMode;
          Page.setDisplayMode(msg.displayMode);
        }
        return Promise.resolve({ ok: true, state: Page.getState() });

      case 'GET_PAGE_STATE':
        return Promise.resolve({ ok: true, state: Page.getState() });

      default:
        return undefined;
    }
  });
})();
