// List and Kanban share selections, including when their panels are detached.
const bindOrderFilters = (() => {
  const defaults = { searchInput: '', priorityFilter: 'all', statusFilter: 'all', monthFilter: 'all', requestorFilter: 'all', sortFilter: 'newest' };
  const state = { ...defaults };
  const names = item => item.requestor.split(',').map(name => name.trim()).filter(Boolean);
  const month = item => (item.requestDate || item.date || item.month || '').slice(0, 7);

  function bind(root, change, escapeHtml, kanban = false) {
    const field = id => root.querySelector('#' + id);
    const toggle = field('filterToggle');
    const panel = field('tableFilters');
    toggle.addEventListener('click', () => {
      const open = !panel.classList.contains('is-open');
      panel.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    for (const id of Object.keys(state)) {
      field(id).addEventListener(id === 'searchInput' ? 'input' : 'change', event => {
        state[id] = event.target.value;
        change();
      });
    }
    field('resetOrders')?.addEventListener('click', () => {
      bind.reset();
      change();
      field('searchInput').focus();
    });

    function options(id, label, values) {
      const choices = [...new Set(values)].sort((a,b) => a.localeCompare(b, 'id'));
      if (root.isConnected && !choices.includes(state[id])) state[id] = 'all';
      field(id).innerHTML = '<option value="all">' + label + '</option>' +
        choices.map(value => '<option value="' + escapeHtml(value) + '">' + escapeHtml(value) + '</option>').join('');
    }

    return function filter(items) {
      options('monthFilter', 'Semua bulan', items.map(month).filter(Boolean));
      options('requestorFilter', 'Semua pemohon', items.flatMap(names));
      for (const [key, value] of Object.entries(state)) {
        if (field(key).value !== value) field(key).value = value;
      }
      const count = Object.keys(state).filter(key => key !== 'searchInput' && state[key] !== defaults[key]).length;
      field('filterCount').textContent = String(count);
      field('filterCount').hidden = count === 0;
      const { searchInput, priorityFilter, statusFilter, monthFilter, requestorFilter, sortFilter } = state;
      const query = searchInput.trim().toLowerCase();
      const visible = items.filter(item =>
        (!query || (item.title + ' ' + item.requestor).toLowerCase().includes(query)) &&
        (priorityFilter === 'all' || item.priority === priorityFilter) &&
        (statusFilter === 'all' || item.status === statusFilter) &&
        (monthFilter === 'all' || month(item) === monthFilter) &&
        (requestorFilter === 'all' || names(item).includes(requestorFilter))
      );

      // New cards are appended. Reverse ties before the stable newest-first sort.
      if (kanban && sortFilter === 'newest') visible.reverse();
      visible.sort((a, b) => {
        if (sortFilter === 'priority') return orderPriorities.indexOf(a.priority) - orderPriorities.indexOf(b.priority);
        if (sortFilter === 'target') return (a.date || '').localeCompare(b.date || '');
        const result = kanban
          ? creationTime(a) - creationTime(b)
          : (a.requestDate || '').localeCompare(b.requestDate || '');
        return sortFilter === 'oldest' ? result : -result;
      });
      field('resultCount').textContent = visible.length + ' dari ' + items.length;
      return visible;
    };
  }
  bind.reset = () => Object.assign(state, defaults);
  return bind;
})();

// Keep the same requestor palette in List and Kanban.
const requestorColorMap = new Map();
const requestorHueSet = new Set();
function assignRequestorColor(name) {
  if (requestorColorMap.has(name)) return requestorColorMap.get(name);
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  let hue = hash % 360;
  while (requestorHueSet.size < 360 && requestorHueSet.has(hue)) hue = (hue + 1) % 360;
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

const orderPriorities = ['urgent', 'high', 'normal', 'low'];
function orderPriority(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('urgent') || text.includes('mendesak')) return 'urgent';
  if (text.includes('high') || text.includes('penting')) return 'high';
  if (text.includes('low') || text.includes('nanti')) return 'low';
  return 'normal';
}

// Only use the local calendar portion, including across DST and year boundaries.
function deadlineDay(requestDate) {
  if (!requestDate) return '';
  const day = new Date(requestDate.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(day.getTime())) return '';
  day.setUTCDate(day.getUTCDate() + 3);
  return day.toISOString().slice(0, 10);
}

function bindDeadline(request, deadline) {
  let automatic = true;
  function reset() {
    automatic = !deadline.value || deadline.value === deadlineDay(request.value);
    if (automatic) deadline.value = deadlineDay(request.value);
  }
  function update() {
    if (automatic && request.value) deadline.value = deadlineDay(request.value);
  }
  request.addEventListener('input', update);
  request.addEventListener('change', update);
  deadline.addEventListener('input', () => { automatic = !deadline.value; });
  deadline.addEventListener('change', () => {
    automatic = !deadline.value;
    update();
  });
  return reset;
}

// Each panel owns its notification timer. Only the current message can be undone.
function showOrderToast(root, message, undo) {
  const toast = root.querySelector('#toast');
  clearTimeout(toast.hideTimer);
  toast.textContent = message;
  toast.classList.add('show');
  const close = () => {
    toast.classList.remove('show');
    toast.textContent = '';
  };
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Urungkan';
    button.addEventListener('click', () => {
      close();
      undo();
    }, { once: true });
    toast.appendChild(button);
  }
  toast.hideTimer = setTimeout(close, undo ? 5000 : 2400);
}

const BACKUP_PREFIX = 'reqord-backup-';
const BACKUP_LIMIT = 5;
let lastBackupAt = 0;
let lastBackupJson = null;

function listBackupKeys() {
  return reqordStore.keys().filter(key => key.startsWith(BACKUP_PREFIX)).sort();
}

// Take both arrays from the state before the edit. Older snapshots were arrays.
function rotateBackup(json, force = false) {
  if (!json) return false;
  try {
    const items = JSON.parse(json);
    const activities = JSON.parse(reqordStore.getItem('reqord-activities') || '[]');
    if (!Array.isArray(items) || !Array.isArray(activities)) return false;
    const snapshot = JSON.stringify({ items, activities });
    const now = Date.now();
    if (!force && (snapshot === lastBackupJson || now - lastBackupAt < 1500)) return;
    const keys = listBackupKeys();
    let suffix = 0;
    let key;
    do {
      key = BACKUP_PREFIX + now + '-' + String(suffix++).padStart(4, '0');
    } while (keys.includes(key));
    reqordStore.setItem(key, snapshot);
    lastBackupAt = now;
    lastBackupJson = snapshot;
    const all = listBackupKeys();
    while (all.length > BACKUP_LIMIT) reqordStore.removeItem(all.shift());
    return true;
  } catch { return false; }
}

function creationTime(item) {
  return Number(item.createdAt) || Date.parse(item.createdAt || item.requestDate) || 0;
}

function stripMailPrefixes(text) {
  return text.replace(/^\s*(?:(?:re|fwd?)\s*:\s*)+/i, '');
}

function bindMailTitle(input) {
  input.addEventListener('input', event => {
    if (event?.isComposing) return;
    const clean = stripMailPrefixes(input.value);
    if (clean === input.value) return;
    const removed = input.value.length - clean.length;
    const caret = Math.max(0, input.selectionStart - removed);
    input.value = clean;
    input.setSelectionRange?.(caret, caret);
  });
}

function titleKey(text) {
  return stripMailPrefixes(text).normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Full-title similarity >= 99%. Only compute edit distances inside that band.
function nearTitle(left, right) {
  const a = titleKey(left), b = titleKey(right);
  if (a === b) return !!a;
  if (!a || !b || Math.max(a.length, b.length) < 100) return false;
  const x = Array.from(a), y = Array.from(b);
  const limit = Math.floor(Math.max(x.length, y.length) / 100);
  if (Math.abs(x.length - y.length) > limit) return false;
  const row = Array.from({length: y.length + 1}, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const start = Math.max(1, i - limit);
    let diagonal = row[start - 1];
    row[start - 1] = start === 1 ? i : limit + 1;
    let best = limit + 1;
    for (let j = start; j <= Math.min(y.length, i + limit); j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + Number(x[i - 1] !== y[j - 1]));
      diagonal = above;
      best = Math.min(best, row[j]);
    }
    if (best > limit) return false;
  }
  return row[y.length] <= limit;
}

function localDayKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}

function isOverdue(item, today = localDayKey()) {
  const day = String(item.date || '').slice(0, 10);
  return item.status !== 'done' && item.status !== 'cancelled' &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) && day < today;
}

function editTitleIsValid(input, items, id) {
  const key = titleKey(input.value);
  const duplicate = items.some(item => String(item.id) !== String(id) && titleKey(item.title) === key);
  const error = !key ? 'Masukkan judul pekerjaan.' : duplicate ? 'Judul sudah digunakan. Pilih judul lain.' : '';
  input.setCustomValidity(error);
  input.setAttribute('aria-invalid', String(!!error));
  if (error) input.reportValidity();
  return !error;
}

function backupDue(hasData, timestamp, now = Date.now()) {
  return !!hasData && (!timestamp || now - timestamp >= 7 * 86400000);
}

const priorityLabels = { urgent: 'Mendesak', high: 'Tinggi', normal: 'Normal', low: 'Rendah' };

function setOrderStatus(item, status, completedAt = new Date().toISOString()) {
  item.done = status === 'done';
  item.completedAt = item.done ? (item.status === 'done' && item.completedAt || completedAt) : '';
  item.status = status;
}

function editedDeadline(previous, day, fallback) {
  if (!day) return fallback;
  return previous?.slice(0, 10) === day ? previous : day + 'T00:00';
}

function retainVisibleSelection(selection, displayedIds) {
  const visible = new Set(displayedIds);
  for (const id of selection) if (!visible.has(id)) selection.delete(id);
}
