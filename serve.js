// Keep workspace data outside the public asset directory.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const workspace = require('./workspace').workspaceApi();
const assets = new Set([
  'index.html', 'login.html', 'public.html', 'summary.html', 'board.html',
  'css/interface.css', 'css/navigation.css', 'css/styles.css', 'css/workspace.css', 'css/public.css', 'css/board.css', 'favicon.svg', 'js/storage.js', 'js/orders.js', 'js/calendar.js', 'js/launch.js', 'js/release-notes.js',
  'js/app.js', 'js/public.js', 'js/summary.js', 'js/board.js', 'vendor/xlsx.full.min.js'
]);
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml'
};
function serve(req, res) {
  const route = req.url.split('?')[0];
  if (route === '/api/workspace') return workspace(req, res);
  const file = route === '/' ? 'index.html' : route.slice(1);
  if (!['GET', 'HEAD'].includes(req.method) || !route.startsWith('/') || !assets.has(file)) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(path.join(__dirname, 'web', file), (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': [
        "default-src 'none'", "connect-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
      ].join('; ')
    });
    // Only the local server provides the SQLite endpoint.
    if (file === 'index.html') {
      data = data.toString().replace('<script src="js/storage.js', '<script data-storage="sqlite" src="js/storage.js');
    }
    res.end(data);
  });
}
if (require.main === module) {
  http.createServer(serve).listen(5501, '127.0.0.1', () => console.log('http://127.0.0.1:5501/'));
}
module.exports = serve;
