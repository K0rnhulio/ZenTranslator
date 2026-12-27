(function (global) {
  'use strict';

  const SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'TEXTAREA',
    'INPUT',
    'SELECT',
    'OPTION',
    'OPTGROUP',
    'CODE',
    'PRE',
    'KBD',
    'SAMP',
    'VAR',
    'SVG',
    'MATH',
    'CANVAS',
    'IFRAME',
    'AUDIO',
    'VIDEO',
    'OBJECT',
    'EMBED',
    'HEAD',
    'TITLE',
    'META',
    'LINK',
    'BR',
    'HR',
    'IMG',
    'PICTURE',
    'SOURCE',
    'TRACK',
    'WBR',
    'TIME',
  ]);

  const INLINE_TAGS = new Set([
    'A',
    'ABBR',
    'B',
    'BDI',
    'BDO',
    'CITE',
    'DATA',
    'DEL',
    'DFN',
    'EM',
    'I',
    'INS',
    'MARK',
    'Q',
    'S',
    'SMALL',
    'SPAN',
    'STRONG',
    'SUB',
    'SUP',
    'U',
    'FONT',
  ]);

  const BLOCK_GROUP_TAGS = new Set([
    'P',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'LI',
    'TD',
    'TH',
    'BLOCKQUOTE',
    'FIGCAPTION',
    'DT',
    'DD',
    'SUMMARY',
    'CAPTION',
    'LABEL',
  ]);

  // Text worth translating: contains letters (Latin/Vietnamese/Cyrillic/CJK/Thai/Arabic/etc.)
  const HAS_CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  const HAS_LETTERS_RE = /\p{L}{2,}/u;
  const URL_OR_EMAIL_RE = /^(https?:\/\/|www\.|mailto:|[^\s@]+@[^\s@]+\.[^\s@]+|@[a-zA-Z0-9_.-]+)$/i;

  function isTranslatableText(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return false;
    if (trimmed.length > 5000) return true; // will be split if huge
    if (URL_OR_EMAIL_RE.test(trimmed)) return false;
    if (HAS_CJK_RE.test(trimmed)) return true;
    return HAS_LETTERS_RE.test(trimmed);
  }

  function isSkippableElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.hidden) return true;
    if (el.hasAttribute('data-zen-translate-ui') || el.hasAttribute('data-zen-bilingual')) return true;
    if (el.getAttribute('translate') === 'no') return true;
    if (el.classList && el.classList.contains('notranslate')) return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function hasSkippableAncestor(node, stopRoot) {
    let cur = node.parentElement;
    while (cur && cur !== stopRoot) {
      if (isSkippableElement(cur)) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function ensureBilingualStyle() {
    if (document.getElementById('zen-translate-bilingual-style')) return;
    const style = document.createElement('style');
    style.id = 'zen-translate-bilingual-style';
    style.setAttribute('data-zen-translate-ui', '1');
    style.textContent = `
      .zen-tr-bilingual {
        display: block;
        margin-top: 4px;
        margin-bottom: 4px;
        padding-left: 8px;
        border-left: 2px solid rgba(142, 108, 255, 0.72);
        color: inherit;
        opacity: 0.92;
        font-size: 0.95em;
        line-height: 1.48;
        font-weight: 400;
        animation: zenTrFadeIn 180ms ease-out;
      }
      span.zen-tr-bilingual-inline {
        display: inline;
        margin-left: 6px;
        padding: 0 5px;
        border-radius: 4px;
        background: rgba(142, 108, 255, 0.14);
        border-left: none;
        font-size: 0.94em;
        animation: zenTrFadeIn 180ms ease-out;
      }
      @keyframes zenTrFadeIn {
        from { opacity: 0; transform: translateY(2px); }
        to { opacity: 0.92; transform: translateY(0); }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function removeBilingualStyle() {
    const style = document.getElementById('zen-translate-bilingual-style');
    if (style) style.remove();
  }

  /**
   * Collects translatable blocks from `root` (defaults to document.body).
   * Supports inline marker grouping for Vertex AI so sentences with <a>/<b>/<em>
   * translate as one natural sentence while keeping every link & event listener intact.
   */
  class DomExtractor {
    constructor() {
      this.nextId = 1;
      this.visitedTextNodes = new WeakSet();
      this.blocksById = new Map();
    }

    reset() {
      this.nextId = 1;
      this.visitedTextNodes = new WeakSet();
      this.blocksById.clear();
    }

    /**
     * Collects new blocks under `root`.
     * @param {Element} root
     * @param {{ useInlineMarkers: boolean }} opts
     * @returns {Array<Object>}
     */
    collect(root, { useInlineMarkers = false } = {}) {
      if (!root || root.nodeType !== Node.ELEMENT_NODE) return [];
      const collected = [];

      // Pass 1: If Vertex AI inline markers are enabled, group multi-node inline paragraphs/headings
      if (useInlineMarkers) {
        const blockCandidates = root.matches && BLOCK_GROUP_TAGS.has(root.tagName)
          ? [root]
          : [];
        const queried = root.querySelectorAll
          ? root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, blockquote, figcaption, dt, dd, summary, caption')
          : [];
        for (const el of queried) blockCandidates.push(el);

        for (const el of blockCandidates) {
          if (isSkippableElement(el) || hasSkippableAncestor(el, document.body)) continue;
          const groupBlock = this._tryBuildInlineGroup(el);
          if (groupBlock) {
            collected.push(groupBlock);
          }
        }
      }

      // Pass 2: Walk remaining unvisited leaf Text nodes
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          if (this.visitedTextNodes.has(node)) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent || isSkippableElement(parent) || hasSkippableAncestor(node, root)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (!isTranslatableText(node.nodeValue)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      let textNode;
      while ((textNode = walker.nextNode())) {
        if (this.visitedTextNodes.has(textNode)) continue;
        const raw = textNode.nodeValue || '';
        const trimmed = raw.trim();
        if (!trimmed) continue;

        const leadingMatch = raw.match(/^\s*/);
        const trailingMatch = raw.match(/\s*$/);
        const leadingWs = leadingMatch ? leadingMatch[0] : '';
        const trailingWs = trailingMatch ? trailingMatch[0] : '';

        this.visitedTextNodes.add(textNode);
        const id = this.nextId++;
        const block = {
          id,
          anchorEl: textNode.parentElement,
          nodes: [textNode],
          originals: [raw],
          leadingWs,
          trailingWs,
          payloadText: trimmed,
          hasInlineMarkers: false,
          translatedPayload: null,
          appliedMode: null,
          bilingualEl: null,
          state: 'pending', // 'pending' | 'queued' | 'done'
        };
        this.blocksById.set(id, block);
        collected.push(block);
      }

      return collected;
    }

    _tryBuildInlineGroup(blockEl) {
      // Only group if all descendant elements inside this block are inline tags (no nested blocks/lists/code)
      const textNodes = [];
      let hasDisallowedChild = false;

      const walk = (node) => {
        for (let child = node.firstChild; child; child = child.nextSibling) {
          if (child.nodeType === Node.TEXT_NODE) {
            if (this.visitedTextNodes.has(child)) {
              hasDisallowedChild = true;
              return;
            }
            if ((child.nodeValue || '').trim().length > 0) {
              textNodes.push(child);
            }
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            if (isSkippableElement(child) || !INLINE_TAGS.has(child.tagName)) {
              hasDisallowedChild = true;
              return;
            }
            walk(child);
            if (hasDisallowedChild) return;
          }
        }
      };

      walk(blockEl);
      if (hasDisallowedChild) return null;
      if (textNodes.length < 2 || textNodes.length > 8) return null;

      const combinedText = textNodes.map((n) => n.nodeValue || '').join('');
      if (!isTranslatableText(combinedText) || combinedText.length > 1600) return null;

      // Build inline marker payload: ⟦0⟧...⟦/0⟧⟦1⟧...⟦/1⟧
      let payload = '';
      const originals = [];
      for (let i = 0; i < textNodes.length; i++) {
        const val = textNodes[i].nodeValue || '';
        originals.push(val);
        payload += `⟦${i}⟧${val}⟦/${i}⟧`;
      }

      for (const tn of textNodes) {
        this.visitedTextNodes.add(tn);
      }

      const id = this.nextId++;
      const block = {
        id,
        anchorEl: blockEl,
        nodes: textNodes,
        originals,
        leadingWs: '',
        trailingWs: '',
        payloadText: payload,
        hasInlineMarkers: true,
        translatedPayload: null,
        appliedMode: null,
        bilingualEl: null,
        state: 'pending',
      };
      this.blocksById.set(id, block);
      return block;
    }

    /**
     * Parses translated payload with inline markers into per-node strings.
     * Falls back cleanly if markers are missing or malformed.
     */
    _parseInlineTranslation(block, translatedPayload) {
      const count = block.nodes.length;
      const results = new Array(count).fill(null);
      let matchedAll = true;

      for (let i = 0; i < count; i++) {
        const re = new RegExp(`⟦${i}⟧([\\s\\S]*?)⟦\\/${i}⟧`);
        const m = translatedPayload.match(re);
        if (m) {
          results[i] = m[1];
        } else {
          matchedAll = false;
          break;
        }
      }

      if (matchedAll) return { ok: true, parts: results };

      // Strip any stray markers for plain fallback
      const plain = translatedPayload.replace(/⟦\/?\d+⟧/g, '').trim();
      return { ok: false, plain };
    }

    applyTranslation(block, translatedPayload, displayMode) {
      if (!block || !translatedPayload) return;
      block.translatedPayload = translatedPayload;
      block.state = 'done';
      this.renderBlock(block, displayMode);
    }

    renderBlock(block, displayMode) {
      if (!block || !block.translatedPayload) return;
      if (block.appliedMode === displayMode) return;

      // First restore clean original state before switching modes
      this._restoreBlockNodes(block);
      this._removeBilingualNode(block);

      if (displayMode === 'bilingual') {
        ensureBilingualStyle();
        const plain = block.hasInlineMarkers
          ? block.translatedPayload.replace(/⟦\/?\d+⟧/g, '').trim()
          : block.translatedPayload.trim();

        const anchor = block.anchorEl;
        if (anchor && anchor.isConnected) {
          const isInlineAnchor = INLINE_TAGS.has(anchor.tagName) || anchor.tagName === 'BUTTON';
          const tag = isInlineAnchor ? 'span' : 'span';
          const el = document.createElement(tag);
          el.setAttribute('data-zen-bilingual', '1');
          el.className = isInlineAnchor ? 'zen-tr-bilingual-inline' : 'zen-tr-bilingual';
          el.textContent = plain;

          if (block.hasInlineMarkers || BLOCK_GROUP_TAGS.has(anchor.tagName)) {
            anchor.appendChild(el);
          } else if (block.nodes[0]?.parentNode) {
            block.nodes[0].parentNode.insertBefore(el, block.nodes[0].nextSibling);
          }
          block.bilingualEl = el;
        }
        block.appliedMode = 'bilingual';
        return;
      }

      // Default: 'replace' mode (zero DOM structure change!)
      if (!block.hasInlineMarkers) {
        const node = block.nodes[0];
        if (node && node.isConnected) {
          node.nodeValue = `${block.leadingWs}${block.translatedPayload.trim()}${block.trailingWs}`;
        }
      } else {
        const parsed = this._parseInlineTranslation(block, block.translatedPayload);
        if (parsed.ok) {
          for (let i = 0; i < block.nodes.length; i++) {
            const node = block.nodes[i];
            if (node && node.isConnected) {
              // Preserve edge spaces around inline links if original had them
              const orig = block.originals[i];
              let next = parsed.parts[i];
              if (/^\s/.test(orig) && !/^\s/.test(next)) next = ' ' + next;
              if (/\s$/.test(orig) && !/\s$/.test(next)) next = next + ' ';
              node.nodeValue = next;
            }
          }
        } else if (parsed.plain) {
          // Graceful fallback: put full translated sentence in first node, clear siblings
          if (block.nodes[0] && block.nodes[0].isConnected) {
            block.nodes[0].nodeValue = parsed.plain;
          }
          for (let i = 1; i < block.nodes.length; i++) {
            if (block.nodes[i] && block.nodes[i].isConnected) {
              block.nodes[i].nodeValue = '';
            }
          }
        }
      }
      block.appliedMode = 'replace';
    }

    _restoreBlockNodes(block) {
      for (let i = 0; i < block.nodes.length; i++) {
        const node = block.nodes[i];
        if (node && node.isConnected) {
          node.nodeValue = block.originals[i];
        }
      }
    }

    _removeBilingualNode(block) {
      if (block.bilingualEl) {
        block.bilingualEl.remove();
        block.bilingualEl = null;
      }
    }

    setAllDisplayMode(displayMode) {
      for (const block of this.blocksById.values()) {
        if (block.translatedPayload) {
          this.renderBlock(block, displayMode);
        }
      }
    }

    showOriginalAll() {
      for (const block of this.blocksById.values()) {
        if (block.appliedMode) {
          this._restoreBlockNodes(block);
          this._removeBilingualNode(block);
          block.appliedMode = null;
        }
      }
    }

    restoreAndClearAll() {
      this.showOriginalAll();
      removeBilingualStyle();
      this.reset();
    }
  }

  const NOISE_SELECTORS = [
    'script',
    'style',
    'noscript',
    'iframe',
    'svg',
    'canvas',
    'nav',
    'footer',
    'aside',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="contentinfo"]',
    '[role="complementary"]',
    '[data-zen-translate-ui]',
    '[data-zen-bilingual]',
    '.sidebar',
    '.comments',
    '#comments',
    '.related-posts',
    '.related-articles',
    '.advertisement',
    '.ad',
    '.ads',
    '.cookie-banner',
  ].join(',');

  /**
   * Extracts the main readable article text from the current page for summarization.
   * Prefers semantic article/main containers, falls back to paragraph-density scoring.
   */
  function extractArticleContent(maxChars = 24000) {
    const title = (document.title || '').trim();
    const url = window.location.href;

    const candidates = [];
    const primarySelectors = [
      'article',
      'main',
      '[role="main"]',
      '.article-content',
      '.article-body',
      '.post-content',
      '.entry-content',
      '.story-body',
      '.detail-content',
      '.content-detail',
    ];

    for (const sel of primarySelectors) {
      document.querySelectorAll(sel).forEach((el) => {
        if (!el.closest('[data-zen-translate-ui]')) {
          candidates.push(el);
        }
      });
    }

    // Score candidates by total paragraph text length
    let bestRoot = null;
    let bestScore = 0;

    const scoreEl = (el) => {
      const blocks = el.querySelectorAll('p, h1, h2, h3, li, blockquote');
      let len = 0;
      for (const b of blocks) {
        if (b.closest(NOISE_SELECTORS)) continue;
        const t = (b.innerText || '').trim();
        if (t.length >= 25) len += t.length;
      }
      return len;
    };

    for (const el of candidates) {
      const s = scoreEl(el);
      if (s > bestScore) {
        bestScore = s;
        bestRoot = el;
      }
    }

    // Fallback: score parent containers of all <p> elements if semantic root was weak
    if (bestScore < 350 && document.body) {
      const parentScores = new Map();
      document.querySelectorAll('p').forEach((p) => {
        if (p.closest(NOISE_SELECTORS)) return;
        const len = (p.innerText || '').trim().length;
        if (len < 30) return;
        const parent = p.parentElement;
        if (!parent || parent === document.body) return;
        parentScores.set(parent, (parentScores.get(parent) || 0) + len);
        if (parent.parentElement && parent.parentElement !== document.body) {
          parentScores.set(
            parent.parentElement,
            (parentScores.get(parent.parentElement) || 0) + len * 0.6,
          );
        }
      });
      for (const [el, s] of parentScores.entries()) {
        if (s > bestScore) {
          bestScore = s;
          bestRoot = el;
        }
      }
    }

    const root = bestRoot || document.body;
    const chunks = [];
    const seen = new Set();

    if (root) {
      const nodes = root.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, figcaption');
      for (const el of nodes) {
        if (el.closest(NOISE_SELECTORS)) continue;
        // Avoid duplicating text when nested (e.g. p inside blockquote or li)
        if (el.tagName === 'LI' && el.querySelector('p')) continue;
        const text = (el.innerText || el.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        if (text.length < 15 || seen.has(text)) continue;
        seen.add(text);

        if (/^H[1-4]$/.test(el.tagName)) {
          chunks.push(`\n## ${text}`);
        } else if (el.tagName === 'LI') {
          chunks.push(`- ${text}`);
        } else {
          chunks.push(text);
        }
      }
    }

    let bodyText = chunks.join('\n').trim();
    if (bodyText.length < 180 && document.body) {
      // Fallback for non-standard pages (e.g. div-heavy apps)
      bodyText = (document.body.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
    }

    const wordCount = (bodyText.match(/\S+/g) || []).length;
    const truncated = bodyText.length > maxChars;
    if (truncated) {
      bodyText = bodyText.slice(0, maxChars) + '\n[...article truncated for speed]';
    }

    return {
      title,
      url,
      text: bodyText,
      wordCount,
      readMinutes: Math.max(1, Math.round(wordCount / 220)),
      truncated,
    };
  }

  global.ZenTranslateDom = {
    DomExtractor,
    isTranslatableText,
    removeBilingualStyle,
    extractArticleContent,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
