// Deadlines are local dates. Do not parse YYYY-MM-DD as UTC.
function deadlinesForMonth(orders, prefix) {
  const due = orders.filter(item => item.date?.startsWith(prefix + '-'))
    .sort((a, b) => a.date.localeCompare(b.date));
  const byDay = new Map();
  for (const item of due) {
    const day = item.date.slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(item);
  }
  return { due, byDay };
}

function createCalendar(root, groups, edit) {
  const find = selector => root.querySelector(selector);
  const grid = find('.month-grid');
  const agenda = find('#agendaItems');
  const format = (date, options) => date.toLocaleDateString('id-ID', options);
  const pad = n => String(n).padStart(2, '0');
  const key = date => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  let month = new Date();
  let selected = '';
  let orders = [];

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  const compact = window.matchMedia('(max-width: 900px)');
  let limit = 5;
  compact.addEventListener('change', () => { limit = 5; render(); });
  function render() {
    const now = key(new Date());
    const year = month.getFullYear();
    const number = month.getMonth();
    const start = new Date(year, number, 1);
    const offset = (start.getDay() + 6) % 7;
    const days = new Date(year, number + 1, 0).getDate();
    const prefix = key(start).slice(0, 7);
    const { due, byDay } = deadlinesForMonth(orders, prefix);
    const late = item => isOverdue(item, now);
    find('#monthTitle').textContent = format(start, { month: 'long', year: 'numeric' });
    find('#monthStats').textContent = due.length + ' tenggat bulan ini · ' + due.filter(late).length + ' terlambat';
    grid.replaceChildren();
    for (const name of ['Sen','Sel','Rab','Kam','Jum','Sab','Min']) grid.append(node('span', name, 'weekday'));
    for (let i = 0; i < offset; i++) grid.append(node('span', '', 'outside'));
    for (let n = 1; n <= days; n++) {
      const date = new Date(year, number, n);
      const day = key(date);
      const rows = byDay.get(day) || [];
      const button = node('button', n, 'calendar-day');
      button.type = 'button';
      button.dataset.date = day;
      button.setAttribute('aria-pressed', String(day === selected));
      const overdue = rows.filter(late).length;
      const info = rows.length + ' tenggat' + (overdue ? ', ' + overdue + ' terlambat' : '');
      button.title = info;
      button.setAttribute('aria-label', format(date, { dateStyle: 'full' }) + ', ' + info);
      if (day === now) button.setAttribute('aria-current', 'date');
      if (rows.length) {
        button.append(node('span', rows.length, 'day-count'));
        if (overdue) button.append(node('span', overdue + '!', 'day-count late'));
        const title = node('span', rows[0].title, 'day-preview');
        button.append(title);
      }
      grid.append(button);
    }
    const entries = selected ? byDay.get(selected) || [] : due;
    find('#agendaTitle').textContent = selected
      ? format(new Date(selected + 'T12:00:00'), { weekday: 'long', day: 'numeric', month: 'long' })
      : 'Tenggat bulan ini';
    agenda.replaceChildren();
    if (selected) {
      const all = node('button', 'Lihat satu bulan', 'all-days');
      all.onclick = () => { limit = 5; selected = ''; render(); find('#today').focus(); };
      agenda.append(all);
    }
    if (!entries.length) agenda.append(node('p', selected ? 'Tidak ada tenggat pada tanggal ini.' : 'Belum ada tenggat bulan ini.'));
    for (const item of compact.matches ? entries.slice(0, limit) : entries) {
      const row = node('button', '', 'agenda-row');
      const date = item.date.slice(0, 10);
      const stamp = format(new Date(date + 'T12:00:00'), { day: 'numeric', month: 'short' });
      row.append(node('span', stamp + (late(item) ? ' · Terlambat' : '') + ' · ' + groups[item.status], late(item) ? 'late' : ''));
      row.append(node('strong', item.title), node('span', item.requestor));
      row.onclick = () => edit(item.id);
      agenda.append(row);
    }
    if (compact.matches && entries.length > limit) {
      const more = node('button', 'Tampilkan lainnya (' + (entries.length - limit) + ')', 'agenda-more');
      more.onclick = () => {
        const first = limit;
        limit += 5;
        render();
        agenda.querySelectorAll('.agenda-row')[first]?.focus({preventScroll:true});
      };
      agenda.append(more);
    }
  }
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-date]');
    if (!button) return;
    limit = 5; selected = selected === button.dataset.date ? '' : button.dataset.date;
    render();
    grid.querySelector('[data-date="' + button.dataset.date + '"]').focus({ preventScroll: true });
  });
  function move(step) {
    month = new Date(month.getFullYear(), month.getMonth() + step, 1);
    limit = 5; selected = '';
    render();
  }
  find('#prevMonth').onclick = () => move(-1);
  find('#nextMonth').onclick = () => move(1);
  find('#today').onclick = () => { month = new Date(); limit = 5; selected = key(month); render(); };
  window.addEventListener('reqord-reset', () => { month = new Date(); limit = 5; selected = ''; });
  return items => { orders = items; render(); };
}
