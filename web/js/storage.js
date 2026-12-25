// One transaction per batch keeps edits, activity and rolling backups together.
// Views read a shared in-memory snapshot, populated before the first panel loads.
const reqordStore = (() => {
  const disk = document.currentScript?.dataset.storage === 'sqlite';
  const table = 'workspace';
  const orders = 'reqord-request-work-orders';
  const activities = 'reqord-activities';
  const legacy = 'synaps-project-work-orders';
  const revisionKey = 'revision';
  const cache = new Map();
  const pending = new Map();
  let db, channel;
  let revision = 0;
  let writing = false;
  let failed = false;
  let queued = false;
  let refreshRequested = false;

  function warn(message) {
    const warning = document.getElementById('storageWarning');
    warning.textContent = message;
    warning.hidden = !message;
  }

  function status() {
    const indicator = document.querySelector('.local-indicator');
    indicator.textContent = failed ? 'Belum tersimpan' : pending.size ? 'Menyimpan…' : 'Lokal';
    window.dispatchEvent(new Event('reqord-save'));
  }

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('reqord', 1);
      request.onblocked = () => warn('Tutup tab reqord lain agar database bisa dibuka.');
      request.onupgradeneeded = () => {
        // The upgrade and migration commit together. Keep the original data intact.
        const store = request.result.createObjectStore(table);
        for (const key of Object.keys(localStorage)) {
          if ([orders, activities, legacy].includes(key) || key.startsWith('reqord-backup-')) {
            store.put(localStorage.getItem(key), key);
          }
        }
        store.put(0, revisionKey);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        db = request.result;
        db.onversionchange = () => {
          db.close();
          warn('Database berubah. Muat ulang reqord sebelum melanjutkan.');
        };
        warn('');
        resolve();
      };
    });
  }

  async function request(changes, expected) {
    const headers = { 'X-Reqord': 'workspace' };
    const options = { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) };
    if (changes) {
      headers['Content-Type'] = 'application/json';
      options.method = 'PUT';
      options.body = JSON.stringify({ revision: expected, changes: [...changes] });
    } else if (expected !== undefined) headers['X-Revision'] = String(expected);
    const response = await fetch('/api/workspace', options);
    if (!response.ok) throw Object.assign(new Error('Workspace ' + response.status), { status: response.status });
    return response.json();
  }

  function applySnapshot(snapshot) {
    cache.clear();
    for (const [key, value] of snapshot.rows) cache.set(key, value);
    revision = snapshot.revision;
  }

  async function initializeDisk() {
    const snapshot = await request();
    if (snapshot.revision > 0) return applySnapshot(snapshot);
    // Only consult the old profile when the disk workspace is brand new.
    await open();
    await readBrowser(true);
    db.close();
    revision = 0;
    if (![...cache.values()].some(value => value && value !== '[]')) return;
    try {
      revision = (await request(cache, 0)).revision;
    } catch (error) {
      if (error.status !== 409) throw error;
      applySnapshot(await request());
      warn('Profil lain sudah mengisi penyimpanan lokal. Data lama profil ini tetap ada di IndexedDB.');
    }
  }

  function readBrowser(initial = false) {
    if (writing || pending.size) {
      refreshRequested = true;
      return;
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table);
      const store = tx.objectStore(table);
      const keys = store.getAllKeys();
      const values = store.getAll();
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        const rows = new Map(keys.result.map((key, i) => [key, values.result[i]]));
        const next = rows.get(revisionKey);
        if (!writing && !pending.size && (initial || next > revision)) {
          revision = next;
          cache.clear();
          rows.delete(revisionKey);
          rows.forEach((value, key) => cache.set(key, value));
          if (!initial) window.dispatchEvent(new Event('reqord-sync'));
        }
        resolve();
      };
    });
  }

  async function refresh() {
    try {
      if (!disk) return await readBrowser();
      if (writing || pending.size) { refreshRequested = true; return; }
      const snapshot = await request(null, revision);
      if (!writing && !pending.size && snapshot.revision > revision) {
        applySnapshot(snapshot);
        window.dispatchEvent(new Event('reqord-sync'));
      }
    }
    catch { warn('Gagal membaca perubahan dari tab lain. Muat ulang sebelum mengedit.'); }
  }

  function flush() {
    queued = false;
    if (writing || !pending.size || failed) return;
    writing = true;
    const batch = new Map(pending);
    let conflict = false;
    function abort() {
      writing = false;
      failed = true;
      warn((conflict ? 'Ada perubahan di tab lain.' : 'Gagal menyimpan data lokal.') +
        ' Perubahan di tab ini belum tersimpan. Ekspor JSON melalui Settings sebelum memuat ulang.');
      status();
    }
    function complete() {
      revision++;
      writing = false;
      for (const [key, value] of batch) {
        if (pending.get(key) === value) pending.delete(key);
      }
      channel?.postMessage(revision);
      status();
      if (pending.size) flush();
      else if (refreshRequested) {
        refreshRequested = false;
        refresh();
      }

    }
    if (disk) {
      request(batch, revision).then(complete, error => {
        conflict = error.status === 409;
        abort();
      });
      return;
    }
    try {
      const tx = db.transaction(table, 'readwrite');
      const store = tx.objectStore(table);
      const check = store.get(revisionKey);
      tx.onabort = abort;
      check.onsuccess = () => {
        // Never overwrite a newer workspace from a different tab.
        if (check.result !== revision) {
          conflict = true;
          tx.abort();
          return;
        }
        for (const [key, value] of batch) {
          if (value === null) store.delete(key);
          else store.put(value, key);
        }
        store.put(revision + 1, revisionKey);
      };
      tx.oncomplete = complete;
    } catch { abort(); }
  }

  function change(key, value) {
    if (value === null) cache.delete(key);
    else cache.set(key, value);
    pending.set(key, value);
    if (!queued && !writing && !failed) {
      queued = true;
      // Activity logging is queued in the same turn as the order edit.
      queueMicrotask(() => queueMicrotask(flush));
    }
    status();
  }

  // Report completion only once the transaction, including queued activity, settles.
  async function whenSaved() {
    await Promise.resolve();
    if (!pending.size || failed) return !failed;
    return new Promise(resolve => {
      function check() {
        if (pending.size && !failed) return;
        window.removeEventListener('reqord-save', check);
        resolve(!failed);
      }
      window.addEventListener('reqord-save', check);
    });
  }

  async function init() {
    if (disk) {
      await initializeDisk();
      setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    } else {
      await open();
      await readBrowser(true);
    }
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel('reqord-workspace');
      channel.onmessage = event => { if (event.data > revision) refresh(); };
    }

    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    window.addEventListener('beforeunload', event => {
      if (!pending.size) return;
      event.preventDefault();
      event.returnValue = '';
    });
  }

  // File handles use structured cloning and never belong in exported workspace data.
  async function backupFolder(handle) {
    const prefs = await new Promise((resolve, reject) => {
      const req = indexedDB.open('reqord-preferences', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('folders');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = prefs.transaction('folders', handle === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore('folders');
        const req = handle === undefined ? store.get('backup') :
          handle === null ? store.delete('backup') : store.put(handle, 'backup');
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { prefs.close(); }
  }

  return {
    disk,
    backupFolder,
    init,
    whenSaved,
    keys: () => [...cache.keys()],
    getItem: key => cache.get(key) ?? null,
    setItem: (key, value) => change(key, String(value)),
    removeItem: key => change(key, null),
    get saving() { return pending.size > 0; },
    get failed() { return failed; }
  };
})();
