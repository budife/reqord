const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

function load(name, symbol) {
  return vm.runInNewContext(fs.readFileSync('web/js/' + name + '.js', 'utf8') + '\n' + symbol);
}

test('calendar groups by local deadline and keeps multiple entries on leap day', () => {
  const deadlines = load('calendar', 'deadlinesForMonth');
  const rows = [
    {date:'2028-02-29T21:00'}, {date:'2028-03-01'}, {date:'2028-02-01'},
    {date:'2028-02-29T08:00'}, {requestDate:'2028-02-02'}
  ];
  const {due, byDay} = deadlines(rows, '2028-02');
  assert.deepEqual([...due], [rows[2], rows[3], rows[0]]);
  assert.deepEqual([...byDay.get('2028-02-29')], [rows[3], rows[0]]);
  assert.equal(deadlines(rows, '2027-02').due.length, 0);
});

test('List and Kanban share filters, sorting, multi-requestor matches and reset', () => {
  const bind = load('orders', 'bindOrderFilters');
  function panel() {
    const fields = new Map();
    const querySelector = id => {
      if (!fields.has(id)) fields.set(id, {
        addEventListener(type, handler) { this[type] = handler; }, focus() {}
      });
      return fields.get(id);
    };
    const filter = bind({ querySelector, isConnected: true }, () => {}, String);
    return { field: querySelector, filter };
  }
  const list = panel(), board = panel();
  const rows = [
    { title:'Foto', requestor:'Rani, Budi', priority:'normal', status:'working', requestDate:'2026-12-04' },
    { title:'Foto 2', requestor:'Rani', priority:'high', status:'working', requestDate:'2026-12-03' },
    { title:'Kartu', requestor:'Budi', priority:'low', status:'done', requestDate:'2026-12-01' }
  ];
  list.field('#searchInput').input({target:{value:'foto'}});
  list.field('#requestorFilter').change({target:{value:'Rani'}});
  list.field('#sortFilter').change({target:{value:'priority'}});
  assert.deepEqual(board.filter(rows), [rows[1], rows[0]]);
  assert.equal(board.field('#searchInput').value, 'foto');
  board.field('#statusFilter').change({target:{value:'done'}});
  assert.equal(list.filter(rows).length, 0);
  board.field('#resetOrders').click();
  assert.deepEqual(list.filter(rows), rows);
});

test('requestor colors stay consistent across views and order changes', () => {
  const palette = load('orders', '({ syncRequestorColors, getRequestorColor })');
  const rows = [{requestor:'Rani, Dian'}, {requestor:'Rani'}];
  palette.syncRequestorColors(rows);
  const color = palette.getRequestorColor('Rani');
  assert.notEqual(color, palette.getRequestorColor('Dian'));
  palette.syncRequestorColors(rows.reverse());
  assert.equal(palette.getRequestorColor(' Rani '), color);
});

test('deadline follows the request by three calendar days unless manually changed', () => {
  const {deadlineDay, bindDeadline} = load('orders', '({deadlineDay, bindDeadline})');
  assert.equal(deadlineDay('2028-02-26T18:45'), '2028-02-29');
  assert.equal(deadlineDay('2026-12-30T23:59'), '2027-01-02');
  const field = value => ({ value, addEventListener(key, fn) { this[key] = fn; } });
  const request = field('2026-01-30T12:00');
  const deadline = field('');
  const reset = bindDeadline(request, deadline);
  reset();
  assert.equal(deadline.value, '2026-02-02');
  request.value = '2026-02-01T12:00';
  request.input();
  assert.equal(deadline.value, '2026-02-04');
  deadline.value = '2026-02-10';
  deadline.input();
  request.value = '2026-02-02T12:00';
  request.change();
  assert.equal(deadline.value, '2026-02-10');
});

test('four priority levels preserve urgent in imports and order it first', () => {
  const {orderPriority, orderPriorities} = load('orders', '({orderPriority, orderPriorities})');
  assert.deepEqual([...orderPriorities], ['urgent', 'high', 'normal', 'low']);
  assert.equal(orderPriority('Urgent'), 'urgent');
  assert.equal(orderPriority('penting'), 'high');
  assert.equal(orderPriority(''), 'normal');
});

test('Kanban orders by creation time and resolves ties by insertion order', () => {
  const bind = load('orders', 'bindOrderFilters');
  const controls = {};
  const root = {querySelector: id => controls[id] ||= {
    addEventListener(type, fn) { this[type] = fn; }
  }};
  const filter = bind(root, () => {}, String, true);
  const items = [1, 2, 3].map(id => ({
    id, requestor: 'Budi', requestDate: '2026-12-25T10:00', createdAt: id === 1 ? 1 : 2
  }));
  assert.deepEqual(filter(items).map(item => item.id), [3, 2, 1]);
  controls['#sortFilter'].change({target: {value: 'oldest'}});
  assert.deepEqual(filter(items).map(item => item.id), [1, 2, 3]);
});

test('red suggestions require at least 99 percent full title similarity', () => {
  const near = load('orders', 'nearTitle');
  assert.ok(near(' Poster   Juni ', 'poster juni'));
  assert.ok(!near('Poster', 'Poster Juni'));
  assert.ok(near('x'.repeat(100), 'x'.repeat(99) + 'y'));
  assert.ok(near('x'.repeat(99), 'x'.repeat(100)));
  assert.ok(!near('x'.repeat(99), 'x'.repeat(98) + 'y'));
  assert.ok(!near('x'.repeat(100), 'x'.repeat(98) + 'yy'));
});

test('email subject cleanup strips only leading reply and forward prefixes', () => {
  const clean = load('orders', 'stripMailPrefixes');
  assert.equal(clean(' RE: fw: FwD :  Poster Mei'), 'Poster Mei');
  assert.equal(clean('Poster RE: Mei'), 'Poster RE: Mei');
  assert.equal(clean('Refresh: Poster'), 'Refresh: Poster');
  assert.equal(clean('FW: RE:'), '');
});

test('only active work before the local calendar day is overdue', () => {
  const late = load('orders','isOverdue');
  const today = '2026-12-26';
  for (const [status, date, expected] of [
    ['working','2026-12-25T23:59',true], ['working','2026-12-26T00:00',false],
    ['done','2026-12-25',false], ['cancelled','2026-12-25',false],
    ['new_request','',false], ['working','2026-12-27',false]
  ]) assert.equal(late({status, date}, today), expected);
});

test('editing ignores the current order but blocks a different normalized duplicate', () => {
  const valid = load('orders','editTitleIsValid');
  const field = {value:'Poster',setCustomValidity(error){this.error=error;},setAttribute(){},reportValidity(){}};
  const items = [{id:1,title:'Poster'},{id:'2',title:'Laporan QA'}];
  assert.ok(valid(field,items,'1'));
  field.value = 'RE: FW: laporan  qa';
  assert.ok(!valid(field,items,'1'));
  assert.match(field.error,/sudah digunakan/);
  field.value += ' revisi';
  assert.ok(valid(field,items,'1'));
});

test('JSON reminder waits seven days and stays off for an empty workspace', () => {
  const due = load('orders','backupDue');
  const week = 7 * 86400000;
  assert.equal(due(false,0),false);
  assert.equal(due(true,0),true);
  assert.equal(due(true,100,week+99),false);
  assert.equal(due(true,100,week+100),true);
});

test('reset clears search, status and ordering in both order views', () => {
  const bind = load('orders', 'bindOrderFilters');
  const fields = {};
  const root = {querySelector:id=>fields[id] ||= {addEventListener(type, fn){this[type]=fn;}}};
  const filter = bind(root,()=>{},String);
  const orders = [{title:'Baru',requestor:'QA',status:'working'}];
  fields['#searchInput'].input({target:{value:'old'}});
  fields['#statusFilter'].change({target:{value:'done'}});
  fields['#sortFilter'].change({target:{value:'oldest'}});
  assert.equal(filter(orders).length,0);
  bind.reset();
  assert.equal(filter(orders).length,1);
  assert.equal(fields['#searchInput'].value,'');
  assert.equal(fields['#statusFilter'].value,'all');
  assert.equal(fields['#sortFilter'].value,'newest');
});

test('reopening clears completion, edits preserve deadline time and filters exclude hidden rows', () => {
  const setStatus = load('orders','setOrderStatus');
  const item = {status:'done', completedAt:'old'};
  setStatus(item,'working');
  assert.equal(item.completedAt,'');
  assert.equal(item.done,false);
  setStatus(item,'done','new');
  setStatus(item,'done','later');
  assert.equal(item.completedAt,'new');
  const deadline = load('orders','editedDeadline');
  assert.equal(deadline('2027-01-02T13:00','2027-01-02'), '2027-01-02T13:00');
  const ids = new Set(['a','b']);
  load('orders','retainVisibleSelection')(ids,['b']);
  assert.deepEqual([...ids],['b']);
});
