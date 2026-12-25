const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const bundle = require('../scripts/build-standalone');

test('portable HTML contains current assets including Excel', () => {
  const html = fs.readFileSync('Reqord.html', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(html === bundle(), 'Run node scripts/build-standalone.js');
  assert.ok(!/(?:src|href|data-script)="(?:js|css|favicon|vendor)/.test(html));
  const app = html.match(/id="view-index"[^>]+data-script="[^"]+;base64,([^"]+)"/);
  assert.ok(Buffer.from(app[1], 'base64').toString().includes('data:text/javascript;charset=utf-8;base64,'));
});

test('folder backup waits for data and preserves the last nonempty snapshot', async () => {
  const source = fs.readFileSync('web/js/app.js', 'utf8');
  const listeners = {};
  const button = { addEventListener(type, fn) { listeners[type] = fn; } };
  const row = { querySelector: sel => sel === 'button' ? button : { addEventListener() {} } };
  const copies = [];
  let files = 0;
  const folder = {
    async getFileHandle(name) {
      files++;
      return { name, createWritable: async () => ({
        write: async data => copies.push(JSON.parse(data)), close: async () => {}
      }) };
    }
  };
  const data = {};
  require('node:vm').runInNewContext(source.slice(source.indexOf('// Keep the directory permission'), source.indexOf('function doExportJson')), {
    window: { location: { protocol: 'file:' }, showDirectoryPicker: async () => folder,
      addEventListener(type, fn) { listeners[type] = fn; } },
    viewRoot: { querySelector: () => row },
    STORAGE_KEY: 'orders', ACTIVITIES_KEY: 'log', today: () => '2026-12-26',
    crypto: require('node:crypto'),
    reqordStore: { getItem: key => data[key], whenSaved: async () => true }
  });
  await listeners.click();
  assert.equal(files, 0);
  data.orders = '[{"id":1}]';
  data.log = '[{"action":"add"}]';
  await listeners['reqord-save']();
  assert.equal(files, 1);
  assert.equal(copies[0].items[0].id, 1);
  assert.equal(copies[0].activities[0].action, 'add');
  data.orders = data.log = '[]';
  await listeners['reqord-sync']();
  assert.equal(copies.length, 1);
  await listeners.click();
  data.orders = '[{"id":2}]';
  await listeners['reqord-save']();
  assert.equal(copies.length, 1);
});

test('reload reuses a saved folder and asks for permission only on a click', async () => {
  const source = fs.readFileSync('web/js/app.js', 'utf8');
  const code = source.slice(source.indexOf('// Keep the directory permission'), source.indexOf('function doExportJson'));
  let permission = 'granted', writes = 0, prompts = 0, picks = 0;
  let stored = {
    name: 'Backup',
    queryPermission: async () => permission,
    requestPermission: async () => { prompts++; return 'granted'; },
    getFileHandle: async name => ({ name, createWritable: async () => ({
      write: async () => { writes++; }, close: async () => {}
    }) })
  };
  async function reload() {
    const button = { addEventListener(type, fn) { this[type] = fn; } };
    const row = { querySelector: sel => sel === 'button' ? button : { addEventListener() {} } };
    require('node:vm').runInNewContext(code, {
      window: { location: { protocol: 'file:' }, showDirectoryPicker: () => { picks++; }, addEventListener() {} },
      viewRoot: { querySelector: () => row }, crypto: require('node:crypto'),
      STORAGE_KEY: 'orders', ACTIVITIES_KEY: 'log', today: () => '2026-12-26',
      reqordStore: {
        getItem: key => key === 'orders' ? '[{"id":1}]' : '[]', whenSaved: async () => true,
        backupFolder: async value => value === undefined ? stored : (stored = value)
      }
    });
    await new Promise(resolve => setImmediate(resolve));
    return button;
  }
  await reload();
  assert.equal(writes, 1);
  permission = 'prompt';
  const button = await reload();
  assert.equal(button.textContent, 'Izinkan');
  assert.equal(prompts, 0);
  assert.equal(writes, 1);
  await button.click();
  assert.equal(prompts, 1);
  assert.equal(writes, 2);
  assert.equal(picks, 0);
  await button.click();
  assert.equal(stored, null);
});

test('Pages runs at the project root with browser storage and relative assets', () => {
  const html = fs.readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(html, bundle.staticPage());
  assert.doesNotMatch(html, /http-equiv="refresh"|data-storage="sqlite"/i);
  assert.match(html, /data-assets="web\/"/);
  for (const [, asset] of html.matchAll(/(?:src|href|data-script)="([^"?]+)/g)) {
    if (asset.startsWith('https://')) continue;
    assert.ok(asset.startsWith('web/') && fs.existsSync(asset), asset);
  }
  const storage = fs.readFileSync('web/js/storage.js', 'utf8');
  for (const mode of [undefined, 'sqlite']) {
    const disk = require('node:vm').runInNewContext(storage + '\nreqordStore.disk', {
      document: { currentScript: { dataset: { storage: mode } } }
    });
    assert.equal(disk, mode === 'sqlite');
  }
});
