// Test harness: extracts the app script, stubs the DOM, and runs all four
// discovery strategies in demo mode against the mock datasets.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'thebrain_15_thought_deduplicator.html'), 'utf8');

// --- Extract inline scripts (skip external src scripts) ---
const scriptMatches = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const appScript = scriptMatches.find(s => s.includes('startScanProcess'));
if (!appScript) throw new Error('App script not found');

// Syntax check first
new Function(appScript); // throws on syntax error
console.log('[PASS] App script parses without syntax errors');

// --- DOM stubs ---
function makeEl(extra = {}) {
  const classes = new Set();
  return Object.assign({
    value: '', textContent: '', innerText: '', innerHTML: '', disabled: false, style: {},
    classList: {
      add(...names) { names.forEach(n => classes.add(n)); },
      remove(...names) { names.forEach(n => classes.delete(n)); },
      toggle(name, force) { force ? classes.add(name) : classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    querySelector() { return null; }, querySelectorAll() { return [] },
    parentElement: { remove() {} }
  }, extra);
}

const elements = {};
function getEl(id) {
  if (!elements[id]) {
    elements[id] = makeEl({ id });
    const defaults = {
      'discovery-mode-select': 'keyword', 'bfs-max-depth': '2',
      'sweep-charset': 'abcdefghijklmnopqrstuvwxyz0123456789', 'sweep-delay': '0',
      'sweep-max-results': '100', 'batch-seed-charset': 'aeioust',
      'scan-max-results': '100', 'select-brain-a': 'brain-alpha-001',
      'select-brain-b': 'brain-beta-002'
    };
    if (defaults[id]) elements[id].value = defaults[id];
    if (id === 'scan-progress-box') elements[id].classList.add('hidden');
  }
  return elements[id];
}

const documentStub = {
  getElementById: getEl,
  querySelectorAll() { return []; },
  querySelector(sel) {
    if (sel === 'input[name="filterCriteria"]:checked') return { value: 'identical_name' };
    return null;
  },
  createElement() { return makeEl(); },
  body: makeEl()
};

const sandbox = {
  document: documentStub,
  window: { addEventListener() {}, location: { protocol: 'file:' } },
  lucide: { createIcons() {} },
  fetch: async () => { throw new Error('No network in test'); },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  console, setTimeout, clearTimeout, Promise, URLSearchParams, JSON, Math, Date,
  Map, Set, Array, Object, String, Number, parseInt, encodeURIComponent, Error, isNaN
};

const ctx = vm.createContext(sandbox);
vm.runInContext(appScript, ctx);
vm.runInContext('this.__test = { state, startScanProcess, toggleStrategyInputs, cancelDiscoveryScan, updateScanUI, BrainAPI, alignMapsByNames, indexThoughtsByName, MOCK_DATA_THOUGHTS_A, MOCK_DATA_THOUGHTS_B };', ctx);
const T = sandbox.__test;

let failures = 0;
function assert(cond, msg) {
  if (cond) console.log(`[PASS] ${msg}`);
  else { console.error(`[FAIL] ${msg}`); failures++; }
}

// __TESTS__

// Progress Status Box: must hide when the scan ends (success OR error)
function assertProgressBoxHidden(msg) {
  const box = getEl('scan-progress-box');
  assert(box.classList.contains('hidden'), msg);
}
function assertProgressBoxVisible(msg) {
  const box = getEl('scan-progress-box');
  assert(!box.classList.contains('hidden'), msg);
}

  assertProgressBoxHidden('Progress box starts hidden');

  // Progress box shows during active scan progress
  T.updateScanUI(true, 10, 'Testing active state...');
  assertProgressBoxVisible('Progress box visible during active scan');

  // Success path still hides the box
  T.updateScanUI(false, 100, 'Scan Complete!');
  assertProgressBoxHidden('Progress box hidden after successful scan completion');

  // Regression: error path must ALSO hide the box (previously required percent === 100)
  T.updateScanUI(true, 45, 'Deep inspecting...');
  assertProgressBoxVisible('Progress box visible mid-scan');
  T.updateScanUI(false, 0, 'Scan aborted.');
  assertProgressBoxHidden('Progress box hidden after scan error (updateScanUI(false, 0))');

(async () => {
  T.state.isDemoMode = true;
  T.state.config.brainA = { id: 'brain-alpha-001', label: 'Main Knowledge Base' };
  T.state.config.brainB = { id: 'brain-beta-002', label: 'Project Archives' };

  getEl('discovery-mode-select').value = 'sweep'; T.toggleStrategyInputs();
  getEl('discovery-mode-select').value = 'bfs'; T.toggleStrategyInputs();
  getEl('discovery-mode-select').value = 'keyword'; T.toggleStrategyInputs();
  console.log('[PASS] toggleStrategyInputs ran for all modes');

  const mapA = T.indexThoughtsByName([
    { sourceThought: { id: '1', name: ' Alpha ', cleanedUpName: 'Alpha' } },
    { sourceThought: { id: '2', name: 'Beta' } }
  ]);
  const mapB = T.indexThoughtsByName([{ sourceThought: { id: '9', name: 'alpha' } }]);
  assert(T.alignMapsByNames(mapA, mapB).length === 1, 'alignMapsByNames matches case-insensitively');

  // Strategy 1: Keyword (demo mode allows empty query -> full mocks)
  getEl('discovery-mode-select').value = 'keyword';
  getEl('scan-query-input').value = '';
  await T.startScanProcess();
  assert(T.state.rawDuplicatePairs.length === 4, `Keyword demo scan found 4 pairs (got ${T.state.rawDuplicatePairs.length})`);
  assert(T.state.stats.dupesFound === 4, 'Keyword stats.dupesFound = 4');
  assert(T.state.isScanning === false, 'isScanning reset after keyword scan');
  // Strategy 2: BFS (demo: tab seed for A, mock fallback seed for B)
  getEl('discovery-mode-select').value = 'bfs';
  getEl('bfs-max-depth').value = '2';
  await T.startScanProcess();
  console.log(`       BFS harvested counts: ${JSON.stringify(T.state.lastDiscoveryCounts)}`);
  assert(T.state.rawDuplicatePairs.length >= 1, `BFS demo scan produced pairs (got ${T.state.rawDuplicatePairs.length})`);
  assert(T.state.isScanning === false, 'isScanning reset after BFS scan');

  // Strategy 3: Character Sweep
  getEl('discovery-mode-select').value = 'sweep';
  getEl('sweep-charset').value = 'ae';
  getEl('sweep-delay').value = '0';
  await T.startScanProcess();
  assert(T.state.rawDuplicatePairs.length === 4, `Sweep demo scan found 4 pairs (got ${T.state.rawDuplicatePairs.length})`);
  assert(T.state.lastDiscoveryCounts.a === 4 && T.state.lastDiscoveryCounts.b === 4, 'Sweep deduplicated by id: 4/4');

  // Strategy 4: Batch Seed
  getEl('discovery-mode-select').value = 'batch';
  getEl('batch-seed-charset').value = 'aeioust';
  await T.startScanProcess();
  assert(T.state.rawDuplicatePairs.length === 4, `Batch Seed demo scan found 4 exact matches (got ${T.state.rawDuplicatePairs.length})`);
  assert(T.state.stats.dupesFound === 4, 'Batch Seed stats.dupesFound = 4');

  // Cancellation: simulate cancel after the 2nd search call
  getEl('discovery-mode-select').value = 'sweep';
  getEl('sweep-charset').value = 'abcdefghijklmnopqrstuvwxyz';
  getEl('sweep-delay').value = '0';
  const origSearch = T.BrainAPI.searchThoughts.bind(T.BrainAPI);
  let calls = 0;
  T.BrainAPI.searchThoughts = async (...args) => {
    calls++;
    if (calls >= 2) T.state.scanCancelled = true;
    return origSearch(...args);
  };
  await T.startScanProcess();
  T.BrainAPI.searchThoughts = origSearch;
  assert(T.state.isScanning === false, 'isScanning reset after cancelled scan');
  assert(T.state.scanCancelled === false, 'scanCancelled flag reset in finally');
  assertProgressBoxHidden('Progress box hidden after cancelled scan');

  console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})().catch(err => { console.error('Harness error:', err); process.exit(1); });
