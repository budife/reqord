// Functional test for the data-safety layer: rolling backup, corrupt-storage fallback,
// The real functions are extracted from app.js (so we test shipped code, not a copy)
// and run in a vm sandbox with a mock localStorage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('web/js/app.js', 'utf8');

function extractFn(src, name) {
  const start = src.search(new RegExp(`function ${name}\\b`));
  assert.notEqual(start, -1, `function ${name} not found`);
  const braceStart = src.indexOf('{', start);
  let depth = 0;
  for (let i = braceStart; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error('unbalanced braces for ' + name);
}

function makeLocalStorage() {
  // Objeck-nya sendiri jadi backing store supaya Object.keys(localStorage) ikut melihat isinya
  // (app.js pakai Object.keys untuk enumerasi backup).
  return {
    getItem(k) { return k in this ? this[k] : null; },
    setItem(k, v) { this[k] = String(v); },
    removeItem(k) { delete this[k]; },
  };
}

const storage = makeLocalStorage();
let items = [];
let activities = [];

const sandbox = {
  console,
  localStorage: storage,
  showToast: () => {},
  items: null,
  normalizeItem: item => ({ ...item }),
  repairItemIds: list => list,
  // constants used by the extracted code
  STORAGE_KEY: 'reqord-request-work-orders',
  ACTIVITIES_KEY: 'reqord-activities',
  LEGACY_STORAGE_KEY: 'synaps-project-work-orders',
  BACKUP_PREFIX: 'reqord-backup-',
  BACKUP_LIMIT: 5,
};
// Jam palsu supaya throttle rotateBackup bisa diuji deterministik.
let clock = 1700000000000;
const RealDate = Date;
sandbox.Date = Object.assign(function () { return new RealDate(clock); }, { now: () => clock });
sandbox.window = sandbox;
vm.createContext(sandbox);

const names = ['listBackupKeys', 'rotateBackup', 'latestBackup', 'loadItems',
  'persistDraft'];
for (const name of names) vm.runInContext(extractFn(source, name), sandbox, { filename: 'extracted:' + name });
vm.runInContext(`
  var items = []; var activities = [];
  var hasUnsavedChanges = false;
  var lastBackupAt = 0; var lastBackupJson = null;
`, sandbox);

const run = code => vm.runInContext(code, sandbox);

// --- Test 1: rolling backup keeps at most BACKUP_LIMIT entries ---
storage.setItem('reqord-request-work-orders', JSON.stringify([{ id: 'a', title: 'A' }]));
run(`rotateBackup(localStorage.getItem(STORAGE_KEY));`);
clock += 2000;
storage.setItem('reqord-request-work-orders', JSON.stringify([{ id: 'b' }]));
run(`rotateBackup(localStorage.getItem(STORAGE_KEY));`);
assert.equal(run(`listBackupKeys().length`), 2, 'two backups expected');
for (let i = 3; i <= 7; i++) {
  clock += 2000;
  storage.setItem('reqord-request-work-orders', JSON.stringify([{ id: 'x' + i }]));
  run(`rotateBackup(localStorage.getItem(STORAGE_KEY));`);
}
assert.equal(run(`listBackupKeys().length`), 5, 'backup count capped at 5');

// --- Test 1b: throttle & dedupe — write identik / beruntun tidak menambah backup ---
const before = run(`listBackupKeys().length`);
run(`rotateBackup(localStorage.getItem(STORAGE_KEY));`);          // konten sama persis -> dedupe
clock += 100;                                                       // < 1,5s -> throttle
storage.setItem('reqord-request-work-orders', JSON.stringify([{ id: 'burst' }]));
run(`rotateBackup(localStorage.getItem(STORAGE_KEY));`);          // throttle aktif -> dilewati
assert.equal(run(`listBackupKeys().length`), before, 'no extra backup under throttle/dedupe');

// --- Test 2: loadItems falls back to the latest backup when main storage is corrupt ---
storage.setItem('reqord-request-work-orders', '{ this is not valid json !!');
run(`items = []`);
const recovered = run(`loadItems()`);
assert.ok(Array.isArray(recovered), 'loadItems returns array after corruption');
assert.ok(recovered.length > 0, 'recovered items from backup');
assert.equal(JSON.parse(storage.getItem('reqord-request-work-orders')).length, recovered.length,
  'corrupt main storage rewritten from backup');

run('items = [{title:"Local"}]; persistDraft()');
assert.equal(JSON.parse(storage.getItem('reqord-request-work-orders'))[0].title, 'Local');
console.log('Local backup and recovery passed');
