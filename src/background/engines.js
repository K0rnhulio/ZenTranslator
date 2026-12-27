(function (global) {
  'use strict';

  const Shared = global.ZenTranslateShared;

  function getVertexModelId(engine) {
    if (engine === Shared.ENGINES.VERTEX_FLASH) {
      return 'gemini-3.5-flash';
    }
    return 'gemini-3.1-flash-lite';
  }

  function extractSseText(jsonStr) {
    try {
      const obj = JSON.parse(jsonStr);
      const parts = obj?.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts)) return '';
      let out = '';
      for (const p of parts) {
        if (typeof p?.text === 'string' && !p?.thought) {
          out += p.text;
        }
      }
      return out;
    } catch {
      return '';
    }
  }

  function parseVertexError(rawText, status) {
    try {
      const obj = JSON.parse(rawText);
      const msg = obj?.error?.message;
      if (msg) return `Vertex AI (${status}): ${msg}`;
    } catch {
      // ignore
    }
    return `Vertex AI HTTP ${status}`;
  }

  async function readSseStream(response, onTextChunk, signal) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';

    try {
      while (true) {
        if (signal?.aborted) {
          await reader.cancel().catch(() => {});
          throw new DOMException('Aborted', 'AbortError');
        }
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        let nlIdx;
        while ((nlIdx = sseBuffer.indexOf('\n')) !== -1) {
          const rawLine = sseBuffer.slice(0, nlIdx).trim();
          sseBuffer = sseBuffer.slice(nlIdx + 1);
          if (!rawLine.startsWith('data:')) continue;
          const payload = rawLine.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          const text = extractSseText(payload);
          if (text) onTextChunk(text);
        }
      }

      // Flush remaining buffer
      sseBuffer += decoder.decode();
      for (const line of sseBuffer.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        const text = extractSseText(payload);
        if (text) onTextChunk(text);
      }
    } finally {
      reader.releaseLock();
    }
  }

  function escapeLineBreaks(str) {
    return String(str).replace(/\r\n|\r|\n/g, '\\n');
  }

  function unescapeLineBreaks(str) {
    return String(str).replace(/\\n/g, '\n');
  }

  /**
   * Streams a batch of webpage segments through Vertex AI Gemini (SSE) and emits
   * each translated segment the millisecond its line completes.
   *
   * @param {Object} opts
   * @param {Array<{id: number, text: string}>} opts.items
   * @param {string} opts.targetLang - resolved ISO code (e.g. 'vi', 'en')
   * @param {string} opts.engine - ENGINES.VERTEX_FLASH_LITE | ENGINES.VERTEX_FLASH
   * @param {string} opts.apiKey
   * @param {string} opts.viTone
   * @param {(id: number, translated: string) => void} opts.onItem
   * @param {AbortSignal} [opts.signal]
   */
  async function streamVertexBatch({
    items,
    targetLang,
    engine,
    apiKey,
    viTone,
    onItem,
    signal,
  }) {
    if (!items.length) return;
    if (!apiKey || !apiKey.trim()) {
      throw new Error('Missing Vertex AI API key. Add it in Settings or switch to Fast Free NMT.');
    }

    const model = getVertexModelId(engine);
    const targetName = Shared.getLanguageName(targetLang);
    const toneRule = Shared.getToneInstruction(viTone, targetLang);

    const systemText = [
      `You are an ultrafast website translator. Translate every line into ${targetName}.`,
      toneRule,
      'Rules:',
      '- Preserve the exact <<<N>>> prefix at the start of every line.',
      '- Output strictly ONE line per item (keep internal line breaks as \\n).',
      '- If an item contains inline markers like ⟦0⟧...⟦/0⟧, keep EVERY marker pair intact around the corresponding translated words.',
      '- Keep brand names, code, URLs, and text already in the target language natural or unchanged.',
      '- Output ONLY the translated <<<N>>> lines. No markdown fences, no commentary.',
    ]
      .filter(Boolean)
      .join('\n');

    const userText = items
      .map((item) => `<<<${item.id}>>>${escapeLineBreaks(item.text)}`)
      .join('\n');

    const payload = {
      systemInstruction: {
        parts: [{ text: systemText }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userText }],
        },
      ],
      generationConfig: {
        temperature: 0.15,
        thinkingConfig: {
          thinkingLevel: 'MINIMAL',
        },
      },
    };

    const url = `${Shared.VERTEX_BASE}/models/${model}:streamGenerateContent?alt=sse`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errRaw = await response.text().catch(() => '');
      throw new Error(parseVertexError(errRaw, response.status));
    }

    const validIds = new Set(items.map((i) => i.id));
    const delivered = new Set();
    let lineBuffer = '';

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const match = line.match(/^<<<(\d+)>>>\s?(.*)$/);
      if (!match) return;
      const id = Number(match[1]);
      if (!validIds.has(id) || delivered.has(id)) return;
      delivered.add(id);
      const translated = unescapeLineBreaks(match[2]).trim();
      if (translated) {
        onItem(id, translated);
      }
    };

    await readSseStream(
      response,
      (chunk) => {
        lineBuffer += chunk;
        let idx;
        while ((idx = lineBuffer.indexOf('\n')) !== -1) {
          const complete = lineBuffer.slice(0, idx);
          lineBuffer = lineBuffer.slice(idx + 1);
          processLine(complete);
        }
      },
      signal,
    );

    if (lineBuffer.trim()) {
      processLine(lineBuffer);
    }

    // Check if any item was skipped by the model; leave untouched or retry individually if needed
    return { deliveredCount: delivered.size, totalCount: items.length };
  }

  /**
   * Streams selected text translation token-by-token via Vertex AI Gemini SSE.
   */
  async function streamVertexSelection({
    text,
    context,
    targetLang,
    engine,
    apiKey,
    viTone,
    onDelta,
    signal,
  }) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('Missing Vertex AI API key. Add it in Settings or switch to Fast Free NMT.');
    }

    const model = getVertexModelId(engine);
    const targetName = Shared.getLanguageName(targetLang);
    const toneRule = Shared.getToneInstruction(viTone, targetLang);

    const systemText = [
      `Translate the user's selected text accurately and naturally into ${targetName}.`,
      toneRule,
      'Preserve paragraph structure and formatting.',
      'Output ONLY the translation. No quotes, no explanations, no intro.',
    ]
      .filter(Boolean)
      .join('\n');

    const userText = context
      ? `Surrounding context (for disambiguation only — do NOT translate this):\n${context.slice(0, 350)}\n\nSelected text to translate:\n${text}`
      : text;

    const payload = {
      systemInstruction: {
        parts: [{ text: systemText }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userText }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        thinkingConfig: {
          thinkingLevel: 'MINIMAL',
        },
      },
    };

    const url = `${Shared.VERTEX_BASE}/models/${model}:streamGenerateContent?alt=sse`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errRaw = await response.text().catch(() => '');
      throw new Error(parseVertexError(errRaw, response.status));
    }

    let fullText = '';
    await readSseStream(
      response,
      (chunk) => {
        fullText += chunk;
        onDelta(chunk, fullText);
      },
      signal,
    );

    return fullText.trim();
  }

  /**
   * Single Google Fast NMT request (free, no key, ~80-180 ms).
   */
  async function callFastNmtSingle(text, targetLang, signal) {
    const url = `${Shared.FAST_NMT_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t`;
    const body = new URLSearchParams({ q: text }).toString();

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body,
      signal,
    });

    if (!response.ok) {
      throw new Error(`Fast NMT HTTP ${response.status}`);
    }

    const data = await response.json();
    const segments = Array.isArray(data?.[0]) ? data[0] : [];
    let translated = '';
    for (const seg of segments) {
      if (typeof seg?.[0] === 'string') {
        translated += seg[0];
      }
    }
    const detectedLang = typeof data?.[2] === 'string' ? data[2] : '';
    return { translated, detectedLang };
  }

  /**
   * Ultrafast batched Google NMT translation.
   * Joins items with newline separation (internal newlines preserved via sentinel)
   * and falls back cleanly to parallel single calls if a batch boundary ever shifts.
   */
  const INLINE_NL_SENTINEL = ' ␤ ';

  async function streamFastNmtBatch({ items, targetLang, onItem, signal }) {
    if (!items.length) return { deliveredCount: 0, totalCount: 0 };

    if (items.length === 1) {
      const { translated } = await callFastNmtSingle(items[0].text, targetLang, signal);
      if (translated) onItem(items[0].id, translated.trim());
      return { deliveredCount: translated ? 1 : 0, totalCount: 1 };
    }

    // Encode internal newlines inside each item so '\n' strictly separates items
    const prepared = items.map((item) =>
      String(item.text).replace(/\r\n|\r|\n/g, INLINE_NL_SENTINEL),
    );
    const joined = prepared.join('\n');

    const { translated } = await callFastNmtSingle(joined, targetLang, signal);
    const lines = translated.split('\n');

    if (lines.length === items.length) {
      let delivered = 0;
      for (let i = 0; i < items.length; i++) {
        const out = lines[i].replace(/\s*␤\s*/g, '\n').trim();
        if (out) {
          onItem(items[i].id, out);
          delivered++;
        }
      }
      return { deliveredCount: delivered, totalCount: items.length };
    }

    // Rare boundary mismatch fallback: split in half recursively (or parallel singles for <= 4)
    if (items.length <= 4) {
      let delivered = 0;
      await Promise.all(
        items.map(async (item) => {
          try {
            const res = await callFastNmtSingle(item.text, targetLang, signal);
            if (res.translated) {
              onItem(item.id, res.translated.trim());
              delivered++;
            }
          } catch {
            // ignore individual fallback errors
          }
        }),
      );
      return { deliveredCount: delivered, totalCount: items.length };
    }

    const mid = Math.ceil(items.length / 2);
    const [a, b] = await Promise.all([
      streamFastNmtBatch({ items: items.slice(0, mid), targetLang, onItem, signal }),
      streamFastNmtBatch({ items: items.slice(mid), targetLang, onItem, signal }),
    ]);
    return {
      deliveredCount: a.deliveredCount + b.deliveredCount,
      totalCount: items.length,
    };
  }

  async function streamFastNmtSelection({ text, targetLang, onDelta, signal }) {
    const { translated, detectedLang } = await callFastNmtSingle(text, targetLang, signal);
    const clean = translated.trim();
    if (clean) {
      onDelta(clean, clean, detectedLang);
    }
    return { translated: clean, detectedLang };
  }

  /**
   * Streams a structured webpage summary (or follow-up answer) via Vertex AI Gemini SSE.
   */
  async function streamVertexSummary({
    title,
    url,
    text,
    targetLang = 'en',
    style = 'keypoints', // 'tldr' | 'keypoints' | 'detailed'
    question = '',
    engine,
    apiKey,
    viTone,
    onDelta,
    signal,
  }) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error(
        'Summarization requires your Vertex AI API key. Paste your GEMINI_API_KEY (AQ...) in Settings → Test.',
      );
    }
    if (!text || text.trim().length < 20) {
      throw new Error('Not enough readable text on this page to summarize.');
    }

    const model = getVertexModelId(engine);
    const resolvedLang = targetLang === 'auto-en-vi' ? 'en' : targetLang || 'en';
    const targetName = Shared.getLanguageName(resolvedLang);
    const toneRule = Shared.getToneInstruction(viTone, resolvedLang);

    let formatInstruction = '';
    if (question && question.trim()) {
      formatInstruction = [
        `Answer the user's specific question about the webpage concisely and accurately in ${targetName}.`,
        'Base your answer strictly on the webpage content. Cite specific numbers, names, or facts from the article when relevant.',
        'Use clean markdown (bold key facts, short bullets if helpful).',
      ].join('\n');
    } else if (style === 'tldr') {
      formatInstruction = [
        `Summarize this webpage in ${targetName} in ultra-brief TL;DR format:`,
        '- Start with a punchy 2-sentence overview.',
        '- Follow with 3 crisp bullet points of the most important facts/numbers.',
        '- Total length under 120 words. Be direct, no filler.',
      ].join('\n');
    } else if (style === 'detailed') {
      formatInstruction = [
        `Provide a thorough, well-structured summary of this webpage in ${targetName}:`,
        '### Overview',
        '2–3 sentence executive summary.',
        '### Key Findings & Facts',
        'Bullet points preserving concrete figures, percentages, dates, locations, and quotes/sources.',
        '### Takeaways & Implications',
        '2–3 bullet points on why this matters or what comes next.',
        'Be crisp and scannable with **bold** lead-ins. No fluff or meta-commentary.',
      ].join('\n');
    } else {
      // Default: 'keypoints'
      formatInstruction = [
        `Summarize this webpage clearly and concisely in ${targetName}:`,
        '- First, write a 1–2 sentence **TL;DR** capturing the core news/thesis.',
        '- Then list 5–7 scannable bullet points with **bold lead-ins**, preserving key numbers, prices, dates, and names.',
        '- Finish with a single **Bottom Line** takeaway sentence.',
        'No fluff, no intro like "Here is a summary". Jump straight into the summary.',
      ].join('\n');
    }

    const systemText = [
      'You are an ultrafast, high-signal article reader and summarizer.',
      formatInstruction,
      toneRule,
    ]
      .filter(Boolean)
      .join('\n');

    const userParts = [];
    if (title) userParts.push(`Title: ${title}`);
    if (url) userParts.push(`URL: ${url}`);
    userParts.push(`\nArticle content:\n${text}`);
    if (question && question.trim()) {
      userParts.push(`\nUser question: ${question.trim()}`);
    }

    const payload = {
      systemInstruction: {
        parts: [{ text: systemText }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userParts.join('\n') }],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        thinkingConfig: {
          thinkingLevel: 'MINIMAL',
        },
      },
    };

    const endpoint = `${Shared.VERTEX_BASE}/models/${model}:streamGenerateContent?alt=sse`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      const errRaw = await response.text().catch(() => '');
      throw new Error(parseVertexError(errRaw, response.status));
    }

    let fullText = '';
    await readSseStream(
      response,
      (chunk) => {
        fullText += chunk;
        onDelta(chunk, fullText);
      },
      signal,
    );

    return fullText.trim();
  }

  async function testVertexConnection({ apiKey, engine }) {
    const started = Date.now();
    let sample = '';
    await streamVertexSelection({
      text: 'Hello, ultrafast browser translator!',
      context: '',
      targetLang: 'vi',
      engine: engine || Shared.ENGINES.VERTEX_FLASH_LITE,
      apiKey,
      viTone: 'natural',
      onDelta: (_chunk, full) => {
        sample = full;
      },
    });
    return {
      ok: true,
      latencyMs: Date.now() - started,
      sample: sample.trim(),
    };
  }

  global.ZenTranslateEngines = {
    getVertexModelId,
    streamVertexBatch,
    streamVertexSelection,
    streamVertexSummary,
    streamFastNmtBatch,
    streamFastNmtSelection,
    callFastNmtSingle,
    testVertexConnection,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
