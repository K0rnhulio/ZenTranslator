# Zen Ultrafast Translator

Ultrafast full-website and right-click selected-text translator extension built natively for **Zen Browser** (and Firefox / Gecko browsers).

## Features

- **Full-Website Translation (`Alt+Shift+T`, Toolbar Button, or Right-Click → Translate Full Page)**
  - **Viewport-first streaming:** Translates visible on-screen blocks first across 6 parallel HTTP/2 streams using SSE line-by-line delivery (~300–500 ms to first paragraph), lazily prefetches off-screen content ahead of scrolling (`IntersectionObserver`), and tracks dynamic/infinite-scroll SPA updates (`MutationObserver`).
  - **Preserves links, formatting & site scripts:** Updates `Text` nodes directly (with `⟦k⟧` inline slot preservation on Vertex AI), supports **Replace In-Place** and **Bilingual** views, and flips between Original / Translated in **0 ms**.
  - **In-memory LRU cache:** Repeated UI strings and revisits translate instantaneously.
- **Right-Click Selection Translation (`Right-Click → Translate Selection` or `Alt+T`)**
  - Draggable, dark-glass **Shadow DOM** floating card anchored beside your selection (works on webpages, `<input>`, `<textarea>`, and iframes).
  - Live token-by-token streaming, inline target-language switcher, **Copy**, **Listen** (read-aloud), **Replace**, and **Original** toggle.
- **Ultrafast AI Website Summarizer (`Alt+S`, Toolbar Button, or Right-Click → Summarize Full Page / Selection)**
  - Extracts the main article body cleanly (stripping navs, sidebars, footers, and ads) and streams a scannable summary into a sleek Shadow DOM slide-in reader drawer.
  - 1-click depth switch (**TL;DR**, **Key Points**, **Detailed**), summary language switcher (defaults to **English** — works on English or foreign articles!), **Copy**, **Listen**, and an inline **"Ask a follow-up question about this page"** bar.
- **Two Built-In Engines**
  - **Vertex AI — Gemini 3.1 Flash Lite / 3.5 Flash:** Calls `aiplatform.googleapis.com` (`x-goog-api-key`, `thinkingLevel: "MINIMAL"`) so usage draws from Google Cloud billing / credits with natural, context-aware translations.
  - **Fast Free NMT:** Zero-key instant fallback (`translate.googleapis.com`) that works out-of-the-box before adding an API key.
- **Auto (EN ↔ VI) + 16 Languages:** Automatic English/Vietnamese detection plus Japanese, Korean, Chinese, Spanish, French, German, Russian, Thai, and more.

## Install in Zen Browser

### Option 1: Permanent Install (`.xpi` — Recommended)
1. Download `zen-ultrafast-translator.xpi` from the [Releases](https://github.com/K0rnhulio/ZenTranslator/releases) page (or build it locally with `.\scripts\pack-xpi.ps1`).
2. In Zen Browser, open `about:config` → accept the prompt → search `xpinstall.signatures.required` → set it to **`false`**.
3. Press `Ctrl+Shift+A` (Add-ons Manager) → click the **gear icon** → **Install Add-on From File...** → select `zen-ultrafast-translator.xpi`.

### Option 2: Temporary Load (10 seconds, no `about:config` change)
1. Open `about:debugging#/runtime/this-firefox` in Zen Browser.
2. Click **Load Temporary Add-on...** and select `manifest.json`.

### Tip: Disable Zen / Firefox's Built-In Translator
Open `about:config` → search `browser.translations` → set `browser.translations.enable` to **`false`**, then restart Zen Browser.

## Optional: Enable Vertex AI (`gemini-3.1-flash-lite`)

1. Click the **Zen Translator** toolbar icon → **Settings** tab.
2. Paste your Vertex AI API key (`AQ...`, restricted to `aiplatform.googleapis.com` with `roles/aiplatform.user`) and click **Test**.
3. The extension automatically switches to **Vertex AI — Gemini 3.1 Flash Lite**.

## Development & Testing

```powershell
# Run syntax, cache, Fast NMT, and optional live Vertex AI tests
$env:GEMINI_API_KEY="AQ..." # optional
node scripts/test-engine.mjs

# Package dist/zen-ultrafast-translator.xpi
powershell -ExecutionPolicy Bypass -File scripts/pack-xpi.ps1
```
