(() => {
const viewRoot = document.currentScript?.panel || document;
if (window.matchMedia) {
  const compact = window.matchMedia('(max-width: 600px)');
  const setSections = () => viewRoot.querySelectorAll('.dashboard-section').forEach(section => {
    section.open = !compact.matches;
  });
  setSections();
  compact.addEventListener('change', setSections);
}

const statusLabels = {
  new_request: 'New Request', waiting_brief: 'Waiting Brief / Working Files', working: 'Working',
  draft_preview: '1st Draft', revision: 'In Revision', preview: 'Preview',
  done: 'Done', cancelled: 'Cancelled'
};

const statusOrder = ['new_request','waiting_brief','working','draft_preview','revision','preview','done','cancelled'];
const priorityOrder = orderPriorities;

let items = [];
let currentTimeRange = '6';



function getMonthRange(range) {
  const now = new Date();
  const endYear = now.getFullYear();
  const endMonth = now.getMonth();
  const months = [];
  const count = range === 'all' ? 999 : parseInt(range, 10);
  for (let i = count - 1; i >= 0; i--) {
    let y = endYear;
    let m = endMonth - i;
    while (m < 0) { m += 12; y -= 1; }
    months.push(`${y}-${String(m + 1).padStart(2, '0')}`);
  }
  return months;
}

function filterItemsByRange(items, range) {
  if (range === 'all') return items;
  const validMonths = new Set(getMonthRange(range));
  return items.filter(i => i.month && validMonths.has(i.month));
}

function setLive(text) {
  const el = viewRoot.querySelector('#' + 'liveState');
  if (el) el.textContent = text;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function normalizeStatus(value) {
  const text = String(value || '').toLowerCase();
  if (text === 'waiting_brief' || text === 'waiting_brief_working_files' || (text.includes('waiting') && (text.includes('brief') || text.includes('working files') || text.includes('full')))) return 'waiting_brief';
  if (text.includes('revision') || text.includes('revisi')) return 'revision';
  if (text.includes('1st') || text.includes('first') || text.includes('draft')) return 'draft_preview';
  if (text.includes('preview') || text.includes('review')) return 'preview';
  if (text.includes('working') || text.includes('ongoing') || text.includes('progress') || text.includes('kerja')) return 'working';
  if (text.includes('done') || text.includes('selesai') || text.includes('complete')) return 'done';
  if (text.includes('cancelled') || text.includes('cancel') || text.includes('batal')) return 'cancelled';
  if (text.includes('approved') || text.includes('approve')) return 'done';
  return 'new_request';
}

function normalizeItem(row) {
  return {
    id: String(row.id || ''),
    title: String(row.title || '').trim(),
    requestor: String(row.requestor || '').trim(),
    status: normalizeStatus(row.status),
    priority: orderPriority(row.priority),
    month: String(row.month || (row.requestDate || row.date || '').slice(0, 7)),
    requestDate: row.requestDate ? String(row.requestDate).replace('T', ' ').slice(0, 16) : '',
    date: row.date ? String(row.date).replace('T', ' ').slice(0, 16) : ''
  };
}

function renderSummaryCards() {
  const filtered = filterItemsByRange(items, currentTimeRange);
  const total = filtered.length;
  const cancelled = filtered.filter(i => i.status === 'cancelled').length;
  const done = filtered.filter(i => i.status === 'done').length;
  const working = filtered.filter(i => ['working','draft_preview','revision','preview'].includes(i.status)).length;
  const pending = filtered.filter(i => ['new_request','waiting_brief'].includes(i.status)).length;
  const high = filtered.filter(i => i.priority === 'high' || i.priority === 'urgent').length;
  const today = localDayKey();
  const overdue = filtered.filter(item => isOverdue(item, today)).length;

  const grid = viewRoot.querySelector('#' + 'summaryGrid');
  grid.innerHTML = `
    <div class="summary-card"><span class="summary-value">${total}</span><span class="summary-label">Total</span></div>
    <div class="summary-card done"><span class="summary-value">${done}</span><span class="summary-label">Selesai</span></div>
    <div class="summary-card working"><span class="summary-value">${working}</span><span class="summary-label">Sedang Proses</span></div>
    <div class="summary-card pending"><span class="summary-value">${pending}</span><span class="summary-label">Menunggu</span></div>
    <div class="summary-card cancelled"><span class="summary-value">${cancelled}</span><span class="summary-label">Dibatalkan</span></div>
    <div class="summary-card high"><span class="summary-value">${high}</span><span class="summary-label">Prioritas tinggi</span></div>
    <div class="summary-card overdue"><span class="summary-value">${overdue}</span><span class="summary-label">Terlambat</span></div>
  `;
}

function renderBars(containerId, data, maxVal) {
  const container = viewRoot.querySelector('#' + containerId);
  container.innerHTML = data.map(d => `
    <div class="chart-bar-row">
      <span class="chart-bar-label whitespace-nowrap">${escapeHtml(d.label)}</span>
      <div class="chart-bar-track"><div class="chart-bar-fill" data-tone="${d.tone || ''}" style="width:${maxVal > 0 ? (d.value / maxVal * 100) : 0}%"></div></div>
      <span class="chart-bar-value">${d.value}</span>
    </div>
  `).join('');
}

function renderCharts() {
  const filtered = filterItemsByRange(items, currentTimeRange);

  const statusData = statusOrder.map(s => ({
    label: statusLabels[s] || s,
    value: filtered.filter(i => i.status === s).length
  })).filter(d => d.value > 0);
  renderBars('statusBars', statusData, Math.max(...statusData.map(d => d.value), 1));

  const priorityData = priorityOrder.map(p => ({
    label: priorityLabels[p], tone: p,
    value: filtered.filter(i => i.priority === p).length
  }));
  renderBars('priorityBars', priorityData, Math.max(...priorityData.map(d => d.value), 1));

  const monthLabels = currentTimeRange === 'all'
    ? [...new Set(items.map(i => i.month).filter(Boolean))].sort()
    : getMonthRange(currentTimeRange);
  const monthData = monthLabels.map(m => ({
    label: /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? new Date(m + '-01T12:00:00').toLocaleDateString('id-ID', {month:'short',year:'numeric'}) : m,
    value: filtered.filter(i => i.month === m).length
  }));
  renderBars('monthBars', monthData, Math.max(...monthData.map(d => d.value), 1));

  const monthTitle = viewRoot.querySelector('.chart-card:nth-child(3) h3');
  if (monthTitle) {
    const label = currentTimeRange === 'all' ? 'Semua waktu' : `${currentTimeRange} bulan terakhir`;
    monthTitle.textContent = `Per Bulan (${label})`;
  }
}

function renderRequestorTable() {
  syncRequestorColors(items);
  const filtered = filterItemsByRange(items, currentTimeRange);
  const byRequestor = Object.create(null);
  filtered.forEach(item => {
    const requestors = item.requestor ? item.requestor.split(',').map(r => r.trim()).filter(Boolean) : ['Unknown'];
    requestors.forEach(r => {
      if (!byRequestor[r]) byRequestor[r] = { total: 0, done: 0, working: 0, pending: 0, cancelled: 0 };
      byRequestor[r].total++;
      if (item.status === 'cancelled') byRequestor[r].cancelled++;
      else if (item.status === 'done') byRequestor[r].done++;
      else if (['working','draft_preview','revision','preview'].includes(item.status)) byRequestor[r].working++;
      else if (['new_request','waiting_brief'].includes(item.status)) byRequestor[r].pending++;
    });
  });

  const rows = Object.entries(byRequestor)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 20)
    .map(([name, stats]) => {
      const color = getRequestorColor(name);
      return `
      <tr>
        <td><span class="requestor-pill" title="${escapeHtml(name)}" style="--person:${color};background:var(--person)">${escapeHtml(name)}</span></td>
        <td>${stats.total}</td>
        <td class="done-cell">${stats.done}</td>
        <td class="working-cell">${stats.working}</td>
        <td class="pending-cell">${stats.pending}</td>
        <td class="cancelled-cell">${stats.cancelled}</td>
      </tr>
    `;}).join('');
  viewRoot.querySelector('#' + 'requestorTable').innerHTML = rows || '<tr><td colspan="6" style="text-align:center">Belum ada data</td></tr>';
}

const STORAGE_KEY = 'reqord-request-work-orders';
function loadItems() {
  try {
    const data = JSON.parse(reqordStore.getItem(STORAGE_KEY) || '[]');
    items = data.map(normalizeItem);
  } catch {
    setLive('Gagal membaca data lokal');
    return;
  }
  renderSummaryCards();
  renderCharts();
  renderRequestorTable();
  setLive('Lokal');

}
{
  const filterEl = viewRoot.querySelector('#' + 'timeRangeFilter');
  if (filterEl) {
    window.addEventListener('reqord-reset', () => { filterEl.value = currentTimeRange = '6'; });
    filterEl.value = currentTimeRange;
    filterEl.addEventListener('change', e => {
      currentTimeRange = e.target.value;
      renderCharts();
      renderSummaryCards();
      renderRequestorTable();
    });
  }
}

loadItems();
window.addEventListener('reqord-sync', loadItems);

viewRoot.refresh = loadItems;
})();
