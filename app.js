console.log('[reqord] v0.6.6');
const SUPABASE_URL = 'https://htyfykkurammflwefxgw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_iUul7iVeH-ReFlSxVT-ulQ_qhkgzPAz';
const supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
const STORAGE_KEY = 'reqord-request-work-orders';
const ACTIVITIES_KEY = 'reqord-activities';
const LEGACY_STORAGE_KEY = 'synaps-project-work-orders';
// Backup constants WAJIB di atas pemanggilan loadItems() di bawah — loadItems memakainya
// saat fallback, dan `const` yang belum tereksekusi (TDZ) akan melempar ReferenceError.
const BACKUP_PREFIX = 'reqord-backup-';
const BACKUP_LIMIT = 5;
const groups = { new_request: 'New Request', waiting_brief: 'Waiting Brief / Working Files', working: 'Working', draft_preview: '1st Draft', revision: 'In Revision', preview: 'Preview', done: 'Done', on_hold: 'On Hold', cancelled: 'Cancelled', daily: 'Daily' };
let userName = '';
try { const stored = localStorage.getItem('reqord-username'); if (stored) userName = atob(stored); } catch(e) {}
let isAdmin = false;
// Gate klien: hanya admin (login) yang boleh mengubah data. Penjaga utama tetap RLS Supabase;
// fungsi ini hanya mencegah UI tamu menulis lokal.
function canMutate() { if (isAdmin) return true; showToast('Login sebagai admin untuk mengubah data'); return false; }
let items = repairItemIds(loadItems());
let openedFileName = '';
let hasUnsavedChanges = false;
let hasUnsyncedChanges = false;
let syncSnapshot = new Map(); // id -> signature terakhir yang ada di cloud
let lastSyncedIds = loadLastSyncedIds(); // id yang terakhir ada di cloud (untuk deteksi hapus remote)
let pendingDeletes = loadPendingDeletes(); // id yang gagal dihapus dari cloud (akan di-retry saat sync)
let lastSyncTime = null;
let isLoadingFromCloud = false;
let syncState = 'idle'; // idle | syncing | error
let syncProgress = { done: 0, total: 0 };
let activities = loadStoredActivities(userName);
let isSaving = false;
let deletedItem = null;
let priorityFilter = 'all';
let statusFilter = 'all';
let sortFilter = 'newest';
let monthFilter = 'all';
let requestorFilter = 'all';
const PANEL_PAGE_SIZE = 20;
const panelLimits = {};
function resetPanelLimits() { Object.keys(panelLimits).forEach(key => delete panelLimits[key]); }

function listBackupKeys() { try { return Object.keys(localStorage).filter(key => key.startsWith(BACKUP_PREFIX)).sort(); } catch { return []; } }
let lastBackupAt = 0;
let lastBackupJson = null;
function rotateBackup(json) {
  if (!json) return;
  // Dedupe: konten sama dengan backup terakhir → lewati (hindari write sia-sia).
  if (json === lastBackupJson) return;
  // Throttle: maks 1 backup per 1,5 detik supaya edit cepat tidak memicu write beruntun.
  const now = Date.now();
  if (now - lastBackupAt < 1500) return;
  try {
    // Suffix anti-tabrakan kalau dua write terjadi di milidetik yang sama.
    const keys = listBackupKeys();
    const stamp = `${Date.now()}-${String(keys.length).padStart(4, '0')}`;
    localStorage.setItem(BACKUP_PREFIX + stamp, json);
    lastBackupAt = now;
    lastBackupJson = json;
    const all = listBackupKeys();
    while (all.length > BACKUP_LIMIT) localStorage.removeItem(all.shift());
  } catch { /* storage penuh / tidak tersedia */ }
}
function latestBackup() {
  const keys = listBackupKeys();
  if (!keys.length) return null;
  const key = keys[keys.length - 1];
  try {
    const raw = localStorage.getItem(key);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const when = Number(String(key).replace(BACKUP_PREFIX, '').split('-')[0]);
    return { key, items: parsed, when: Number.isFinite(when) ? when : 0 };
  } catch { return null; }
}

function loadItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    console.log('[reqord] loadItems: raw =', raw ? raw.slice(0, 100) : 'null');
    const current = JSON.parse(raw);
    if (Array.isArray(current)) {
      console.log('[reqord] loadItems: loaded', current.length, 'items');
      return current.map(normalizeItem);
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY));
    if (Array.isArray(legacy)) {
      const migrated = legacy.map(normalizeItem);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    console.log('[reqord] loadItems: no data, starting empty');
    return [];
  } catch (e) {
    console.error('[reqord] loadItems error:', e);
  }
  // Fallback: storage utama corrupt/kosong tanpa array → coba backup terakhir
  const backup = latestBackup();
  if (backup && backup.items.length) {
    console.warn('[reqord] loadItems: main storage gagal, restore dari backup', backup.key, backup.items.length, 'items');
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(backup.items)); } catch { /* ignore */ }
    return backup.items.map(normalizeItem);
  }
  return [];
}
function saveItems() { if (!canMutate()) return items; items.forEach(stampPreviewClock); hasUnsavedChanges = true; hasUnsyncedChanges = true; persistDraft(); updateSyncStatus(); debouncedSync(); return items; }

// Auto-move Preview -> Done setelah 3 hari. Penjaga utama di server:
// migration-12-preview-auto-done.sql (postgres + pg_cron, tetap jalan saat app tertutup).
// Fungsi di sini hanya menutup jeda UI: memperbarui tampilan admin yang sedang membuka app
// tanpa menunggu job 15 menit, dan menstempel jam masuk preview untuk perubahan status lokal.
const PREVIEW_AUTO_DONE_MS = 3 * 24 * 60 * 60 * 1000;
function stampPreviewClock(item) {
  if (item.status === 'preview') { if (!item.previewAt) item.previewAt = nowDateTime(); }
  else if (item.previewAt) item.previewAt = '';
}
function previewExpired(previewAt, nowMs = Date.now()) {
  if (!previewAt) return false;
  const started = new Date(String(previewAt).replace(' ', 'T')).getTime();
  if (!Number.isFinite(started)) return false;
  return nowMs - started >= PREVIEW_AUTO_DONE_MS;
}
function autoCompletePreviews() {
  if (!isAdmin) return 0;
  const nowMs = Date.now();
  let moved = 0;
  let stamped = 0;
  items.forEach(item => {
    if (item.status !== 'preview') return;
    if (!item.previewAt) { item.previewAt = nowDateTime(); stamped++; return; }
    if (!previewExpired(item.previewAt, nowMs)) return;
    item.status = 'done';
    item.done = true;
    item.completedAt = item.completedAt || new Date().toISOString();
    item.previewAt = '';
    addActivity('Selesai otomatis (preview 3 hari)', item);
    stamped++;
    moved++;
  });
  if (!moved) { if (stamped) persistDraft(); return 0; }
  saveItems();
  render();
  showToast(`${moved} work order pindah ke Done (lewat 3 hari di Preview)`);
  return moved;
}

let syncTimer = null;
let sbHasTeamColumn = null;
function debouncedSync() {
  if (!supabaseClient) return;
  supabaseClient.auth.getUser().then(({ data: { user } }) => {
    if (!user) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      sbSyncAll(true);
    }, 5000);
  });
}

function persistDraft() {
  try {
    const json = JSON.stringify(items);
    // Backup konten LAMA sebelum ditimpa, supaya ada titik pemulihan terakhir.
    const previous = localStorage.getItem(STORAGE_KEY);
    rotateBackup(previous);
    localStorage.setItem(STORAGE_KEY, json);
    try { localStorage.setItem(ACTIVITIES_KEY, JSON.stringify(activities)); } catch { /* ignore */ }
    hasUnsavedChanges = false;
    console.log('[reqord] persistDraft: saved', items.length, 'items');
    return true;
  } catch (e) {
    showToast('Gagal simpan: ' + (e.message || 'storage tidak tersedia'));
    console.error('[reqord] persistDraft error:', e);
    return false;
  }
}

function loadStoredActivities(username) { try { const raw = localStorage.getItem(username ? `reqord-activities-${username}` : ACTIVITIES_KEY); const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }
function saveStoredActivities(username, acts) { try { localStorage.setItem(username ? `reqord-activities-${username}` : ACTIVITIES_KEY, JSON.stringify(acts)); } catch { /* ignore */ } }
function loadLastSyncedIds() { try { const raw = localStorage.getItem('reqord-last-synced-ids'); const parsed = JSON.parse(raw); return new Set(Array.isArray(parsed) ? parsed : []); } catch { return new Set(); } }
function persistLastSyncedIds() { try { localStorage.setItem('reqord-last-synced-ids', JSON.stringify([...lastSyncedIds])); } catch { /* ignore */ } }
function loadPendingDeletes() { try { const raw = localStorage.getItem('reqord-pending-deletes'); const parsed = JSON.parse(raw); return new Set(Array.isArray(parsed) ? parsed : []); } catch { return new Set(); } }
function persistPendingDeletes() { try { localStorage.setItem('reqord-pending-deletes', JSON.stringify([...pendingDeletes])); } catch { /* ignore */ } }
function activityKey(activity) { return [activity.date, activity.action, activity.title, activity.details].join('|'); }
function addActivity(action, item = {}, details = '') { activities.unshift({ date: nowDateTime(), action, title: item.title || '', requestor: item.requestor || '', details, user: userName || 'Guest' }); saveStoredActivities(userName, activities); renderActivities(); }
function renderActivities() { const list = document.querySelector('#activityList'); if (!list) return; list.innerHTML = activities.length ? activities.map(activity => `<div class="activity-item"><strong>${escapeHtml(activity.action)}</strong><span>${escapeHtml(activity.title || activity.details || 'reqord')}</span><small>${escapeHtml(activity.user || 'Guest')}${activity.requestor ? ` · ${escapeHtml(activity.requestor)}` : ''} · ${escapeHtml(displayDate(activity.date, true))}</small></div>`).join('') : '<p class="activity-empty">Belum ada activity.</p>'; }
function removeActionCells() { document.querySelectorAll('.table-scroll tbody tr .row-actions').forEach(actions => actions.remove()); }
function makeRowsEditable() { if (!isAdmin) return; document.querySelectorAll('.table-scroll tbody tr').forEach(row => { const control = row.querySelector('[data-id]'); if (!control) return; const id = control.dataset.id; const item = findItem(id); const title = row.querySelector('.title-cell'); const requestor = row.querySelector('td:nth-child(2)'); if (title) { title.removeAttribute('contenteditable'); title.removeAttribute('data-action'); title.removeAttribute('data-id');  } if (requestor) { requestor.removeAttribute('contenteditable'); requestor.removeAttribute('data-action'); requestor.removeAttribute('data-id'); } const actions = row.querySelector('.row-actions'); const status = item.status; if (actions && !actions.querySelector('[data-row-action="edit"]')) actions.insertAdjacentHTML('afterbegin', `<button class="action-button edit-action" data-row-action="edit" data-id="${id}" title="Edit work order" aria-label="Edit work order">✎</button>`); if (actions && status === 'done') { if (!actions.querySelector('[data-row-action="revision"]')) actions.insertAdjacentHTML('beforeend', `<button class="action-button revision-action" data-row-action="revision" data-id="${id}" title="Kembalikan untuk revisi" aria-label="Kembalikan untuk revisi">↻</button>`); if (!actions.querySelector('[data-row-action="delete"]')) actions.insertAdjacentHTML('beforeend', `<button class="action-button delete-action" data-row-action="delete" data-id="${id}" title="Hapus" aria-label="Hapus">⌫</button>`); } if (status === 'new_request') actions.querySelector('[data-row-action="complete"]')?.remove();  }); }
function renderActiveFile() { const status = document.querySelector('#introStatus'); if (!status) return; const fileIsDirty = Boolean(openedFileName && hasUnsavedChanges); status.classList.toggle('is-dirty', fileIsDirty); status.title = openedFileName || 'Data tersimpan'; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
let _itemSeq = 0;
function generateItemId() { return `${Date.now().toString(36)}-${(++_itemSeq).toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
function repairItemIds(list) { const seen = new Set(); return (Array.isArray(list) ? list : []).map(item => { const id = String(item.id); if (seen.has(id)) return { ...item, id: generateItemId() }; seen.add(id); return item; }); }
function normalizeItem(item) { return { ...item, id: String(item.id || generateItemId()), title: String(item.title || '').trim(), requestor: String(item.requestor || item.owner || '').trim(), team: String(item.team || '').trim(), subitems: Array.isArray(item.subitems) ? item.subitems.map((subitem, index) => ({ id: subitem.id || `${item.id}-${index}`, title: String(subitem.title || '').trim(), done: Boolean(subitem.done), order: subitem.order ?? index })).filter(subitem => subitem.title) : [], status: normalizeStatus(item.status), priority: normalizePriority(item.priority), requestDate: normalizeDateValue(item.requestDate), date: normalizeDateValue(item.date || item.targetDone) || defaultDeadline(normalizeDateValue(item.requestDate)), done: Boolean(item.done) || normalizeStatus(item.status) === 'done', completedAt: item.completedAt || '', previewAt: String(item.previewAt || ''), updatedAt: item.updatedAt || '', month: (normalizeDateValue(item.requestDate) || normalizeDateValue(item.date || item.targetDone) || defaultDeadline(normalizeDateValue(item.requestDate))).slice(0, 7), public: Boolean(item.public) }; }
function normalizeStatus(value) {
  const text = String(value || '').toLowerCase();
  if (text === 'daily') return 'daily';
  if (text === 'waiting_brief' || text === 'waiting_brief_working_files' || (text.includes('waiting') && (text.includes('brief') || text.includes('working files') || text.includes('full')))) return 'waiting_brief';
  if (text.includes('revision') || text.includes('revisi')) return 'revision';
  if (text.includes('1st') || text.includes('first') || text.includes('draft')) return 'draft_preview';
  if (text.includes('preview') || text.includes('review')) return 'preview';
  if (text.includes('working') || text.includes('ongoing') || text.includes('progress') || text.includes('kerja')) return 'working';
  if (text.includes('done') || text.includes('selesai') || text.includes('complete')) return 'done';
  if (text.includes('cancelled') || text.includes('cancel') || text.includes('batal')) return 'cancelled';
  if (text.includes('on hold') || text.includes('on_hold') || text.includes('hold')) return 'on_hold';
  if (text.includes('approved') || text.includes('approve')) return 'done';
  return 'new_request';
}
function normalizePriority(value) { const text = String(value || 'normal').toLowerCase(); return text.includes('high') || text.includes('penting') ? 'high' : text.includes('low') || text.includes('nanti') ? 'low' : 'normal'; }

function normalizeDateValue(value) { if (!value) return ''; if (value instanceof Date) return `${localDate(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`; return String(value).trim().replace(' ', 'T').slice(0, 16); }
function defaultDeadline(requestDate) { if (!requestDate) return ''; const base = new Date(requestDate.includes('T') ? requestDate : `${requestDate}T00:00:00`); if (Number.isNaN(base.getTime())) return ''; base.setDate(base.getDate() + 3); return normalizeDateValue(base); }
function nowDateTime() { const date = new Date(); return `${localDate(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
function itemSignature(item) { const compact = {}; Object.entries(normalizeItem(item)).forEach(([key, value]) => { if (key === 'updatedAt' || key === 'previewAt' || value === undefined || value === null || value === '') return; compact[key] = value; }); return JSON.stringify(compact); }
function today() { return localDate(new Date()); }
function localDate(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function displayDate(value, includeTime = false) { if (!value) return 'No date'; const date = new Date(value.includes('T') ? value : `${value}T00:00:00`); if (Number.isNaN(date.getTime())) return value; return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...(includeTime ? { year: 'numeric' } : {}) }) + (includeTime && value.includes('T') ? `, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''); }
function formatShortDate(value) { if (!value) return ''; const text = String(value); const date = new Date(`${text.slice(0, 10)}T00:00:00`); if (Number.isNaN(date.getTime())) return text; return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`; }
function formatRequestDate(value) { if (!value) return '<span class="date-empty">—</span>'; const text = String(value); const date = new Date(text.includes('T') ? text.slice(0, 16) : `${text.slice(0, 10)}T00:00:00`); if (Number.isNaN(date.getTime())) return escapeHtml(text); const time = text.includes('T') ? `, ${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}` : ''; return `${formatShortDate(text)}${time}`; }
function targetDoneLabel(value) { if (!value) return '<span class="target-empty">No deadline</span>'; const text = String(value); const target = new Date(`${text.slice(0, 10)}T00:00:00`); const current = new Date(`${today()}T00:00:00`); if (Number.isNaN(target.getTime())) return escapeHtml(text); const days = Math.ceil((target - current) / 86400000); const badge = days < 0 ? `<span class="deadline-badge is-late">Terlambat ${Math.abs(days)} hari</span>` : days === 0 ? '<span class="deadline-badge is-today">Hari ini</span>' : days === 1 ? '<span class="deadline-badge is-soon">Besok</span>' : `<span class="deadline-plain">${days} hari lagi</span>`; return `${badge}<span class="deadline-date">${formatShortDate(text)}</span>`; }
function urgencyClass() { return ''; }
const requestorColorMap = new Map();
const requestorHueSet = new Set();
function assignRequestorColor(name) {
  if (requestorColorMap.has(name)) return requestorColorMap.get(name);
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  let hue = hash % 360;
  while (requestorHueSet.has(hue)) hue = (hue + 1) % 360;
  requestorHueSet.add(hue);
  const color = `hsl(${hue} 68% 42%)`;
  requestorColorMap.set(name, color);
  return color;
}
function syncRequestorColors(list) {
  requestorColorMap.clear();
  requestorHueSet.clear();
  const names = [...new Set((list || []).flatMap(item => String(item.requestor || '').split(',').map(value => value.trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b));
  names.forEach(assignRequestorColor);
}
function getRequestorColor(name) {
  const clean = String(name || '').trim();
  if (!clean) return 'hsl(0 0% 48%)';
  return assignRequestorColor(clean);
}

function renderRequestorPills(requestor) {
  if (!requestor) return '<span class="requestor-pill" title="Unknown" style="background:#9ca3af">Unknown</span>';
  return requestor.split(',').map(r => r.trim()).filter(Boolean).map(r => {
    const color = getRequestorColor(r);
    return `<span class="requestor-pill" title="${escapeHtml(r)}" style="background:${color}">${escapeHtml(r)}</span>`;
  }).join(' ');
}

function getTeamPalette(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = ((hash << 5) - hash) + name.charCodeAt(i);
  const hue = Math.abs(hash) % 360;
  return {
    text: `hsl(${hue} 48% 32%)`,
    bg: `hsl(${hue} 60% 95%)`,
    border: `hsl(${hue} 32% 82%)`
  };
}
function teams() {
  return [...new Set(items.map(item => String(item.team || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function renderTeamSuggestions(inputId = 'teamInput', suggestionsId = 'teamSuggestions') {
  const input = document.querySelector('#' + inputId);
  const suggestions = document.querySelector('#' + suggestionsId);
  if (!input || !suggestions) return;
  const query = input.value.trim().toLowerCase();
  if (!query && document.activeElement !== input) { closeRequestorSuggestions(suggestionsId, inputId); return; }
  const matches = teams().filter(name => !query || name.toLowerCase().includes(query)).slice(0, 6);
  suggestions.innerHTML = matches.length ? `<div class="suggestion-heading">${query ? 'Matching teams' : 'Recent teams'}<span>${matches.length}</span></div>${matches.map(name => `<button type="button" role="option" data-team="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')}` : '';
  suggestions.hidden = !matches.length;
  syncSuggestionSpacer(suggestionsId);
}
function requestors() {
  return [...new Set(items.flatMap(item => String(item.requestor || '').split(',')).map(name => name.trim()).filter(Boolean))];
}
function similarityScore(query, name) { if (!query) return 1; if (name === query) return 100; if (name.includes(query)) return 80 - name.indexOf(query); if (query.length < 3) return 0; const matches = [...query].filter(character => name.includes(character)).length; return matches / query.length >= .7 ? 40 - (name.length - query.length) : 0; }
let requestorMatches = [];
let requestorActiveIndex = -1;
function initials(name) { return String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase(); }
function renderRequestorSuggestions(inputId = 'requestorInput', suggestionsId = 'requestorSuggestions') { const input = document.querySelector('#' + inputId); const suggestions = document.querySelector('#' + suggestionsId); if (!input || !suggestions) return; const rawQuery = input.value.trim().toLowerCase(); const query = rawQuery.split(',').pop().trim(); if (!query && document.activeElement !== input) { closeRequestorSuggestions(suggestionsId, inputId); return; } requestorMatches = requestors().map(name => ({ name, score: similarityScore(query, name.toLowerCase()) })).filter(item => !query || item.score > 0).sort((a, b) => b.score - a.score).slice(0, 6).map(item => item.name); requestorActiveIndex = -1; suggestions.innerHTML = requestorMatches.length ? `<div class="suggestion-heading">${query ? 'Matching requestors' : 'Recent requestors'}<span>${requestorMatches.length}</span></div>${requestorMatches.map((name, index) => `<button type="button" role="option" aria-selected="false" data-index="${index}" data-requestor="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')}` : `<div class="suggestion-empty">Belum ada requestor yang cocok</div>`; suggestions.hidden = !requestorMatches.length; input.setAttribute('aria-expanded', String(requestorMatches.length > 0)); syncSuggestionSpacer(suggestionsId); }
function closeRequestorSuggestions(suggestionsId = 'requestorSuggestions', inputId = 'requestorInput') { const suggestions = document.querySelector('#' + suggestionsId); const input = document.querySelector('#' + inputId); if (!suggestions || !input) return; suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); requestorActiveIndex = -1; syncSuggestionSpacer(suggestionsId); }
function syncSuggestionSpacer(suggestionsId) { const suggestions = document.querySelector('#' + suggestionsId); if (!suggestions) return; const field = suggestions.closest('.edit-field'); const spacer = field ? field.nextElementSibling : null; if (!spacer || !spacer.classList.contains('suggestion-spacer')) return; const h = suggestions.hidden ? 0 : (suggestions.offsetHeight || 0) + 8; spacer.style.height = h + 'px'; }
function chooseRequestor(name, inputId = 'requestorInput', suggestionsId = 'requestorSuggestions') { const input = document.querySelector('#' + inputId); if (!input) return; const parts = input.value.split(',').map(part => part.trim()).filter(Boolean); parts[parts.length - 1] = name; const unique = [...new Set(parts)]; input.value = unique.join(', '); closeRequestorSuggestions(suggestionsId, inputId); }
function titleSimilarity(query, title) { const words = query.toLowerCase().split(/\s+/).filter(Boolean); const candidate = title.toLowerCase(); if (!words.length) return 0; return words.filter(word => candidate.includes(word)).length / words.length; }
function renderTitleSuggestions() {
  const input = document.querySelector('#titleInput');
  const suggestions = document.querySelector('#titleSuggestions');
  if (!input || !suggestions) return;
  const query = input.value.trim();
  if (query.length < 3) {
    suggestions.hidden = true;
    syncSuggestionSpacer('titleSuggestions');
    resetAddSubmitButton();
    return;
  }
  const exactMatch = items.find(item => item.title.trim().toLowerCase() === query.toLowerCase()) || null;
  const filteredItems = items.filter(item => item.title.trim().toLowerCase() !== query.toLowerCase());
  const matches = filteredItems.map(item => ({ item, score: titleSimilarity(query, item.title) })).filter(match => match.score >= .5).sort((a, b) => b.score - a.score).slice(0, 5);
  const submitBtn = document.querySelector('#submitAddDialog');
  if (exactMatch) {
    submitBtn.textContent = 'Tetap Tambah';
    submitBtn.dataset.hasExactMatch = 'true';
    submitBtn.dataset.exactMatchId = exactMatch.id;
    submitBtn.disabled = true;
    submitBtn.title = `Sudah ada work order "${exactMatch.title}" di ${groups[exactMatch.status]} (oleh ${exactMatch.requestor || 'Tidak ada requestor'}). Ganti judul atau pilih "Tetap Tambah" untuk konfirmasi duplikat (tidak disimpan).`;
  } else {
    resetAddSubmitButton();
  }
  let html = '';
  if (exactMatch) {
    html += `<div class="exact-match-warning"><span class="exact-match-warning-icon">⚠️</span><div class="exact-match-warning-text">Work order dengan judul ini sudah ada di <strong>${escapeHtml(groups[exactMatch.status] || 'Daily task')}</strong> (oleh <strong>${escapeHtml(exactMatch.requestor || 'Tidak ada requestor')}</strong>). Ganti judul untuk melanjutkan.</div></div>`;
  }
  html += `<div class="suggestion-heading">Similar work orders<span>${matches.length}</span></div>`;
  html += matches.length ? `<div class="suggestion-list">${matches.map(({ item }) => `<button type="button" role="option" data-title-id="${item.id}" data-title="${escapeHtml(item.title)}"><span class="suggestion-name">${escapeHtml(item.title)} at ${escapeHtml(groups[item.status] || 'Daily task')} by ${escapeHtml(item.requestor || 'No requestor')}</span></button>`).join('')}</div>` : `<div class="suggestion-empty">Belum ada work order serupa</div>`;
  suggestions.innerHTML = html;
  suggestions.hidden = false;
  syncSuggestionSpacer('titleSuggestions');
}
function closeTitleSuggestions() {
  const s = document.querySelector('#titleSuggestions');
  if (s) { s.hidden = true; syncSuggestionSpacer('titleSuggestions'); }
  resetAddSubmitButton();
}
function resetAddSubmitButton() {
  const btn = document.querySelector('#submitAddDialog');
  if (btn) {
    btn.textContent = btn.dataset.defaultText || 'Tambah';
    btn.dataset.hasExactMatch = 'false';
    delete btn.dataset.exactMatchId;
    btn.disabled = false;
    btn.title = '';
  }
}
function render() {
  syncRequestorColors(items);
  closeInlineMenu();
  const query = document.querySelector('#searchInput').value.trim().toLowerCase();
  let visible = items.filter(item => (!query || `${item.title} ${item.requestor}`.toLowerCase().includes(query)) && (priorityFilter === 'all' || item.priority === priorityFilter) && (statusFilter === 'all' || item.status === statusFilter) && (monthFilter === 'all' || item.month === monthFilter) && (requestorFilter === 'all' || item.requestor.split(',').map(r => r.trim()).includes(requestorFilter)));
  visible.sort((a, b) => {
    if (sortFilter === 'priority') return ['high', 'normal', 'low'].indexOf(a.priority) - ['high', 'normal', 'low'].indexOf(b.priority);
    if (sortFilter === 'target') return (a.date || '').localeCompare(b.date || '');
    const result = (a.requestDate || '').localeCompare(b.requestDate || '');
    return sortFilter === 'oldest' ? result : -result;
  });

  // Group visible items by status
  const statusOrder = ['new_request', 'waiting_brief', 'working', 'draft_preview', 'revision', 'preview', 'done', 'on_hold', 'cancelled', 'daily'];
  const stack = document.querySelector('.table-stack');
  statusOrder.forEach(status => { const panel = document.querySelector(`.table-panel[data-status="${status}"]`); if (panel && stack) stack.appendChild(panel); });
  statusOrder.forEach(status => {
    const statusItems = visible.filter(item => item.status === status);
    const tbody = document.querySelector(`#${status}Table`);
    const countEl = document.querySelector(`#${status}Count`);
    const emptyEl = document.querySelector(`#${status}Empty`);
    const panelEl = document.querySelector(`.table-panel[data-status="${status}"]`);
    const limit = panelLimits[status] || PANEL_PAGE_SIZE;
    const shownItems = statusItems.slice(0, limit);
    if (tbody) tbody.innerHTML = shownItems.map(renderRow).join('');
    if (countEl) countEl.textContent = statusItems.length;
    if (emptyEl) emptyEl.hidden = statusItems.length !== 0;
    if (panelEl) panelEl.classList.toggle('is-empty', statusItems.length === 0);
    const loadMoreBtn = document.querySelector(`#${status}LoadMore`);
    if (loadMoreBtn) {
      const remaining = statusItems.length - shownItems.length;
      loadMoreBtn.hidden = remaining <= 0;
      loadMoreBtn.textContent = `Show more (${remaining} lagi)`;
    }
  });

  const totalItems = items.length;
  document.querySelector('#resultCount').textContent = `${visible.length} of ${items.length}`;
  makeRowsEditable();
  removeActionCells();
  ensureGroupHeaderChecks();
  ensureBulkBar();
  syncSelectionUI();
  renderActiveFile();
  renderRequestorSuggestions('requestorInput', 'requestorSuggestions');
  renderRequestorSuggestions('editRequestorInput', 'editRequestorSuggestions');
  refreshMonthFilter();
  refreshRequestorFilter();
  updateDataMeta();
}
const STATUS_OPTIONS = [
  { value: 'new_request', label: 'New Request' },
  { value: 'waiting_brief', label: 'Waiting Brief / Working Files' },
  { value: 'working', label: 'Working' },
  { value: 'draft_preview', label: '1st Draft' },
  { value: 'revision', label: 'In Revision' },
  { value: 'preview', label: 'Preview' },
  { value: 'done', label: 'Done' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'daily', label: 'Daily' }
];
const PRIORITY_OPTIONS = [
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' }
];
const selectedIds = new Set();
function ensureGroupHeaderChecks() {
  document.querySelectorAll('.table-panel').forEach(panel => {
    const th = panel.querySelector('thead th:first-child');
    if (!th || th.querySelector('.group-check')) return;
    const labelText = th.innerHTML.trim();
    th.innerHTML = `<div class="title-head-inner"><label class="group-check-wrap" title="Pilih semua di grup ini"><input type="checkbox" class="group-check" data-group-status="${panel.dataset.status}" aria-label="Pilih semua work order di grup ini" ${isAdmin ? '' : 'disabled'}></label><span>${labelText}</span></div>`;
  });
}
function ensureBulkBar() {
  if (document.querySelector('#bulkBar')) return;
  const bar = document.createElement('div');
  bar.id = 'bulkBar';
  bar.className = 'bulk-bar';
  bar.hidden = true;
  bar.innerHTML = `<span id="bulkCount">0 dipilih</span><select id="bulkStatus" aria-label="Ubah status massal"><option value="">Status...</option>${STATUS_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}</select><select id="bulkPriority" aria-label="Ubah priority massal"><option value="">Priority...</option>${PRIORITY_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}</select><button type="button" class="secondary-button" id="bulkApply">Terapkan</button><button type="button" class="secondary-button" id="bulkDelete">Hapus</button><button type="button" class="secondary-button" id="bulkClear">Batal</button>`;
  document.body.appendChild(bar);
}
function syncSelectionUI() {
  document.querySelectorAll('.row-check').forEach(check => { check.checked = selectedIds.has(check.dataset.checkId); });
  document.querySelectorAll('.group-check').forEach(check => {
    const ids = [...document.querySelectorAll(`#${check.dataset.groupStatus}Table .row-check`)].map(item => item.dataset.checkId);
    const picked = ids.filter(id => selectedIds.has(id)).length;
    check.checked = ids.length > 0 && picked === ids.length;
    check.indeterminate = picked > 0 && picked < ids.length;
    check.disabled = ids.length === 0;
  });
  const bar = document.querySelector('#bulkBar');
  if (bar) {
    bar.hidden = selectedIds.size === 0 || !isAdmin;
    const count = document.querySelector('#bulkCount');
    if (count) count.textContent = `${selectedIds.size} dipilih`;
  }
}
function renderRow(item) {
  const canEdit = isAdmin;
  const isDone = item.status === 'done';
  const isCancelled = item.status === 'cancelled';
  const orphanBadge = item.orphan ? `<span class="orphan-badge" title="Folder tidak ditemukan di Drive (orphan)">⚠</span>` : '';
  const takeButton = canEdit && item.status === 'new_request' ? `<button class="action-button take-action" data-row-action="take" data-id="${item.id}" title="Saya mau kerjain" aria-label="Saya mau kerjain">▶</button>` : '';
  const completeButton = canEdit && !isDone && !isCancelled ? `<button class="action-button complete-action" data-row-action="complete" data-id="${item.id}" title="Tandai selesai" aria-label="Tandai selesai">✓</button>` : '';
  const revisionButton = canEdit && isDone ? `<button class="action-button revision-action" data-row-action="revision" data-id="${item.id}" title="Kembalikan untuk revisi" aria-label="Kembalikan untuk revisi">↻</button>` : '';
  const deleteButton = canEdit ? `<button class="action-button delete-action" data-row-action="delete" data-id="${item.id}" title="Hapus" aria-label="Hapus">⌫</button>` : '';
  const disabledAttr = canEdit ? '' : 'disabled';
  const statusLabel = STATUS_OPTIONS.find(option => option.value === item.status)?.label || 'New Request';
  const priorityLabel = PRIORITY_OPTIONS.find(option => option.value === item.priority)?.label || 'Normal';
  const statusControl = `<div class="custom-select"><button type="button" class="custom-trigger status-select status-${item.status} whitespace-nowrap" data-custom-trigger="status" data-id="${item.id}" data-value="${escapeHtml(item.status)}" aria-haspopup="listbox" aria-expanded="false" aria-label="Status" ${disabledAttr}><span class="trigger-text">${escapeHtml(statusLabel)}</span><span class="trigger-chevron" aria-hidden="true"></span></button></div>`;
  const priorityControl = `<div class="custom-select priority-cell"><button type="button" class="custom-trigger priority-select priority-${item.priority}" data-custom-trigger="priority" data-id="${item.id}" data-value="${escapeHtml(item.priority)}" aria-haspopup="listbox" aria-expanded="false" aria-label="Priority" ${disabledAttr}><span class="trigger-text">${escapeHtml(priorityLabel)}</span></button></div>`;
  const noteText = String(item.note || '').trim();
  const teamLabel = String(item.team || '').trim();
  const teamPalette = teamLabel ? getTeamPalette(teamLabel) : null;
  const teamBadge = teamLabel ? `<span class="title-meta-badge team-badge" style="color:${teamPalette.text};background:${teamPalette.bg};border-color:${teamPalette.border}">${escapeHtml(teamLabel)}</span>` : '';
  const noteBadge = noteText && canEdit ? `<button type="button" class="title-meta-badge note-badge" data-row-action="note" data-id="${item.id}" data-note="${escapeHtml(noteText)}" title="${escapeHtml(noteText)}" aria-label="Lihat catatan">Note</button>` : '';
  return `<tr class="${urgencyClass(item.date)}"><td class="title-cell"><div class="title-cell-inner"><label class="row-check-wrap"><input type="checkbox" class="row-check" data-check-id="${item.id}" aria-label="Pilih work order" ${disabledAttr}></label><div class="title-content"><div class="title-main"><span class="title-text">${escapeHtml(item.title)}</span>${orphanBadge}</div><div class="title-meta">${teamBadge}${noteBadge}<button type="button" class="title-edit-badge" data-row-action="edit" data-id="${item.id}" title="Edit work order" aria-label="Edit work order" ${disabledAttr}>✎</button></div></div></div></td><td class="requestor-cell"><div class="requestor-pill-list">${renderRequestorPills(item.requestor)}</div></td><td class="status-cell whitespace-nowrap">${statusControl}</td><td>${priorityControl}</td><td class="request-date-cell">${formatRequestDate(item.requestDate)}</td><td class="target-cell deadline-cell" title="Deadline: ${formatShortDate(item.date)}">${targetDoneLabel(item.date)}</td><td class="row-actions">${takeButton}${completeButton}${revisionButton}${deleteButton}</td></tr>`;
}
function updateSyncStatus() {
  const el = document.querySelector('#saveState');
  const dot = document.querySelector('#introStatus .sync-dot');
  const syncBtn = document.querySelector('#syncCloudButton');
  if (!el) return;
  el.classList.remove('syncing', 'is-dirty', 'is-pending', 'is-error');
  if (dot) dot.classList.remove('syncing', 'is-pending', 'is-error');
  if (syncBtn) syncBtn.classList.toggle('has-pending', hasUnsyncedChanges && syncState !== 'syncing');
  if (!supabaseClient) { el.textContent = 'Offline (localStorage)'; return; }
  if (syncState === 'syncing') {
    el.textContent = syncProgress.total > 1 ? `Menyinkron… ${syncProgress.done}/${syncProgress.total}` : 'Menyinkron…';
    el.classList.add('syncing'); if (dot) dot.classList.add('syncing');
  } else if (syncState === 'error') {
    el.textContent = 'Gagal sinkron'; el.classList.add('is-error'); if (dot) dot.classList.add('is-error');
  } else if (hasUnsyncedChanges) {
    el.textContent = 'Ada perubahan · belum disinkron'; el.classList.add('is-pending'); if (dot) dot.classList.add('is-pending');
  } else if (lastSyncTime) {
    const mins = Math.max(0, Math.round((Date.now() - lastSyncTime.getTime()) / 60000));
    el.textContent = mins < 1 ? 'Tersinkron · baru saja' : `Tersinkron · ${mins} mnt lalu`;
  } else {
    el.textContent = 'Belum sinkron';
  }
}
setInterval(() => { if (document.visibilityState === 'visible') updateSyncStatus(); }, 30000);
function showToast(message) { const toast = document.querySelector('#toast'); toast.textContent = message; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2400); }
function findItem(id) { return items.find(item => String(item.id) === String(id)); }

const filterToggle = document.querySelector('#filterToggle');
const filterPanel = document.querySelector('#tableFilters');
const filterCount = document.querySelector('#filterCount');
function updateFilterToggle() {
  if (!filterCount) return;
  const active = [statusFilter, priorityFilter, monthFilter, requestorFilter].filter(value => value !== 'all').length + (sortFilter !== 'newest' ? 1 : 0);
  filterCount.textContent = String(active);
  filterCount.hidden = active === 0;
}
function setFilterPanel(open) {
  if (!filterToggle || !filterPanel) return;
  filterPanel.classList.toggle('is-open', open);
  filterToggle.setAttribute('aria-expanded', String(open));
}
if (filterToggle) filterToggle.addEventListener('click', () => setFilterPanel(!filterPanel.classList.contains('is-open')));
document.querySelector('#searchInput').addEventListener('input', () => { resetPanelLimits(); render(); });
document.querySelector('#statusFilter').addEventListener('change', event => { statusFilter = event.target.value; updateFilterToggle(); resetPanelLimits(); render(); });
document.querySelector('#priorityFilter').addEventListener('change', event => { priorityFilter = event.target.value; updateFilterToggle(); resetPanelLimits(); render(); });
document.querySelector('#sortFilter').addEventListener('change', event => { sortFilter = event.target.value; updateFilterToggle(); resetPanelLimits(); render(); });
document.querySelector('#monthFilter').addEventListener('change', event => { monthFilter = event.target.value; updateFilterToggle(); resetPanelLimits(); render(); });
document.querySelector('#requestorFilter').addEventListener('change', event => { requestorFilter = event.target.value; updateFilterToggle(); resetPanelLimits(); render(); });
updateFilterToggle();

// Add "Show more" button to each status panel
document.querySelectorAll('.table-panel').forEach(panel => {
  const status = panel.dataset.status;
  if (!status) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'load-more-button';
  btn.id = `${status}LoadMore`;
  btn.hidden = true;
  btn.textContent = 'Show more';
  panel.appendChild(btn);
  btn.addEventListener('click', () => {
    panelLimits[status] = (panelLimits[status] || PANEL_PAGE_SIZE) + PANEL_PAGE_SIZE;
    render();
  });
});

function refreshMonthFilter() {
  const select = document.querySelector('#monthFilter');
  if (!select) return;
  const months = [...new Set(items.map(item => item.month).filter(Boolean))].sort();
  const current = select.value;
  select.innerHTML = '<option value="all">All months</option>' + months.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  if (months.includes(current)) select.value = current;
}
function refreshRequestorFilter() {
  const select = document.querySelector('#requestorFilter');
  if (!select) return;
  const names = [...new Set(items.flatMap(item => String(item.requestor || '').split(',')).map(name => name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  const current = select.value;
  select.innerHTML = '<option value="all">Semua requestor</option>' + names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  if (names.includes(current)) select.value = current;
}

// === Add work order ===
function syncPriorityTone(select) { if (select) select.dataset.tone = normalizePriority(select.value); }
const addPrioritySelect = document.querySelector('#addPriority');
const editPrioritySelect = document.querySelector('#editPriority');
syncPriorityTone(addPrioritySelect);
syncPriorityTone(editPrioritySelect);
addPrioritySelect.addEventListener('change', () => syncPriorityTone(addPrioritySelect));
editPrioritySelect.addEventListener('change', () => syncPriorityTone(editPrioritySelect));
const addDialog = document.querySelector('#addDialog');
document.querySelector('#addWorkOrderButton').addEventListener('click', () => { if (!isAdmin) { showToast('Login sebagai admin untuk menambah work order'); document.querySelector('#loginDialog').showModal(); return; } syncPriorityTone(addPrioritySelect); addDialog.showModal(); setTimeout(() => document.querySelector('#titleInput').focus(), 50); });
document.querySelector('#closeAddDialog').addEventListener('click', () => addDialog.close());
document.querySelector('#cancelAddDialog').addEventListener('click', () => addDialog.close());
document.querySelector('#addDialog').addEventListener('close', resetAddSubmitButton);
document.querySelector('#submitAddDialog').addEventListener('click', () => {
  if (!canMutate()) { addDialog.close(); return; }
  const title = document.querySelector('#titleInput').value.trim();
  const requestor = document.querySelector('#requestorInput').value.trim();
  const team = document.querySelector('#teamInput').value.trim();
  const priority = document.querySelector('#addPriority').value;
  const status = normalizeStatus(document.querySelector('#addStatus').value);
  if (!title || !requestor) { showToast('Title dan requestor wajib diisi'); return; }
  const item = normalizeItem({ id: generateItemId(), title, requestor, team, note: '', priority, status, requestDate: nowDateTime() });
  items = [...items, item];
  addActivity('Work order ditambahkan', item);
  saveItems();
  addDialog.close();
  document.querySelector('#titleInput').value = '';
  document.querySelector('#requestorInput').value = '';
  document.querySelector('#teamInput').value = '';
  document.querySelector('#addPriority').value = 'normal';
     syncPriorityTone(addPrioritySelect);
     document.querySelector('#addStatus').value = 'new_request';
  render();
  showToast('Work order ditambahkan');
});
document.querySelector('#requestorInput').addEventListener('input', () => renderRequestorSuggestions('requestorInput', 'requestorSuggestions'));
document.querySelector('#titleInput').addEventListener('input', renderTitleSuggestions);
document.querySelector('#requestorSuggestions').addEventListener('mousedown', event => event.preventDefault());
document.querySelector('#requestorSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-requestor]'); if (btn) chooseRequestor(btn.dataset.requestor, 'requestorInput', 'requestorSuggestions'); });
document.querySelector('#editRequestorInput').addEventListener('input', () => renderRequestorSuggestions('editRequestorInput', 'editRequestorSuggestions'));
document.querySelector('#editRequestorSuggestions').addEventListener('mousedown', event => event.preventDefault());
document.querySelector('#editRequestorSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-requestor]'); if (btn) chooseRequestor(btn.dataset.requestor, 'editRequestorInput', 'editRequestorSuggestions'); });
document.querySelector('#teamInput').addEventListener('input', () => renderTeamSuggestions('teamInput', 'teamSuggestions'));
document.querySelector('#teamSuggestions').addEventListener('mousedown', event => event.preventDefault());
document.querySelector('#teamSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-team]'); if (!btn) return; document.querySelector('#teamInput').value = btn.dataset.team; closeRequestorSuggestions('teamSuggestions', 'teamInput'); });
document.querySelector('#editTeamInput').addEventListener('input', () => renderTeamSuggestions('editTeamInput', 'editTeamSuggestions'));
document.querySelector('#editTeamSuggestions').addEventListener('mousedown', event => event.preventDefault());
document.querySelector('#editTeamSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-team]'); if (!btn) return; document.querySelector('#editTeamInput').value = btn.dataset.team; closeRequestorSuggestions('editTeamSuggestions', 'editTeamInput'); });
document.querySelector('#titleSuggestions').addEventListener('mousedown', event => event.preventDefault());
document.querySelector('#titleSuggestions').addEventListener('click', event => {
  const btn = event.target.closest('[data-title-id]');
  if (!btn) return;
  document.querySelector('#titleInput').value = btn.dataset.title || '';
  closeTitleSuggestions();
});

// Focus/blur handlers for requestor suggestions
function setupRequestorFocusBlur(inputId, suggestionsId) {
  const input = document.querySelector('#' + inputId);
  const suggestions = document.querySelector('#' + suggestionsId);
  if (!input || !suggestions) return;
  let hideTimeout;
  // Only show on input (typing), not on focus
  input.addEventListener('blur', () => {
    hideTimeout = setTimeout(() => closeRequestorSuggestions(suggestionsId, inputId), 150);
  });
  suggestions.addEventListener('mousedown', () => clearTimeout(hideTimeout));
  suggestions.addEventListener('focusin', () => clearTimeout(hideTimeout));
}
setupRequestorFocusBlur('requestorInput', 'requestorSuggestions');
setupRequestorFocusBlur('editRequestorInput', 'editRequestorSuggestions');
setupRequestorFocusBlur('teamInput', 'teamSuggestions');
setupRequestorFocusBlur('editTeamInput', 'editTeamSuggestions');

// Click outside to close suggestions
document.addEventListener('click', event => {
  ['requestorSuggestions', 'editRequestorSuggestions', 'titleSuggestions', 'teamSuggestions', 'editTeamSuggestions'].forEach(id => {
    const suggestions = document.querySelector('#' + id);
    const input = suggestions?.closest('.edit-field')?.querySelector('input');
    if (suggestions && input && !suggestions.contains(event.target) && event.target !== input) {
      closeRequestorSuggestions(id, input.id);
    }
  });
});
let editTargetId = null;
const editDialog = document.querySelector('#editDialog');
const noteDialog = document.querySelector('#noteDialog');
let noteTargetId = null;
function openNoteDialog(id) { const item = findItem(id); if (!item) return; noteTargetId = item.id; document.querySelector('#noteDialogTitle').textContent = item.title; document.querySelector('#noteDialogBody').textContent = item.note || 'Belum ada catatan untuk work order ini.'; const editNoteButton = document.querySelector('#editNoteButton'); if (editNoteButton) editNoteButton.hidden = !isAdmin; noteDialog.showModal(); }
document.querySelector('#closeNoteButton').addEventListener('click', () => noteDialog.close()); document.querySelector('#editNoteButton').addEventListener('click', () => { noteDialog.close(); openEditDialog(noteTargetId); setTimeout(() => document.querySelector('#editNoteInput').focus(), 0); }); const editTitleInput = document.querySelector('#editTitleInput');
const editRequestorInput = document.querySelector('#editRequestorInput');
const editTeamInput = document.querySelector('#editTeamInput');
function openEditDialog(id) { if (!canMutate()) return; const item = findItem(id); if (!item) return; editTargetId = item.id; editTitleInput.value = item.title; editRequestorInput.value = item.requestor; editTeamInput.value = item.team || ''; document.querySelector('#editRequestDateInput').value = item.requestDate ? item.requestDate.slice(0, 16) : ''; document.querySelector('#editStatus').value = normalizeStatus(item.status); document.querySelector('#editPriority').value = normalizePriority(item.priority); syncPriorityTone(editPrioritySelect); document.querySelector('#editNoteInput').value = item.note || ''; document.querySelector('#editDeadlineInput').value = item.date ? item.date.slice(0, 10) : ''; editDialog.showModal(); editTitleInput.focus(); }
function closeEditDialog() { editTargetId = null; editDialog.close(); }
document.querySelector('#editForm').addEventListener('submit', event => { event.preventDefault(); if (!canMutate()) { closeEditDialog(); return; } const item = findItem(editTargetId); const title = editTitleInput.value.trim(); const requestor = editRequestorInput.value.trim(); const team = editTeamInput.value.trim(); const requestDate = document.querySelector('#editRequestDateInput').value; const note = document.querySelector('#editNoteInput').value.trim(); const deadline = document.querySelector('#editDeadlineInput').value; const status = normalizeStatus(document.querySelector('#editStatus').value); const priority = normalizePriority(document.querySelector('#editPriority').value); if (!item || !title || !requestor) return; const nextDate = deadline ? `${deadline}T00:00` : ''; const nextRequestDate = requestDate || ''; const changed = item.title !== title || item.requestor !== requestor || item.team !== team || item.note !== note || item.priority !== priority || nextDate !== item.date || nextRequestDate !== item.requestDate || status !== item.status; const previousStatus = item.status; item.status = status; if (status === 'done') { item.done = true; item.completedAt = item.completedAt || new Date().toISOString(); } else item.done = false; item.title = title; item.requestor = requestor; item.team = team; item.priority = priority; item.requestDate = nextRequestDate; item.note = note; item.date = nextDate; if (changed) { saveItems(); addActivity('Work order diedit', item, status !== previousStatus ? `Status: ${groups[previousStatus]} → ${groups[status]}` : 'Title, requestor, team, priority, tanggal, deadline, atau catatan diperbarui'); } closeEditDialog(); render(); showToast(changed ? 'Work order diperbarui' : 'Tidak ada perubahan'); });
document.querySelector('#deleteFromEditButton').addEventListener('click', async () => { if (!canMutate()) { closeEditDialog(); return; } const item = findItem(editTargetId); if (!item) return; const okDelete = await confirmModal(`Request "${item.title}" akan dihapus permanen.`, { title: 'Delete request?', eyebrow: 'PERMANENT ACTION', confirmLabel: 'Delete' }); if (!okDelete) return; deletedItem = { item, index: items.indexOf(item) }; items = items.filter(candidate => candidate.id !== item.id); sbDeleteItem(item.id); saveItems(); addActivity('Request dihapus', item); closeEditDialog(); render(); showToast('Request dihapus · klik Undo dalam 5 detik'); setTimeout(() => { deletedItem = null; }, 5000); });
document.querySelector('#closeEditButton').addEventListener('click', closeEditDialog); document.querySelector('#cancelEditButton').addEventListener('click', closeEditDialog);
const profileDialog = document.querySelector('#profileDialog');
document.querySelector('#makerButton').addEventListener('click', () => profileDialog.showModal());
document.querySelector('#closeProfileButton').addEventListener('click', () => profileDialog.close());
document.querySelectorAll('[data-maker-tab]').forEach(tab => tab.addEventListener('click', () => { document.querySelectorAll('[data-maker-tab]').forEach(button => button.classList.toggle('active', button === tab)); document.querySelectorAll('[data-maker-content]').forEach(content => { content.hidden = content.dataset.makerContent !== tab.dataset.makerTab; }); }));
document.querySelector('.profile-footer span').innerHTML = '<i class="sync-dot"></i> reqord v0.6.4';
const fallbackReleaseNotes = [
  { version: 'v0.5.0', date: '2026-11-12', dateLabel: '12 Nov 2026', title: 'Scan folder, sync cloud & public board', highlights: ['Scan Folder: pilih folder Google Drive, work order langsung terisi dari nama folder', 'Login username + kode, sync otomatis ke Supabase, dan Public board read-only', 'Aksi massal: pilih banyak work order, ubah status atau hapus sekaligus', 'Layout mobile diperbaiki: tabel penuh, filter wrap, header rapat', 'Tombol Tambah dan Export/Import JSON tersedia kembali'] },
  { version: 'v0.3.0', date: '2026-09-23', dateLabel: '23 Sep 2026', title: 'Subitems inline & status Preview/Revision', highlights: ['Subitems ala Monday.com: tampil inline di bawah tiap request + checklist modal', 'Tambah, centang, dan hapus subitem; tersimpan ke sheet Subitems + restore saat Load', 'Status baru Preview dan On revision, pindah full via dropdown', 'Delete pindah ke modal edit + undo; kolom Est. bisa diedit manual', 'Subitem selalu ikut tabel parentnya'] },
  { version: 'v0.3.0', date: '2026-09-22', dateLabel: '22 Sep 2026', title: 'Durasi, catatan & rapikan tabel', highlights: ['Estimasi diganti waktu pengerjaan aktual (Est.) yang dihitung saat request selesai', 'Catatan per work order: kolom Catatan, popup, dan tersimpan di Excel', 'Urutan tabel final + kolom Date/Priority diselaraskan + grid seragam tanpa scrollbar', 'Validasi baris saat import + laporan hasil Load; workbook kosong tetap bisa dibuka', 'Save as New dihapus; alur jadi Load → Edit → Save (aman buat OneDrive)', 'F5 = reset bersih; tanggal Excel tanpa huruf T; tombol/icon actions dirapikan'] },
  { version: 'v0.2.0', date: '2026-09-21', dateLabel: '21 Sep 2026', title: 'Buat satu sekarang aja, activity & tampilan baru', highlights: ['Mode draft lokal (New/Load/Save) + autosave + nama file aktif + status unsaved', 'Panel History & Activity + sheet Activity di workbook + timestamp lokal', 'Alur status lengkap + modal edit + hapus pakai konfirmasi + undo', 'Ikon actions dirapikan + tipografi tabel + fokus tipis + date picker matcha', 'Save anti file 0 byte + izin tulis + banner kalau library Excel gagal dimuat', 'Tab Recent changes di modal maker + judul mirip anti-duplikat + favicon RQ'] },
  { version: 'v0.1.0', date: '2026-09-20', dateLabel: '20 Sep 2026', title: 'Prototype spreadsheet work order', highlights: ['Spreadsheet work order pertama: tiga tabel Request/Ongoing/Done', 'Buka file Excel dulu baru bisa simpan; template workbook bisa diunduh', 'Save menimpa file yang sama + template kosong tetap bisa dibuka', 'Peringatan kalau ada perubahan belum disimpan'] }
];
let releaseNotesData = [];
const recentDateSelect = document.querySelector('#recentDateSelect');
const recentReleaseDetail = document.querySelector('#recentReleaseDetail');
const recentMeta = document.querySelector('[data-maker-content="recent"] .changelog-meta');
function renderReleaseDetail(date) { const entry = releaseNotesData.find(note => note.date === date) || releaseNotesData[0]; if (!entry || !recentReleaseDetail) return; if (recentMeta) recentMeta.innerHTML = `<strong>${escapeHtml(entry.version)}</strong><span>Updated · ${escapeHtml(entry.dateLabel)}</span>`; recentReleaseDetail.innerHTML = `<strong>${escapeHtml(entry.version)} · ${escapeHtml(entry.title)}</strong><ul>${entry.highlights.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul>`; }
function renderReleaseDateOptions(notes) { releaseNotesData = Array.isArray(notes) ? notes : []; if (!recentDateSelect) return; recentDateSelect.innerHTML = releaseNotesData.map(note => `<option value="${escapeHtml(note.date)}">${escapeHtml(note.dateLabel)} · ${escapeHtml(note.version)}</option>`).join(''); renderReleaseDetail(recentDateSelect.value || releaseNotesData[0]?.date); }
function loadReleaseNotes() { fetch('release-notes.json', { cache: 'no-store' }).then(response => response.ok ? response.json() : Promise.reject()).then(renderReleaseDateOptions).catch(() => renderReleaseDateOptions(fallbackReleaseNotes)); }
if (recentDateSelect) { recentDateSelect.addEventListener('change', event => renderReleaseDetail(event.target.value)); loadReleaseNotes(); }
const activityPanel = document.querySelector('#activityPanel');
const activityButton = document.querySelector('#activityButton');
if (activityButton && activityPanel) activityButton.addEventListener('click', () => {
  closeUserMenu();
  activityPanel.classList.add('open');
  activityPanel.setAttribute('aria-hidden', 'false');
});
document.querySelector('#closeActivityButton').addEventListener('click', () => { activityPanel.classList.remove('open'); activityPanel.setAttribute('aria-hidden', 'true'); });
let inlineMenu = null;
let inlineTrigger = null;
function ensureInlineMenu() {
  if (!inlineMenu) {
    inlineMenu = document.createElement('div');
    inlineMenu.id = 'inlineDropdownMenu';
    inlineMenu.className = 'inline-dropdown-menu';
    inlineMenu.hidden = true;
    inlineMenu.setAttribute('role', 'listbox');
    inlineMenu.addEventListener('click', event => {
      const option = event.target.closest('.inline-option');
      if (!option || inlineMenu.hidden) return;
      event.stopPropagation();
      const kind = inlineMenu.dataset.kind;
      const id = inlineMenu.dataset.id;
      const value = option.dataset.value;
      closeInlineMenu();
      applyInlineChange(kind, id, value);
    });
    document.body.appendChild(inlineMenu);
  }
  return inlineMenu;
}
function closeInlineMenu() {
  if (!inlineMenu || inlineMenu.hidden) return;
  inlineMenu.hidden = true;
  inlineMenu.innerHTML = '';
  if (inlineTrigger) { inlineTrigger.setAttribute('aria-expanded', 'false'); inlineTrigger = null; }
}
function openInlineMenu(trigger, kind, id, current) {
  const menu = ensureInlineMenu();
  closeInlineMenu();
  const options = kind === 'status' ? STATUS_OPTIONS : PRIORITY_OPTIONS;
  menu.dataset.kind = kind;
  menu.dataset.id = id;
  menu.innerHTML = options.map(option => {
    const active = option.value === current;
    return `<button type="button" class="inline-option whitespace-nowrap" role="option" aria-selected="${active}" data-value="${option.value}"><span class="option-dot opt-${kind}-${option.value}"></span><span class="option-label">${escapeHtml(option.label)}</span><span class="option-check">${active ? '✓' : ''}</span></button>`;
  }).join('');
  menu.hidden = false;
  const rect = trigger.getBoundingClientRect();
  const height = menu.offsetHeight;
  const below = rect.bottom + 6;
  menu.style.top = `${below + height > window.innerHeight ? Math.max(8, rect.top - height - 6) : below}px`;
  menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.minWidth = `${Math.max(160, rect.width)}px`;
  trigger.setAttribute('aria-expanded', 'true');
  inlineTrigger = trigger;
}
function applyInlineChange(kind, id, value) {
  if (!canMutate()) return;
  const item = findItem(id);
  if (!item) return;
  if (kind === 'status') {
    item.status = normalizeStatus(value);
    if (item.status === 'done') { item.done = true; item.completedAt = item.completedAt || new Date().toISOString(); }
    else item.done = false;
  } else item.priority = value;
  saveItems();
  addActivity(kind === 'priority' ? 'Priority diubah' : `Status menjadi ${item.status}`, item);
  render();
  showToast(item.status === 'done' ? 'Request selesai' : 'Request diperbarui');
}
document.querySelector('.table-stack').addEventListener('click', event => {
  const trigger = event.target.closest('[data-custom-trigger]');
  if (!trigger || trigger.disabled) return;
  event.stopPropagation();
  if (inlineTrigger === trigger && inlineMenu && !inlineMenu.hidden) { closeInlineMenu(); return; }
  openInlineMenu(trigger, trigger.dataset.customTrigger, trigger.dataset.id, trigger.dataset.value);
});
document.addEventListener('click', closeInlineMenu);
document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeInlineMenu(); ['requestorSuggestions','editRequestorSuggestions','titleSuggestions','teamSuggestions','editTeamSuggestions'].forEach(id => { const s = document.querySelector('#'+id); const input = s?.closest('.edit-field')?.querySelector('input'); if (s && input) closeRequestorSuggestions(id, input.id); }); } });
window.addEventListener('resize', closeInlineMenu);
document.addEventListener('scroll', closeInlineMenu, true);
let deleteTargetId = null;
const deleteDialog = document.querySelector('#deleteDialog');
const deleteConfirmInput = document.querySelector('#deleteConfirmInput');
const confirmDeleteButton = document.querySelector('#confirmDeleteButton');
function openDeleteDialog(id) { deleteTargetId = id; deleteConfirmInput.value = ''; confirmDeleteButton.disabled = true; deleteDialog.showModal(); setTimeout(() => deleteConfirmInput.focus(), 0); }
function closeDeleteDialog() { deleteTargetId = null; deleteDialog.close(); }
document.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action]'); if (!button) return; if (!canMutate()) return; const item = findItem(button.dataset.id); if (!item) return; if (button.dataset.rowAction === 'take') { item.status = 'working'; item.done = false; saveItems(); addActivity('Request mulai dikerjakan', item); render(); showToast('Saya kerjain request ini'); return; } if (button.dataset.rowAction === 'complete') { item.status = 'done'; item.done = true; saveItems(); addActivity('Request selesai', item); render(); showToast('Request ditandai selesai'); return; } if (button.dataset.rowAction === 'revision') { item.status = 'working'; item.done = false; saveItems(); addActivity('Request dikembalikan untuk revisi', item); render(); showToast('Request dikembalikan untuk revisi'); return; } if (button.dataset.rowAction === 'delete') openDeleteDialog(item.id); });
deleteConfirmInput.addEventListener('input', () => { confirmDeleteButton.disabled = deleteConfirmInput.value.trim().toLowerCase() !== 'saya sudah pikirin'; });
confirmDeleteButton.addEventListener('click', () => { if (confirmDeleteButton.disabled || deleteTargetId === null) return; if (!canMutate()) { closeDeleteDialog(); return; } const item = findItem(deleteTargetId); deletedItem = { item, index: items.indexOf(item) }; items = items.filter(candidate => candidate.id !== deleteTargetId); sbDeleteItem(deleteTargetId); saveItems(); addActivity('Request dihapus', item); closeDeleteDialog(); render(); showToast('Request dihapus · klik Undo dalam 5 detik'); setTimeout(() => { deletedItem = null; }, 5000); });
document.querySelector('#toast').addEventListener('click', () => { if (!deletedItem) return; if (!canMutate()) return; items.splice(Math.max(0, deletedItem.index), 0, deletedItem.item); saveItems(); addActivity('Request dipulihkan', deletedItem.item); deletedItem = null; render(); showToast('Request dipulihkan'); });
document.querySelector('#closeDeleteButton').addEventListener('click', closeDeleteDialog); document.querySelector('#cancelDeleteButton').addEventListener('click', closeDeleteDialog); const confirmDialog = document.querySelector('#confirmDialog'); let confirmResolver = null;
function confirmModal(message, options = {}) {
  return new Promise(resolve => {
    try { if (confirmDialog.open) confirmDialog.close(); } catch { /* ignore */ }
    document.querySelector('#confirmDialogTitle').textContent = options.title || 'Yakin?';
    document.querySelector('#confirmDialogEyebrow').textContent = options.eyebrow || 'CONFIRM';
    document.querySelector('#confirmDialogMessage').innerHTML = escapeHtml(message).replace(/\n/g, '<br>');
    document.querySelector('#acceptConfirmButton').textContent = options.confirmLabel || 'Ya, lanjutkan';
    confirmResolver = resolve;
    try { confirmDialog.showModal(); } catch (e) { console.error('[reqord] confirmModal error:', e); resolve(false); }
  });
}
function resolveConfirm(value) { confirmDialog.close(); if (confirmResolver) { confirmResolver(value); confirmResolver = null; } }
document.querySelector('#acceptConfirmButton').addEventListener('click', () => resolveConfirm(true)); document.querySelector('#cancelConfirmButton').addEventListener('click', () => resolveConfirm(false)); document.querySelector('#closeConfirmButton').addEventListener('click', () => resolveConfirm(false)); document.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="edit"]'); if (button) { event.stopPropagation(); openEditDialog(button.dataset.id); } });
document.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="note"]'); if (button) { event.stopPropagation(); openNoteDialog(button.dataset.id); } });
document.querySelector('.table-stack').addEventListener('change', event => {
  if (!isAdmin) return;
  const rowCheck = event.target.closest('.row-check');
  if (rowCheck) {
    if (rowCheck.checked) selectedIds.add(rowCheck.dataset.checkId);
    else selectedIds.delete(rowCheck.dataset.checkId);
    syncSelectionUI();
    return;
  }
  const groupCheck = event.target.closest('.group-check');
  if (!groupCheck) return;
  const ids = [...document.querySelectorAll(`#${groupCheck.dataset.groupStatus}Table .row-check`)].map(item => item.dataset.checkId);
  ids.forEach(id => groupCheck.checked ? selectedIds.add(id) : selectedIds.delete(id));
  syncSelectionUI();
});
function applyBulkChange(kind, value) {
  if (!canMutate()) return;
  if (!value) return;
  const chosen = [...selectedIds].map(id => findItem(id)).filter(Boolean);
  if (!chosen.length) return;
  chosen.forEach(item => {
    if (kind === 'status') {
      item.status = normalizeStatus(value);
      if (item.status === 'done') { item.done = true; item.completedAt = item.completedAt || new Date().toISOString(); }
      else item.done = false;
    } else item.priority = value;
    addActivity(kind === 'priority' ? 'Priority diubah' : `Status menjadi ${item.status}`, item);
  });
  saveItems();
  selectedIds.clear();
  render();
  showToast(`${chosen.length} work order diperbarui`);
}
async function deleteBulk() {
  if (!canMutate()) return;
  const chosen = [...selectedIds].map(id => findItem(id)).filter(Boolean);
  if (!chosen.length) return;
  const ok = await confirmModal(`${chosen.length} work order akan dihapus permanen.`, { title: 'Hapus work order?', confirmLabel: 'Hapus' });
  if (!ok) return;
  chosen.forEach(item => { items = items.filter(candidate => candidate.id !== item.id); sbDeleteItem(item.id); addActivity('Request dihapus', item); });
  saveItems();
  selectedIds.clear();
  render();
  showToast(`${chosen.length} work order dihapus`);
}
document.addEventListener('click', event => {
  if (event.target.closest('#bulkApply')) {
    const status = document.querySelector('#bulkStatus')?.value;
    const priority = document.querySelector('#bulkPriority')?.value;
    if (status) applyBulkChange('status', status);
    else if (priority) applyBulkChange('priority', priority);
    return;
  }
  if (event.target.closest('#bulkClear')) { selectedIds.clear(); syncSelectionUI(); return; }
  if (event.target.closest('#bulkDelete')) { deleteBulk(); }
});
document.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="complete"]'); if (button) { const item = findItem(button.dataset.id); if (item && !item.completedAt) item.completedAt = new Date().toISOString(); } }, true);

function doExportJson() {
  if (!items.length) { showToast('Tidak ada data untuk diexport'); return; }
  const data = JSON.stringify({ items, activities, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reqord-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('JSON diexport');
}

function doImportJson() {
  if (!canMutate()) return;
  document.querySelector('#jsonFileInput').click();
}

function updateDataMeta() {
  const countEl = document.querySelector('#dataMetaCount');
  const syncEl = document.querySelector('#dataMetaSync');
  if (countEl) countEl.textContent = `${items.length} item${items.length !== 1 ? '' : ''}`;
  if (syncEl) {
    const state = document.querySelector('#saveState');
    syncEl.textContent = state ? state.textContent : '';
  }
}

const settingsRestoreBackup = document.querySelector('#settingsRestoreBackup');
if (settingsRestoreBackup) settingsRestoreBackup.addEventListener('click', async () => {
  if (!canMutate()) return;
  const backup = latestBackup();
  if (!backup || !backup.items.length) { showToast('Tidak ada backup tersedia'); return; }
  const when = Number(backup.when);
  const label = Number.isFinite(when) ? new Date(when).toLocaleString('id-ID') : backup.key;
  const okRestore = await confirmModal(`Pulihkan ${backup.items.length} item dari backup (${label})?\nData saat ini akan diganti, dan otomatis dibackup dulu.`, { title: 'Pulihkan backup?', eyebrow: 'RESTORE FROM BACKUP', confirmLabel: 'Ya, pulihkan' });
  if (!okRestore) return;
  rotateBackup(localStorage.getItem(STORAGE_KEY)); // simpan kondisi sekarang sebagai titik pemulihan
  items = repairItemIds(backup.items.map(normalizeItem));
  saveItems();
  renderActivities();
  render();
  showToast(`${items.length} item dipulihkan dari backup`);
});

const dataExportJSONBtn = document.querySelector('#dataExportJSONBtn');
if (dataExportJSONBtn) dataExportJSONBtn.addEventListener('click', () => { doExportJson(); document.querySelector('#settingsDialog').close(); });

const dataExportExcelBtn = document.querySelector('#dataExportExcelBtn');
if (dataExportExcelBtn) dataExportExcelBtn.addEventListener('click', () => { doExportExcel(); document.querySelector('#settingsDialog').close(); });

const dataImportBtn = document.querySelector('#dataImportBtn');
if (dataImportBtn) dataImportBtn.addEventListener('click', () => { doImportJson(); document.querySelector('#settingsDialog').close(); });

const settingsChangePass = document.querySelector('#settingsChangePass');
if (settingsChangePass) settingsChangePass.addEventListener('click', () => {
  document.querySelector('#settingsDialog').close();
  document.querySelector('#changePassDialog').showModal();
});

const generateInviteCodeBtn = document.querySelector('#generateInviteCode');
if (generateInviteCodeBtn) generateInviteCodeBtn.addEventListener('click', async () => {
  if (!canMutate()) return;
  const roleSelect = document.querySelector('#inviteCodeRole');
  const role = roleSelect && roleSelect.value === 'admin' ? 'admin' : 'user';
  generateInviteCodeBtn.disabled = true;
  const res = await sbInviteCreate(role);
  generateInviteCodeBtn.disabled = false;
  if (res.error) { showToast('Gagal membuat kode: ' + res.error); return; }
  showToast(`Kode invite dibuat: ${res.invite.code}`);
  await loadAndShowInviteCodes();
});

const refreshInviteCodesBtn = document.querySelector('#refreshInviteCodes');
if (refreshInviteCodesBtn) refreshInviteCodesBtn.addEventListener('click', async () => {
  await loadAndShowInviteCodes();
});

async function loadAndShowInviteCodes() {
  if (!canMutate()) return;
  const listEl = document.querySelector('#inviteCodesList');
  if (listEl) listEl.innerHTML = '<p style="color:var(--muted,#94a3b8);font-size:0.85rem;text-align:center;padding:20px;">Memuat...</p>';
  const res = await sbInviteList();
  if (res.error) {
    inviteCodes = [];
    if (listEl) listEl.innerHTML = `<p class="invite-empty">Gagal memuat: ${escapeHtml(res.error)}</p>`;
    return;
  }
  inviteCodes = res.codes || [];
  renderInviteCodesList();
}

function renderInviteCodesList() {
  const listEl = document.querySelector('#inviteCodesList');
  if (!listEl) return;
  if (!inviteCodes.length) {
    listEl.innerHTML = '<p style="color:var(--muted,#94a3b8);font-size:0.85rem;text-align:center;padding:20px;">Belum ada kode invite. Klik Generate untuk membuat.</p>';
    return;
  }
  listEl.innerHTML = inviteCodes.map(c => {
    const used = !!c.used_by;
    const usedBy = used ? ` · dipakai oleh ${escapeHtml(c.used_by)}` : '';
    const usedAt = used && c.used_at ? ` · ${escapeHtml(displayDate(c.used_at, true))}` : '';
    return `
      <div class="invite-code-item${used ? ' used' : ''}" data-code="${escapeHtml(c.code)}">
        <div class="invite-code-main">
          <span class="invite-code-code">${escapeHtml(c.code)}</span>
          <div class="invite-code-meta">
            <span>dibuat: ${escapeHtml(displayDate(c.created_at, true))}</span>
            <span>oleh: ${escapeHtml(c.created_by || '?')}${usedBy}${usedAt}</span>
          </div>
        </div>
        <div class="invite-code-actions">
          <button class="secondary-button invite-code-copy" data-code="${escapeHtml(c.code)}" title="Salin kode">Salin</button>
          ${!used ? `<button class="secondary-button invite-code-delete" data-code="${escapeHtml(c.code)}" title="Hapus kode">Hapus</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  // attach copy/delete handlers
  listEl.querySelectorAll('.invite-code-copy').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.code;
      try {
        await navigator.clipboard.writeText(code);
        showToast(`Disalin: ${code}`);
      } catch {
        showToast('Gagal menyalin');
      }
    });
  });
  listEl.querySelectorAll('.invite-code-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!canMutate()) return;
      const code = btn.dataset.code;
      const ok = await confirmModal(`Hapus kode invite ${code}?`, { title: 'Hapus Kode Invite?', eyebrow: 'DELETE', confirmLabel: 'Ya, hapus' });
      if (!ok) return;
      const res = await sbInviteDelete(code);
      if (res.error) { showToast('Gagal menghapus kode: ' + res.error); return; }
      showToast('Kode invite dihapus');
      await loadAndShowInviteCodes();
    });
  });
}

// === Akun (Edge Function admin-users) ===
// Akun hanya dibuat admin; kode (password) di-generate sistem di server.
let accountsCache = [];

const ADMIN_USERS_FN = 'admin-users';

async function sbAdminUsers(action, body = {}) {
  if (!supabaseClient) return { error: 'Supabase tidak tersedia' };
  const session = await supabaseClient.auth.getSession();
  if (!session?.data?.session) return { error: 'Sesi login tidak ditemukan. Login ulang sebagai admin.' };
  let res;
  try {
    // functions.invoke menyertakan token sesi otomatis sebagai Authorization header.
    res = await supabaseClient.functions.invoke(ADMIN_USERS_FN, { body: { action, ...body } });
  } catch (e) {
    return { error: 'Gagal menghubungi server: ' + (e.message || e) };
  }
  if (res.error) {
    let message = res.error.message || 'Gagal memanggil server';
    try {
      const ctx = res.error.context;
      if (ctx && typeof ctx.json === 'function') {
        const payload = await ctx.json();
        if (payload && (payload.message || payload.error)) message = payload.message || payload.error;
      }
    } catch { /* pakai pesan default */ }
    return { error: message };
  }
  return res.data || {};
}

const createAccountButton = document.querySelector('#createAccountButton');
if (createAccountButton) createAccountButton.addEventListener('click', async () => {
  if (!canMutate()) return;
  const input = document.querySelector('#accountNameInput');
  const roleSelect = document.querySelector('#accountRoleSelect');
  const username = normalizeUsername(input ? input.value : '');
  const role = roleSelect && roleSelect.value === 'admin' ? 'admin' : 'user';
  if (!username) { showToast('Username wajib diisi (huruf kecil, angka, . _ -)'); return; }
  createAccountButton.disabled = true;
  const res = await sbAdminUsers('create', { username, role });
  createAccountButton.disabled = false;
  if (res.error) { showToast('Gagal buat akun: ' + res.error); return; }
  if (input) input.value = '';
  showToast(`Akun ${res.account.username} dibuat · kode ${res.account.code}`);
  await loadAndShowAccounts();
});

const refreshAccountsButton = document.querySelector('#refreshAccounts');
if (refreshAccountsButton) refreshAccountsButton.addEventListener('click', () => { loadAndShowAccounts(); });

async function loadAndShowAccounts() {
  if (!canMutate()) return;
  const listEl = document.querySelector('#accountsList');
  if (listEl) listEl.innerHTML = '<p class="invite-empty">Memuat...</p>';
  const res = await sbAdminUsers('list');
  if (res.error) {
    accountsCache = [];
    if (listEl) listEl.innerHTML = `<p class="invite-empty">Gagal memuat: ${escapeHtml(res.error)}</p>`;
    return;
  }
  accountsCache = res.accounts || [];
  renderAccountsList();
}

function renderAccountsList() {
  const listEl = document.querySelector('#accountsList');
  if (!listEl) return;
  if (!accountsCache.length) {
    listEl.innerHTML = '<p class="invite-empty">Belum ada akun. Isi username lalu klik Buat.</p>';
    return;
  }
  listEl.innerHTML = accountsCache.map(a => {
    const roleBadge = a.role === 'admin' ? ' <span class="account-role-badge">admin</span>' : '';
    const codeText = a.code ? `kode: ${escapeHtml(a.code)}` : 'kode tidak tercatat — klik Reset untuk generate kode baru';
    const lastLogin = a.last_login ? `login terakhir: ${escapeHtml(displayDate(a.last_login, true))}` : 'belum pernah login';
    return `
      <div class="invite-code-item account-item" data-username="${escapeHtml(a.username)}">
        <div class="invite-code-main">
          <span class="invite-code-code">${escapeHtml(a.username)}${roleBadge}</span>
          <div class="invite-code-meta">
            <span class="account-code">${codeText}</span>
            <span>dibuat: ${escapeHtml(displayDate(a.created_at, true))} · oleh: ${escapeHtml(a.created_by || '?')} · ${lastLogin}</span>
          </div>
        </div>
        <div class="invite-code-actions">
          ${a.code ? `<button class="secondary-button account-copy" data-username="${escapeHtml(a.username)}" data-code="${escapeHtml(a.code)}" title="Salin username + kode">Salin</button>` : ''}
          <button class="secondary-button account-reset" data-username="${escapeHtml(a.username)}" title="Generate kode baru">Reset</button>
          <button class="secondary-button account-delete" data-username="${escapeHtml(a.username)}" title="Hapus akun">Hapus</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.account-copy').forEach(btn => {
    btn.addEventListener('click', async () => {
      const text = `${btn.dataset.username} / ${btn.dataset.code}`;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Disalin: ${text}`);
      } catch {
        showToast('Gagal menyalin');
      }
    });
  });

  listEl.querySelectorAll('.account-reset').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!canMutate()) return;
      const username = btn.dataset.username;
      const ok = await confirmModal(`Generate kode baru untuk ${username}? Kode lama langsung tidak berlaku.`, { title: 'Reset Kode Akun?', eyebrow: 'RESET', confirmLabel: 'Ya, reset' });
      if (!ok) return;
      const res = await sbAdminUsers('reset', { username });
      if (res.error) { showToast('Reset gagal: ' + res.error); return; }
      showToast(`Kode baru ${username}: ${res.account.code}`);
      await loadAndShowAccounts();
    });
  });

  listEl.querySelectorAll('.account-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!canMutate()) return;
      const username = btn.dataset.username;
      const ok = await confirmModal(`Hapus akun ${username}? Work order yang pernah dibuat tetap ada, hanya kehilangan pemilik.`, { title: 'Hapus Akun?', eyebrow: 'DELETE', confirmLabel: 'Ya, hapus' });
      if (!ok) return;
      const res = await sbAdminUsers('delete', { username });
      if (res.error) { showToast('Hapus gagal: ' + res.error); return; }
      showToast(`Akun ${username} dihapus`);
      await loadAndShowAccounts();
    });
  });
}

const jsonInput = document.querySelector('#jsonFileInput');
if (jsonInput) jsonInput.addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (!canMutate()) { event.target.value = ''; return; }
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    let incoming = null;
    if (Array.isArray(data)) incoming = data;
    else if (data.items && Array.isArray(data.items)) incoming = data.items;
    if (!incoming) throw new Error('Format JSON tidak valid');
    // Import MENGGANTI semua item lokal + cloud (stale delete). Wajib konfirmasi.
    const okImport = await confirmModal(`Import akan MENGGANTIKAN ${items.length} item lokal dengan ${incoming.length} item dari file.\nData cloud yang tidak ada di file ini akan dihapus. Lanjutkan?`, { title: 'Import JSON?', eyebrow: 'REPLACE ALL DATA', confirmLabel: 'Ya, ganti semua' });
    if (!okImport) { event.target.value = ''; return; }
    items = incoming.map(normalizeItem);
    if (data.activities && Array.isArray(data.activities)) activities = data.activities;
    saveItems();
    renderActivities();
    render();
    showToast(`${items.length} item diimport dari JSON`);
  } catch (error) {
    showToast(`Import JSON gagal: ${error.message}`);
  }
  event.target.value = '';
});

function doExportExcel() {
  if (!window.XLSX) { showToast('Library Excel belum tersedia'); return; }
  if (!items.length) { showToast('Tidak ada data untuk diexport'); return; }
  const rows = items.map(item => ({
    Title: item.title,
    Requestor: item.requestor,
    Team: item.team,
    Note: item.note,
    Status: groups[item.status] || item.status,
    Priority: item.priority,
    RequestDate: item.requestDate,
    Deadline: item.date || ''
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [{ wch: 42 }, { wch: 22 }, { wch: 18 }, { wch: 25 }, { wch: 16 }, { wch: 10 }, { wch: 20 }, { wch: 20 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Work Orders');
  const file = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const url = URL.createObjectURL(new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `reqord-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Excel diexport');
}

function doImportExcel() {
  if (!canMutate()) return;
  document.querySelector('#excelFileInput').click();
}

const excelInput = document.querySelector('#excelFileInput');
if (excelInput) excelInput.addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (!canMutate()) { event.target.value = ''; return; }
  try {
    if (!window.XLSX) throw new Error('Library Excel belum tersedia');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheetName = workbook.SheetNames.find(name => /work order/i.test(name)) || workbook.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
    if (!rows.length) throw new Error('Tidak ada data di sheet');
    const imported = rows.map((row, index) => normalizeItem({
      id: Date.now() + index,
      title: row.Title || row.title || row.Name || '',
      requestor: row.Requestor || row.requestor || '',
      team: row.Team || row.team || '',
      note: row.Note || row.note || '',
      status: row.Status || '',
      priority: row.Priority || 'normal',
      requestDate: normalizeDateValue(row.RequestDate || row.requestDate) || today(),
      date: normalizeDateValue(row.Deadline || row.TargetDone || row.date) || ''
    })).filter(item => item.title);
    if (!imported.length) throw new Error('Tidak ada baris valid');
    // Import MENGGANTI semua item lokal + cloud (stale delete). Wajib konfirmasi.
    const okImport = await confirmModal(`Import akan MENGGANTIKAN ${items.length} item lokal dengan ${imported.length} item dari Excel.\nData cloud yang tidak ada di file ini akan dihapus. Lanjutkan?`, { title: 'Import Excel?', eyebrow: 'REPLACE ALL DATA', confirmLabel: 'Ya, ganti semua' });
    if (!okImport) { event.target.value = ''; return; }
    items = imported;
    saveItems();
    render();
    showToast(`${imported.length} item diimport dari Excel`);
  } catch (error) {
    showToast(`Import Excel gagal: ${error.message}`);
  }
  event.target.value = '';
});

document.querySelector('#syncCloudButton').addEventListener('click', async () => {
  if (!supabaseClient) { showToast('Supabase tidak tersedia'); return; }
  // Require login
  if (!localStorage.getItem('reqord-access-code') || !localStorage.getItem('reqord-username')) {
    const dialog = document.querySelector('#loginDialog');
    if (dialog) dialog.showModal();
    return;
  }
  const user = await sbGetUser();
  if (!user) {
    const storedCode = localStorage.getItem('reqord-access-code');
    let code = storedCode ? atob(storedCode) : null;
    if (!code) {
      const dialog = document.querySelector('#loginDialog');
      if (dialog) dialog.showModal();
      showToast('Sesi berakhir. Silakan login lagi.');
      return;
    }
    const { error } = await signInWithUsername(userName, code);
    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        localStorage.removeItem('reqord-access-code');
      }
      if (error.message.includes('rate limit') || error.message.includes('after') || error.message.includes('security')) {
        showToast('Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.');
      } else {
        showToast('Kode undangan tidak valid atau sudah dipakai. Minta kode baru ke admin.');
        localStorage.removeItem('reqord-access-code');
      }
      console.error('[reqord] auth error:', error);
      return;
    }
    showToast('Kode valid');
    localStorage.setItem('reqord-access-code', code);
  }
  try {
    showToast('Syncing...');
    await sbSyncAll();
    await sbLoadItems();
    showToast('Sync selesai');
  } catch (e) {
    showToast('Sync gagal: ' + (e.message || 'unknown'));
    console.error('[reqord] sync error:', e);
  }
});

// Logout button handler
const logoutBtn = document.querySelector('#logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('reqord-username');
    localStorage.removeItem('reqord-access-code');
    localStorage.removeItem('reqord-is-admin');
    localStorage.removeItem('reqord-session');
    if (supabaseClient) supabaseClient.auth.signOut();
    window.location.reload();
  });
}

// User menu dropdown toggle
const userMenuTrigger = document.querySelector('#userMenuTrigger');
const userMenuDropdown = document.querySelector('#userMenuDropdown');
const userMenuText = document.querySelector('#userMenuText');
function closeUserMenu() {
  if (userMenuTrigger) userMenuTrigger.setAttribute('aria-expanded', 'false');
  if (userMenuDropdown) userMenuDropdown.hidden = true;
}
if (userMenuTrigger && userMenuDropdown) {
  userMenuTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const expanded = userMenuTrigger.getAttribute('aria-expanded') === 'true';
    userMenuTrigger.setAttribute('aria-expanded', !expanded);
    userMenuDropdown.hidden = expanded;
  });
  document.addEventListener('click', (e) => {
    if (!userMenuTrigger.contains(e.target) && !userMenuDropdown.contains(e.target)) {
      closeUserMenu();
    }
  });
}
// Login modal handler
const loginLink = document.querySelector('#loginLink');
if (loginLink) {
  loginLink.addEventListener('click', (e) => {
    e.preventDefault();
    closeUserMenu();
    const dialog = document.querySelector('#loginDialog');
    if (dialog) dialog.showModal();
  });
}
const closeLoginDialog = document.querySelector('#closeLoginDialog');
if (closeLoginDialog) {
  closeLoginDialog.addEventListener('click', () => {
    document.querySelector('#loginDialog').close();
  });
}
const cancelLoginDialog = document.querySelector('#cancelLoginDialog');
if (cancelLoginDialog) {
  cancelLoginDialog.addEventListener('click', () => {
    document.querySelector('#loginDialog').close();
  });
}
const submitLoginDialog = document.querySelector('#submitLoginDialog');
if (submitLoginDialog) {
  submitLoginDialog.addEventListener('click', async () => {
    const username = normalizeUsername(document.querySelector('#loginNameInput').value);
    const password = document.querySelector('#loginCodeInput').value.trim();
    if (!username) { showToast('Username wajib diisi'); return; }
    if (!password) { showToast('Password wajib diisi'); return; }
    if (!supabaseClient) { showToast('Supabase tidak tersedia'); return; }
    const { data, error } = await signInWithUsername(username, password);
    if (error) {
      if (error.message.includes('not confirmed')) showToast('Akun belum terkonfirmasi. Minta admin membuat ulang akun.');
      else showToast(`Login gagal untuk ${emailForUsername(username)}: ${error.message || 'username/password salah'}`);
      return;
    }
    localStorage.setItem('reqord-username', btoa(username.toLowerCase()));
    localStorage.setItem('reqord-access-code', btoa(password));
    const user = data.user;
    const isAdminUser = user?.app_metadata?.role === 'admin';
    localStorage.setItem('reqord-is-admin', isAdminUser ? '1' : '0');
    document.querySelector('#loginDialog').close();
    window.location.reload();
  });
}
// Register modal handler
const showRegisterLink = document.querySelector('#showRegisterLink');
if (showRegisterLink) {
  showRegisterLink.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('#loginDialog').close();
    document.querySelector('#registerDialog').showModal();
  });
}
const showLoginLink = document.querySelector('#showLoginLink');
if (showLoginLink) {
  showLoginLink.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('#registerDialog').close();
    document.querySelector('#loginDialog').showModal();
  });
}
const closeRegisterDialog = document.querySelector('#closeRegisterDialog');
if (closeRegisterDialog) {
  closeRegisterDialog.addEventListener('click', () => {
    document.querySelector('#registerDialog').close();
  });
}
const cancelRegisterDialog = document.querySelector('#cancelRegisterDialog');
if (cancelRegisterDialog) {
  cancelRegisterDialog.addEventListener('click', () => {
    document.querySelector('#registerDialog').close();
  });
}
const submitRegisterDialog = document.querySelector('#submitRegisterDialog');
if (submitRegisterDialog) {
  submitRegisterDialog.addEventListener('click', async () => {
    const username = normalizeUsername(document.querySelector('#registerNameInput').value);
    const password = document.querySelector('#registerPassInput').value;
    const invite = document.querySelector('#registerInviteInput').value.trim();
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
      showToast('Username 3–32 karakter: huruf kecil, angka, titik, underscore, minus');
      return;
    }
    if (password.length < 6) { showToast('Password minimal 6 karakter'); return; }
    if (!invite) { showToast('Kode invitation wajib diisi'); return; }
    if (!supabaseClient) { showToast('Supabase tidak tersedia'); return; }

    submitRegisterDialog.disabled = true;
    const oldLabel = submitRegisterDialog.textContent;
    submitRegisterDialog.textContent = 'Memproses...';
    const res = await sbRegister(username, password, invite);
    if (res.error) {
      submitRegisterDialog.disabled = false;
      submitRegisterDialog.textContent = oldLabel;
      showToast('Registrasi gagal: ' + res.error);
      return;
    }

    // Akun sudah dibuat server-side; login dengan kredensial yang baru dipilih user.
    const { data, error } = await signInWithUsername(username, password);
    if (error) {
      submitRegisterDialog.disabled = false;
      submitRegisterDialog.textContent = oldLabel;
      showToast('Akun dibuat, tetapi login otomatis gagal. Silakan login manual.');
      document.querySelector('#registerDialog').close();
      document.querySelector('#loginDialog').showModal();
      document.querySelector('#loginNameInput').value = username;
      document.querySelector('#loginCodeInput').value = '';
      return;
    }
    localStorage.setItem('reqord-username', btoa(username));
    localStorage.setItem('reqord-access-code', btoa(password));
    localStorage.setItem('reqord-is-admin', data.user?.app_metadata?.role === 'admin' ? '1' : '0');
    document.querySelector('#registerDialog').close();
    showToast('Akun berhasil dibuat. Membuka reqord...');
    window.location.reload();
  });
}

if (window.location.hash === '#register') {
  const registerDialog = document.querySelector('#registerDialog');
  if (registerDialog) registerDialog.showModal();
}
// Change password modal handler
const closeChangePassDialog = document.querySelector('#closeChangePassDialog');
if (closeChangePassDialog) {
  closeChangePassDialog.addEventListener('click', () => {
    document.querySelector('#changePassDialog').close();
  });
}
const cancelChangePassDialog = document.querySelector('#cancelChangePassDialog');
if (cancelChangePassDialog) {
  cancelChangePassDialog.addEventListener('click', () => {
    document.querySelector('#changePassDialog').close();
  });
}
const submitChangePassDialog = document.querySelector('#submitChangePassDialog');
if (submitChangePassDialog) {
  submitChangePassDialog.addEventListener('click', async () => {
    const newPass = document.querySelector('#newPassInput').value.trim();
    const confirmPass = document.querySelector('#confirmPassInput').value.trim();
    if (!newPass || newPass.length < 4) { showToast('Password minimal 4 karakter'); return; }
    if (newPass !== confirmPass) { showToast('Password tidak cocok'); return; }
    if (!supabaseClient) { showToast('Supabase tidak tersedia'); return; }
    const { error } = await supabaseClient.auth.updateUser({ password: newPass });
    if (error) {
      showToast('Gagal ubah password: ' + error.message);
      return;
    }
    localStorage.setItem('reqord-access-code', btoa(newPass));
    document.querySelector('#changePassDialog').close();
    showToast('Password berhasil diubah');
  });
}
const settingsLink = document.querySelector('#settingsLink');
if (settingsLink) {
  settingsLink.addEventListener('click', () => {
    closeUserMenu();
    const settingsDialog = document.querySelector('#settingsDialog');
    if (!settingsDialog) {
      console.error('[reqord] settingsDialog not found');
      return;
    }
    document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
    document.querySelector('.settings-tab[data-tab="account"]').classList.add('active');
    document.querySelector('.settings-panel[data-panel="account"]').classList.add('active');
    updateDataMeta();
    settingsDialog.showModal();
  });
}
const closeSettingsDialog = document.querySelector('#closeSettingsDialog');
if (closeSettingsDialog) {
  closeSettingsDialog.addEventListener('click', () => {
    document.querySelector('#settingsDialog').close();
  });
}

/* Settings tabs */
document.querySelectorAll('.settings-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.settings-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.settings-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.querySelector(`.settings-panel[data-panel="${tab.dataset.tab}"]`).classList.add('active');
    if (tab.dataset.tab === 'data') updateDataMeta();
    if (tab.dataset.tab === 'admin') { loadAndShowInviteCodes(); loadAndShowAccounts(); }
  });
});
window.addEventListener('beforeunload', event => { if (!hasUnsavedChanges) return; event.preventDefault(); event.returnValue = 'Perubahan belum disimpan. Simpan dulu sebelum keluar?'; });
const _logoutBtn = document.querySelector('#logoutBtn');
const _settingsLink = document.querySelector('#settingsLink');
const _loginLink = document.querySelector('#loginLink');
const hasCode = !!localStorage.getItem('reqord-access-code');
// Admin tetap nonaktif sampai getUser() mengonfirmasi role dari sesi Supabase.
isAdmin = false;
if (hasCode && userName) {
  if (_logoutBtn) _logoutBtn.style.display = '';
  if (_settingsLink) _settingsLink.style.display = '';
  if (_loginLink) _loginLink.style.display = 'none';
  if (userMenuText) userMenuText.textContent = userName;
} else {
  if (_logoutBtn) _logoutBtn.style.display = 'none';
  if (_settingsLink) _settingsLink.style.display = 'none';
  if (_loginLink) _loginLink.style.display = '';
  if (userMenuText) userMenuText.textContent = 'Login';
}
document.body.classList.toggle('is-admin', isAdmin);
updateSyncStatus(); renderActiveFile(); renderActivities(); render();
if (supabaseClient) {
  supabaseClient.auth.getUser().then(({ data: { user } }) => {
    currentUserId = user?.id || null;
    // Sumber kebenaran status admin: sesi Supabase, bukan nilai localStorage.
    const adminFromSession = user?.app_metadata?.role === 'admin';
    if (adminFromSession !== isAdmin) {
      isAdmin = adminFromSession;
      localStorage.setItem('reqord-is-admin', isAdmin ? '1' : '0');
      document.body.classList.toggle('is-admin', isAdmin);
      render();
    }
    autoCompletePreviews();
  });
  sbLoadItems(true).then(() => {
    console.log('[reqord] init: loaded from Supabase');
    autoCompletePreviews();
  }).catch(e => {
    console.log('[reqord] init: Supabase load failed, using localStorage', e);
    autoCompletePreviews();
  });
  sbLoadActivities();
  // Kode invitation hanya dimuat saat tab Admin dibuka (admin-only):
  // alasan keamanan — tamu tidak boleh memicu panggilan admin-users sama sekali.
  let _realtimeTimer = null;
  supabaseClient.channel('work_orders_changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'work_orders' }, (payload) => {
      // Ignore our own changes - we already have local state
      if (payload.new?.user_id && currentUserId === payload.new.user_id) return;
      if (payload.old?.user_id && currentUserId === payload.old.user_id) return;
      console.log('[reqord] realtime:', payload.eventType, payload.new?.id);
      if (_realtimeTimer) clearTimeout(_realtimeTimer);
      _realtimeTimer = setTimeout(() => { _realtimeTimer = null; sbLoadItems(); }, 1500);
    })
    .subscribe();
  // Sapuan berkala: tutup jeda antara job pg_cron (15 menit) dan tampilan admin
  // yang membiarkan app tetap terbuka.
  setInterval(autoCompletePreviews, 15 * 60 * 1000);
}

// === Supabase Auth & Sync ===
let currentUserId = null;
function normalizeUsername(value) { return String(value || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, ''); }
// Domain email internal + login seragam. Akun lama masih memakai @gmail.com.
const LEGACY_EMAIL_DOMAIN = '@gmail.com';
function emailForUsername(username) { return `${normalizeUsername(username)}@reqord.com`; }
// Login: email internal <username>@reqord.com. Akun lama (@gmail.com) dicoba sekali lagi
// supaya user yang sudah dibuat lewat dashboard tidak terkunci di luar.
async function signInWithUsername(username, password) {
  const name = normalizeUsername(username);
  if (!name) return { data: { user: null }, error: new Error('Username kosong') };
  const primary = await supabaseClient.auth.signInWithPassword({ email: `${name}@reqord.com`, password });
  if (!primary.error) return primary;
  if (!/invalid login credentials|user not found/i.test(primary.error.message || '')) return primary;
  const legacy = await supabaseClient.auth.signInWithPassword({ email: name + LEGACY_EMAIL_DOMAIN, password });
  return legacy.error ? primary : legacy;
}
async function sbGetUser() {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.auth.getUser();
  return data?.user || null;
}

async function sbLoadItems(showLoading = false) {
  if (!supabaseClient) return;
  if (showLoading) { isLoadingFromCloud = true; updateSyncStatus(); }
  const { data, error } = await supabaseClient
    .from('work_orders')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { 
    showToast('Load gagal: ' + error.message); 
    console.error('[reqord] sbLoadItems error:', error); 
    if (showLoading) isLoadingFromCloud = false;
    updateSyncStatus();
    return; 
  }
  const remote = (data || []).map(sbToItem);
  // Merge: keep newer by updated_at, don't overwrite local changes
  items = repairItemIds(items);
  const byId = new Map(items.map(i => [String(i.id), i]));
  // Buang item yang ada di pending deletes (gagal dihapus sebelumnya) supaya tidak muncul lagi
  for (const id of pendingDeletes) byId.delete(id);
  for (const r of remote) {
    const local = byId.get(String(r.id));
    if (!local || (r.updatedAt && local.updatedAt && r.updatedAt > local.updatedAt)) {
      byId.set(String(r.id), r);
    }
  }
  // Jam masuk preview berasal dari server (kolom preview_at). Kalau salinan lokal menang
  // tapi belum punya jejaknya, adopsi nilai server supaya hitungan 3 hari tidak reset.
  for (const r of remote) {
    const local = byId.get(String(r.id));
    if (local && !local.previewAt && r.previewAt) local.previewAt = r.previewAt;
  }
  // Hapus item lokal yang terakhir ada di cloud tapi sekarang hilang (dihapus di device lain).
  // Guard: HANYA jalankan bila remote PUNYA data. Kalau cloud kosong (user baru / data cloud
  // terhapus semua), jangan sentuh item lokal — biarkan sbSyncAll push lokal ke cloud.
  const remoteIds = new Set(remote.map(r => String(r.id)));
  let removedRemote = 0;
  if (remote.length > 0) {
    for (const id of [...lastSyncedIds]) {
      if (!remoteIds.has(id) && byId.has(id)) {
        byId.delete(id);
        removedRemote++;
        syncSnapshot.delete(id);
      }
    }
  }
  const next = [...byId.values()];
  const signature = list => JSON.stringify([...list].sort((a, b) => String(a.id).localeCompare(String(b.id))).map(item => ({ ...normalizeItem(item), updatedAt: '' })));
  const unchanged = signature(next) === signature(items);
  items = next;
  lastSyncedIds = new Set(remoteIds);
  persistLastSyncedIds();
  if (showLoading) { lastSyncTime = new Date(); syncState = 'idle'; }
  // Jangan re-render bila isinya sama saja — re-render akan menutup dropdown status yang sedang dibuka.
  if (!unchanged) { persistDraft(); render(); }
  syncSnapshot = new Map(remote.map(r => [String(r.id), itemSignature(r)]));
  if (showLoading) isLoadingFromCloud = false;
  updateSyncStatus();
  console.log('[reqord] sbLoadItems: merged', remote.length, 'remote items, total', items.length, removedRemote ? `, removed ${removedRemote} remote-deleted` : '', unchanged ? '(tanpa perubahan)' : '');
}

function sbToItem(row) {
  const status = normalizeStatus(row.status);
  return normalizeItem({
    id: row.id,
    title: row.title,
    requestor: row.requestor,
    team: row.team || '',
    month: row.month,
    priority: row.priority,
    status,
    date: row.date ? row.date.replace('T', ' ').slice(0, 16) : '',
    requestDate: row.request_date ? row.request_date.replace('T', ' ').slice(0, 16) : '',
    done: row.done,
    completedAt: row.completed_at ? row.completed_at.replace('T', ' ').slice(0, 16) : '',
    previewAt: row.preview_at ? String(row.preview_at) : '',
    subitems: row.subitems || [],
    note: row.note,
    folderKey: row.folder_key || '',
    updatedAt: row.updated_at
  });
}

function itemToSb(item, userId) {
  return {
    id: String(item.id),
    user_id: userId,
    title: item.title,
    requestor: item.requestor,
    team: item.team || null,
    month: item.month,
    priority: item.priority,
    status: item.status,
    date: item.date ? item.date.replace(' ', 'T') : null,
    request_date: item.requestDate ? item.requestDate.replace(' ', 'T') : null,
    done: item.done,
    completed_at: item.completedAt ? item.completedAt.replace(' ', 'T') : null,
    subitems: item.subitems || [],
    note: item.note,
    folder_key: item.folderKey || null
  };
}

async function ensureAuth() {
  if (!supabaseClient) return null;
  const user = await sbGetUser();
  if (user) return user;
  const storedCode = localStorage.getItem('reqord-access-code');
  const storedName = localStorage.getItem('reqord-username');
  if (!storedCode || !storedName) return null;
  try {
    const code = atob(storedCode);
    const name = atob(storedName);
    const { data, error } = await signInWithUsername(name, code);
    if (error) return null;
    return data.user || null;
  } catch { return null; }
}

async function sbDeleteItem(id) {
  if (!supabaseClient) { pendingDeletes.add(String(id)); persistPendingDeletes(); return; }
  const user = await ensureAuth();
  if (!user) { showToast('Login dulu untuk menghapus data di cloud'); pendingDeletes.add(String(id)); persistPendingDeletes(); return; }
  const { error } = await supabaseClient
    .from('work_orders')
    .delete()
    .eq('id', id);
  if (error) { showToast('Hapus gagal: ' + error.message); pendingDeletes.add(String(id)); persistPendingDeletes(); return; }
  // Berhasil: bersihkan snapshot + tandai pending
  syncSnapshot.delete(String(id));
  lastSyncedIds.delete(String(id));
  pendingDeletes.delete(String(id));
  persistLastSyncedIds();
  persistPendingDeletes();
}

async function sbSyncAll(isAuto = false) {
  if (!supabaseClient) return;
  const user = await sbGetUser();
  if (!user) { syncState = 'idle'; updateSyncStatus(); return; }

  // 1. Fetch all from Supabase for reconcile
  let dbItems = [];
  try {
    const { data, error } = await supabaseClient.from('work_orders').select('id, folder_key, title, requestor, status');
    if (!error && data) dbItems = data;
  } catch (e) { console.warn('[reqord] reconcile fetch failed:', e); }
  
  // 1b. Reconcile: buang item lokal yang terakhir ada di cloud tapi sekarang hilang (dihapus device lain).
  // HANYA jalan kalau cloud PUNYA data. Kalau cloud kosong (user baru / data cloud terhapus),
  // jangan sentuh item lokal — biarkan langkah 4 push lokal ke cloud.
  if (dbItems.length > 0) {
    const dbIds = new Set(dbItems.map(d => String(d.id)));
    const beforeCount = items.length;
    items = items.filter(item => !lastSyncedIds.has(String(item.id)) || dbIds.has(String(item.id)));
    const removedRemote = beforeCount - items.length;
    if (removedRemote) {
      console.log('[reqord] sbSyncAll: removed', removedRemote, 'remote-deleted items');
      persistDraft();
    }
  }
  
  // 2. Get current scanned folderKeys from localStorage
  const scannedFolderKeys = new Set(items.filter(i => i.folderKey).map(i => i.folderKey));
  
  // 3. Mark orphans: in DB but folderKey not in current scan
  const orphanIds = new Set(dbItems.filter(db => db.folder_key && !scannedFolderKeys.has(db.folder_key)).map(db => db.id));
  items.forEach(item => {
    if (orphanIds.has(String(item.id))) item.orphan = true;
    else delete item.orphan;
  });
  
  // 3b. Proses pending deletes (yang gagal dihapus sebelumnya)
  if (pendingDeletes.size) {
    const idsToDelete = [...pendingDeletes];
    const { error } = await supabaseClient.from('work_orders').delete().in('id', idsToDelete);
    if (!error) {
      idsToDelete.forEach(id => { syncSnapshot.delete(id); lastSyncedIds.delete(id); });
      pendingDeletes.clear();
      persistPendingDeletes();
      persistLastSyncedIds();
      console.log('[reqord] sbSyncAll: processed', idsToDelete.length, 'pending deletes');
    } else {
      console.warn('[reqord] sbSyncAll: pending delete failed:', error.message);
    }
  }
  
  // 4. Push local changes (existing logic)
  const dirty = items.filter(item => syncSnapshot.get(String(item.id)) !== itemSignature(item));
  const staleIds = [...syncSnapshot.keys()].filter(id => !items.some(item => String(item.id) === id));
  if (!dirty.length && !staleIds.length) {
    hasUnsyncedChanges = false;
    lastSyncTime = new Date();
    updateSyncStatus();
    if (!isAuto) showToast('Tidak ada perubahan yang perlu disinkronkan');
    return;
  }
  if (!isAuto) {
    syncState = 'syncing';
    syncProgress = { done: 0, total: dirty.length + staleIds.length };
    updateSyncStatus();
  }
  const CHUNK = 50;
  let failed = false;
  if (sbHasTeamColumn === null) {
    const { error } = await supabaseClient.from('work_orders').select('team').limit(1);
    sbHasTeamColumn = !error;
    if (!sbHasTeamColumn) console.warn('[reqord] kolom team belum ada di Supabase — jalankan migration-team.sql');
  }
  const rows = dirty.map(item => {
    const row = itemToSb(item, user.id);
    if (!sbHasTeamColumn) delete row.team;
    return row;
  });
  for (let start = 0; start < rows.length; start += CHUNK) {
    const chunk = rows.slice(start, start + CHUNK);
    let { error } = await supabaseClient.from('work_orders').upsert(chunk);
    if (error && /folder_key/i.test(error.message)) {
      const stripped = chunk.map(({ folder_key, ...rest }) => rest);
      ({ error } = await supabaseClient.from('work_orders').upsert(stripped));
    }
    if (error && /team/i.test(error.message)) {
      const stripped = chunk.map(({ team, ...rest }) => rest);
      ({ error } = await supabaseClient.from('work_orders').upsert(stripped));
    }
    if (error) { failed = true; console.error('[reqord] sbSyncAll chunk error:', error); showToast('Sync gagal: ' + error.message); }
    syncProgress.done = Math.min(start + CHUNK, rows.length);
    if (!isAuto) updateSyncStatus();
  }
  if (staleIds.length) {
    const { error } = await supabaseClient.from('work_orders').delete().in('id', staleIds);
    if (error) { failed = true; console.error('[reqord] sbSyncAll delete error:', error); showToast('Hapus sync gagal: ' + error.message); }
    syncProgress.done = dirty.length + staleIds.length;
    if (!isAuto) updateSyncStatus();
  }
  if (!failed && !(await sbSaveActivities())) failed = true;
  syncState = failed ? 'error' : 'idle';
  if (!failed) {
    hasUnsyncedChanges = false;
    lastSyncTime = new Date();
    syncSnapshot = new Map(items.map(item => [String(item.id), itemSignature(item)]));
    lastSyncedIds = new Set(items.map(item => String(item.id)));
    persistLastSyncedIds();
  }
  updateSyncStatus();
  render(); // refresh badges
  console.log('[reqord] sbSyncAll: changed', dirty.length, 'deleted', staleIds.length, 'orphans', orphanIds.size, failed ? '(ada yang gagal)' : '');
}

// === Activity sync (reqord_meta) ===
async function sbSaveActivities() {
  if (!supabaseClient || !userName) return true;
  const { error } = await supabaseClient.from('reqord_meta').upsert({ key: `activities_${userName}`, value: activities, updated_at: new Date().toISOString() });
  if (error) { console.error('[reqord] activity sync error:', error); return false; }
  return true;
}
async function sbLoadActivities() {
  if (!supabaseClient || !userName) return;
  const { data, error } = await supabaseClient.from('reqord_meta').select('value').eq('key', `activities_${userName}`).maybeSingle();
  if (error || !data || !Array.isArray(data.value)) return;
  const seen = new Set(activities.map(activityKey));
  data.value.forEach(activity => { const key = activityKey(activity); if (!seen.has(key)) { activities.push(activity); seen.add(key); } });
  activities.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  renderActivities();
  console.log('[reqord] sbLoadActivities: merged', data.value.length, 'remote activities for', userName);
}

// === Kode invitation (Edge Function admin-users) ===
// Kode dibuat dan diklaim di server; klien tidak pernah menandai kode terpakai.
let inviteCodes = []; // cache dari server, diisi loadAndShowInviteCodes()

async function sbInvokeAdmin(action, body = {}) {
  if (!supabaseClient) return { error: 'Supabase tidak tersedia' };
  let res;
  const payload = { action, ...body };
  try {
    res = await supabaseClient.functions.invoke(ADMIN_USERS_FN, { body: payload });
  } catch (e) {
    return { error: 'Gagal menghubungi server: ' + (e.message || e) };
  }
  if (res.error) {
    let message = res.error.message || 'Gagal memanggil server';
    try {
      const ctx = res.error.context;
      if (ctx && typeof ctx.json === 'function') {
        const payload = await ctx.json();
        if (payload && (payload.message || payload.error)) message = payload.message || payload.error;
      }
    } catch { /* pakai pesan default */ }
    return { error: message };
  }
  return res.data || {};
}

// Registrasi mandiri: kode invitation divalidasi + diklaim di server.
async function sbRegister(username, password, code) {
  return sbInvokeAdmin('register', { username, password, code });
}
async function sbInviteCreate(role) { return sbInvokeAdmin('invite-create', { role }); }
async function sbInviteList() { return sbInvokeAdmin('invite-list'); }
async function sbInviteDelete(code) { return sbInvokeAdmin('invite-delete', { code }); }

function loadLastSyncedUser() { try { return localStorage.getItem('reqord-last-synced-user'); } catch { return null; } }
function persistLastSyncedUser(name) { try { if (name) localStorage.setItem('reqord-last-synced-user', name); else localStorage.removeItem('reqord-last-synced-user'); } catch { /* ignore */ } }

// Reset sync bookkeeping kalau user berganti (atau logout) supaya state user lama
// tidak mengotori reconcile/push user baru.
function resetSyncStateForUserChange(username) {
  lastSyncedIds.clear();
  syncSnapshot.clear();
  pendingDeletes.clear();
  persistLastSyncedIds();
  persistPendingDeletes();
  persistLastSyncedUser(username || null);
}

// Simpan items lokal milik user saat logout, supaya tidak hilang permanen kalau cloud
// sedang kosong. Ditempatkan per-username; login sebagai user sama akan mengembalikannya.
function parkLocalItems(username) {
  if (!username) return;
  try {
    localStorage.setItem(`reqord-parked-${username}`, JSON.stringify({ items, activities, parkedAt: new Date().toISOString() }));
    console.log('[reqord] parked', items.length, 'items for user', username);
  } catch { /* storage penuh / tidak tersedia */ }
}
function restoreParkedItems(username) {
  if (!username) return false;
  const key = `reqord-parked-${username}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const parked = JSON.parse(raw);
    if (!Array.isArray(parked.items)) return false;
    items = repairItemIds(parked.items.map(normalizeItem));
    if (Array.isArray(parked.activities)) activities = parked.activities;
    localStorage.removeItem(key);
    persistDraft();
    console.log('[reqord] restored', items.length, 'parked items for user', username);
    return true;
  } catch (e) { console.warn('[reqord] restore parked items failed:', e); return false; }
}

// Auth state listener
if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    console.log('[reqord] auth state:', event, session?.user?.email);
    if (event === 'SIGNED_IN') {
      const adminFromSession = session?.user?.app_metadata?.role === 'admin';
      isAdmin = adminFromSession;
      localStorage.setItem('reqord-is-admin', isAdmin ? '1' : '0');
      document.body.classList.toggle('is-admin', isAdmin);
      render();
      currentUserId = session?.user?.id || null;
      const username = session?.user?.email ? String(session.user.email).replace(/@.*$/, '') : '';
      const prevUser = loadLastSyncedUser();
      // Login sebagai user yang sama: kembalikan items yang di-park saat logout.
      const restored = restoreParkedItems(username);
      // Reset bookkeeping hanya kalau user BERBEDA (atau provenance tidak diketahui).
      // User sama yang reload halaman: biarkan sync state utuh supaya tidak re-push semua.
      if (!prevUser || prevUser !== username) {
        console.log('[reqord] reset sync state (prev:', prevUser, '->', username, ')');
        resetSyncStateForUserChange(username);
      }
      await sbLoadItems();
      await sbLoadActivities();
      autoCompletePreviews();
      if (restored) render();
    } else if (event === 'SIGNED_OUT') {
      isAdmin = false;
      localStorage.setItem('reqord-is-admin', '0');
      document.body.classList.remove('is-admin');
      currentUserId = null;
      const username = loadLastSyncedUser() || (userName ? String(userName).trim().toLowerCase() : '');
      parkLocalItems(username);
      items = [];
      activities = [];
      persistDraft();
      renderActivities();
      render();
      resetSyncStateForUserChange(null);
    }
  });
}

// Initial render
render();


