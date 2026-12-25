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
