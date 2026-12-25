const assert = require('node:assert/strict');
const serve = require('../serve');
function check(url, expected) {
  return new Promise((resolve, reject) => {
    serve({url, method: 'GET'}, {
      writeHead(status, headers) { this.status = status; this.headers = headers; return this; },
      end(body) {
        try {
          assert.equal(this.status, expected, url);
          if (expected === 404) assert.equal(body, undefined);
          else {
            assert.ok(body.length);
            if (url === '/') assert.match(body.toString(), /data-storage="sqlite"/);
            assert.equal(this.headers['Cache-Control'], 'no-store');
            assert.equal(this.headers['X-Content-Type-Options'], 'nosniff');
            assert.equal(this.headers['Referrer-Policy'], 'no-referrer');
            const policy = this.headers['Content-Security-Policy'].split('; ');
            for (const directive of ["default-src 'none'", "script-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"]) {
              assert.ok(policy.includes(directive), directive);
            }
          }
          resolve();
        } catch (e) { reject(e); }
      }
    });
  });
}
const fs = require('node:fs');
const pages = fs.readdirSync('web').filter(name => name.endsWith('.html'));
const resources = new Set(pages);
for (const page of pages) {
  const html = fs.readFileSync('web/' + page, 'utf8');
  for (const [, reference] of html.matchAll(/(?:href|src|data-script)="([^"]+)"/g)) {
    if (!reference.startsWith('#') && !reference.startsWith('https://')) resources.add(reference.split('#')[0]);
  }
}
Promise.all([
  ...Array.from(resources, name => check('/' + name, 200)),
  ...['/', '/js/app.js?v=119', '/board.html', '/js/launch.js', '/vendor/xlsx.full.min.js'].map(url => check(url, 200)),
  ...['/requests/', '/requests/sample.json', '/scripts/import_to_supabase.py', '/.git/config', '/.env', '/README.md', '/docs/MEMORY.md', '/js/workbook-utils.js', '/../app.js'].map(url => check(url, 404))
]).then(() => console.log('Local server checks passed'));
