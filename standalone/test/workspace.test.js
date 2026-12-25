const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createWorkspace } = require('../workspace');

test('workspace survives restart and rejects stale writes from another profile', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reqord-test-'));
  let store = createWorkspace(dir);
  try {
    const items = [{ id: 'one' }];
    const activities = [{ action: 'created' }];
    const data = {
      'reqord-request-work-orders': JSON.stringify(items),
      'reqord-activities': JSON.stringify(activities),
      'reqord-backup-1': JSON.stringify({ items, activities })
    };
    assert.equal(store.transact(Object.entries(data), 0).revision, 1);
    store.close();
    store = createWorkspace(dir);
    assert.equal(store.transact(null, 1).rows, undefined);
    assert.equal(store.transact([['reqord-activities', null]], 0), null);
    const snapshot = store.transact(null, 0);
    assert.equal(snapshot.revision, 1);
    assert.deepEqual(Object.fromEntries(snapshot.rows), data);
  } finally {
    store.close();
    fs.unlinkSync(path.join(dir, 'workspace.sqlite'));
    fs.rmdirSync(dir);
  }
});
