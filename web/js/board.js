/**
 * REQORD Board View - monday.com style Kanban
 * Reads from same localStorage as app.js
 */
(function() {
  'use strict';

  // --- Constants & State ---
  const viewRoot = document.currentScript?.panel || document;
  const STORAGE_KEY = 'reqord-request-work-orders';
  const LEGACY_STORAGE_KEY = 'synaps-project-work-orders';
  const groups = { new_request: 'New Request', waiting_brief: 'Waiting Brief / Working Files', working: 'Working', draft_preview: '1st Draft', revision: 'In Revision', preview: 'Preview', done: 'Done', on_hold: 'On Hold', cancelled: 'Cancelled', daily: 'Daily' };
  const groupOrder = Object.keys(groups);
  const groupColors = {
    new_request: '#6c757d', waiting_brief: '#837353', working: '#0d6efd',
    draft_preview: '#be792e', on_hold: '#aa6633', cancelled: '#aa4444',
    preview: '#fd7e14',
    revision: '#6f42c1',
    done: '#198754',
    daily: '#8b7945'
  };
  const priorityColors = {
    high: '#d9534f',
    normal: '#5bc0de',
    low: '#5cb85c'
  };

  let items = [];
  let activities = [];
  let draggedCard = null;
  let draggedFromColumn = null;
  let currentModalId = null;

  // --- DOM Elements ---
  const boardKanban = viewRoot.querySelector('#' + 'boardKanban');
  const boardSearch = viewRoot.querySelector('#' + 'boardSearch');
  const boardPriorityFilter = viewRoot.querySelector('#' + 'boardPriorityFilter');
  const boardRequestorFilter = viewRoot.querySelector('#' + 'boardRequestorFilter');
  const boardAddBtn = viewRoot.querySelector('#' + 'boardAddBtn');
  const cardModal = viewRoot.querySelector('#' + 'cardModal');
  const cardForm = viewRoot.querySelector('#' + 'cardForm');
  const modalId = viewRoot.querySelector('#' + 'modalId');
  const modalTitleInput = viewRoot.querySelector('#' + 'modalTitleInput');
  const modalRequestorInput = viewRoot.querySelector('#' + 'modalRequestorInput');
  const modalStatusSelect = viewRoot.querySelector('#' + 'modalStatusSelect');
  const modalPrioritySelect = viewRoot.querySelector('#' + 'modalPrioritySelect');
  const modalRequestDate = viewRoot.querySelector('#' + 'modalRequestDate');
  const modalTargetDone = viewRoot.querySelector('#' + 'modalTargetDone');
  const modalNote = viewRoot.querySelector('#' + 'modalNote');
  const modalSubitemList = viewRoot.querySelector('#' + 'modalSubitemList');
  const modalSubitemInput = viewRoot.querySelector('#' + 'modalSubitemInput');
  const closeModalBtn = viewRoot.querySelector('#' + 'closeModalBtn');
  const cancelModalBtn = viewRoot.querySelector('#' + 'cancelModalBtn');
  const deleteFromModalBtn = viewRoot.querySelector('#' + 'deleteFromModalBtn');
  const deleteModal = viewRoot.querySelector('#' + 'deleteModal');
  const deleteConfirmInput = viewRoot.querySelector('#' + 'deleteConfirmInput');
  const confirmDeleteModalBtn = viewRoot.querySelector('#' + 'confirmDeleteModalBtn');
  const cancelDeleteModalBtn = viewRoot.querySelector('#' + 'cancelDeleteModalBtn');
  const closeDeleteModalBtn = viewRoot.querySelector('#' + 'closeDeleteModalBtn');
  const toast = viewRoot.querySelector('#' + 'toast');

  // --- Utility Functions ---
  function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }

  function initials(name) {
    return String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }

  function randomColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 55%, 45%)`;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2400);
  }

  function nowDateTime() {
    const date = new Date();
    return `${localDate(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  function today() {
    return localDate(new Date());
  }

  function localDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function displayDate(value, includeTime = false) {
    if (!value) return 'No date';
    const date = new Date(value.includes('T') ? value : `${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...(includeTime ? { year: 'numeric' } : {}) }) + (includeTime && value.includes('T') ? `, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : '');
  }

  function normalizeItem(item) {
    return {
      ...item,
      id: item.id || Date.now() + Math.random(),
      title: String(item.title || '').trim(),
      requestor: String(item.requestor || item.owner || '').trim(),
      note: String(item.note || '').trim(),
      subitems: Array.isArray(item.subitems) ? item.subitems.map((subitem, index) => ({
        id: subitem.id || `${item.id}-${index}`,
        title: String(subitem.title || '').trim(),
        done: Boolean(subitem.done),
        order: subitem.order ?? index
      })).filter(subitem => subitem.title) : [],
      type: item.type === 'daily' || item.status === 'daily' ? 'daily' : 'project',
      status: normalizeStatus(item.status),
      priority: normalizePriority(item.priority),
      requestDate: normalizeDateValue(item.requestDate),
      date: normalizeDateValue(item.date || item.targetDone),
      done: Boolean(item.done),
      completedAt: item.completedAt || '',
      dailyDoneDate: item.dailyDoneDate || (item.done && item.type === 'daily' ? today() : '')
    };
  }

  function normalizeStatus(value) {
    if (value === 'ongoing') return 'working';
    return Object.hasOwn(groups, value) ? value : 'new_request';
  }

  function normalizePriority(value) {
    const text = String(value || 'normal').toLowerCase();
    return text.includes('high') || text.includes('penting') ? 'high' : text.includes('low') || text.includes('nati') ? 'low' : 'normal';
  }

  function normalizeDateValue(value) {
    if (!value) return '';
    if (value instanceof Date) return `${localDate(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
    if (typeof value === 'number' && window.XLSX?.SSF) {
      const parsed = XLSX.SSF.parse_date_code(value);
      if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}${parsed.H || parsed.M ? `T${String(parsed.H).padStart(2, '0')}:${String(parsed.M).padStart(2, '0')}` : ''}`;
    }
    return String(value).trim().replace(' ', 'T').slice(0, 16);
  }

  function findItem(id) {
    return items.find(item => String(item.id) === String(id));
  }

  const BACKUP_PREFIX = 'reqord-backup-';
  const BACKUP_LIMIT = 5;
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
  function persistDraft() {
    try {
      items.forEach(item => {
        item.month = (item.requestDate || item.date || '').slice(0, 7);
        item.previewAt = item.status === 'preview' ? item.previewAt || nowDateTime() : '';
        item.done = item.status === 'done';
        if (item.done && !item.completedAt) item.completedAt = nowDateTime();
      });
      const previous = localStorage.getItem(STORAGE_KEY);
      const json = JSON.stringify(items);
      if (previous === json) return;
      if (previous) rotateBackup(previous);
      localStorage.setItem(STORAGE_KEY, json);
    } catch (e) {
      showToast('Draft lokal tidak bisa disimpan');
    }
  }

  function addActivity(action, item = {}, details = '') {
    activities.unshift({
      date: nowDateTime(),
      action,
      title: item.title || '',
      requestor: item.requestor || '',
      details
    });
    try { localStorage.setItem('reqord-activities', JSON.stringify(activities)); }
    catch { showToast('Riwayat gagal disimpan'); }
  }

  // --- Data Loading ---
  function loadItems() {
    try {
      const current = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(current)) return current.map(normalizeItem);
      const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY));
      if (Array.isArray(legacy)) {
        const migrated = legacy.map(normalizeItem);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      return [];
    } catch {
      return [];
    }
  }

  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) {
      items = loadItems();
      renderBoard();
    }
    if (event.key === 'reqord-activities' || event.key === null) loadActivities();
  });

  function loadActivities() {
    try {
      const stored = JSON.parse(localStorage.getItem('reqord-activities'));
      activities = Array.isArray(stored) ? stored : [];
    } catch { activities = []; }
  }

  // --- Filtering ---
  function getFilteredItems() {
    const search = boardSearch.value.trim().toLowerCase();
    const priorityFilter = boardPriorityFilter.value;
    const requestorFilter = boardRequestorFilter.value;

    return items.filter(item => {
      if (search && !`${item.title} ${item.requestor}`.toLowerCase().includes(search)) return false;
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
      if (requestorFilter !== 'all' && item.requestor !== requestorFilter) return false;
      return true;
    });
  }

  function updateRequestorFilter() {
    const requestors = [...new Set(items.map(item => item.requestor).filter(Boolean))].sort();
    const current = boardRequestorFilter.value;
    boardRequestorFilter.innerHTML = '<option value="all">All requestors</option>' +
      requestors.map(r => `<option value="${escapeHtml(r)}" ${r === current ? 'selected' : ''}>${escapeHtml(r)}</option>`).join('');
  }

  // --- Rendering ---
  function renderBoard() {
    const filtered = getFilteredItems();
    updateRequestorFilter();

    // Group by status
    const byStatus = {};
    groupOrder.forEach(status => byStatus[status] = []);

    filtered.forEach(item => {
      const status = item.status || 'new_request';
      if (byStatus[status]) byStatus[status].push(item);
    });

    // Render columns
    boardKanban.innerHTML = groupOrder.map(status => {
      const statusItems = byStatus[status] || [];
      if (statusItems.length === 0) {
        return renderEmptyColumn(status);
      }

      // Group by requestor
      const byRequestor = {};
      statusItems.forEach(item => {
        const req = item.requestor || 'Tanpa Requestor';
        if (!byRequestor[req]) byRequestor[req] = [];
        byRequestor[req].push(item);
      });

      const requestors = Object.keys(byRequestor).sort((a, b) => {
        if (a === 'Tanpa Requestor') return 1;
        if (b === 'Tanpa Requestor') return -1;
        return a.localeCompare(b);
      });

      const groupsHtml = requestors.map(req => {
        const reqItems = byRequestor[req];
        const color = randomColor(req);
        const avatarBg = req === 'Tanpa Requestor' ? '#999' : color;
        return `
          <div class="board-group" data-requestor="${escapeHtml(req)}">
            <div class="board-group-header">
              <span class="group-avatar" style="background:${avatarBg}">${escapeHtml(initials(req))}</span>
              <span>${escapeHtml(req)}</span>
              <span class="group-count">${reqItems.length}</span>
            </div>
            <div class="board-cards">
              ${reqItems.map(item => renderCard(item)).join('')}
            </div>
          </div>
        `;
      }).join('');

      return `
        <article class="board-column" data-status="${status}" role="list" aria-label="${groups[status]}">
          <header class="board-column-header">
            <div class="board-column-title">
              <span class="board-column-dot" style="background:${groupColors[status]}"></span>
              <span>${groups[status]}</span>
            </div>
            <span class="board-column-count">${statusItems.length}</span>
          </header>
          <div class="board-column-content" role="listbox">
            ${groupsHtml}
            <button class="board-add-card" data-status="${status}" type="button" aria-label="Tambah ke ${groups[status]}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span>Add</span>
            </button>
          </div>
        </article>
      `;
    }).join('');

    // Attach drag listeners
    attachDragListeners();
    attachCardClickListeners();
    attachAddCardListeners();
  }

  function renderEmptyColumn(status) {
    return `
      <article class="board-column" data-status="${status}" role="list" aria-label="${groups[status]}">
        <header class="board-column-header">
          <div class="board-column-title">
            <span class="board-column-dot" style="background:${groupColors[status]}"></span>
            <span>${groups[status]}</span>
          </div>
          <span class="board-column-count">0</span>
        </header>
        <div class="board-column-content">
          <div class="board-empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="9" x2="15" y2="15"></line><line x1="15" y1="9" x2="9" y2="15"></line></svg>
            <span>Belum ada ${groups[status].toLowerCase()}</span>
          </div>
          <button class="board-add-card" data-status="${status}" type="button" aria-label="Tambah ke ${groups[status]}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            <span>Add</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderCard(item) {
    const priorityClass = `priority-${item.priority || 'normal'}`;
    const requestDate = item.requestDate ? displayDate(item.requestDate, true) : '';
    const targetDone = item.date ? displayDate(item.date) : '';
    const subitemsHtml = item.subitems && item.subitems.length > 0 ? `
      <div class="board-card-subitems">
        ${item.subitems.map(sub => `
          <div class="subitem">
            <input type="checkbox" ${sub.done ? 'checked' : ''} data-subitem-id="${sub.id}" data-item-id="${item.id}" ${sub.done ? 'disabled' : ''}>
            <span class="subitem-title ${sub.done ? 'done' : ''}">${escapeHtml(sub.title)}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="board-card ${priorityClass}" draggable="true" data-id="${item.id}" role="listitem" tabindex="0" aria-label="${escapeHtml(item.title)}">
        <div class="board-card-actions">
          <button class="board-card-action edit" aria-label="Edit" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></button>
          <button class="board-card-action delete" aria-label="Delete" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>
        </div>
        <h3 class="board-card-title">${escapeHtml(item.title)}</h3>
        <div class="board-card-meta">
          <span class="board-card-requestor">
            <span class="avatar" style="background:${randomColor(item.requestor)}">${escapeHtml(initials(item.requestor))}</span>
            ${escapeHtml(item.requestor)}
          </span>
          ${requestDate ? `<span class="board-card-date">${escapeHtml(requestDate)}</span>` : ''}
          <span class="board-card-priority ${item.priority}">${escapeHtml(item.priority)}</span>
        </div>
        ${subitemsHtml}
      </div>
    `;
  }

  // --- Drag and Drop ---
  function attachDragListeners() {
    viewRoot.querySelectorAll('.board-card[draggable="true"]').forEach(card => {
      card.addEventListener('dragstart', handleDragStart);
      card.addEventListener('dragend', handleDragEnd);
    });

    viewRoot.querySelectorAll('.board-column-content').forEach(column => {
      column.addEventListener('dragover', handleDragOver);
      column.addEventListener('dragleave', handleDragLeave);
      column.addEventListener('drop', handleDrop);
    });
  }

  function handleDragStart(e) {
    draggedCard = this;
    draggedFromColumn = this.closest('.board-column').dataset.status;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', this.dataset.id);
  }

  function handleDragEnd(e) {
    this.classList.remove('dragging');
    viewRoot.querySelectorAll('.board-column.drag-over, .board-column-content.drag-over')
      .forEach(el => el.classList.remove('drag-over'));
    draggedCard = null;
    draggedFromColumn = null;
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    this.classList.add('drag-over');
    this.closest('.board-column')?.classList.add('drag-over');

    // Auto-scroll
    const rect = this.getBoundingClientRect();
    const threshold = 50;
    if (e.clientY - rect.top < threshold) {
      this.scrollTop -= 10;
    } else if (rect.bottom - e.clientY < threshold) {
      this.scrollTop += 10;
    }
  }

  function handleDragLeave(e) {
    if (!this.contains(e.relatedTarget)) {
      this.classList.remove('drag-over');
      this.closest('.board-column')?.classList.remove('drag-over');
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    this.classList.remove('drag-over');
    this.closest('.board-column')?.classList.remove('drag-over');

    const cardId = e.dataTransfer.getData('text/plain');
    const targetStatus = this.closest('.board-column').dataset.status;
    const item = findItem(cardId);

    if (item && item.status !== targetStatus) {
      const oldStatus = item.status;
      item.status = targetStatus;
      if (targetStatus === 'done' && !item.completedAt) {
        item.completedAt = nowDateTime();
        item.done = true;
      } else if (oldStatus === 'done' && targetStatus !== 'done') {
        item.completedAt = '';
        item.done = false;
      }
      if (targetStatus === 'daily') item.type = 'daily';
      else item.type = 'project';

      persistDraft();
      addActivity(`Status berubah: ${groups[oldStatus]} → ${groups[targetStatus]}`, item);
      renderBoard();
      showToast(`Dipindah ke ${groups[targetStatus]}`);
    }
  }

  // --- Card Click / Modal ---
  function attachCardClickListeners() {
    viewRoot.querySelectorAll('.board-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('.board-card-action')) return;
        openCardModal(card.dataset.id);
      });
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCardModal(card.dataset.id);
        }
      });
    });

    // Subitem checkboxes
    viewRoot.querySelectorAll('.board-card-subitems input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', e => {
        e.stopPropagation();
        const itemId = cb.dataset.itemId;
        const subitemId = cb.dataset.subitemId;
        const item = findItem(itemId);
        if (item) {
          const subitem = item.subitems.find(s => s.id === subitemId);
          if (subitem) {
            subitem.done = cb.checked;
            persistDraft();
            renderBoard();
          }
        }
      });
    });
  }

  function openCardModal(id) {
    const item = findItem(id);
    if (!item) return;

    currentModalId = id;
    modalId.value = id;
    modalTitleInput.value = item.title;
    modalRequestorInput.value = item.requestor;
    modalStatusSelect.value = item.status;
    modalPrioritySelect.value = item.priority;
    modalRequestDate.value = item.requestDate || '';
    modalTargetDone.value = item.date ? item.date.split('T')[0] : '';
    modalNote.value = item.note || '';

    renderModalSubitems(item);
    cardModal.showModal();
  }

  function renderModalSubitems(item) {
    const subitems = item.subitems || [];
    modalSubitemList.innerHTML = subitems.map((sub, index) => `
      <div class="subitem-row" data-index="${index}">
        <input type="checkbox" ${sub.done ? 'checked' : ''} data-subitem-index="${index}">
        <input type="text" value="${escapeHtml(sub.title)}" data-subitem-index="${index}" ${sub.done ? 'disabled' : ''}>
        <button type="button" class="subitem-delete" data-subitem-index="${index}" aria-label="Hapus subitem">⌫</button>
      </div>
    `).join('');

    // Add listeners for subitem edits
    modalSubitemList.querySelectorAll('input[type="text"]').forEach(input => {
      input.addEventListener('change', e => {
        const idx = parseInt(e.target.dataset.subitemIndex);
        const item = findItem(currentModalId);
        if (item && item.subitems[idx]) {
          item.subitems[idx].title = e.target.value.trim();
        }
      });
    });

    modalSubitemList.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', e => {
        const idx = parseInt(e.target.dataset.subitemIndex);
        const item = findItem(currentModalId);
        if (item && item.subitems[idx]) {
          item.subitems[idx].done = e.target.checked;
        }
      });
    });

    modalSubitemList.querySelectorAll('.subitem-delete').forEach(btn => {
      btn.addEventListener('click', e => {
        const idx = parseInt(e.target.dataset.subitemIndex);
        const item = findItem(currentModalId);
        if (item) {
          item.subitems.splice(idx, 1);
          renderModalSubitems(item);
        }
      });
    });
  }

  function attachAddCardListeners() {
    viewRoot.querySelectorAll('.board-add-card').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const status = btn.dataset.status;
        openNewCardModal(status);
      });
    });
  }

  function openNewCardModal(status) {
    currentModalId = null;
    modalId.value = '';
    modalTitleInput.value = '';
    modalRequestorInput.value = '';
    modalStatusSelect.value = status;
    modalPrioritySelect.value = 'normal';
    modalRequestDate.value = nowDateTime();
    modalTargetDone.value = today();
    modalNote.value = '';
    modalSubitemList.innerHTML = '';
    cardModal.showModal();
    modalTitleInput.focus();
  }

  // --- Form Submission ---
  cardForm.addEventListener('submit', e => {
    e.preventDefault();
    saveCard();
  });

  function saveCard() {
    const title = modalTitleInput.value.trim();
    const requestor = modalRequestorInput.value.trim();
    if (!title || !requestor) {
      showToast('Title dan Requestor wajib diisi');
      modalRequestorInput.focus();
      return;
    }

    const subitems = [];
    modalSubitemList.querySelectorAll('.subitem-row').forEach(row => {
      const titleInput = row.querySelector('input[type="text"]');
      const checkbox = row.querySelector('input[type="checkbox"]');
      if (titleInput && titleInput.value.trim()) {
        subitems.push({
          id: `${Date.now()}-${Math.random()}`,
          title: titleInput.value.trim(),
          done: checkbox?.checked || false,
          order: subitems.length
        });
      }
    });

    const requestDate = modalRequestDate.value || nowDateTime();
    const targetDone = modalTargetDone.value ? `${modalTargetDone.value}T00:00:00` : dateAfterDays(3, requestDate.split('T')[0]);

    if (currentModalId) {
      // Update existing
      const item = findItem(currentModalId);
      if (item) {
        const oldStatus = item.status;
        item.title = title;
        item.requestor = requestor;
        item.status = modalStatusSelect.value;
        item.priority = modalPrioritySelect.value;
        item.requestDate = requestDate;
        item.date = targetDone;
        item.note = modalNote.value.trim();
        item.subitems = subitems;

        if (item.status === 'done' && oldStatus !== 'done' && !item.completedAt) {
          item.completedAt = nowDateTime();
          item.done = true;
        } else if (oldStatus === 'done' && item.status !== 'done') {
          item.completedAt = '';
          item.done = false;
        }
        if (item.status === 'daily') item.type = 'daily'; else item.type = 'project';

        addActivity('Work order diupdate', item);
      }
    } else {
      // Create new
      const newItem = {
        id: Date.now(),
        title,
        requestor,
        note: modalNote.value.trim(),
        subitems,
        type: modalStatusSelect.value === 'daily' ? 'daily' : 'project',
        status: modalStatusSelect.value,
        priority: modalPrioritySelect.value,
        requestDate,
        date: targetDone,
        done: false,
        completedAt: '',
        dailyDoneDate: ''
      };
      items.unshift(newItem);
      addActivity('Work order ditambahkan', newItem);
    }

    persistDraft();
    renderBoard();
    cardModal.close();
    showToast(currentModalId ? 'Work order diupdate' : 'Work order ditambahkan');
  }

  function dateAfterDays(days, base) {
    const date = new Date(`${base}T00:00:00`);
    date.setDate(date.getDate() + days);
    return `${localDate(date)}T00:00:00`;
  }

  // --- Delete ---
  let deleteTargetId = null;

  deleteFromModalBtn.addEventListener('click', () => {
    if (!currentModalId) return;
    deleteTargetId = currentModalId;
    cardModal.close();
    deleteModal.showModal();
    deleteConfirmInput.value = '';
    confirmDeleteModalBtn.disabled = true;
  });

  deleteConfirmInput.addEventListener('input', () => {
    confirmDeleteModalBtn.disabled = deleteConfirmInput.value.trim() !== 'saya sudah pikirin';
  });

  confirmDeleteModalBtn.addEventListener('click', () => {
    if (deleteTargetId) {
      const idx = items.findIndex(item => String(item.id) === String(deleteTargetId));
      if (idx !== -1) {
        const item = items[idx];
        items.splice(idx, 1);
        persistDraft();
        addActivity('Work order dihapus', item);
        renderBoard();
        showToast('Work order dihapus');
      }
      deleteTargetId = null;
    }
    deleteModal.close();
  });

  [cancelDeleteModalBtn, closeDeleteModalBtn].forEach(btn => {
    btn.addEventListener('click', () => { deleteTargetId = null; deleteModal.close(); });
  });

  // --- Modal Close ---
  [closeModalBtn, cancelModalBtn].forEach(btn => {
    btn.addEventListener('click', () => { currentModalId = null; cardModal.close(); });
  });

  cardModal.addEventListener('click', e => {
    if (e.target === cardModal) { currentModalId = null; cardModal.close(); }
  });

  // --- Add Subitem in Modal ---
  modalSubitemInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && modalSubitemInput.value.trim()) {
      e.preventDefault();
      const title = modalSubitemInput.value.trim();
      const item = currentModalId ? findItem(currentModalId) : null;
      const subitems = item?.subitems || [];
      subitems.push({
        id: `${Date.now()}-${Math.random()}`,
        title,
        done: false,
        order: subitems.length
      });
      if (item) item.subitems = subitems;
      renderModalSubitems(item || { subitems });
      modalSubitemInput.value = '';
    }
  });

  // --- Filters ---
  boardSearch.addEventListener('input', renderBoard);
  boardPriorityFilter.addEventListener('change', renderBoard);
  boardRequestorFilter.addEventListener('change', renderBoard);

  // --- Add Button ---
  boardAddBtn.addEventListener('click', () => openNewCardModal('new_request'));

  // --- Init ---
  viewRoot.refresh = init;
  function init() {
    items = loadItems();
    loadActivities();
    renderBoard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Expose for debugging
  window.REQORD_BOARD = { items: () => items, renderBoard };
})();