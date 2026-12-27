import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(__dirname, '..');
const repoDir = path.resolve(extDir, '..');

function loadScript(relPath, sandbox) {
  const fullPath = path.join(extDir, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  vm.runInContext(code, sandbox, { filename: relPath });
}

function readLocalPropertiesKey(keyName) {
  if (process.env[keyName]) return process.env[keyName].trim();
  const lp = path.join(repoDir, 'local.properties');
  if (!fs.existsSync(lp)) return '';
  const lines = fs.readFileSync(lp, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(new RegExp(`^${keyName}\\s*=\\s*(.+)$`));
    if (m) return m[1].trim();
  }
  return '';
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  console.log('1. Validating manifest.json and JS syntax...');
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert(manifest.manifest_version === 2, 'Expected MV2 manifest');
  assert(manifest.browser_specific_settings?.gecko?.id, 'Expected gecko extension id');

  const jsFiles = [
    'src/shared/constants.js',
    'src/background/cache.js',
    'src/background/engines.js',
    'src/background/background.js',
    'src/content/dom-walker.js',
    'src/content/popover.js',
    'src/content/summarizer.js',
    'src/content/page-translator.js',
    'src/content/content.js',
    'src/popup/popup.js',
  ];
  for (const rel of jsFiles) {
    const code = fs.readFileSync(path.join(extDir, rel), 'utf8');
    new vm.Script(code, { filename: rel });
  }
  console.log(`   OK — manifest.json + ${jsFiles.length} JS files parsed cleanly.`);

  // Load shared + cache + engines into sandbox
  const sandbox = vm.createContext({
    globalThis: {},
    fetch,
    TextDecoder,
    URLSearchParams,
    DOMException,
    AbortController,
    console,
    Date,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Error,
    Promise,
    Math,
  });
  sandbox.globalThis = sandbox;

  loadScript('src/shared/constants.js', sandbox);
  loadScript('src/background/cache.js', sandbox);
  loadScript('src/background/engines.js', sandbox);

  const Shared = sandbox.ZenTranslateShared;
  const Cache = sandbox.ZenTranslateCache;
  const Engines = sandbox.ZenTranslateEngines;

  console.log('2. Testing language auto-detection & LRU cache...');
  assert(Shared.resolveTargetLang('auto-en-vi', 'Breaking news: Scientists discover water on Mars') === 'vi', 'EN -> VI');
  assert(Shared.resolveTargetLang('auto-en-vi', 'Hôm nay trời rất đẹp ở Sài Gòn') === 'en', 'VI -> EN');

  const c = new Cache(2);
  c.set('e', 'vi', 'natural', 'a', 'A');
  c.set('e', 'vi', 'natural', 'b', 'B');
  assert(c.get('e', 'vi', 'natural', 'a') === 'A', 'LRU hit');
  c.set('e', 'vi', 'natural', 'c', 'C'); // evicts 'b'
  assert(c.get('e', 'vi', 'natural', 'b') === undefined, 'LRU eviction');
  assert(c.get('e', 'vi', 'natural', 'a') === 'A', 'LRU retained');
  console.log('   OK — Auto EN↔VI detection and LRU cache passed.');

  console.log('3. Live-testing Fast Free NMT (batch + selection)...');
  const nmtItems = [
    { id: 1, text: 'Zen Browser is a beautifully designed Firefox-based browser.' },
    { id: 2, text: 'Translate full websites or selected text instantly.' },
    { id: 3, text: 'Right-click any highlighted text to translate.' },
  ];
  const nmtResults = new Map();
  const t0 = Date.now();
  await Engines.streamFastNmtBatch({
    items: nmtItems,
    targetLang: 'vi',
    onItem: (id, tr) => nmtResults.set(id, tr),
  });
  const nmtMs = Date.now() - t0;
  assert(nmtResults.size === 3, `Expected 3 Fast NMT items, got ${nmtResults.size}`);
  console.log(`   OK — Fast NMT 3-item batch in ${nmtMs} ms:`);
  for (const [id, tr] of nmtResults) {
    console.log(`     [${id}] ${tr}`);
  }

  const vertexKey = readLocalPropertiesKey('GEMINI_API_KEY');
  if (!vertexKey) {
    console.log('4. Skipping live Vertex AI test (GEMINI_API_KEY not found in local.properties).');
    return;
  }

  console.log('4. Live-testing Vertex AI Gemini 3.1 Flash Lite (SSE batch with inline markers + selection)...');
  const vertexItems = [
    { id: 10, text: 'Zen Browser is built on Firefox with vertical tabs and split views.' },
    { id: 11, text: '⟦0⟧Click ⟦/0⟧⟦1⟧here⟦/1⟧⟦2⟧ to learn ⟦/2⟧⟦3⟧more⟦/3⟧⟦4⟧ about privacy.⟦/4⟧' },
    { id: 12, text: 'Ultrafast streaming translation powered by Vertex AI.' },
  ];
  const vertexResults = new Map();
  const vt0 = Date.now();
  let firstItemMs = null;
  await Engines.streamVertexBatch({
    items: vertexItems,
    targetLang: 'vi',
    engine: Shared.ENGINES.VERTEX_FLASH_LITE,
    apiKey: vertexKey,
    viTone: 'natural',
    onItem: (id, tr) => {
      if (firstItemMs === null) firstItemMs = Date.now() - vt0;
      vertexResults.set(id, tr);
    },
  });
  const vertexTotalMs = Date.now() - vt0;
  assert(vertexResults.size === 3, `Expected 3 Vertex items, got ${vertexResults.size}`);
  const inlineTr = vertexResults.get(11);
  assert(inlineTr && inlineTr.includes('⟦0⟧') && inlineTr.includes('⟦1⟧'), `Inline markers preserved: ${inlineTr}`);
  console.log(`   OK — Vertex AI batch: first item in ${firstItemMs} ms, all 3 in ${vertexTotalMs} ms:`);
  for (const [id, tr] of vertexResults) {
    console.log(`     [${id}] ${tr}`);
  }

  const st0 = Date.now();
  let firstChunkMs = null;
  let selOut = '';
  await Engines.streamVertexSelection({
    text: 'Ship fast, break nothing.',
    context: 'Software engineering motto for browser extensions.',
    targetLang: 'vi',
    engine: Shared.ENGINES.VERTEX_FLASH_LITE,
    apiKey: vertexKey,
    viTone: 'natural',
    onDelta: (_chunk, full) => {
      if (firstChunkMs === null) firstChunkMs = Date.now() - st0;
      selOut = full;
    },
  });
  const selMs = Date.now() - st0;
  assert(selOut.trim().length > 0, 'Selection output non-empty');
  console.log(`   OK — Vertex AI selection stream: first token in ${firstChunkMs} ms, done in ${selMs} ms → "${selOut.trim()}"`);

  console.log('5. Live-testing Vertex AI Website Summarizer (SSE streaming in English)...');
  const sampleUrl = 'https://www.vietnam.vn/en/nguon-cung-chuyen-bien-gia-bat-dong-san-buoc-dau-dieu-chinh-ha-nhiet';
  let articleText = '';
  let articleTitle = 'Real estate supply shifts, prices begin to cool down';
  try {
    const resp = await fetch(sampleUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (resp.ok) {
      const html = await resp.text();
      const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleM) articleTitle = titleM[1].replace(/\s+/g, ' ').trim();
      const pMatches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
        .map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim())
        .filter((t) => t.length >= 40);
      articleText = pMatches.join('\n').slice(0, 12000);
    }
  } catch {
    // Fallback sample if offline
  }
  if (articleText.length < 200) {
    articleText =
      'Vietnam real estate market is seeing improved housing supply in major cities like Hanoi and Ho Chi Minh City as legal bottlenecks ease. Increased new launches have helped stabilize prices and caused initial cooling in several apartment segments after prolonged rapid increases.';
  }

  const sumT0 = Date.now();
  let sumFirstMs = null;
  let summaryOut = '';
  await Engines.streamVertexSummary({
    title: articleTitle,
    url: sampleUrl,
    text: articleText,
    targetLang: 'en',
    style: 'keypoints',
    engine: Shared.ENGINES.VERTEX_FLASH_LITE,
    apiKey: vertexKey,
    viTone: 'natural',
    onDelta: (_chunk, full) => {
      if (sumFirstMs === null) sumFirstMs = Date.now() - sumT0;
      summaryOut = full;
    },
  });
  const sumTotalMs = Date.now() - sumT0;
  assert(summaryOut.trim().length > 80, 'Summary output non-empty');
  console.log(`   OK — Vertex AI summary (${articleText.length} chars input): first token in ${sumFirstMs} ms, done in ${sumTotalMs} ms:`);
  console.log('--- SAMPLE SUMMARY ---');
  console.log(summaryOut.trim());
  console.log('----------------------');

  console.log('\nALL TESTS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
