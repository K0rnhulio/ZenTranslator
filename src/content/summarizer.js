(function (global) {
  'use strict';

  const Shared = global.ZenTranslateShared;

  const DRAWER_STYLES = `
    :host {
      all: initial;
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
      color: #F4F4F8;
      pointer-events: none;
    }

    * { box-sizing: border-box; }

    .drawer {
      pointer-events: auto;
      position: fixed;
      top: 14px;
      right: 14px;
      bottom: 14px;
      width: min(440px, calc(100vw - 28px));
      display: flex;
      flex-direction: column;
      background: rgba(18, 18, 25, 0.96);
      backdrop-filter: blur(20px) saturate(145%);
      -webkit-backdrop-filter: blur(20px) saturate(145%);
      border: 1px solid rgba(255, 255, 255, 0.13);
      border-radius: 16px;
      box-shadow:
        0 24px 64px rgba(0, 0, 0, 0.62),
        0 0 0 1px rgba(142, 108, 255, 0.2);
      overflow: hidden;
      animation: zenSlideIn 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    @keyframes zenSlideIn {
      from { opacity: 0; transform: translateX(24px); }
      to { opacity: 1; transform: translateX(0); }
    }

    .header {
      padding: 13px 15px 11px;
      background: linear-gradient(180deg, rgba(142, 108, 255, 0.1), rgba(255, 255, 255, 0.02));
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .header-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: linear-gradient(135deg, #FF7A59, #8E6CFF);
      flex-shrink: 0;
    }

    .dot.streaming {
      animation: zenPulse 0.9s infinite ease-in-out;
    }

    @keyframes zenPulse {
      0%, 100% { transform: scale(1); opacity: 1; }
      50% { transform: scale(1.45); opacity: 0.5; }
    }

    .title {
      font-size: 13.5px;
      font-weight: 700;
      color: #FFFFFF;
      white-space: nowrap;
    }

    .badge {
      font-size: 10.5px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(142, 108, 255, 0.2);
      color: #CFC2FF;
      white-space: nowrap;
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: #A0A0B8;
      width: 26px;
      height: 26px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 17px;
      line-height: 1;
      transition: background 120ms, color 120ms;
    }

    .icon-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: #FFFFFF;
    }

    .article-meta {
      font-size: 11.5px;
      color: #A4A4BC;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .style-pills {
      display: flex;
      gap: 4px;
      background: rgba(255, 255, 255, 0.05);
      padding: 2px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .pill {
      background: transparent;
      border: none;
      color: #A6A6BC;
      font-size: 11.5px;
      font-weight: 600;
      font-family: inherit;
      padding: 4px 9px;
      border-radius: 6px;
      cursor: pointer;
      transition: background 120ms, color 120ms;
    }

    .pill:hover {
      color: #FFFFFF;
    }

    .pill.active {
      background: rgba(142, 108, 255, 0.3);
      color: #FFFFFF;
    }

    .lang-select {
      appearance: none;
      background: rgba(255, 255, 255, 0.08);
      color: #F4F4F8;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 7px;
      font-size: 11.5px;
      font-family: inherit;
      padding: 4px 8px;
      cursor: pointer;
      outline: none;
      max-width: 125px;
    }

    .lang-select option {
      background: #1A1A24;
      color: #F4F4F8;
    }

    .content {
      flex: 1;
      overflow-y: auto;
      padding: 15px 16px;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
    }

    .shimmer {
      height: 13px;
      border-radius: 6px;
      background: linear-gradient(90deg, rgba(255,255,255,0.06) 25%, rgba(255,255,255,0.14) 50%, rgba(255,255,255,0.06) 75%);
      background-size: 200% 100%;
      animation: zenShimmer 1.1s infinite linear;
      margin-bottom: 10px;
    }
    .shimmer.w85 { width: 85%; }
    .shimmer.w60 { width: 60%; }

    @keyframes zenShimmer {
      from { background-position: 200% 0; }
      to { background-position: -200% 0; }
    }

    .md {
      font-size: 13.8px;
      line-height: 1.6;
      color: #ECECF5;
    }

    .md h2, .md h3 {
      margin: 14px 0 6px;
      font-size: 13.5px;
      font-weight: 700;
      color: #CFC2FF;
      letter-spacing: 0.01em;
    }

    .md h2:first-child, .md h3:first-child {
      margin-top: 0;
    }

    .md p {
      margin: 0 0 10px;
    }

    .md ul {
      margin: 0 0 12px;
      padding-left: 18px;
    }

    .md li {
      margin-bottom: 7px;
      padding-left: 2px;
    }

    .md li::marker {
      color: #FF8A65;
    }

    .md strong {
      color: #FFFFFF;
      font-weight: 650;
    }

    .md code {
      background: rgba(255, 255, 255, 0.08);
      padding: 1px 5px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 12px;
      color: #E2D9FF;
    }

    .qa-section {
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .qa-question {
      font-size: 12px;
      font-weight: 600;
      color: #FF9E80;
      margin-bottom: 6px;
    }

    .error {
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(248, 113, 113, 0.12);
      border: 1px solid rgba(248, 113, 113, 0.3);
      color: #FCA5A5;
      font-size: 12.5px;
      line-height: 1.45;
    }

    .ask-bar {
      display: flex;
      gap: 6px;
      padding: 10px 13px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.025);
    }

    .ask-input {
      flex: 1;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.11);
      border-radius: 9px;
      padding: 7px 10px;
      color: #F4F4F8;
      font-size: 12.5px;
      font-family: inherit;
      outline: none;
    }

    .ask-input:focus {
      border-color: rgba(142, 108, 255, 0.65);
    }

    .ask-input::placeholder {
      color: #84849C;
    }

    .ask-send {
      background: linear-gradient(135deg, #FF7A59, #8E6CFF);
      border: none;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 650;
      font-family: inherit;
      padding: 0 12px;
      border-radius: 9px;
      cursor: pointer;
      white-space: nowrap;
    }

    .ask-send:hover {
      filter: brightness(1.08);
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 13px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.03);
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
      transition: background 120ms, border-color 120ms;
    }

    .btn:hover {
      background: rgba(142, 108, 255, 0.24);
      border-color: rgba(142, 108, 255, 0.45);
    }

    .btn.active {
      background: rgba(16, 185, 129, 0.22);
      border-color: rgba(16, 185, 129, 0.45);
      color: #6EE7B7;
    }

    .meta {
      font-size: 11px;
      color: #8888A2;
      white-space: nowrap;
    }
  `;

  /**
   * Safe inline markdown formatter (bold, italic, inline code) using DOM nodes only.
   */
  function appendInlineMarkdown(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      const tok = match[0];
      if (tok.startsWith('**') && tok.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = tok.slice(2, -2);
        parent.appendChild(strong);
      } else if (tok.startsWith('`') && tok.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = tok.slice(1, -1);
        parent.appendChild(code);
      } else if (tok.startsWith('*') && tok.endsWith('*')) {
        const em = document.createElement('em');
        em.textContent = tok.slice(1, -1);
        parent.appendChild(em);
      }
      last = match.index + tok.length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  /**
   * Renders clean markdown (headings, bullets, paragraphs, bold/italic/code) safely into `container`.
   */
  function renderSafeMarkdown(container, markdown) {
    container.textContent = '';
    const lines = String(markdown || '').split(/\r?\n/);
    let currentList = null;

    const flushList = () => {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }

      const hMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) {
        flushList();
        const h = document.createElement('h3');
        appendInlineMarkdown(h, hMatch[1]);
        container.appendChild(h);
        continue;
      }

      const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
      if (bulletMatch) {
        if (!currentList) {
          currentList = document.createElement('ul');
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, bulletMatch[1]);
        currentList.appendChild(li);
        continue;
      }

      flushList();
      const p = document.createElement('p');
      appendInlineMarkdown(p, line);
      container.appendChild(p);
    }

    flushList();
  }

  class SummaryDrawer {
    constructor() {
      this.host = null;
      this.shadow = null;
      this.port = null;
      this.article = null;
      this.summaryLang = 'en';
      this.style = 'keypoints';
      this.currentMarkdown = '';
      this.isSpeaking = false;
      this._onKeyDown = this._onKeyDown.bind(this);
    }

    open({ article, summaryLang, style }) {
      this.close();

      this.article = article;
      this.summaryLang = summaryLang || 'en';
      this.style = style || 'keypoints';
      this.currentMarkdown = '';

      this.host = document.createElement('div');
      this.host.id = 'zen-summary-panel-host';
      this.host.setAttribute('data-zen-translate-ui', '1');
      this.shadow = this.host.attachShadow({ mode: 'open' });

      const styleEl = document.createElement('style');
      styleEl.textContent = DRAWER_STYLES;
      this.shadow.appendChild(styleEl);

      const drawer = document.createElement('div');
      drawer.className = 'drawer';
      drawer.innerHTML = `
        <div class="header">
          <div class="header-top">
            <div class="brand">
              <span class="dot streaming" id="sum-dot"></span>
              <span class="title">Zen Summary</span>
              <span class="badge" id="sum-badge">Reading…</span>
            </div>
            <button class="icon-btn" id="sum-close" title="Close (Esc)">×</button>
          </div>
          <div class="article-meta" id="sum-meta"></div>
          <div class="toolbar">
            <div class="style-pills" id="style-pills">
              <button class="pill" data-style="tldr">TL;DR</button>
              <button class="pill" data-style="keypoints">Key Points</button>
              <button class="pill" data-style="detailed">Detailed</button>
            </div>
            <select class="lang-select" id="sum-lang" title="Summary language"></select>
          </div>
        </div>
        <div class="content" id="sum-scroll">
          <div id="sum-shimmer">
            <div class="shimmer"></div>
            <div class="shimmer w85"></div>
            <div class="shimmer"></div>
            <div class="shimmer w60"></div>
          </div>
          <div class="md" id="sum-body" style="display:none;"></div>
          <div id="qa-container"></div>
          <div class="error" id="sum-error" style="display:none;"></div>
        </div>
        <form class="ask-bar" id="ask-form">
          <input type="text" class="ask-input" id="ask-input" placeholder="Ask a follow-up question about this page…" autocomplete="off" />
          <button type="submit" class="ask-send">Ask</button>
        </form>
        <div class="footer">
          <div class="actions">
            <button class="btn" id="sum-copy" type="button">Copy</button>
            <button class="btn" id="sum-listen" type="button">Listen</button>
            <button class="btn" id="sum-refresh" type="button">Regenerate</button>
          </div>
          <span class="meta" id="sum-latency">…</span>
        </div>
      `;

      this.shadow.appendChild(drawer);
      document.documentElement.appendChild(this.host);

      // Fill metadata & language options
      const metaEl = this.shadow.getElementById('sum-meta');
      const scope = article.isSelection ? 'Selected text' : `~${article.readMinutes} min read`;
      metaEl.textContent = `${article.wordCount.toLocaleString()} words (${scope}) · ${article.title || article.url}`;

      const langSelect = this.shadow.getElementById('sum-lang');
      for (const lang of Shared.LANGUAGES) {
        if (lang.code === 'auto-en-vi') continue;
        const opt = document.createElement('option');
        opt.value = lang.code;
        opt.textContent = lang.name;
        if (lang.code === this.summaryLang) opt.selected = true;
        langSelect.appendChild(opt);
      }

      this._syncStylePills();
      this._wireEvents();
      document.addEventListener('keydown', this._onKeyDown, true);

      this._streamSummary({ forceRefresh: false });
    }

    _syncStylePills() {
      const pills = this.shadow.querySelectorAll('#style-pills .pill');
      pills.forEach((p) => p.classList.toggle('active', p.dataset.style === this.style));
    }

    _wireEvents() {
      this.shadow.getElementById('sum-close').addEventListener('click', () => this.close());

      this.shadow.querySelectorAll('#style-pills .pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.style = btn.dataset.style;
          this._syncStylePills();
          browser.runtime
            .sendMessage({ type: 'SAVE_SETTINGS', patch: { summaryStyle: this.style } })
            .catch(() => {});
          this._streamSummary({ forceRefresh: false });
        });
      });

      const langSelect = this.shadow.getElementById('sum-lang');
      langSelect.addEventListener('change', () => {
        this.summaryLang = langSelect.value;
        browser.runtime
          .sendMessage({ type: 'SAVE_SETTINGS', patch: { summaryLang: this.summaryLang } })
          .catch(() => {});
        this._streamSummary({ forceRefresh: false });
      });

      this.shadow.getElementById('sum-refresh').addEventListener('click', () => {
        this._streamSummary({ forceRefresh: true });
      });

      const copyBtn = this.shadow.getElementById('sum-copy');
      copyBtn.addEventListener('click', async () => {
        if (!this.currentMarkdown) return;
        try {
          await navigator.clipboard.writeText(this.currentMarkdown);
          copyBtn.textContent = 'Copied ✓';
          copyBtn.classList.add('active');
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
            copyBtn.classList.remove('active');
          }, 1400);
        } catch {}
      });

      const listenBtn = this.shadow.getElementById('sum-listen');
      listenBtn.addEventListener('click', () => {
        if (!this.currentMarkdown || !('speechSynthesis' in window)) return;
        if (this.isSpeaking) {
          window.speechSynthesis.cancel();
          this.isSpeaking = false;
          listenBtn.textContent = 'Listen';
          listenBtn.classList.remove('active');
          return;
        }
        window.speechSynthesis.cancel();
        const plain = this.currentMarkdown.replace(/[#*`]/g, '');
        const utter = new SpeechSynthesisUtterance(plain);
        utter.lang = this.summaryLang || 'en';
        const reset = () => {
          this.isSpeaking = false;
          listenBtn.textContent = 'Listen';
          listenBtn.classList.remove('active');
        };
        utter.onend = reset;
        utter.onerror = reset;
        this.isSpeaking = true;
        listenBtn.textContent = 'Stop';
        listenBtn.classList.add('active');
        window.speechSynthesis.speak(utter);
      });

      const askForm = this.shadow.getElementById('ask-form');
      const askInput = this.shadow.getElementById('ask-input');
      askForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = askInput.value.trim();
        if (!q) return;
        askInput.value = '';
        this._streamFollowUp(q);
      });
    }

    _disconnectPort() {
      if (this.port) {
        try {
          this.port.disconnect();
        } catch {}
        this.port = null;
      }
    }

    _formatEngine(eng) {
      return eng === Shared.ENGINES.VERTEX_FLASH ? 'Gemini 3.5' : 'Gemini 3.1';
    }

    _streamSummary({ forceRefresh }) {
      this._disconnectPort();

      const shimmer = this.shadow.getElementById('sum-shimmer');
      const body = this.shadow.getElementById('sum-body');
      const errEl = this.shadow.getElementById('sum-error');
      const dot = this.shadow.getElementById('sum-dot');
      const badge = this.shadow.getElementById('sum-badge');
      const latency = this.shadow.getElementById('sum-latency');
      const qaContainer = this.shadow.getElementById('qa-container');

      shimmer.style.display = 'block';
      body.style.display = 'none';
      body.textContent = '';
      qaContainer.textContent = '';
      errEl.style.display = 'none';
      dot.classList.add('streaming');
      badge.textContent = 'Summarizing…';
      latency.textContent = '…';
      this.currentMarkdown = '';

      const port = browser.runtime.connect({ name: 'zen-summary-stream' });
      this.port = port;

      port.onMessage.addListener((msg) => {
        if (!this.shadow) return;
        if (msg.type === 'delta') {
          shimmer.style.display = 'none';
          body.style.display = 'block';
          this.currentMarkdown = msg.fullText;
          renderSafeMarkdown(body, msg.fullText);
          badge.textContent = `${this._formatEngine(msg.engine)} · ${Shared.getLanguageShort(this.summaryLang)}`;
        } else if (msg.type === 'done') {
          shimmer.style.display = 'none';
          body.style.display = 'block';
          dot.classList.remove('streaming');
          this.currentMarkdown = msg.fullText || this.currentMarkdown;
          renderSafeMarkdown(body, this.currentMarkdown);
          badge.textContent = `${this._formatEngine(msg.engine)} · ${Shared.getLanguageShort(this.summaryLang)}`;
          latency.textContent = msg.cached ? 'Instant (cached)' : `${msg.latencyMs} ms`;
        } else if (msg.type === 'error') {
          shimmer.style.display = 'none';
          dot.classList.remove('streaming');
          errEl.textContent = msg.message || 'Summarization failed.';
          errEl.style.display = 'block';
          badge.textContent = 'Error';
          latency.textContent = 'Failed';
        }
      });

      port.postMessage({
        type: 'summarize',
        title: this.article.title,
        url: this.article.url,
        text: this.article.text,
        cacheKey: this.article.isSelection
          ? `sel:${this.article.text.slice(0, 140)}`
          : this.article.url,
        summaryLang: this.summaryLang,
        style: this.style,
        forceRefresh,
      });
    }

    _streamFollowUp(question) {
      this._disconnectPort();

      const qaContainer = this.shadow.getElementById('qa-container');
      const scrollEl = this.shadow.getElementById('sum-scroll');
      const dot = this.shadow.getElementById('sum-dot');
      const badge = this.shadow.getElementById('sum-badge');
      const latency = this.shadow.getElementById('sum-latency');
      const errEl = this.shadow.getElementById('sum-error');
      errEl.style.display = 'none';

      const block = document.createElement('div');
      block.className = 'qa-section';
      const qEl = document.createElement('div');
      qEl.className = 'qa-question';
      qEl.textContent = `Q: ${question}`;
      const aEl = document.createElement('div');
      aEl.className = 'md';
      aEl.textContent = 'Thinking…';
      block.appendChild(qEl);
      block.appendChild(aEl);
      qaContainer.appendChild(block);
      scrollEl.scrollTop = scrollEl.scrollHeight;

      dot.classList.add('streaming');
      badge.textContent = 'Answering…';
      latency.textContent = '…';

      const port = browser.runtime.connect({ name: 'zen-summary-stream' });
      this.port = port;

      port.onMessage.addListener((msg) => {
        if (!this.shadow) return;
        if (msg.type === 'delta') {
          renderSafeMarkdown(aEl, msg.fullText);
          scrollEl.scrollTop = scrollEl.scrollHeight;
        } else if (msg.type === 'done') {
          dot.classList.remove('streaming');
          renderSafeMarkdown(aEl, msg.fullText);
          badge.textContent = `${this._formatEngine(msg.engine)} · ${Shared.getLanguageShort(this.summaryLang)}`;
          latency.textContent = `${msg.latencyMs} ms`;
          scrollEl.scrollTop = scrollEl.scrollHeight;
        } else if (msg.type === 'error') {
          dot.classList.remove('streaming');
          aEl.textContent = '';
          errEl.textContent = msg.message || 'Question failed.';
          errEl.style.display = 'block';
          badge.textContent = 'Error';
        }
      });

      port.postMessage({
        type: 'summarize',
        title: this.article.title,
        url: this.article.url,
        text: this.article.text,
        summaryLang: this.summaryLang,
        style: this.style,
        question,
      });
    }

    _onKeyDown(e) {
      if (e.key === 'Escape') {
        this.close();
      }
    }

    close() {
      this._disconnectPort();
      if (this.isSpeaking && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        this.isSpeaking = false;
      }
      document.removeEventListener('keydown', this._onKeyDown, true);
      if (this.host) {
        this.host.remove();
        this.host = null;
        this.shadow = null;
      }
    }
  }

  global.ZenTranslateSummarizer = SummaryDrawer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
