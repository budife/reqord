const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const key = 'reqord-request-work-orders';
const storage = {
  keys() { return Object.keys(this); },
  getItem(k) { return this[k] ?? null; },
  setItem(k,v) { this[k] = String(v); },
  removeItem(k) { delete this[k]; }
};
const noop = () => {};
function start(name) {
  const nodes = new Map();
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, {
      value: '', dataset: {}, style: { setProperty: noop }, options: [], children: [],
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
      setAttribute: noop, getAttribute: () => '', appendChild: noop, remove: noop,
      querySelector: element, querySelectorAll: () => [], closest: () => null, focus: noop, reset: noop,
      addEventListener(event, fn) { this[event] = fn; },
      showModal() { this.open = true; }, close() { this.open = false; }
    });
    return nodes.get(id);
  }
  const document = Object.assign(element('document'), {
    readyState: 'complete', body: element('body'), documentElement: element('html'),
    getElementById: id => element('#'+id), createElement: element
  });
  const ctx = vm.createContext({
    document, console, reqordStore: storage, setTimeout: noop, clearTimeout: noop,
    setInterval: noop, queueMicrotask: fn => fn(), requestAnimationFrame: noop,
    fetch: () => { throw new Error('Offline mode must not fetch resources'); },
    addEventListener(event, fn) { ctx[event] = fn; }
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync('web/js/orders.js','utf8'), ctx);
  let source = fs.readFileSync('web/js/'+name+'.js','utf8');
  if (['public','summary'].includes(name)) source = source.slice(source.indexOf('{')+1,source.lastIndexOf('}'));
  vm.runInContext(source, ctx, { filename: name+'.js' });
  return { element, run: code => vm.runInContext(code, ctx), ctx };
}
// The shared List form logs activity asynchronously. Kanban must read the new log.
{
  const form = start('app');
  form.run("chooseRequestor('Dian')");
  assert.equal(form.element('#requestorInput').value, 'Dian');
  form.element('#requestorInput').value = 'Dian, ';
  form.run("chooseRequestor('Rani')");
  assert.equal(form.element('#requestorInput').value, 'Dian, Rani');
  const title = form.element('#titleInput');
  const add = form.element('#addDialog');
  add.querySelectorAll = () => [title];
  form.run('viewRoot.openAdd()');
  assert.equal(add.hasDraft(), false);
  title.value = 'Draft';
  assert.equal(add.hasDraft(), true);
  add.requestDiscard();
  const prompt = form.element('#discardDialog');
  assert.equal(prompt.open, true);
  prompt.returnValue = 'keep';
  prompt.close();
  assert.equal(add.open, true);
  assert.equal(title.value, 'Draft');
  add.requestDiscard();
  prompt.returnValue = 'discard';
  prompt.close();
  assert.equal(title.value, '');
  const jobs = [];
  form.ctx.queueMicrotask = fn => jobs.push(fn);
  let log;
  form.ctx.host = {
    append: noop, querySelector: form.element,
    refresh() { log = JSON.parse(storage.getItem('reqord-activities') || '[]'); }
  };
  form.run("viewRoot.openAdd('working', host)");
  form.element('#titleInput').value = 'Kanban add';
  form.element('#requestorInput').value = 'Tester';
  form.element('#submitAddDialog').click();
  while (jobs.length) jobs.shift()();
  assert.equal(log[0]?.action, 'Pekerjaan ditambahkan');
  assert.equal(JSON.parse(storage[key])[0].status, 'working');
  storage.removeItem(key);
  storage.removeItem('reqord-activities');
}
const app = start('app');
const field = app.element;
field('#addWorkOrderButton').click();
field('#titleInput').value = 'Local test';
field('#requestorInput').value = 'Tester';
field('#submitAddDialog').click();
assert.equal(JSON.parse(storage[key])[0].title, 'Local test');
field('#titleInput').value = 'RE: fw: LOCAL  test';
field('#titleInput').input();
assert.equal(field('#submitAddDialog').disabled, true);
field('#requestorInput').value = 'Another requester';
field('#submitAddDialog').click();
assert.equal(JSON.parse(storage[key]).length, 1);
field('#titleInput').value = 'Local test revised';
field('#titleInput').input();
assert.equal(field('#submitAddDialog').disabled, false);
assert.match(field('#titleNotice').textContent, /mirip/);
field('#activityPanel').hidden = false;
app.run("activities = Array.from({length: 32}, (_, i) => ({title:'Task ' + i, action:'Edit', requestor:'Tester'}))");
app.run('renderActivities()');
assert.equal(field('#historyCount').textContent, '1–10 dari 32 aktivitas');
field('#moreHistory').click();
assert.equal(field('#historyCount').textContent, '11–20 dari 32 aktivitas');
field('#moreHistory').click();
field('#moreHistory').click();
assert.equal(field('#historyCount').textContent, '31–32 dari 32 aktivitas');
assert.equal(field('#moreHistory').disabled, true);
field('#previousHistory').click();
assert.equal(field('#historyCount').textContent, '21–30 dari 32 aktivitas');
field('#historySearch').value = 'task 31';
field('#historySearch').input();
assert.equal(field('#historyCount').textContent, '1–1 dari 1 aktivitas');
field('#historySearch').value = 'unmatched';
field('#historySearch').input();
assert.match(field('#activityList').textContent, /Tidak ada/);
field('#activityPanel').hidden = true;
field('#settingsDialog').hidden = false;
app.ctx.document.refresh();
assert.ok(field('#dataMetaCount').textContent.includes('aktivitas'));
assert.equal(field('#dataMetaCount').textContent, '1 pekerjaan · 1 aktivitas');
assert.equal(field('#settingsDialog').hidden, false);
for (const name of ['app','board','public','summary']) {
  storage[key] = JSON.stringify([{id:'a',title:'Local',requestor:'Test',requestDate:'2026-12-10T11:00',status:'waiting_brief'}]);
  const tab = start(name);
  const rows = () => tab.run(name === 'board' ? 'REQORD_BOARD.items()' : 'items');
  assert.equal(rows()[0].status, 'waiting_brief');
  assert.ok(rows()[0].requestDate.startsWith('2026-12-10'));
  if (name !== 'board') {
    vm.runInContext('for (let i = 0; i < 401; i++) assignRequestorColor(String(i))', tab.ctx, { timeout: 1000 });
  }
  storage[key] = JSON.stringify(['on_hold','daily'].map(status => ({id:status,title:status,requestor:'Test',status})));
  tab.ctx['reqord-sync']();
  assert.equal(rows().length, 2);
  assert.ok(rows().every(row => row.status === 'new_request'));
  storage[key] = '[]';
  tab.ctx['reqord-sync']();
  assert.equal(rows().length, 0);
}
const day = offset => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};
storage[key] = JSON.stringify([-1, 0, 1, 4].map((offset, i) => ({
  id: i + 1, title: 'Logo', requestor: 'Rani, Dian', date: day(offset), status: 'new_request'
})));
const board = start('board').element('#boardKanban').innerHTML;
for (const tone of ['late','today','tomorrow','later']) assert.ok(board.includes('data-due="' + tone + '"'));
assert.equal(board.match(/class="board-add-card"/g).length, 8);
assert.doesNotMatch(board, /data-status="(?:on_hold|daily)"/);
assert.ok(board.includes('Hari ini') && board.includes('Besok'));
assert.ok(!board.includes('Tanggal masuk:'));
assert.equal(board.match(/class="column-toggle"/g).length, 8);
storage[key] = JSON.stringify(['new_request','done','working','cancelled'].map((status,id) => ({
  id: String(id + 1), title:'Job '+id, requestor:'Rani', status, requestDate:day(0), date:day(1)
})));
const summary = start('summary').element('#requestorTable').innerHTML;
assert.match(summary, /class="cancelled-cell">1</);
assert.deepEqual([...summary.matchAll(/<td[^>]*>(\d+)<\/td>/g)].map(match => Number(match[1])), [4,1,1,1,1]);
console.log('Local runtime checks passed');
const XLSX = require('../web/vendor/xlsx.full.min.js');
const sample = [{Title: 'Local test', Requestor: 'Tester', Status: 'Working', Team: 'Studio'}];
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sample), 'Work Orders');
const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
const restored = XLSX.read(bytes, { type: 'array', cellDates: true });
assert.deepEqual(XLSX.utils.sheet_to_json(restored.Sheets['Work Orders']), sample);
console.log('Local Excel round trip passed');
