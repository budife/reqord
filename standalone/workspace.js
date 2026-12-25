const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function createWorkspace(directory = process.env.REQORD_DATA_DIR ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'reqord')) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(directory, 'workspace.sqlite'));
  db.exec("PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS workspace (key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT OR IGNORE INTO workspace VALUES ('revision','0')");
  const version = db.prepare("SELECT value FROM workspace WHERE key='revision'");
  const all = db.prepare("SELECT key,value FROM workspace WHERE key!='revision'");
  const put = db.prepare('INSERT OR REPLACE INTO workspace VALUES (?,?)');
  const remove = db.prepare('DELETE FROM workspace WHERE key=?');

  function transact(changes, expected) {
    db.exec(changes ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      let revision = Number(version.get().value);
      if (changes && expected !== revision) {
        db.exec('ROLLBACK');
        return null;
      }
      if (changes) {
        for (const [key, value] of changes) {
          if (value === null) remove.run(key);
          else put.run(key, value);
        }
        put.run('revision', String(++revision));
      }
      const rows = changes || expected === revision ? undefined : all.all().map(row => [row.key, row.value]);
      db.exec('COMMIT');
      return { revision, rows };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return { transact, close: () => db.close() };
}

const allowed = /^(?:reqord-request-work-orders|reqord-activities|synaps-project-work-orders|reqord-backup-\d+(?:-\d+)?)$/;
function workspaceApi(factory = createWorkspace) {
  let workspace;
  return async function handle(req, res) {
    const send = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(data));
    };
    const host = req.headers.host;
    if (!/^(?:localhost|127\.0\.0\.1):\d+$/.test(host) || req.headers['x-reqord'] !== 'workspace' ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) return send(403);
    try {
      workspace ||= factory();
      if (req.method === 'GET') return send(200, workspace.transact(null, Number(req.headers['x-revision'])));
      if (req.method !== 'PUT' || req.headers['content-type'] !== 'application/json') return send(405);
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) return send(413);
        chunks.push(chunk);
      }
      const { revision, changes } = JSON.parse(Buffer.concat(chunks).toString());
      if (!Number.isSafeInteger(revision) || !Array.isArray(changes) || !changes.length ||
          !changes.every(pair => Array.isArray(pair) && pair.length === 2 &&
            typeof pair[0] === 'string' && allowed.test(pair[0]) &&
            (typeof pair[1] === 'string' || (pair[1] === null && pair[0].startsWith('reqord-backup-'))))) return send(400);
      const result = workspace.transact(changes, revision);
      send(result ? 200 : 409, result);
    } catch (error) {
      if (error instanceof SyntaxError) return send(400);
      console.error('Workspace database error', error.message);
      send(500);
    }
  };
}
module.exports = { createWorkspace, workspaceApi };
