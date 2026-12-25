// Serve only the files used by REQORD. Never expose the project directory.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assets = new Set([
  'index.html', 'login.html', 'public.html', 'summary.html', 'board.html',
  'css/navigation.css', 'css/styles.css', 'css/workspace.css', 'css/public.css', 'css/board.css', 'favicon.svg', 'js/launch.js', 'js/release-notes.js',
  'js/app.js', 'js/public.js', 'js/summary.js', 'js/board.js', 'vendor/xlsx.full.min.js'
]);
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml'
};
function serve(req, res) {
  const route = req.url.split('?')[0];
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
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'"
    });
    res.end(data);
  });
}
if (require.main === module) {
  http.createServer(serve).listen(5501, '127.0.0.1', () => console.log('http://127.0.0.1:5501/'));
}
module.exports = serve;
