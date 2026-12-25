const viewRoot = document.currentScript?.panel || document;
console.log('[reqord] v0.7.0');
const STORAGE_KEY = 'reqord-request-work-orders';
const ACTIVITIES_KEY = 'reqord-activities';
const LEGACY_STORAGE_KEY = 'synaps-project-work-orders';
const groups = { new_request: 'New Request', waiting_brief: 'Waiting Brief / Working Files', working: 'Working', draft_preview: '1st Draft', revision: 'In Revision', preview: 'Preview', done: 'Done', on_hold: 'On Hold', cancelled: 'Cancelled', daily: 'Daily' };
let _itemSeq = 0;
let items = repairItemIds(loadItems());
let openedFileName = '';
let hasUnsavedChanges = false;
let activities = loadStoredActivities();

const PANEL_PAGE_SIZE = 20;
const panelLimits = {};
function resetPanelLimits() { Object.keys(panelLimits).forEach(key => delete panelLimits[key]); }

function latestBackup() {
  for (const key of listBackupKeys().reverse()) {
    try {
      const parsed = JSON.parse(reqordStore.getItem(key));
      const rows = Array.isArray(parsed) ? parsed : parsed?.items;
      const history = Array.isArray(parsed?.activities) ? parsed.activities : null;
      if (!Array.isArray(rows) || (!rows.length && !history?.length) ||
          rows.some(row => !row || typeof row !== 'object')) continue;
      const when = Number(key.slice(BACKUP_PREFIX.length).split('-')[0]);
      return { key, items: rows, activities: history, when: Number.isFinite(when) ? when : 0 };
    } catch { /* Try the next older snapshot. */ }
  }
  return null;
}

function loadItems() {
  try {
    const raw = reqordStore.getItem(STORAGE_KEY);
    const current = JSON.parse(raw);
    if (Array.isArray(current)) {
        return current.map(normalizeItem);
    }
    const legacy = JSON.parse(reqordStore.getItem(LEGACY_STORAGE_KEY));
    if (Array.isArray(legacy)) {
      const migrated = legacy.map(normalizeItem);
      reqordStore.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return [];
  } catch (e) {
    console.error('[reqord] loadItems error:', e);
  }
  // Fallback: storage utama corrupt/kosong tanpa array → coba backup terakhir
  const backup = latestBackup();
  if (backup && backup.items.length) {
    console.warn('[reqord] loadItems: main storage gagal, restore dari backup', backup.key, backup.items.length, 'items');
    try {
      reqordStore.setItem(STORAGE_KEY, JSON.stringify(backup.items));
      if (backup.activities) reqordStore.setItem(ACTIVITIES_KEY, JSON.stringify(backup.activities));
    } catch { /* ignore */ }
    return backup.items.map(normalizeItem);
  }
  return [];
}
function saveItems() { items.forEach(stampPreviewClock); hasUnsavedChanges = true; persistDraft(); updateSaveStatus(); return items; }
// Periksa saat halaman dibuka dan setiap 15 menit selama halaman aktif.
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
  if (viewRoot.isConnected === false) return 0;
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
  if (!moved) { if (stamped) { persistDraft(); updateSaveStatus(); } return 0; }
  saveItems();
  render();
  showToast(`${moved} work order pindah ke Done (lewat 3 hari di Preview)`);
  return moved;
}

function persistDraft() {
  try {
    const json = JSON.stringify(items);
    // Backup konten LAMA sebelum ditimpa, supaya ada titik pemulihan terakhir.
    const previous = reqordStore.getItem(STORAGE_KEY);
    if (previous !== json) {
      rotateBackup(previous);
      reqordStore.setItem(STORAGE_KEY, json);
    }
    hasUnsavedChanges = false;
    return true;
  } catch (e) {
    hasUnsavedChanges = true;
    showToast('Gagal simpan: ' + (e.message || 'storage tidak tersedia'));
    console.error('[reqord] persistDraft error:', e);
    return false;
  }
}

function loadStoredActivities() { try { const raw = reqordStore.getItem(ACTIVITIES_KEY); const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }
let activitySaveQueued = false;
function scheduleActivitySave() {
  if (activitySaveQueued) return;
  activitySaveQueued = true;
  queueMicrotask(() => {
    activitySaveQueued = false;
    try { reqordStore.setItem(ACTIVITIES_KEY, JSON.stringify(activities)); }
    catch { showToast('Riwayat gagal disimpan. Ekspor JSON untuk backup.'); }
    renderActivities();
  });
}
function addActivity(action, item = {}, details = '') { activities.unshift({ date: nowDateTime(), action, title: item.title || '', requestor: item.requestor || '', details, user: 'Lokal' }); scheduleActivitySave(); }
function removeActionCells() { viewRoot.querySelectorAll('.table-scroll tbody tr .row-actions').forEach(actions => actions.remove()); }
function makeRowsEditable() { viewRoot.querySelectorAll('.table-scroll tbody tr').forEach(row => { const control = row.querySelector('[data-id]'); if (!control) return; const id = control.dataset.id; const item = findItem(id); const title = row.querySelector('.title-cell'); const requestor = row.querySelector('td:nth-child(2)'); if (title) { title.removeAttribute('contenteditable'); title.removeAttribute('data-action'); title.removeAttribute('data-id');  } if (requestor) { requestor.removeAttribute('contenteditable'); requestor.removeAttribute('data-action'); requestor.removeAttribute('data-id'); } const actions = row.querySelector('.row-actions'); const status = item.status; if (actions && !actions.querySelector('[data-row-action="edit"]')) actions.insertAdjacentHTML('afterbegin', `<button class="action-button edit-action" data-row-action="edit" data-id="${id}" title="Edit work order" aria-label="Edit work order">✎</button>`); if (actions && status === 'done') { if (!actions.querySelector('[data-row-action="revision"]')) actions.insertAdjacentHTML('beforeend', `<button class="action-button revision-action" data-row-action="revision" data-id="${id}" title="Kembalikan untuk revisi" aria-label="Kembalikan untuk revisi">↻</button>`); if (!actions.querySelector('[data-row-action="delete"]')) actions.insertAdjacentHTML('beforeend', `<button class="action-button delete-action" data-row-action="delete" data-id="${id}" title="Hapus" aria-label="Hapus">⌫</button>`); } if (status === 'new_request') actions.querySelector('[data-row-action="complete"]')?.remove();  }); }
function renderActiveFile() { const status = viewRoot.querySelector('#introStatus'); if (!status) return; const fileIsDirty = Boolean(openedFileName && hasUnsavedChanges); status.classList.toggle('is-dirty', fileIsDirty); status.title = openedFileName || 'Data tersimpan'; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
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
function normalizePriority(value) { return orderPriority(value); }

function normalizeDateValue(value) { if (!value) return ''; if (value instanceof Date) return `${localDate(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`; return String(value).trim().replace(' ', 'T').slice(0, 16); }
function defaultDeadline(requestDate) {
  const day = deadlineDay(requestDate);
  return day ? day + 'T' + (requestDate.slice(11, 16) || '00:00') : '';
}
function nowDateTime() { const date = new Date(); return `${localDate(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
function today() { return localDate(new Date()); }
function localDate(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function displayDate(value, includeTime = false) { if (!value) return 'No date'; const date = new Date(value.includes('T') ? value : `${value}T00:00:00`); if (Number.isNaN(date.getTime())) return value; return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...(includeTime ? { year: 'numeric' } : {}) }) + (includeTime && value.includes('T') ? `, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''); }
function formatShortDate(value) { if (!value) return ''; const text = String(value); const date = new Date(`${text.slice(0, 10)}T00:00:00`); if (Number.isNaN(date.getTime())) return text; return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`; }
function formatRequestDate(value) { if (!value) return '<span class="date-empty">—</span>'; const text = String(value); const date = new Date(text.includes('T') ? text.slice(0, 16) : `${text.slice(0, 10)}T00:00:00`); if (Number.isNaN(date.getTime())) return escapeHtml(text); const time = text.includes('T') ? `, ${String(date.getHours()).padStart(2, '0')}.${String(date.getMinutes()).padStart(2, '0')}` : ''; return `${formatShortDate(text)}${time}`; }
function targetDoneLabel(value) { if (!value) return '<span class="target-empty">No deadline</span>'; const text = String(value); const target = new Date(`${text.slice(0, 10)}T00:00:00`); const current = new Date(`${today()}T00:00:00`); if (Number.isNaN(target.getTime())) return escapeHtml(text); const days = Math.ceil((target - current) / 86400000); const badge = days < 0 ? `<span class="deadline-badge is-late">Terlambat ${Math.abs(days)} hari</span>` : days === 0 ? '<span class="deadline-badge is-today">Hari ini</span>' : days === 1 ? '<span class="deadline-badge is-soon">Besok</span>' : `<span class="deadline-plain">${days} hari lagi</span>`; return `${badge}<span class="deadline-date">${formatShortDate(text)}</span>`; }
function urgencyClass() { return ''; }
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
  const input = formField('#' + inputId);
  const suggestions = formField('#' + suggestionsId);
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
function renderRequestorSuggestions(inputId = 'requestorInput', suggestionsId = 'requestorSuggestions') { const input = formField('#' + inputId); const suggestions = formField('#' + suggestionsId); if (!input || !suggestions) return; const rawQuery = input.value.trim().toLowerCase(); const query = rawQuery.split(',').pop().trim(); if (!query && document.activeElement !== input) { closeRequestorSuggestions(suggestionsId, inputId); return; } requestorMatches = requestors().map(name => ({ name, score: similarityScore(query, name.toLowerCase()) })).filter(item => !query || item.score > 0).sort((a, b) => b.score - a.score).slice(0, 6).map(item => item.name); requestorActiveIndex = -1; suggestions.innerHTML = requestorMatches.length ? `<div class="suggestion-heading">${query ? 'Matching requestors' : 'Recent requestors'}<span>${requestorMatches.length}</span></div>${requestorMatches.map((name, index) => `<button type="button" role="option" aria-selected="false" data-index="${index}" data-requestor="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('')}` : `<div class="suggestion-empty">Belum ada requestor yang cocok</div>`; suggestions.hidden = !requestorMatches.length; input.setAttribute('aria-expanded', String(requestorMatches.length > 0)); syncSuggestionSpacer(suggestionsId); }
function closeRequestorSuggestions(suggestionsId = 'requestorSuggestions', inputId = 'requestorInput') { const suggestions = formField('#' + suggestionsId); const input = formField('#' + inputId); if (!suggestions || !input) return; suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); requestorActiveIndex = -1; syncSuggestionSpacer(suggestionsId); }
function syncSuggestionSpacer(suggestionsId) { const suggestions = formField('#' + suggestionsId); if (!suggestions) return; const field = suggestions.closest('.edit-field'); const spacer = field ? field.nextElementSibling : null; if (!spacer || !spacer.classList.contains('suggestion-spacer')) return; const h = suggestions.hidden ? 0 : (suggestions.offsetHeight || 0) + 8; spacer.style.height = h + 'px'; }
function chooseRequestor(name, inputId = 'requestorInput', suggestionsId = 'requestorSuggestions') { const input = formField('#' + inputId); if (!input) return; const parts = input.value.split(',').map(part => part.trim()).filter(Boolean); parts[parts.length - 1] = name; const unique = [...new Set(parts)]; input.value = unique.join(', '); closeRequestorSuggestions(suggestionsId, inputId); }
function titleSimilarity(query, title) { const words = query.toLowerCase().split(/\s+/).filter(Boolean); const candidate = title.toLowerCase(); if (!words.length) return 0; return words.filter(word => candidate.includes(word)).length / words.length; }
function renderTitleSuggestions() {
  const input = formField('#titleInput');
  const suggestions = formField('#titleSuggestions');
  if (!input || !suggestions) return;
  const query = input.value.trim();
  if (!query || (query.length < 3 && !items.some(item => titleKey(item.title) === titleKey(query)))) {
    suggestions.hidden = true;
    syncSuggestionSpacer('titleSuggestions');
    resetAddSubmitButton();
    return;
  }
  const exactMatch = items.find(item => titleKey(item.title) === titleKey(query)) || null;
  const filteredItems = items.filter(item => titleKey(item.title) !== titleKey(query));
  const matches = filteredItems.map(item => ({
    item, near: nearTitle(query, item.title), score: titleSimilarity(query, item.title)
  })).filter(match => match.near || match.score >= .5)
    .sort((a, b) => Number(b.near) - Number(a.near) || b.score - a.score).slice(0, 5);
  const submitBtn = formField('#submitAddDialog');
  if (exactMatch) {
    submitBtn.textContent = 'Tambah';
    submitBtn.dataset.hasExactMatch = 'true';
    submitBtn.dataset.exactMatchId = exactMatch.id;
    submitBtn.disabled = true;
    submitBtn.title = `Sudah ada work order "${exactMatch.title}" di ${groups[exactMatch.status]} (oleh ${exactMatch.requestor || 'Tidak ada requestor'}). Ganti judul untuk melanjutkan.`;
  } else {
    resetAddSubmitButton();
  }
  let html = '';
  if (exactMatch) {
    html += `<div class="exact-match-warning title-match" role="status">Judul identik · ${escapeHtml(exactMatch.title)} · ${escapeHtml(groups[exactMatch.status])} · ${escapeHtml(exactMatch.requestor)}</div>`;
  }
  html += `<div class="suggestion-heading">Similar work orders<span>${matches.length}</span></div>`;
  html += matches.length ? `<div class="suggestion-list">${matches.map(({ item, near }) => `<button type="button" role="option" class="${near ? 'title-match' : ''}" data-title-id="${item.id}" data-title="${escapeHtml(item.title)}"><span class="suggestion-name">${escapeHtml(item.title)} at ${escapeHtml(groups[item.status] || 'Daily task')} by ${escapeHtml(item.requestor || 'No requestor')}</span></button>`).join('')}</div>` : `<div class="suggestion-empty">Belum ada work order serupa</div>`;
  suggestions.innerHTML = html;
  suggestions.hidden = false;
  syncSuggestionSpacer('titleSuggestions');
}
function closeTitleSuggestions() {
  const s = formField('#titleSuggestions');
  if (s) { s.hidden = true; syncSuggestionSpacer('titleSuggestions'); }
  resetAddSubmitButton();
}
function resetAddSubmitButton() {
  const btn = formField('#submitAddDialog');
  if (btn) {
    btn.textContent = btn.dataset.defaultText || 'Tambah';
    btn.dataset.hasExactMatch = 'false';
    delete btn.dataset.exactMatchId;
    btn.disabled = false;
    btn.title = '';
  }
}
function updateEmptyState(total, shown) {
  const empty = viewRoot.querySelector('#orderEmpty');
  empty.hidden = shown > 0;
  if (shown) return;
  empty.classList.toggle('no-match', total > 0);
  viewRoot.querySelector('#emptyTitle').textContent = total ? 'Tidak ada hasil' : 'Belum ada work order';
  viewRoot.querySelector('#emptyHint').textContent = total
    ? 'Coba kata kunci lain atau ubah filter.'
    : 'Tambahkan pekerjaan pertama atau impor file Excel atau JSON.';
}

function render() {
  syncRequestorColors(items);
  closeInlineMenu();
  const visible = filterOrders(items);
  if (document.body.dataset.view === 'calendar') {
    calendarView ||= createCalendar(viewRoot, groups, openEditDialog);
    calendarView(items);
  }

  // Group visible items by status
  const statusOrder = ['new_request', 'waiting_brief', 'working', 'draft_preview', 'revision', 'preview', 'done', 'on_hold', 'cancelled', 'daily'];
  const byStatus = new Map(statusOrder.map(status => [status, []]));
  visible.forEach(item => byStatus.get(item.status)?.push(item));
  statusOrder.forEach(status => {
    const statusItems = byStatus.get(status);
    const tbody = viewRoot.querySelector(`#${status}Table`);
    const countEl = viewRoot.querySelector(`#${status}Count`);
    const emptyEl = viewRoot.querySelector(`#${status}Empty`);
    const panelEl = viewRoot.querySelector(`.table-panel[data-status="${status}"]`);
    const limit = panelLimits[status] || PANEL_PAGE_SIZE;
    const shownItems = statusItems.slice(0, limit);
    if (tbody) tbody.innerHTML = shownItems.map(renderRow).join('');
    if (countEl) countEl.textContent = statusItems.length;
    if (emptyEl) emptyEl.hidden = statusItems.length !== 0;
    if (panelEl) panelEl.classList.toggle('is-empty', statusItems.length === 0);
    const loadMoreBtn = viewRoot.querySelector(`#${status}LoadMore`);
    if (loadMoreBtn) {
      const remaining = statusItems.length - shownItems.length;
      loadMoreBtn.hidden = remaining <= 0;
      loadMoreBtn.textContent = `Show more (${remaining} lagi)`;
    }
  });

  const totalItems = items.length;
  updateEmptyState(totalItems, visible.length);
  makeRowsEditable();
  removeActionCells();
  ensureGroupHeaderChecks();
  ensureBulkBar();
  syncSelectionUI();
  renderActiveFile();
  renderRequestorSuggestions('requestorInput', 'requestorSuggestions');
  renderRequestorSuggestions('editRequestorInput', 'editRequestorSuggestions');

  if (!settingsDialog.hidden) updateDataMeta();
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
const PRIORITY_OPTIONS = orderPriorities.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
const selectedIds = new Set();
function ensureGroupHeaderChecks() {
  viewRoot.querySelectorAll('.table-panel').forEach(panel => {
    const th = panel.querySelector('thead th:first-child');
    if (!th || th.querySelector('.group-check')) return;
    const labelText = th.innerHTML.trim();
    th.innerHTML = `<div class="title-head-inner"><label class="group-check-wrap" title="Pilih semua di grup ini"><input type="checkbox" class="group-check" data-group-status="${panel.dataset.status}" aria-label="Pilih semua work order di grup ini" ></label><span>${labelText}</span></div>`;
  });
}
function ensureBulkBar() {
  if (viewRoot.querySelector('#bulkBar')) return;
  const bar = document.createElement('div');
  bar.id = 'bulkBar';
  bar.className = 'bulk-bar';
  bar.hidden = true;
  bar.innerHTML = `<span id="bulkCount">0 dipilih</span><select id="bulkStatus" aria-label="Ubah status massal"><option value="">Status...</option>${STATUS_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}</select><select id="bulkPriority" aria-label="Ubah priority massal"><option value="">Priority...</option>${PRIORITY_OPTIONS.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}</select><button type="button" class="secondary-button" id="bulkApply">Terapkan</button><button type="button" class="secondary-button" id="bulkDelete">Hapus</button><button type="button" class="secondary-button" id="bulkClear">Batal</button>`;
  (viewRoot === document ? document.body : viewRoot).appendChild(bar);
}
function syncSelectionUI() {
  viewRoot.querySelectorAll('.row-check').forEach(check => { check.checked = selectedIds.has(check.dataset.checkId); });
  viewRoot.querySelectorAll('.group-check').forEach(check => {
    const ids = [...viewRoot.querySelectorAll(`#${check.dataset.groupStatus}Table .row-check`)].map(item => item.dataset.checkId);
    const picked = ids.filter(id => selectedIds.has(id)).length;
    check.checked = ids.length > 0 && picked === ids.length;
    check.indeterminate = picked > 0 && picked < ids.length;
    check.disabled = ids.length === 0;
  });
  const bar = viewRoot.querySelector('#bulkBar');
  if (bar) {
    bar.hidden = selectedIds.size === 0;
    const count = viewRoot.querySelector('#bulkCount');
    if (count) count.textContent = `${selectedIds.size} dipilih`;
  }
}
function renderRow(item) {
  const canEdit = true;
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
function updateSaveStatus() {
  const el = viewRoot.querySelector('#saveState');
  const unsaved = hasUnsavedChanges || reqordStore.failed;
  el.textContent = unsaved ? 'Belum tersimpan' : reqordStore.saving ? 'Menyimpan…' : reqordStore.disk ? 'Disk lokal' : 'IndexedDB lokal';
  el.classList.toggle('is-error', unsaved);
}
function showToast(message, undo) {
  if (hasUnsavedChanges || reqordStore.failed) {
    showOrderToast(viewRoot, 'Belum tersimpan. Ekspor JSON sebelum menutup halaman.');
    return;
  }
  showOrderToast(viewRoot, message, undo);
}
function findItem(id) { return items.find(item => String(item.id) === String(id)); }

let calendarView;
const filterOrders = bindOrderFilters(viewRoot, () => { resetPanelLimits(); render(); }, escapeHtml);
viewRoot.querySelector('#firstOrder').addEventListener('click', () => viewRoot.querySelector('#addWorkOrderButton').click());

// Add "Show more" button to each status panel
viewRoot.querySelectorAll('.table-panel').forEach(panel => {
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

// === Add work order ===
function syncPriorityTone(select) { if (select) select.dataset.tone = normalizePriority(select.value); }
const addPrioritySelect = formField('#addPriority');
const editPrioritySelect = viewRoot.querySelector('#editPriority');
syncPriorityTone(addPrioritySelect);
syncPriorityTone(editPrioritySelect);
addPrioritySelect.addEventListener('change', () => syncPriorityTone(addPrioritySelect));
editPrioritySelect.addEventListener('change', () => syncPriorityTone(editPrioritySelect));
const addDialog = viewRoot.querySelector('#addDialog');
function formField(selector) {
  return viewRoot.querySelector(selector) || addDialog.querySelector(selector);
}
let addHost = viewRoot;
viewRoot.openAdd = (status = 'new_request', host = viewRoot) => {
  if (host !== viewRoot) {
    items = repairItemIds(loadItems());
    activities = loadStoredActivities();
    host.append(addDialog);
  }
  addHost = host;
  formField('#addStatus').value = status;
  syncPriorityTone(addPrioritySelect);
  addDialog.showModal();
  formField('#titleInput').focus();
};
addDialog.addEventListener('close', () => {
  if (addHost !== viewRoot) viewRoot.append(addDialog);
  addHost = viewRoot;
});
viewRoot.querySelector('#addWorkOrderButton').addEventListener('click', () => viewRoot.openAdd());
viewRoot.querySelector('#closeAddDialog').addEventListener('click', () => addDialog.close());
viewRoot.querySelector('#cancelAddDialog').addEventListener('click', () => addDialog.close());
viewRoot.querySelector('#addDialog').addEventListener('close', resetAddSubmitButton);
formField('#submitAddDialog').addEventListener('click', () => {

  const title = formField('#titleInput').value.trim();
  const requestor = formField('#requestorInput').value.trim();
  const team = formField('#teamInput').value.trim();
  const priority = formField('#addPriority').value;
  const status = normalizeStatus(formField('#addStatus').value);
  if (!title || !requestor) { formField(!title ? '#titleInput' : '#requestorInput').reportValidity(); return; }
  const item = normalizeItem({ id: generateItemId(), createdAt: Date.now(), title, requestor, team, note: '', priority, status, requestDate: nowDateTime() });
  items = [...items, item];
  addActivity('Work order ditambahkan', item);
  saveItems();
  addDialog.close();
  formField('#titleInput').value = '';
  formField('#requestorInput').value = '';
  formField('#teamInput').value = '';
  formField('#addPriority').value = 'normal';
     syncPriorityTone(addPrioritySelect);
     formField('#addStatus').value = 'new_request';
  render();
  if (addHost !== viewRoot) {
    // Let the queued activity save update the shared cache before Kanban reads it.
    const board = addHost;
    queueMicrotask(() => board.refresh());
    showOrderToast(addHost, 'Work order ditambahkan');
  } else showToast('Work order ditambahkan');
});
formField('#requestorInput').addEventListener('input', () => renderRequestorSuggestions('requestorInput', 'requestorSuggestions'));
formField('#titleInput').addEventListener('input', renderTitleSuggestions);
formField('#requestorSuggestions').addEventListener('mousedown', event => event.preventDefault());
formField('#requestorSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-requestor]'); if (btn) chooseRequestor(btn.dataset.requestor, 'requestorInput', 'requestorSuggestions'); });
viewRoot.querySelector('#editRequestorInput').addEventListener('input', () => renderRequestorSuggestions('editRequestorInput', 'editRequestorSuggestions'));
viewRoot.querySelector('#editRequestorSuggestions').addEventListener('mousedown', event => event.preventDefault());
viewRoot.querySelector('#editRequestorSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-requestor]'); if (btn) chooseRequestor(btn.dataset.requestor, 'editRequestorInput', 'editRequestorSuggestions'); });
formField('#teamInput').addEventListener('input', () => renderTeamSuggestions('teamInput', 'teamSuggestions'));
formField('#teamSuggestions').addEventListener('mousedown', event => event.preventDefault());
formField('#teamSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-team]'); if (!btn) return; formField('#teamInput').value = btn.dataset.team; closeRequestorSuggestions('teamSuggestions', 'teamInput'); });
viewRoot.querySelector('#editTeamInput').addEventListener('input', () => renderTeamSuggestions('editTeamInput', 'editTeamSuggestions'));
viewRoot.querySelector('#editTeamSuggestions').addEventListener('mousedown', event => event.preventDefault());
viewRoot.querySelector('#editTeamSuggestions').addEventListener('click', event => { const btn = event.target.closest('[data-team]'); if (!btn) return; viewRoot.querySelector('#editTeamInput').value = btn.dataset.team; closeRequestorSuggestions('editTeamSuggestions', 'editTeamInput'); });
formField('#titleSuggestions').addEventListener('mousedown', event => event.preventDefault());
formField('#titleSuggestions').addEventListener('click', event => {
  const btn = event.target.closest('[data-title-id]');
  if (!btn) return;
  formField('#titleInput').value = btn.dataset.title || '';
  closeTitleSuggestions();
});

// Focus/blur handlers for requestor suggestions
function setupRequestorFocusBlur(inputId, suggestionsId) {
  const input = formField('#' + inputId);
  const suggestions = formField('#' + suggestionsId);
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
    const suggestions = formField('#' + id);
    const input = suggestions?.closest('.edit-field')?.querySelector('input');
    if (suggestions && input && !suggestions.contains(event.target) && event.target !== input) {
      closeRequestorSuggestions(id, input.id);
    }
  });
});
let editTargetId = null;
const editDialog = viewRoot.querySelector('#editDialog');
const noteDialog = viewRoot.querySelector('#noteDialog');
let noteTargetId = null;
function openNoteDialog(id) { const item = findItem(id); if (!item) return; noteTargetId = item.id; viewRoot.querySelector('#noteDialogTitle').textContent = item.title; viewRoot.querySelector('#noteDialogBody').textContent = item.note || 'Belum ada catatan untuk work order ini.'; const editNoteButton = viewRoot.querySelector('#editNoteButton'); if (editNoteButton) editNoteButton.hidden = false; noteDialog.showModal(); }
viewRoot.querySelector('#closeNoteButton').addEventListener('click', () => noteDialog.close()); viewRoot.querySelector('#editNoteButton').addEventListener('click', () => { noteDialog.close(); openEditDialog(noteTargetId); setTimeout(() => viewRoot.querySelector('#editNoteInput').focus(), 0); }); const editTitleInput = viewRoot.querySelector('#editTitleInput');
const editRequestorInput = viewRoot.querySelector('#editRequestorInput');
const editTitleWarning = viewRoot.querySelector('#editTitleSuggestions');
editTitleInput.addEventListener('input', () => {
  const match = items.find(item => item.id !== editTargetId && nearTitle(editTitleInput.value, item.title));
  editTitleWarning.hidden = !match;
  editTitleWarning.textContent = match ? 'Judul serupa · ' + match.title : '';
  editTitleWarning.classList.toggle('title-match', !!match);
});
editDialog.addEventListener('close', () => { editTitleWarning.hidden = true; });
const editTeamInput = viewRoot.querySelector('#editTeamInput');
const resetEditDeadline = bindDeadline(viewRoot.querySelector('#editRequestDateInput'), viewRoot.querySelector('#editDeadlineInput'));
function openEditDialog(id) { const item = findItem(id); if (!item) return; editTargetId = item.id; editTitleInput.value = item.title; editRequestorInput.value = item.requestor; editTeamInput.value = item.team || ''; viewRoot.querySelector('#editRequestDateInput').value = item.requestDate?.length === 10 ? item.requestDate + 'T00:00' : (item.requestDate || '').slice(0, 16); viewRoot.querySelector('#editStatus').value = normalizeStatus(item.status); viewRoot.querySelector('#editPriority').value = normalizePriority(item.priority); syncPriorityTone(editPrioritySelect); viewRoot.querySelector('#editNoteInput').value = item.note || ''; viewRoot.querySelector('#editDeadlineInput').value = item.date ? item.date.slice(0, 10) : ''; resetEditDeadline(); editDialog.showModal(); editTitleInput.focus(); }
function closeEditDialog() { editTargetId = null; editDialog.close(); }
viewRoot.querySelector('#editForm').addEventListener('submit', event => { event.preventDefault(); const item = findItem(editTargetId); const title = editTitleInput.value.trim(); const requestor = editRequestorInput.value.trim(); const team = editTeamInput.value.trim(); const requestDate = viewRoot.querySelector('#editRequestDateInput').value; const note = viewRoot.querySelector('#editNoteInput').value.trim(); const deadline = viewRoot.querySelector('#editDeadlineInput').value; const status = normalizeStatus(viewRoot.querySelector('#editStatus').value); const priority = normalizePriority(viewRoot.querySelector('#editPriority').value); if (!item || !title || !requestor) return; const nextDate = deadline ? `${deadline}T00:00` : defaultDeadline(requestDate); const nextRequestDate = requestDate === item.requestDate + 'T00:00' ? item.requestDate : requestDate; const changed = item.title !== title || item.requestor !== requestor || item.team !== team || item.note !== note || item.priority !== priority || nextDate !== item.date || nextRequestDate !== item.requestDate || status !== item.status; const previousStatus = item.status; item.status = status; if (status === 'done') { item.done = true; item.completedAt = item.completedAt || new Date().toISOString(); } else item.done = false; item.title = title; item.requestor = requestor; item.team = team; item.priority = priority; item.requestDate = nextRequestDate; item.note = note; item.date = nextDate; if (changed) { saveItems(); addActivity('Work order diedit', item, status !== previousStatus ? `Status: ${groups[previousStatus]} → ${groups[status]}` : 'Title, requestor, team, priority, tanggal, deadline, atau catatan diperbarui'); } closeEditDialog(); render(); showToast(changed ? 'Work order diperbarui' : 'Tidak ada perubahan'); });
viewRoot.querySelector('#deleteFromEditButton').addEventListener('click', () => openDeleteDialog(editTargetId));
viewRoot.querySelector('#closeEditButton').addEventListener('click', closeEditDialog); viewRoot.querySelector('#cancelEditButton').addEventListener('click', closeEditDialog);
const profileDialog = viewRoot.querySelector('#profileDialog');
viewRoot.querySelector('#makerButton').addEventListener('click', () => profileDialog.showModal());
viewRoot.querySelector('#closeProfileButton').addEventListener('click', () => profileDialog.close());
viewRoot.querySelectorAll('[data-maker-tab]').forEach(tab => tab.addEventListener('click', () => { viewRoot.querySelectorAll('[data-maker-tab]').forEach(button => button.classList.toggle('active', button === tab)); viewRoot.querySelectorAll('[data-maker-content]').forEach(content => { content.hidden = content.dataset.makerContent !== tab.dataset.makerTab; }); }));
viewRoot.querySelector('.profile-footer span').innerHTML = '<i class="sync-dot"></i> reqord v0.7.0';
let releaseNotesData = [];
const recentDateSelect = viewRoot.querySelector('#recentDateSelect');
const recentReleaseDetail = viewRoot.querySelector('#recentReleaseDetail');
const recentMeta = viewRoot.querySelector('[data-maker-content="recent"] .changelog-meta');
function renderReleaseDetail(date) { const entry = releaseNotesData.find(note => note.date === date) || releaseNotesData[0]; if (!entry || !recentReleaseDetail) return; if (recentMeta) recentMeta.innerHTML = `<strong>${escapeHtml(entry.version)}</strong><span>Updated · ${escapeHtml(entry.dateLabel)}</span>`; recentReleaseDetail.innerHTML = `<strong>${escapeHtml(entry.version)} · ${escapeHtml(entry.title)}</strong><ul>${entry.highlights.map(point => `<li>${escapeHtml(point)}</li>`).join('')}</ul>`; }
function renderReleaseDateOptions(notes) { releaseNotesData = Array.isArray(notes) ? notes : []; if (!recentDateSelect) return; recentDateSelect.innerHTML = releaseNotesData.map(note => `<option value="${escapeHtml(note.date)}">${escapeHtml(note.dateLabel)} · ${escapeHtml(note.version)}</option>`).join(''); renderReleaseDetail(recentDateSelect.value || releaseNotesData[0]?.date); }
if (recentDateSelect) { recentDateSelect.addEventListener('change', event => renderReleaseDetail(event.target.value)); renderReleaseDateOptions(window.reqordReleaseNotes || []); }
const activityPanel = viewRoot.querySelector('#activityPanel');
const historySearch = viewRoot.querySelector('#historySearch');
const moreHistory = viewRoot.querySelector('#moreHistory');
const previousHistory = viewRoot.querySelector('#previousHistory');
const historyPages = viewRoot.querySelector('#historyPages');
const HISTORY_PAGE = 10;
let historyPage = 0;

function renderActivities() {
  if (activityPanel.hidden) return;
  const query = historySearch.value.trim().toLowerCase();
  const matches = activities.filter(entry => entry && (!query ||
    [entry.title, entry.action, entry.requestor, entry.details, entry.user]
      .some(value => String(value || '').toLowerCase().includes(query))));
  const lastPage = Math.max(0, Math.ceil(matches.length / HISTORY_PAGE) - 1);
  historyPage = Math.min(historyPage, lastPage);
  const start = historyPage * HISTORY_PAGE;
  const shown = matches.slice(start, start + HISTORY_PAGE);
  const range = shown.length ? (start + 1) + '–' + (start + shown.length) : '0';
  viewRoot.querySelector('#historyCount').textContent = range + ' dari ' + matches.length + ' aktivitas';
  const list = viewRoot.querySelector('#activityList');
  list.innerHTML = shown.map(entry => {
    const detail = [entry.requestor, entry.details, entry.user && entry.user !== 'Lokal' ? entry.user : '']
      .filter(Boolean).join(' / ');
    const date = entry.date ? displayDate(String(entry.date), true) : '';
    return '<article><div><b>' + escapeHtml(entry.action || 'Perubahan') +
      '</b><time>' + escapeHtml(date) + '</time></div><strong>' +
      escapeHtml(entry.title || 'Work order') + '</strong><small>' +
      escapeHtml(detail) + '</small></article>';
  }).join('');
  if (!shown.length) list.textContent = query ? 'Tidak ada aktivitas yang cocok.' : 'Belum ada aktivitas. Perubahan work order akan muncul di sini.';
  historyPages.hidden = lastPage === 0;
  previousHistory.disabled = historyPage === 0;
  moreHistory.disabled = historyPage === lastPage;
}
historySearch.addEventListener('input', () => { historyPage = 0; renderActivities(); });
function turnHistoryPage(step) {
  historyPage = Math.max(0, historyPage + step);
  renderActivities();
  historySearch.focus();
}
previousHistory.addEventListener('click', () => turnHistoryPage(-1));
moreHistory.addEventListener('click', () => turnHistoryPage(1));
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
    (viewRoot === document ? document.body : viewRoot).appendChild(inlineMenu);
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
viewRoot.querySelector('.table-stack').addEventListener('click', event => {
  const trigger = event.target.closest('[data-custom-trigger]');
  if (!trigger || trigger.disabled) return;
  event.stopPropagation();
  if (inlineTrigger === trigger && inlineMenu && !inlineMenu.hidden) { closeInlineMenu(); return; }
  openInlineMenu(trigger, trigger.dataset.customTrigger, trigger.dataset.id, trigger.dataset.value);
});
document.addEventListener('click', closeInlineMenu);
document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeInlineMenu(); ['requestorSuggestions','editRequestorSuggestions','titleSuggestions','teamSuggestions','editTeamSuggestions'].forEach(id => { const s = viewRoot.querySelector('#'+id); const input = s?.closest('.edit-field')?.querySelector('input'); if (s && input) closeRequestorSuggestions(id, input.id); }); } });
window.addEventListener('resize', closeInlineMenu);
document.addEventListener('scroll', closeInlineMenu, true);
let deleteTargetId = null;
const deleteDialog = viewRoot.querySelector('#deleteDialog');
const deleteConfirmInput = viewRoot.querySelector('#deleteConfirmInput');
const confirmDeleteButton = viewRoot.querySelector('#confirmDeleteButton');
function openDeleteDialog(id) {
  const item = findItem(id);
  if (!item) return;
  deleteDialog.querySelector('h2').textContent = 'Hapus ' + item.title + '?';
  deleteTargetId = id; deleteConfirmInput.value = ''; confirmDeleteButton.disabled = true; deleteDialog.showModal(); setTimeout(() => deleteConfirmInput.focus(), 0); }
function closeDeleteDialog() { deleteTargetId = null; deleteDialog.close(); }
viewRoot.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action]'); if (!button) return; const item = findItem(button.dataset.id); if (!item) return; if (button.dataset.rowAction === 'take') { item.status = 'working'; item.done = false; saveItems(); addActivity('Request mulai dikerjakan', item); render(); showToast('Saya kerjain request ini'); return; } if (button.dataset.rowAction === 'complete') { item.status = 'done'; item.done = true; saveItems(); addActivity('Request selesai', item); render(); showToast('Request ditandai selesai'); return; } if (button.dataset.rowAction === 'revision') { item.status = 'working'; item.done = false; saveItems(); addActivity('Request dikembalikan untuk revisi', item); render(); showToast('Request dikembalikan untuk revisi'); return; } if (button.dataset.rowAction === 'delete') openDeleteDialog(item.id); });
deleteConfirmInput.addEventListener('input', () => { confirmDeleteButton.disabled = deleteConfirmInput.value.trim().toLowerCase() !== 'saya sudah pikirin'; });
confirmDeleteButton.addEventListener('click', () => {
  if (confirmDeleteButton.disabled || deleteTargetId === null) return;
  const item = findItem(deleteTargetId);
  closeDeleteDialog();
  if (editDialog.open) closeEditDialog();
  if (!item) return;
  const index = items.indexOf(item);
  items.splice(index, 1);
  selectedIds.delete(String(item.id));
  saveItems();
  addActivity('Work order dihapus', item);
  render();
  showToast('Work order dihapus', () => {
    if (findItem(item.id)) return;
    items.splice(index, 0, item);
    saveItems();
    addActivity('Work order dipulihkan', item);
    render();
    showToast('Work order dipulihkan');
  });
});
viewRoot.querySelector('#closeDeleteButton').addEventListener('click', closeDeleteDialog); viewRoot.querySelector('#cancelDeleteButton').addEventListener('click', closeDeleteDialog); const confirmDialog = viewRoot.querySelector('#confirmDialog'); let confirmResolver = null;
function confirmModal(message, options = {}) {
  return new Promise(resolve => {
    try { if (confirmDialog.open) resolveConfirm(false); } catch { /* ignore */ }
    viewRoot.querySelector('#confirmDialogTitle').textContent = options.title || 'Yakin?';
    viewRoot.querySelector('#confirmDialogEyebrow').textContent = options.eyebrow || 'CONFIRM';
    viewRoot.querySelector('#confirmDialogMessage').innerHTML = escapeHtml(message).replace(/\n/g, '<br>');
    viewRoot.querySelector('#acceptConfirmButton').textContent = options.confirmLabel || 'Ya, lanjutkan';
    confirmResolver = resolve;
    try { confirmDialog.showModal(); } catch (e) { console.error('[reqord] confirmModal error:', e); resolve(false); }
  });
}
confirmDialog.addEventListener('cancel', event => { event.preventDefault(); resolveConfirm(false); });
function resolveConfirm(value) { confirmDialog.close(); if (confirmResolver) { confirmResolver(value); confirmResolver = null; } }
viewRoot.querySelector('#acceptConfirmButton').addEventListener('click', () => resolveConfirm(true)); viewRoot.querySelector('#cancelConfirmButton').addEventListener('click', () => resolveConfirm(false)); viewRoot.querySelector('#closeConfirmButton').addEventListener('click', () => resolveConfirm(false)); viewRoot.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="edit"]'); if (button) { event.stopPropagation(); openEditDialog(button.dataset.id); } });
viewRoot.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="note"]'); if (button) { event.stopPropagation(); openNoteDialog(button.dataset.id); } });
viewRoot.querySelector('.table-stack').addEventListener('change', event => {

  const rowCheck = event.target.closest('.row-check');
  if (rowCheck) {
    if (rowCheck.checked) selectedIds.add(rowCheck.dataset.checkId);
    else selectedIds.delete(rowCheck.dataset.checkId);
    syncSelectionUI();
    return;
  }
  const groupCheck = event.target.closest('.group-check');
  if (!groupCheck) return;
  const ids = [...viewRoot.querySelectorAll(`#${groupCheck.dataset.groupStatus}Table .row-check`)].map(item => item.dataset.checkId);
  ids.forEach(id => groupCheck.checked ? selectedIds.add(id) : selectedIds.delete(id));
  syncSelectionUI();
});
function applyBulkChange(kind, value) {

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

  const chosen = [...selectedIds].map(id => findItem(id)).filter(Boolean);
  if (!chosen.length) return;
  const ok = await confirmModal(`${chosen.length} work order akan dihapus permanen.`, { title: 'Hapus work order?', confirmLabel: 'Hapus' });
  if (!ok) return;
  const deletedIds = new Set(chosen.map(item => item.id));
  items = items.filter(item => !deletedIds.has(item.id));
  chosen.forEach(item => addActivity('Request dihapus', item));
  saveItems();
  selectedIds.clear();
  render();
  showToast(`${chosen.length} work order dihapus`);
}
document.addEventListener('click', event => {
  if (event.target.closest('#bulkApply')) {
    const status = viewRoot.querySelector('#bulkStatus')?.value;
    const priority = viewRoot.querySelector('#bulkPriority')?.value;
    if (status) applyBulkChange('status', status);
    else if (priority) applyBulkChange('priority', priority);
    return;
  }
  if (event.target.closest('#bulkClear')) { selectedIds.clear(); syncSelectionUI(); return; }
  if (event.target.closest('#bulkDelete')) { deleteBulk(); }
});
viewRoot.querySelector('.table-stack').addEventListener('click', event => { const button = event.target.closest('[data-row-action="complete"]'); if (button) { const item = findItem(button.dataset.id); if (item && !item.completedAt) item.completedAt = new Date().toISOString(); } }, true);

// Keep the directory permission under browser control. Only request it on a click.
if (!reqordStore.disk && window.showDirectoryPicker) {
  const row = viewRoot.querySelector('#folderBackup');
  const label = row.querySelector('#folderStatus');
  const button = row.querySelector('button');
  row.hidden = false;
  const forget = row.querySelector('#forgetFolder');
  const access = { mode: 'readwrite' };
  let remembered, folder, file, writing = false, dirty = false;
  function stopBackup(message) {
    folder = file = null;
    dirty = false;
    label.textContent = message;
    button.textContent = remembered ? 'Izinkan' : 'Pilih folder';
    forget.hidden = !remembered;
  }
  async function copyWorkspace() {
    if (!folder || reqordStore.saving || reqordStore.failed) return;
    dirty = true;
    if (writing) return;
    writing = true;
    button.disabled = true;
    try {
      while (dirty && !reqordStore.saving && !reqordStore.failed) {
        dirty = false;
        const snapshot = {
          items: JSON.parse(reqordStore.getItem(STORAGE_KEY) || '[]'),
          activities: JSON.parse(reqordStore.getItem(ACTIVITIES_KEY) || '[]'),
          exportedAt: new Date().toISOString()
        };
        if (!Array.isArray(snapshot.items) || !Array.isArray(snapshot.activities)) throw new Error('Data tidak valid');
        if (!snapshot.items.length && !snapshot.activities.length) {
          label.textContent = remembered ? 'Aktif · Menunggu data' : 'Sesi ini · Menunggu data';
          continue;
        }
        label.textContent = 'Menulis backup…';
        if (!file) {
          const previous = window.sessionStorage?.getItem('reqord-backup-name');
          const name = /^reqord-\d{4}-\d{2}-\d{2}-[a-f0-9]{8}\.json$/.test(previous) ? previous :
            'reqord-' + today() + '-' + crypto.randomUUID().slice(0, 8) + '.json';
          window.sessionStorage?.setItem('reqord-backup-name', name);
          file = await folder.getFileHandle(name, { create: true });
        }
        const stream = await file.createWritable();
        await stream.write(JSON.stringify(snapshot));
        await stream.close();
        label.textContent = (remembered ? 'Aktif · ' : 'Sesi ini · ') + file.name;
      }
    } catch {
      stopBackup('Backup gagal. Pilih ulang folder atau unduh JSON.');
      showToast('Backup folder gagal. Periksa Settings.');
    } finally {
      writing = false;
      button.disabled = false;
    }
  }
  async function disconnect() {
    button.disabled = true;
    try {
      if (remembered) await reqordStore.backupFolder(null);
      remembered = null;
      window.sessionStorage?.removeItem('reqord-backup-name');
      stopBackup('Backup dihentikan. File terakhir tetap tersimpan.');
    } catch { label.textContent = 'Gagal melupakan folder. Coba lagi.'; }
    finally { button.disabled = false; }
  }
  forget.addEventListener('click', disconnect);
  async function connect(restore) {
    button.disabled = forget.disabled = true;
    try {
      if (restore) {
        remembered = await reqordStore.backupFolder();
        if (!remembered) return;
      }
      const selected = remembered || await window.showDirectoryPicker(access);
      if (remembered) {
        const permission = restore ? await selected.queryPermission(access) : await selected.requestPermission(access);
        if (permission !== 'granted') return stopBackup('Izin diperlukan · ' + selected.name);
      } else {
        try { await reqordStore.backupFolder(selected); remembered = selected; }
        catch { remembered = null; } // Some browsers only support access for this session.
      }
      if (!await reqordStore.whenSaved()) throw new Error();
      folder = selected;
      forget.hidden = true;
      button.textContent = 'Hentikan';
      await copyWorkspace();
    } catch (error) {
      if (error.name !== 'AbortError') stopBackup('Folder tidak tersedia. Coba lagi atau unduh JSON.');
    } finally { button.disabled = forget.disabled = false; }
  }
  button.addEventListener('click', () => folder ? disconnect() : connect(false));
  if (reqordStore.backupFolder) connect(true);
  window.addEventListener('reqord-save', copyWorkspace);
  window.addEventListener('reqord-sync', copyWorkspace);
  window.addEventListener('beforeunload', event => {
    if (writing) { event.preventDefault(); event.returnValue = ''; }
  });
}

function doExportJson() {
  if (!items.length && !activities.length) { showToast('Tidak ada data untuk diekspor'); return; }
  const data = JSON.stringify({ items, activities, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reqord-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('JSON diekspor');
}

function prepareReplacement() {
  if (reqordStore.failed || hasUnsavedChanges) {
    showToast('Ekspor perubahan yang belum tersimpan sebelum mengganti data.');
    return false;
  }
  if ((items.length || activities.length) && !rotateBackup(JSON.stringify(items), true)) {
    showToast('Penggantian data dibatalkan karena backup gagal dibuat.');
    return false;
  }
  selectedIds.clear();
  return true;
}

function doImportJson() {

  viewRoot.querySelector('#jsonFileInput').click();
}

function updateDataMeta() {
  viewRoot.querySelector('#dataMetaCount').textContent = items.length + ' work order';
  viewRoot.querySelector('#dataMetaSync').textContent = hasUnsavedChanges || reqordStore.failed
    ? 'Ada perubahan yang belum tersimpan' : reqordStore.disk ? 'SQLite · Disk lokal bersama' : 'IndexedDB · Hanya profil ini';
  const backup = latestBackup();
  const available = Boolean(backup);
  settingsRestoreBackup.disabled = !available;
  viewRoot.querySelector('#restoreBackupInfo').textContent = available
    ? backup.items.length + ' pekerjaan · ' + (backup.activities ? backup.activities.length + ' aktivitas' : 'tanpa riwayat') + ' · ' + new Date(backup.when).toLocaleString('id-ID')
    : 'Belum ada backup yang bisa dipulihkan';
}

const settingsRestoreBackup = viewRoot.querySelector('#settingsRestoreBackup');
if (settingsRestoreBackup) settingsRestoreBackup.addEventListener('click', async () => {

  const backup = latestBackup();
  if (!backup) { showToast('Tidak ada backup tersedia'); return; }
  const when = Number(backup.when);
  const label = Number.isFinite(when) ? new Date(when).toLocaleString('id-ID') : backup.key;
  const detail = backup.activities ? backup.activities.length + ' aktivitas juga akan dipulihkan.' : 'Backup lama ini tidak mengubah riwayat.';
  const okRestore = await confirmModal(`Pulihkan ${backup.items.length} pekerjaan dari backup (${label})? ${detail} Data saat ini akan dicadangkan dahulu.`, { title: 'Pulihkan backup?', eyebrow: 'PEMULIHAN', confirmLabel: 'Ya, pulihkan' });
  if (!okRestore) return;

  if (!prepareReplacement()) return;
  items = repairItemIds(backup.items.map(normalizeItem));
  if (backup.activities) {
    activities = backup.activities;
    scheduleActivitySave();
  }
  saveItems();
  renderActivities();
  render();
  if (!hasUnsavedChanges && await reqordStore.whenSaved()) showToast(`${items.length} item dipulihkan dari backup`);
});

const dataExportJSONBtn = viewRoot.querySelector('#dataExportJSONBtn');
if (dataExportJSONBtn) dataExportJSONBtn.addEventListener('click', () => { doExportJson();  });

const dataExportExcelBtn = viewRoot.querySelector('#dataExportExcelBtn');
if (dataExportExcelBtn) dataExportExcelBtn.addEventListener('click', () => { doExportExcel();  });

const dataImportBtn = viewRoot.querySelector('#dataImportBtn');
if (dataImportBtn) dataImportBtn.addEventListener('click', () => { doImportJson();  });
const jsonInput = viewRoot.querySelector('#jsonFileInput');
if (jsonInput) jsonInput.addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    let incoming = null;
    if (Array.isArray(data)) incoming = data;
    else if (Array.isArray(data?.items)) incoming = data.items;
    if (incoming?.length === 0 && !(Array.isArray(data.activities) && data.activities.length)) throw new Error('Tidak ada work order di file');
    if (!incoming || incoming.some(row => !row || typeof row.title !== 'string' || !row.title.trim())) {
      throw new Error('Format JSON tidak valid atau judul kosong');
    }
    const historyNotice = Array.isArray(data.activities)
      ? "Riwayat juga diganti dengan " + data.activities.length + " aktivitas. Backup otomatis menyertakan riwayat sebelumnya."
      : "Riwayat aktivitas tetap disimpan.";
    const okImport = await confirmModal(`Impor akan mengganti ${items.length} work order lokal dengan ${incoming.length} work order dari file.\n${historyNotice}\nLanjutkan?`, { title: 'Impor JSON?', eyebrow: 'REPLACE ALL DATA', confirmLabel: 'Ya, ganti semua' });
    if (!okImport || !prepareReplacement()) { event.target.value = ''; return; }
    items = repairItemIds(incoming.map(row => normalizeItem({
      ...row,
      requestDate: row.requestDate ?? row.request_date,
      completedAt: row.completedAt ?? row.completed_at,
      previewAt: row.previewAt ?? row.preview_at
    })));
    saveItems();
    if (hasUnsavedChanges) { render(); return; }
    if (Array.isArray(data.activities)) {
      activities = data.activities;
      scheduleActivitySave();
    }
    render();
    if (await reqordStore.whenSaved()) showToast(`${items.length} item diimpor dari JSON`);
  } catch (error) {
    showToast(`Impor JSON gagal: ${error.message}`);
  }
  event.target.value = '';
});

let excelReady;
function loadExcel() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!excelReady) {
    excelReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = (document.documentElement.dataset.assets || '') + 'vendor/xlsx.full.min.js';
      script.onload = () => resolve(window.XLSX);
      script.onerror = () => {
        excelReady = null;
        reject(new Error('SheetJS lokal gagal dimuat'));
      };
      document.head.appendChild(script);
    });
  }
  return excelReady;
}

async function doExportExcel() {
  try { await loadExcel(); } catch (error) { showToast(error.message); return; }
  if (!items.length) { showToast('Tidak ada data untuk diekspor'); return; }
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
  a.download = `reqord-${today()}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Excel diekspor');
}

function doImportExcel() {

  viewRoot.querySelector('#excelFileInput').click();
}

viewRoot.querySelector('#importExcelBtn').addEventListener('click', () => {

  doImportExcel();
});
const excelInput = viewRoot.querySelector('#excelFileInput');
if (excelInput) excelInput.addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    await loadExcel();
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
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
    const skipped = rows.length - imported.length;
    const okImport = await confirmModal(`Impor akan mengganti ${items.length} work order lokal dengan ${imported.length} work order dari Excel.${skipped ? " " + skipped + " baris tanpa judul dilewati." : ""}\nLanjutkan?`, { title: 'Impor Excel?', eyebrow: 'REPLACE ALL DATA', confirmLabel: 'Ya, ganti semua' });
    if (!okImport || !prepareReplacement()) { event.target.value = ''; return; }
    items = imported;
    saveItems();
    render();
    if (hasUnsavedChanges) return;
    if (await reqordStore.whenSaved()) showToast(`${imported.length} item diimpor dari Excel`);
  } catch (error) {
    showToast(`Impor Excel gagal: ${error.message}`);
  }
  event.target.value = '';
});

const settingsDialog = viewRoot.querySelector('#settingsDialog');

window.addEventListener('beforeunload', event => { if (!hasUnsavedChanges) return; event.preventDefault(); event.returnValue = 'Perubahan belum disimpan. Simpan dulu sebelum keluar?'; });

window.addEventListener('reqord-save', () => {
  updateSaveStatus();
  if (!settingsDialog.hidden && (!reqordStore.saving || reqordStore.failed)) updateDataMeta();
});
window.addEventListener('reqord-sync', () => {
  activities = loadStoredActivities();
  renderActivities();
  if (hasUnsavedChanges) return;
  items = repairItemIds(loadItems());
  selectedIds.clear();
  render();
});
updateSaveStatus();
renderActivities();
if (!autoCompletePreviews()) render();
setInterval(autoCompletePreviews, 15 * 60 * 1000);

viewRoot.refresh = () => {
  closeInlineMenu();
  if (!hasUnsavedChanges) {
    items = repairItemIds(loadItems());
    activities = loadStoredActivities();
    if (!autoCompletePreviews()) render();
  }
  renderActivities();
  if (!settingsDialog.hidden) updateDataMeta();
};
