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

test('Settings provides exactly three transfer actions', () => {
  const page = bundle.staticPage();
  const settings = page.slice(page.indexOf('id="settingsDialog"'), page.indexOf('id="deleteDialog"'));
  assert.deepEqual([...settings.matchAll(/<button id="([^"]+)"/g)].map(m => m[1]),
    ['dataExportJSONBtn', 'dataImportBtn', 'dataExportExcelBtn']);
  assert.doesNotMatch(page, /excelFileInput|chooseFolder/);
});

test('Excel report preserves text, colors, filters and frozen header', () => {
  const source = fs.readFileSync('web/js/app.js', 'utf8');
  const make = require('node:vm').runInNewContext(source.slice(source.indexOf('function workOrderReport'), source.indexOf('async function doExportExcel')) + 'workOrderReport', {TextEncoder, TextDecoder, Uint8Array});
  const XLSX = require('../web/vendor/xlsx.full.min.js');
  const rows = ['urgent','normal'].map(priority => ({priority, title:'=A1', requestor:'QA', note:'A & B', subitems:[{title:'Layout',done:true}]}));
  const bytes = make(XLSX, rows, {});
  const sheet = XLSX.read(bytes, {type:'array', cellStyles:true}).Sheets['Work Orders'];
  assert.equal(sheet.A2.t, 's');
  assert.equal(sheet.A2.v, '=A1');
  assert.equal(sheet.I2.v, 'A & B');
  assert.equal(sheet.J2.v, '[x] Layout');
  assert.equal(sheet.A1.s.fgColor.rgb, '30573D');
  assert.equal(sheet.E2.s.fgColor.rgb, 'FFDADB');
  assert.equal(sheet.E3.s.fgColor.rgb, 'DDF2DA');
  assert.equal(sheet['!autofilter'].ref, 'A1:J3');
  const zip = XLSX.CFB.read(bytes, {type:'array'});
  assert.match(new TextDecoder().decode(XLSX.CFB.find(zip, '/xl/worksheets/sheet1.xml').content), /state="frozen"/);
});
