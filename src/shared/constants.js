(function (global) {
  'use strict';

  const LANGUAGES = [
    { code: 'auto-en-vi', name: 'Auto (EN ↔ VI)', short: 'EN↔VI', native: 'Auto EN/VI' },
    { code: 'vi', name: 'Vietnamese', short: 'VI', native: 'Tiếng Việt' },
    { code: 'en', name: 'English', short: 'EN', native: 'English' },
    { code: 'ja', name: 'Japanese', short: 'JA', native: '日本語' },
    { code: 'ko', name: 'Korean', short: 'KO', native: '한국어' },
    { code: 'zh-CN', name: 'Chinese (Simplified)', short: 'ZH', native: '简体中文' },
    { code: 'zh-TW', name: 'Chinese (Traditional)', short: 'ZH-TW', native: '繁體中文' },
    { code: 'es', name: 'Spanish', short: 'ES', native: 'Español' },
    { code: 'fr', name: 'French', short: 'FR', native: 'Français' },
    { code: 'de', name: 'German', short: 'DE', native: 'Deutsch' },
    { code: 'ru', name: 'Russian', short: 'RU', native: 'Русский' },
    { code: 'pt', name: 'Portuguese', short: 'PT', native: 'Português' },
    { code: 'it', name: 'Italian', short: 'IT', native: 'Italiano' },
    { code: 'th', name: 'Thai', short: 'TH', native: 'ไทย' },
    { code: 'id', name: 'Indonesian', short: 'ID', native: 'Bahasa Indonesia' },
    { code: 'ar', name: 'Arabic', short: 'AR', native: 'العربية' },
    { code: 'hi', name: 'Hindi', short: 'HI', native: 'हिन्दी' },
  ];

  const ENGINES = {
    VERTEX_FLASH_LITE: 'vertex-3.1-flash-lite',
    VERTEX_FLASH: 'vertex-3.5-flash',
    FAST_NMT: 'fast-nmt',
  };

  const VERTEX_BASE = 'https://aiplatform.googleapis.com/v1/publishers/google';
  const FAST_NMT_URL = 'https://translate.googleapis.com/translate_a/single';

  const DEFAULT_SETTINGS = {
    engine: ENGINES.FAST_NMT, // Automatically upgrades to VERTEX_FLASH_LITE when user saves a Vertex API key
    vertexApiKey: '',
    targetLang: 'en',
    summaryLang: 'en', // Default summarize language: English
    summaryStyle: 'keypoints', // 'tldr' | 'keypoints' | 'detailed'
    displayMode: 'replace', // 'replace' | 'bilingual'
    viTone: 'natural', // 'natural' | 'casual' | 'polite'
    concurrency: 6,
    observeDynamic: true,
    showSelectionFab: false,
    cacheEnabled: true,
  };

  // Detect if text is predominantly Vietnamese (diacritics + common VI words)
  const VI_DIACRITIC_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi;

  function resolveTargetLang(targetLang, sampleText) {
    if (targetLang !== 'auto-en-vi') return targetLang;
    const text = (sampleText || '').trim();
    if (!text) return 'vi';
    const matches = text.match(VI_DIACRITIC_RE);
    const viChars = matches ? matches.length : 0;
    const letters = (text.match(/\p{L}/gu) || []).length || 1;
    // If >= 4% of letters are Vietnamese-specific diacritics, source is Vietnamese -> translate to English
    return viChars / letters >= 0.04 ? 'en' : 'vi';
  }

  function getLanguageName(code) {
    const found = LANGUAGES.find((l) => l.code === code);
    return found ? found.name : code;
  }

  function getLanguageShort(code) {
    const found = LANGUAGES.find((l) => l.code === code);
    return found ? found.short : String(code || '').toUpperCase();
  }

  function getToneInstruction(viTone, resolvedTarget) {
    if (resolvedTarget !== 'vi') return '';
    switch (viTone) {
      case 'casual':
        return 'Use natural, casual, friendly Vietnamese.';
      case 'polite':
        return 'Use polite, clear, professional Vietnamese.';
      default:
        return 'Use natural, idiomatic Vietnamese matching the tone of the original webpage.';
    }
  }

  global.ZenTranslateShared = {
    LANGUAGES,
    ENGINES,
    VERTEX_BASE,
    FAST_NMT_URL,
    DEFAULT_SETTINGS,
    resolveTargetLang,
    getLanguageName,
    getLanguageShort,
    getToneInstruction,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
