/**
 * REQORD Board View - monday.com style Kanban
 * Shares the workspace with app.js
 */
(function() {
  'use strict';

  // --- Constants & State ---
  const viewRoot = document.currentScript?.panel || document;
  const STORAGE_KEY = 'reqord-request-work-orders';
  const LEGACY_STORAGE_KEY = 'synaps-project-work-orders';
  const groups = { new_request: 'New Request', waiting_brief: 'Waiting Brief / Working Files', working: 'Working', draft_preview: '1st Draft', revision: 'In Revision', preview: 'Preview', done: 'Done', on_hold: 'On Hold', cancelled: 'Cancelled', daily: 'Daily' };
  const groupOrder = Object.keys(groups).filter(kanbanStatus);
  for (const option of viewRoot.querySelectorAll('#statusFilter option, #modalStatusSelect option')) {
    if (!kanbanStatus(option.value)) option.remove();
  }



  let items = [];
  let activities = [];
  let draggedCard = null;
  let draggedFromColumn = null;
  let currentModalId = null;

  // --- DOM Elements ---
  const boardKanban = viewRoot.querySelector('#' + 'boardKanban');
  const boardAddBtn = viewRoot.querySelector('#addWorkOrderButton');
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

  function showToast(message, undo) {
    showOrderToast(viewRoot, message, undo);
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
      priority: orderPriority(item.priority),
      requestDate: normalizeDateValue(item.requestDate),
      date: normalizeDateValue(item.date || item.targetDone) || deadlineDay(normalizeDateValue(item.requestDate)),
      done: Boolean(item.done),
      completedAt: item.completedAt || '',
      dailyDoneDate: item.dailyDoneDate || (item.done && item.type === 'daily' ? today() : '')
    };
  }

  function normalizeStatus(value) {
    if (value === 'ongoing') return 'working';
    return Object.hasOwn(groups, value) ? value : 'new_request';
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

  function persistDraft() {
    try {
      items.forEach(item => {
        item.month = (item.requestDate || item.date || '').slice(0, 7);
        item.previewAt = item.status === 'preview' ? item.previewAt || nowDateTime() : '';
        item.done = item.status === 'done';
        if (item.done && !item.completedAt) item.completedAt = nowDateTime();
      });
      const previous = reqordStore.getItem(STORAGE_KEY);
      const json = JSON.stringify(items);
      if (previous === json) return;
      if (previous) rotateBackup(previous);
      reqordStore.setItem(STORAGE_KEY, json);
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
    try { reqordStore.setItem('reqord-activities', JSON.stringify(activities)); }
    catch { showToast('Riwayat gagal disimpan'); }
  }

  // --- Data Loading ---
  function loadItems() {
    try {
      const current = JSON.parse(reqordStore.getItem(STORAGE_KEY));
      if (Array.isArray(current)) return current.map(normalizeItem);
      const legacy = JSON.parse(reqordStore.getItem(LEGACY_STORAGE_KEY));
      if (Array.isArray(legacy)) {
        const migrated = legacy.map(normalizeItem);
        reqordStore.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      return [];
    } catch {
      return [];
    }
  }

  window.addEventListener('reqord-sync', init);

  function loadActivities() {
    try {
      const stored = JSON.parse(reqordStore.getItem('reqord-activities'));
      activities = Array.isArray(stored) ? stored : [];
    } catch { activities = []; }
  }

  const filterOrders = bindOrderFilters(viewRoot, renderBoard, escapeHtml, true);

  function renderBoard() {
    syncRequestorColors(items);
    const cards = items.filter(item => kanbanStatus(item.status));
    const filtered = filterOrders(cards);
    const noResults = cards.length > 0 && !filtered.length;
    viewRoot.querySelector('#boardNoResults').hidden = !noResults;
    boardKanban.hidden = noResults;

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
      return `
        <article class="board-column" data-status="${status}" aria-label="${groups[status]}">
          <header class="board-column-header">
            <h2 class="board-column-title">${status === 'waiting_brief' ? 'Waiting Brief<span> / Working Files</span>' : groups[status]}</h2>
            <span class="board-column-count">${statusItems.length}</span>
            <button class="board-add-card" data-status="${status}" type="button" aria-label="Tambah ke ${groups[status]}" title="Tambah ke ${groups[status]}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            </button>
          </header>
          <div class="board-column-content" role="list">
            ${statusItems.length ? statusItems.map(renderCard).join('') : '<span class="board-empty-state">Belum ada pekerjaan</span>'}
          </div>
        </article>
      `;
    }).join('');

    limitCardLists();
    // Attach drag listeners
    attachDragListeners();
    attachCardClickListeners();
    attachAddCardListeners();
  }

  // Measure actual rows so wrapped titles and subitems count as one card each.
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    const lists = new Set(entries.map(entry => entry.target.parentElement));
    for (const list of lists) {
      if (!list?.isConnected || list.children.length <= 5) continue;
      const fifth = list.children[4];
      list.style.maxHeight = (fifth.offsetTop + fifth.offsetHeight) + 'px';
    }
  }) : null;

  function limitCardLists() {
    sizes?.disconnect();
    for (const list of viewRoot.querySelectorAll('.board-column-content')) {
      if (list.children.length <= 5) continue;
      for (const card of Array.from(list.children).slice(0, 5)) sizes?.observe(card);
    }
  }

  function renderDeadline(item) {
    if (!item.date) return '';
    const day = item.date.slice(0, 10);
    const now = today();
    const next = new Date(now + 'T12:00:00');
    next.setDate(next.getDate() + 1);
    const inactive = item.status === 'done' || item.status === 'cancelled';
    const tone = inactive ? 'later' : day < now ? 'late' : day === now ? 'today' :
      day === localDate(next) ? 'tomorrow' : 'later';
    const label = tone === 'today' ? 'Hari ini' : tone === 'tomorrow' ? 'Besok' : displayDate(day);
    const detail = (tone === 'late' ? 'Terlambat · ' : 'Deadline · ') + displayDate(day, true);
    return `<time class="board-card-date" data-due="${tone}" datetime="${escapeHtml(day)}" title="${escapeHtml(detail)}" aria-label="${escapeHtml(detail)}">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>
      </svg>${escapeHtml(label)}</time>`;
  }

  function renderCard(item) {
    const names = item.requestor.split(',').map(name => name.trim()).filter(Boolean);
    const priority = item.priority[0].toUpperCase() + item.priority.slice(1);
    const badges = names.map(name =>
      `<span class="board-requestor" style="--name-color:${getRequestorColor(name)}">${escapeHtml(name)}</span>`
    ).join('');
    const subitemsHtml = item.subitems && item.subitems.length > 0 ? `
      <div class="board-card-subitems">
        ${item.subitems.map(sub => `
          <div class="subitem">
            <input type="checkbox" ${sub.done ? 'checked' : ''} data-subitem-id="${escapeHtml(sub.id)}" data-item-id="${escapeHtml(item.id)}" ${sub.done ? 'disabled' : ''}>
            <span class="subitem-title ${sub.done ? 'done' : ''}">${escapeHtml(sub.title)}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="board-card" data-priority="${item.priority}" title="Prioritas: ${priority}" draggable="true" data-id="${escapeHtml(item.id)}" role="listitem" tabindex="0" aria-label="${escapeHtml(item.title)}, prioritas ${priority}">
        <div class="board-card-actions">
          <button class="board-card-action edit" aria-label="Edit" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg></button>
          <button class="board-card-action delete" aria-label="Delete" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>
        </div>
        <h3 class="board-card-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</h3>
        <div class="board-card-meta">
          <span class="board-names" title="${escapeHtml(item.requestor)}">
            ${badges || '<span class="board-requestor">Tanpa requestor</span>'}
          </span>
          ${renderDeadline(item)}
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

    viewRoot.querySelectorAll('.board-column').forEach(column => {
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
    viewRoot.querySelectorAll('.board-column.drag-over')
      .forEach(el => el.classList.remove('drag-over'));
    draggedCard = null;
    draggedFromColumn = null;
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    this.classList.add('drag-over');


    // Auto-scroll
    const list = this.querySelector('.board-column-content');
    const rect = list.getBoundingClientRect();
    const threshold = 50;
    if (e.clientY - rect.top < threshold) {
      list.scrollTop -= 10;
    } else if (rect.bottom - e.clientY < threshold) {
      list.scrollTop += 10;
    }
  }

  function handleDragLeave(e) {
    if (!this.contains(e.relatedTarget)) {
      this.classList.remove('drag-over');
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    this.classList.remove('drag-over');


    const cardId = e.dataTransfer.getData('text/plain');
    const targetStatus = this.dataset.status;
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
        if (e.target.closest('input')) return;
        if (e.target.closest('.board-card-action.delete')) {
          openDeleteModal(card.dataset.id);
          return;
        }
        openCardModal(card.dataset.id);
      });
      card.addEventListener('keydown', e => {
        if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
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
          const subitem = item.subitems.find(s => String(s.id) === subitemId);
          if (subitem) {
            subitem.done = cb.checked;
            persistDraft();
            renderBoard();
          }
        }
      });
    });
  }

  function bindSuggestions(input, selector, isName) {
    const box = viewRoot.querySelector(selector);
    function suggest() {
      const tokens = isName ? input.value.split(',') : [input.value];
      const query = tokens.pop().trim().toLowerCase();
      const used = tokens.map(value => value.trim().toLowerCase());
      const values = isName
        ? items.flatMap(item => item.requestor.split(',').map(value => value.trim()))
        : items.filter(item => String(item.id) !== currentModalId).map(item => item.title);
      const matches = [...new Set(values)].filter(value => {
        const key = value.toLowerCase();
        if (!isName) return key && (key.includes(query) || nearTitle(query, key));
        return key && key !== query && !used.includes(key) && key.includes(query);
      });
      if (!isName) matches.sort((a,b) => Number(nearTitle(query,b)) - Number(nearTitle(query,a)));
      matches.length = Math.min(matches.length, 5);
      box.replaceChildren();
      box.hidden = !matches.length || (!isName && !query);
      if (box.hidden) return;
      for (const value of matches) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = value;
        if (!isName && nearTitle(query, value)) button.classList.add('title-match');
        button.addEventListener('mousedown', event => event.preventDefault());
        if (isName) button.style.borderLeft = '4px solid ' + getRequestorColor(value);
        button.onclick = () => {
          input.value = isName ? [...tokens.map(token => token.trim()).filter(Boolean), value].join(', ') : stripMailPrefixes(value);
          input.focus();
          box.hidden = true;
        };
        box.append(button);
      }
    }
    input.addEventListener('input', suggest);
    input.addEventListener('focus', suggest);
    input.closest('.edit-field')?.addEventListener('focusout', event => {
      if (!event.currentTarget.contains(event.relatedTarget)) box.hidden = true;
    });
    cardModal.addEventListener('close', () => { box.hidden = true; });
  }
  bindMailTitle(modalTitleInput);
  bindSuggestions(modalTitleInput, '#boardTitles', false);
  bindSuggestions(modalRequestorInput, '#boardNames', true);

  function updatePriorityTone() {
    modalPrioritySelect.dataset.tone = modalPrioritySelect.value;
  }
  modalPrioritySelect.addEventListener('change', updatePriorityTone);

  function setModalMode(editing) {
    deleteFromModalBtn.hidden = !editing;
    viewRoot.querySelector('#modalTitle').textContent = editing ? 'Edit work order' : 'Tambah work order';
    cardModal.querySelector('.eyebrow').textContent = editing ? 'WORK ORDER DETAILS' : 'NEW WORK ORDER';
    cardModal.querySelector('.delete-warning').textContent = editing ? '✎' : '+';
    cardForm.querySelector('[type=submit]').textContent = editing ? 'Simpan perubahan' : 'Tambah';
  }

  const resetBoardDeadline = bindDeadline(modalRequestDate, modalTargetDone);
  function openCardModal(id) {
    const item = findItem(id);
    if (!item) return;

    setModalMode(true);
    currentModalId = id;
    modalSubitemInput.value = '';
    modalId.value = id;
    modalTitleInput.value = item.title;
    modalRequestorInput.value = item.requestor;
    modalStatusSelect.value = item.status;
    modalPrioritySelect.value = item.priority;
    modalRequestDate.value = item.requestDate?.length === 10 ? item.requestDate + 'T00:00' : item.requestDate || '';
    modalTargetDone.value = item.date ? item.date.split('T')[0] : '';
    modalNote.value = item.note || '';

    renderModalSubitems(item);
    resetBoardDeadline();
    updatePriorityTone();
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

    // Keep changes in the form until Save, including removals.
    modalSubitemList.querySelectorAll('.subitem-delete').forEach(btn => {
      btn.addEventListener('click', () => btn.closest('.subitem-row').remove());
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
    viewRoot.openAdd(status);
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
      (title ? modalRequestorInput : modalTitleInput).focus();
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
    const targetDone = (modalTargetDone.value || deadlineDay(requestDate)) + 'T00:00';

    if (currentModalId) {
      // Update existing
      const item = findItem(currentModalId);
      if (item) {
        const oldStatus = item.status;
        item.title = title;
        item.requestor = requestor;
        item.status = modalStatusSelect.value;
        item.priority = modalPrioritySelect.value;
        if (modalRequestDate.value !== item.requestDate + 'T00:00') item.requestDate = requestDate;
        if (modalTargetDone.value !== item.date.slice(0, 10)) item.date = targetDone;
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

        persistDraft();
        addActivity('Work order diupdate', item);
      }
    }
    renderBoard();
    cardModal.close();
    showToast('Work order diupdate');
  }



  // --- Delete ---
  let deleteTargetId = null;

  function openDeleteModal(id) {
    const item = findItem(id);
    if (!item) return;
    deleteTargetId = id;
    deleteModal.querySelector('h2').textContent = 'Hapus ' + item.title + '?';
    deleteConfirmInput.value = '';
    confirmDeleteModalBtn.disabled = true;
    deleteModal.showModal();
    deleteConfirmInput.focus();
  }
  deleteFromModalBtn.addEventListener('click', () => openDeleteModal(currentModalId));

  deleteConfirmInput.addEventListener('input', () => {
    confirmDeleteModalBtn.disabled = deleteConfirmInput.value.trim().toLowerCase() !== 'saya sudah pikirin';
  });

  confirmDeleteModalBtn.addEventListener('click', () => {
    if (confirmDeleteModalBtn.disabled) return;
    if (cardModal.open) cardModal.close();
    if (deleteTargetId) {
      const idx = items.findIndex(item => String(item.id) === String(deleteTargetId));
      if (idx !== -1) {
        const item = items[idx];
        items.splice(idx, 1);
        persistDraft();
        addActivity('Work order dihapus', item);
        renderBoard();
        showToast('Work order dihapus', () => {
          if (findItem(item.id)) return;
          items.splice(idx, 0, item);
          persistDraft();
          addActivity('Work order dipulihkan', item);
          renderBoard();
          showToast('Work order dipulihkan');
        });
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
      const subitems = Array.from(modalSubitemList.querySelectorAll('.subitem-row'), row => ({
        title: row.querySelector('input[type=text]').value,
        done: row.querySelector('input[type=checkbox]').checked
      }));
      subitems.push({ title, done: false });
      renderModalSubitems({ subitems });
      modalSubitemInput.value = '';
    }
  });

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