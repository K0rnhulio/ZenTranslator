(function (global) {
  'use strict';

  const Shared = global.ZenTranslateShared;

  const POPOVER_STYLES = `
    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
      color: #F4F4F8;
      pointer-events: none;
    }

    * {
      box-sizing: border-box;
    }

    .card {
      pointer-events: auto;
      position: fixed;
      width: min(410px, calc(100vw - 24px));
      max-height: min(440px, calc(100vh - 28px));
      display: flex;
      flex-direction: column;
      background: rgba(20, 20, 28, 0.95);
      backdrop-filter: blur(18px) saturate(140%);
      -webkit-backdrop-filter: blur(18px) saturate(140%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      box-shadow:
        0 18px 48px rgba(0, 0, 0, 0.55),
        0 0 0 1px rgba(142, 108, 255, 0.18);
      overflow: hidden;
      animation: zenPopIn 140ms cubic-bezier(0.16, 1, 0.3, 1);
      color: #F4F4F8;
    }

    @keyframes zenPopIn {
      from { opacity: 0; transform: translateY(6px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 12px;
      background: rgba(255, 255, 255, 0.04);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      cursor: grab;
      user-select: none;
    }

    .header:active {
      cursor: grabbing;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: linear-gradient(135deg, #FF7A59, #8E6CFF);
      flex-shrink: 0;
    }

    .dot.streaming {
      animation: zenPulse 0.9s infinite ease-in-out;
    }

    @keyframes zenPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.45); opacity: 0.55; }
    }

    .title {
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.01em;
      color: #E8E8F0;
      white-space: nowrap;
    }

    .badge {
      font-size: 10.5px;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(142, 108, 255, 0.18);
      color: #C7B8FF;
      white-space: nowrap;
    }

    .controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .lang-select {
      appearance: none;
      background: rgba(255, 255, 255, 0.08);
      color: #F4F4F8;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 7px;
      font-size: 11.5px;
      font-family: inherit;
      padding: 3px 8px;
      cursor: pointer;
      outline: none;
    }

    .lang-select:hover {
      background: rgba(255, 255, 255, 0.14);
    }

    .lang-select option {
      background: #1A1A24;
      color: #F4F4F8;
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: #A0A0B4;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 15px;
      line-height: 1;
      transition: background 120ms, color 120ms;
    }

    .icon-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #FFFFFF;
    }

    .body {
      padding: 13px 14px;
      overflow-y: auto;
      max-height: 285px;
      scrollbar-width: thin;
      scrollbar-color: rgba(255,255,255,0.2) transparent;
    }

    .translation {
      font-size: 14.5px;
      line-height: 1.56;
      color: #F8F8FC;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 0;
    }

    .cursor {
      display: inline-block;
      width: 2px;
      height: 14px;
      margin-left: 2px;
      vertical-align: -2px;
      background: #8E6CFF;
      animation: zenBlink 0.7s infinite;
    }

    @keyframes zenBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0; }
    }

    .shimmer {
      height: 14px;
      border-radius: 6px;
      background: linear-gradient(90deg, rgba(255,255,255,0.06) 25%, rgba(255,255,255,0.14) 50%, rgba(255,255,255,0.06) 75%);
      background-size: 200% 100%;
      animation: zenShimmer 1.1s infinite linear;
      margin-bottom: 8px;
    }

    .shimmer.short { width: 62%; margin-bottom: 0; }

    @keyframes zenShimmer {
      from { background-position: 200% 0; }
      to { background-position: -200% 0; }
    }

    .notice {
      margin-top: 8px;
      padding: 6px 9px;
      border-radius: 7px;
      background: rgba(255, 168, 76, 0.12);
      border: 1px solid rgba(255, 168, 76, 0.25);
      color: #FFCA8A;
      font-size: 11px;
      line-height: 1.35;
    }

    .error {
      color: #FF8686;
      font-size: 13px;
      line-height: 1.45;
    }

    .source-box {
      margin-top: 10px;
      padding-top: 9px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 12px;
      line-height: 1.45;
      color: #9A9AB0;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      background: rgba(255, 255, 255, 0.025);
    }

    .actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #E6E6F2;
      font-size: 11.5px;
      font-weight: 500;
      font-family: inherit;
      padding: 4px 9px;
      border-radius: 7px;
      cursor: pointer;
      transition: background 120ms, border-color 120ms, color 120ms;
    }

    .btn:hover {
      background: rgba(142, 108, 255, 0.22);
      border-color: rgba(142, 108, 255, 0.45);
      color: #FFFFFF;
    }

    .btn.active {
      background: rgba(16, 185, 129, 0.22);
      border-color: rgba(16, 185, 129, 0.45);
      color: #6EE7B7;
    }

    .meta {
      font-size: 11px;
      color: #8888A0;
      white-space: nowrap;
    }

    .fab {
      pointer-events: auto;
      position: fixed;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 10px;
      border-radius: 999px;
      background: rgba(20, 20, 28, 0.94);
      border: 1px solid rgba(142, 108, 255, 0.55);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      color: #F4F4F8;
      font-size: 12px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      animation: zenPopIn 110ms ease-out;
    }

    .fab:hover {
      background: linear-gradient(135deg, #FF7A59, #8E6CFF);
      border-color: transparent;
      color: #FFFFFF;
    }
  `;

  class SelectionPopover {
    constructor() {
      this.host = null;
      this.shadow = null;
      this.card = null;
      this.port = null;
      this.currentText = '';
      this.currentContext = '';
      this.currentTranslation = '';
      this.currentTargetLang = 'en';
      this.resolvedTarget = 'en';
      this.savedRange = null;
      this.savedEditable = null;
      this.isSpeaking = false;
      this.fabHost = null;

      this._onDocClick = this._onDocClick.bind(this);
      this._onKeyDown = this._onKeyDown.bind(this);
    }

    showSelectionFab(x, y, onClick) {
      this.hideSelectionFab();
      const host = document.createElement('div');
      host.setAttribute('data-zen-translate-ui', '1');
      const shadow = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = POPOVER_STYLES;
      const btn = document.createElement('button');
      btn.className = 'fab';
      btn.textContent = '⚡ Translate';

      const left = Math.max(10, Math.min(window.innerWidth - 115, x + 8));
      const top = Math.max(10, Math.min(window.innerHeight - 40, y + 12));
      btn.style.left = `${left}px`;
      btn.style.top = `${top}px`;

      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.hideSelectionFab();
        onClick();
      });

      shadow.appendChild(style);
      shadow.appendChild(btn);
      document.documentElement.appendChild(host);
      this.fabHost = host;
    }

    hideSelectionFab() {
      if (this.fabHost) {
        this.fabHost.remove();
        this.fabHost = null;
      }
    }

    open({ text, context, rect, fallbackPoint, targetLang, range, editable }) {
      this.close();
      this.hideSelectionFab();

      this.currentText = text;
      this.currentContext = context || '';
      this.currentTranslation = '';
      this.currentTargetLang = targetLang || 'en';
      this.savedRange = range || null;
      this.savedEditable = editable || null;

      this.host = document.createElement('div');
      this.host.id = 'zen-translate-popover-host';
      this.host.setAttribute('data-zen-translate-ui', '1');
      this.shadow = this.host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      style.textContent = POPOVER_STYLES;
      this.shadow.appendChild(style);

      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="header" id="drag-handle">
          <div class="brand">
            <span class="dot streaming" id="status-dot"></span>
            <span class="title">Zen Translate</span>
            <span class="badge" id="engine-badge">Streaming…</span>
          </div>
          <div class="controls">
            <select class="lang-select" id="lang-select" title="Target language"></select>
            <button class="icon-btn" id="close-btn" title="Close (Esc)">×</button>
          </div>
        </div>
        <div class="body" id="card-body">
          <div id="loading-shimmer">
            <div class="shimmer"></div>
            <div class="shimmer short"></div>
          </div>
          <p class="translation" id="translation-text" style="display:none;"></p>
          <div class="notice" id="notice-box" style="display:none;"></div>
          <div class="error" id="error-box" style="display:none;"></div>
          <div class="source-box" id="source-box" style="display:none;"></div>
        </div>
        <div class="footer">
          <div class="actions">
            <button class="btn" id="copy-btn" title="Copy translation">Copy</button>
            <button class="btn" id="listen-btn" title="Read aloud">Listen</button>
            <button class="btn" id="replace-btn" title="Replace selected text">Replace</button>
            <button class="btn" id="orig-btn" title="Show original">Original</button>
          </div>
          <span class="meta" id="meta-label">…</span>
        </div>
      `;

      this.shadow.appendChild(card);
      document.documentElement.appendChild(this.host);
      this.card = card;

      // Populate language dropdown
      const langSelect = this.shadow.getElementById('lang-select');
      for (const lang of Shared.LANGUAGES) {
        const opt = document.createElement('option');
        opt.value = lang.code;
        opt.textContent = lang.name;
        if (lang.code === this.currentTargetLang) opt.selected = true;
        langSelect.appendChild(opt);
      }

      this.shadow.getElementById('source-box').textContent = text;

      // Position smartly near selection or mouse pointer
      this._positionCard(rect, fallbackPoint);
      this._wireInteractions();

      document.addEventListener('mousedown', this._onDocClick, true);
      document.addEventListener('keydown', this._onKeyDown, true);

      this._startStream(this.currentTargetLang);
    }

    _positionCard(rect, fallbackPoint) {
      const cardW = Math.min(410, window.innerWidth - 24);
      const estH = 210;
      const margin = 12;

      let anchorX = window.innerWidth - cardW - 20;
      let anchorY = 24;

      if (rect && (rect.width > 0 || rect.height > 0)) {
        anchorX = rect.left;
        // Prefer below selection; flip above if not enough vertical room
        if (rect.bottom + 10 + estH <= window.innerHeight) {
          anchorY = rect.bottom + 10;
        } else if (rect.top - 10 - estH >= margin) {
          anchorY = rect.top - 10 - estH;
        } else {
          anchorY = Math.max(margin, window.innerHeight - estH - margin);
        }
      } else if (fallbackPoint) {
        anchorX = fallbackPoint.x + 8;
        anchorY = fallbackPoint.y + 12;
      }

      const clampedLeft = Math.max(margin, Math.min(window.innerWidth - cardW - margin, anchorX));
      const clampedTop = Math.max(margin, Math.min(window.innerHeight - 160, anchorY));

      this.card.style.left = `${Math.round(clampedLeft)}px`;
      this.card.style.top = `${Math.round(clampedTop)}px`;
    }

    _wireInteractions() {
      const closeBtn = this.shadow.getElementById('close-btn');
      const copyBtn = this.shadow.getElementById('copy-btn');
      const listenBtn = this.shadow.getElementById('listen-btn');
      const replaceBtn = this.shadow.getElementById('replace-btn');
      const origBtn = this.shadow.getElementById('orig-btn');
      const sourceBox = this.shadow.getElementById('source-box');
      const langSelect = this.shadow.getElementById('lang-select');
      const dragHandle = this.shadow.getElementById('drag-handle');

      closeBtn.addEventListener('click', () => this.close());

      langSelect.addEventListener('change', () => {
        this.currentTargetLang = langSelect.value;
        this._startStream(this.currentTargetLang);
      });

      copyBtn.addEventListener('click', async () => {
        if (!this.currentTranslation) return;
        try {
          await navigator.clipboard.writeText(this.currentTranslation);
          copyBtn.textContent = 'Copied ✓';
          copyBtn.classList.add('active');
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
            copyBtn.classList.remove('active');
          }, 1400);
        } catch {
          // Fallback copy
          const ta = document.createElement('textarea');
          ta.value = this.currentTranslation;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          copyBtn.textContent = 'Copied ✓';
          setTimeout(() => (copyBtn.textContent = 'Copy'), 1400);
        }
      });

      listenBtn.addEventListener('click', () => {
        if (!this.currentTranslation || !('speechSynthesis' in window)) return;
        if (this.isSpeaking) {
          window.speechSynthesis.cancel();
          this.isSpeaking = false;
          listenBtn.textContent = 'Listen';
          listenBtn.classList.remove('active');
          return;
        }
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(this.currentTranslation);
        utter.lang = this.resolvedTarget || 'en';
        utter.onend = () => {
          this.isSpeaking = false;
          listenBtn.textContent = 'Listen';
          listenBtn.classList.remove('active');
        };
        utter.onerror = () => {
          this.isSpeaking = false;
          listenBtn.textContent = 'Listen';
          listenBtn.classList.remove('active');
        };
        this.isSpeaking = true;
        listenBtn.textContent = 'Stop';
        listenBtn.classList.add('active');
        window.speechSynthesis.speak(utter);
      });

      replaceBtn.addEventListener('click', () => {
        if (!this.currentTranslation) return;
        const ok = this._replaceSelection(this.currentTranslation);
        if (ok) {
          replaceBtn.textContent = 'Replaced ✓';
          replaceBtn.classList.add('active');
          setTimeout(() => this.close(), 500);
        }
      });

      origBtn.addEventListener('click', () => {
        const visible = sourceBox.style.display !== 'none';
        sourceBox.style.display = visible ? 'none' : 'block';
        origBtn.classList.toggle('active', !visible);
      });

      // Dragging support
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origLeft = 0;
      let origTop = 0;

      dragHandle.addEventListener('mousedown', (e) => {
        if (e.target.closest('select, button')) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const rect = this.card.getBoundingClientRect();
        origLeft = rect.left;
        origTop = rect.top;
        e.preventDefault();
      });

      const onMove = (e) => {
        if (!dragging || !this.card) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const left = Math.max(6, Math.min(window.innerWidth - 100, origLeft + dx));
        const top = Math.max(6, Math.min(window.innerHeight - 60, origTop + dy));
        this.card.style.left = `${left}px`;
        this.card.style.top = `${top}px`;
      };

      const onUp = () => {
        dragging = false;
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      this._cleanupDrag = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
    }

    _replaceSelection(replacement) {
      // Case 1: Input or Textarea
      if (this.savedEditable && this.savedEditable.el && this.savedEditable.el.isConnected) {
        const { el, start, end } = this.savedEditable;
        el.focus();
        el.setRangeText(replacement, start, end, 'end');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      // Case 2: Standard DOM selection range
      if (this.savedRange) {
        try {
          const range = this.savedRange;
          range.deleteContents();
          range.insertNode(document.createTextNode(replacement));
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }

    _startStream(targetLang) {
      if (this.port) {
        try {
          this.port.disconnect();
        } catch {}
        this.port = null;
      }

      const shimmer = this.shadow.getElementById('loading-shimmer');
      const trEl = this.shadow.getElementById('translation-text');
      const errEl = this.shadow.getElementById('error-box');
      const noticeEl = this.shadow.getElementById('notice-box');
      const dot = this.shadow.getElementById('status-dot');
      const badge = this.shadow.getElementById('engine-badge');
      const meta = this.shadow.getElementById('meta-label');

      shimmer.style.display = 'block';
      trEl.style.display = 'none';
      trEl.textContent = '';
      errEl.style.display = 'none';
      noticeEl.style.display = 'none';
      dot.classList.add('streaming');
      badge.textContent = 'Translating…';
      meta.textContent = '…';
      this.currentTranslation = '';

      const port = browser.runtime.connect({ name: 'zen-selection-stream' });
      this.port = port;

      const formatEngineName = (eng) => {
        if (eng === Shared.ENGINES.VERTEX_FLASH_LITE) return 'Gemini 3.1';
        if (eng === Shared.ENGINES.VERTEX_FLASH) return 'Gemini 3.5';
        return 'Fast NMT';
      };

      port.onMessage.addListener((msg) => {
        if (!this.shadow) return;

        if (msg.type === 'delta') {
          shimmer.style.display = 'none';
          trEl.style.display = 'block';
          this.currentTranslation = msg.fullText;
          this.resolvedTarget = msg.resolvedTarget || targetLang;
          trEl.textContent = msg.fullText;

          const cursor = document.createElement('span');
          cursor.className = 'cursor';
          trEl.appendChild(cursor);

          badge.textContent = `${formatEngineName(msg.engine)} · ${Shared.getLanguageShort(this.resolvedTarget)}`;
          if (msg.fallbackNotice) {
            noticeEl.textContent = msg.fallbackNotice;
            noticeEl.style.display = 'block';
          }
        } else if (msg.type === 'done') {
          shimmer.style.display = 'none';
          trEl.style.display = 'block';
          dot.classList.remove('streaming');
          this.currentTranslation = msg.fullText || this.currentTranslation;
          this.resolvedTarget = msg.resolvedTarget || targetLang;
          trEl.textContent = this.currentTranslation;
          badge.textContent = `${formatEngineName(msg.engine)} · ${Shared.getLanguageShort(this.resolvedTarget)}`;
          meta.textContent = msg.cached ? 'Instant (cached)' : `${msg.latencyMs} ms`;
          if (msg.fallbackNotice) {
            noticeEl.textContent = msg.fallbackNotice;
            noticeEl.style.display = 'block';
          }
        } else if (msg.type === 'error') {
          shimmer.style.display = 'none';
          dot.classList.remove('streaming');
          errEl.textContent = msg.message || 'Translation failed.';
          errEl.style.display = 'block';
          badge.textContent = 'Error';
          meta.textContent = 'Failed';
        }
      });

      port.postMessage({
        type: 'translate',
        text: this.currentText,
        context: this.currentContext,
        targetLang,
      });
    }

    _onDocClick(e) {
      if (!this.host) return;
      if (e.target === this.host || this.host.contains(e.target)) return;
      this.close();
    }

    _onKeyDown(e) {
      if (e.key === 'Escape') {
        this.close();
      }
    }

    close() {
      if (this.port) {
        try {
          this.port.disconnect();
        } catch {}
        this.port = null;
      }
      if (this.isSpeaking && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        this.isSpeaking = false;
      }
      if (this._cleanupDrag) {
        this._cleanupDrag();
        this._cleanupDrag = null;
      }
      document.removeEventListener('mousedown', this._onDocClick, true);
      document.removeEventListener('keydown', this._onKeyDown, true);
      if (this.host) {
        this.host.remove();
        this.host = null;
        this.shadow = null;
        this.card = null;
      }
    }
  }

  global.ZenTranslatePopover = SelectionPopover;
})(typeof globalThis !== 'undefined' ? globalThis : window);
