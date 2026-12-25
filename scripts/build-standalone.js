const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
// Normalize text before encoding so Windows and Unix produce the same bundle.
const read = file => Buffer.from(fs.readFileSync(path.join(root, 'web', file), 'utf8').replace(/\r\n/g, '\n'));
const uri = (type, bytes) => 'data:' + type + ';base64,' + bytes.toString('base64');

function bundle() {
  const types = { '.svg': 'image/svg+xml', '.css': 'text/css;charset=utf-8', '.js': 'text/javascript;charset=utf-8' };
  return read('index.html').toString().replace(/(src|href|data-script)="((?:css|js)\/[\w.-]+|favicon\.svg)(?:\?[^"]*)?"/g,
    (_, attr, file) => {
      let bytes = read(file);
      if (file === 'js/app.js') {
        const excel = uri(types['.js'], read('vendor/xlsx.full.min.js'));
        bytes = Buffer.from(bytes.toString().replace('vendor/xlsx.full.min.js', excel));
      }
      return attr + '="' + uri(types[path.extname(file)], bytes) + '"';
    });
}

if (require.main === module) fs.writeFileSync(path.join(root, 'Reqord.html'), bundle());
module.exports = bundle;
