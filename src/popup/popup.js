(function () {
  'use strict';

  const Shared = globalThis.ZenTranslateShared;

  let activeTabId = null;
  let currentSettings = { ...Shared.DEFAULT_SETTINGS };
  let currentTabState = { status: 'idle' };

  const el = {
    tabs: document.querySelectorAll('.tab'),
    panels: {
      main: document.getElementById('panel-main'),
      settings: document.getElementById('panel-settings'),
    },
    enginePill: document.getElementById('engine-pill'),
    btnFullPage: document.getElementById('btn-full-page'),
    btnSummarize: document.getElementById('btn-summarize'),
    btnSummarizeText: document.getElementById('btn-summarize-text'),
    ctaIcon: document.getElementById('cta-icon'),
    ctaText: document.getElementById('cta-text'),
    statusRow: document.getElementById('status-row'),
    statusDot: document.getElementById('status-dot'),
    statusText: document.getElementById('status-text'),
    errorBanner: document.getElementById('error-banner'),
    targetLang: document.getElementById('target-lang'),
    summaryLang: document.getElementById('summary-lang'),
    displayButtons: document.querySelectorAll('#display-mode-group .seg'),
    engineSelect: document.getElementById('engine-select'),
    vertexKey: document.getElementById('vertex-key'),
    toggleKeyVis: document.getElementById('toggle-key-vis'),
    btnTestKey: document.getElementById('btn-test-key'),
    testResult: document.getElementById('test-result'),
    viTone: document.getElementById('vi-tone'),
    concurrency: document.getElementById('concurrency'),
    concurrencyVal: document.getElementById('concurrency-val'),
    chkDynamic: document.getElementById('chk-dynamic'),
    chkFab: document.getElementById('chk-fab'),
    chkCache: document.getElementById('chk-cache'),
    cacheInfo: document.getElementById('cache-info'),
    btnClearCache: document.getElementById('btn-clear-cache'),
  };

  // Populate languages
  for (const lang of Shared.LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = lang.code;
    opt.textContent = `${lang.name} — ${lang.native}`;
    el.targetLang.appendChild(opt);

    if (lang.code !== 'auto-en-vi') {
      const sOpt = document.createElement('option');
      sOpt.value = lang.code;
      sOpt.textContent = `${lang.name} — ${lang.native}`;
      el.summaryLang.appendChild(sOpt);
    }
  }

  // Tab switching
  el.tabs.forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      el.tabs.forEach((b) => b.classList.toggle('active', b === tabBtn));
      Object.entries(el.panels).forEach(([k, p]) => p.classList.toggle('active', k === target));
    });
  });

  function engineDisplayLabel(settings) {
    const hasKey = Boolean((settings.vertexApiKey || '').trim());
    if (settings.engine === Shared.ENGINES.VERTEX_FLASH_LITE) {
      return hasKey ? 'Vertex · Gemini 3.1 Flash Lite' : 'Fast NMT (add Vertex key)';
    }
    if (settings.engine === Shared.ENGINES.VERTEX_FLASH) {
      return hasKey ? 'Vertex · Gemini 3.5 Flash' : 'Fast NMT (add Vertex key)';
    }
    return 'Fast Free NMT (~150 ms)';
  }

  function renderUI(cacheSize = 0) {
    el.enginePill.textContent = engineDisplayLabel(currentSettings);
    el.targetLang.value = currentSettings.targetLang;
    const sumLang = currentSettings.summaryLang || 'en';
    el.summaryLang.value = sumLang;
    el.btnSummarizeText.textContent = `Summarize Page (${Shared.getLanguageName(sumLang)})`;
    el.engineSelect.value = currentSettings.engine;
    el.vertexKey.value = currentSettings.vertexApiKey || '';
    el.viTone.value = currentSettings.viTone || 'natural';
    el.concurrency.value = String(currentSettings.concurrency || 6);
    el.concurrencyVal.textContent = String(currentSettings.concurrency || 6);
    el.chkDynamic.checked = Boolean(currentSettings.observeDynamic);
    el.chkFab.checked = Boolean(currentSettings.showSelectionFab);
    el.chkCache.checked = Boolean(currentSettings.cacheEnabled);
    el.cacheInfo.textContent = `${cacheSize} cached phrase${cacheSize === 1 ? '' : 's'}`;

    el.displayButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === currentSettings.displayMode);
    });

    const isActive = currentTabState.status !== 'idle';
    el.btnFullPage.classList.toggle('restore', isActive);
    el.ctaIcon.textContent = isActive ? '↺' : '⚡';
    el.ctaText.textContent = isActive ? 'Restore Original Website' : 'Translate Full Website';

    if (isActive) {
      el.statusRow.style.display = 'flex';
      const busy = currentTabState.status === 'translating';
      el.statusDot.classList.toggle('busy', busy);
      const lang = Shared.getLanguageShort(currentTabState.resolvedTarget || currentSettings.targetLang);
      const ms = currentTabState.firstPaintMs !== null ? ` · First paint ${currentTabState.firstPaintMs} ms` : '';
      el.statusText.textContent = busy
        ? `Translating → ${lang} (${currentTabState.translatedCount}/${currentTabState.totalCount})…`
        : `Translated → ${lang} (${currentTabState.translatedCount} blocks)${ms}`;
    } else {
      el.statusRow.style.display = 'none';
    }
  }

  function showError(msg) {
    if (!msg) {
      el.errorBanner.style.display = 'none';
      return;
    }
    el.errorBanner.textContent = msg;
    el.errorBanner.style.display = 'block';
  }

  async function savePatch(patch) {
    const res = await browser.runtime.sendMessage({ type: 'SAVE_SETTINGS', patch });
    if (res?.settings) {
      currentSettings = res.settings;
      renderUI(res.cacheSize || 0);
    }
  }

  async function init() {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    activeTabId = tabs[0]?.id ?? null;

    const res = await browser.runtime.sendMessage({
      type: 'GET_TAB_STATE',
      tabId: activeTabId,
    });
    if (res?.settings) currentSettings = res.settings;
    if (res?.state) currentTabState = res.state;
    renderUI(res?.cacheSize || 0);
  }

  // Primary full-page translate / restore button
  el.btnFullPage.addEventListener('click', async () => {
    showError('');
    if (activeTabId === null) return;

    const action = currentTabState.status !== 'idle' ? 'RESTORE_FULL_PAGE' : 'START_FULL_PAGE';
    const res = await browser.runtime.sendMessage({
      type: 'POPUP_ACTION',
      tabId: activeTabId,
      action,
      targetLang: currentSettings.targetLang,
      displayMode: currentSettings.displayMode,
    });

    if (!res?.ok) {
      showError(res?.error || 'Cannot translate this tab.');
      return;
    }
    if (res.state) {
      currentTabState = res.state;
      renderUI();
    }
    // Close popup swiftly on start so user watches the page stream live!
    if (action === 'START_FULL_PAGE') {
      setTimeout(() => window.close(), 120);
    }
  });

  // Summarize full page button
  el.btnSummarize.addEventListener('click', async () => {
    showError('');
    if (activeTabId === null) return;
    if (!(currentSettings.vertexApiKey || '').trim()) {
      // Switch straight to Settings so user can paste their Vertex API key
      el.tabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === 'settings'));
      el.panels.main.classList.remove('active');
      el.panels.settings.classList.add('active');
      el.testResult.className = 'hint err';
      el.testResult.textContent = 'Paste your Vertex AI API key (AQ...) to use Summarize.';
      el.vertexKey.focus();
      return;
    }

    const res = await browser.runtime.sendMessage({
      type: 'POPUP_ACTION',
      tabId: activeTabId,
      action: 'SUMMARIZE_PAGE',
    });

    if (!res?.ok) {
      showError(res?.error || 'Cannot summarize this tab.');
      return;
    }
    setTimeout(() => window.close(), 100);
  });

  // Target language change
  el.targetLang.addEventListener('change', async () => {
    await savePatch({ targetLang: el.targetLang.value });
    if (activeTabId !== null && currentTabState.status !== 'idle') {
      await browser.runtime.sendMessage({
        type: 'POPUP_ACTION',
        tabId: activeTabId,
        action: 'START_FULL_PAGE',
        targetLang: currentSettings.targetLang,
        displayMode: currentSettings.displayMode,
      });
    }
  });

  // Display mode toggle
  el.displayButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.mode;
      await savePatch({ displayMode: mode });
      if (activeTabId !== null && currentTabState.status !== 'idle') {
        await browser.runtime.sendMessage({
          type: 'POPUP_ACTION',
          tabId: activeTabId,
          action: 'SET_DISPLAY_MODE',
          displayMode: mode,
        });
      }
    });
  });

  // Settings listeners
  el.engineSelect.addEventListener('change', () => {
    savePatch({ engine: el.engineSelect.value });
  });

  let keyTimer = null;
  el.vertexKey.addEventListener('input', () => {
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => {
      savePatch({ vertexApiKey: el.vertexKey.value.trim() });
    }, 250);
  });

  el.toggleKeyVis.addEventListener('click', () => {
    const isPwd = el.vertexKey.type === 'password';
    el.vertexKey.type = isPwd ? 'text' : 'password';
    el.toggleKeyVis.textContent = isPwd ? 'Hide' : 'Show';
  });

  el.btnTestKey.addEventListener('click', async () => {
    const key = el.vertexKey.value.trim();
    if (!key) {
      el.testResult.className = 'hint err';
      el.testResult.textContent = 'Paste your Vertex AI API key (AQ...) first.';
      return;
    }
    await savePatch({ vertexApiKey: key });
    el.btnTestKey.disabled = true;
    el.btnTestKey.textContent = '…';
    el.testResult.className = 'hint';
    el.testResult.textContent = 'Testing Vertex AI SSE stream…';

    const res = await browser.runtime.sendMessage({
      type: 'TEST_VERTEX',
      apiKey: key,
      engine: el.engineSelect.value === Shared.ENGINES.VERTEX_FLASH
        ? Shared.ENGINES.VERTEX_FLASH
        : Shared.ENGINES.VERTEX_FLASH_LITE,
    });

    el.btnTestKey.disabled = false;
    el.btnTestKey.textContent = 'Test';

    if (res?.ok) {
      el.testResult.className = 'hint ok';
      el.testResult.textContent = `Connected in ${res.latencyMs} ms — "${res.sample}"`;
    } else {
      el.testResult.className = 'hint err';
      el.testResult.textContent = res?.error || 'Connection failed.';
    }
  });

  el.summaryLang.addEventListener('change', () => savePatch({ summaryLang: el.summaryLang.value }));
  el.viTone.addEventListener('change', () => savePatch({ viTone: el.viTone.value }));
  el.concurrency.addEventListener('input', () => {
    el.concurrencyVal.textContent = el.concurrency.value;
  });
  el.concurrency.addEventListener('change', () => {
    savePatch({ concurrency: Number(el.concurrency.value) });
  });
  el.chkDynamic.addEventListener('change', () => savePatch({ observeDynamic: el.chkDynamic.checked }));
  el.chkFab.addEventListener('change', () => savePatch({ showSelectionFab: el.chkFab.checked }));
  el.chkCache.addEventListener('change', () => savePatch({ cacheEnabled: el.chkCache.checked }));

  el.btnClearCache.addEventListener('click', async () => {
    const res = await browser.runtime.sendMessage({ type: 'CLEAR_CACHE' });
    renderUI(res?.cacheSize || 0);
  });

  init();
})();
