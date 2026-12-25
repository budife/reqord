// Keep all views at one file path. Browsers may isolate storage per file.
(() => {
  const currentView = () => {
    const name = location.hash.slice(1);
    return ['board', 'public', 'summary', 'history', 'data'].includes(name) ? name : 'index';
  };
  // Read-only checks can succeed even if writes are blocked in file mode.
  try {
    const key = 'reqord-check-' + Math.random().toString(36).slice(2);
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
  } catch {
    const warning = document.createElement('p');
    warning.setAttribute('role', 'alert');
    warning.textContent = 'Penyimpanan browser tidak tersedia. Izinkan penyimpanan atau gunakan profil browser biasa. Jangan tutup halaman sebelum mengekspor data.';
    document.body.prepend(warning);
  }


  const panels = new Map();
  const slot = document.createElement('div');
  document.getElementById('startup').replaceWith(slot);
  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = 'css/navigation.css';
  document.head.appendChild(styles);

  function createPanel(page) {
    const template = document.getElementById('view-' + page);
    const panel = document.createElement('div');
    panel.append(template.content.cloneNode(true));
    panel.querySelector('.workspace-header').append(document.getElementById('navigation').content.cloneNode(true));
    panels.set(page, panel);
    const script = document.createElement('script');
    script.panel = panel;
    script.src = template.dataset.script;
    script.onerror = () => {
      panels.delete(page);
      panel.append('Gagal membuka tab. Periksa folder web/js lalu coba lagi.');
    };
    document.head.appendChild(script);
    return panel;
  }

  function activate() {
    const name = currentView();
    const page = ['history', 'data'].includes(name) ? 'index' : name;
    const panel = panels.get(page) || createPanel(page);
    const hadFocus = document.activeElement.closest('.view-tabs');
    document.body.dataset.view = name;
    document.body.classList.toggle('is-admin', page === 'index');
    if (slot.firstChild !== panel) slot.replaceChildren(panel);
    if (page === 'index') {
      panel.querySelector('#activityPanel').hidden = name !== 'history';
      panel.querySelector('#settingsDialog').hidden = name !== 'data';
    }
    panel.querySelector('.view-tabs [aria-current]')?.removeAttribute('aria-current');
    const active = panel.querySelector('.view-tabs a[href="#' + name + '"]');
    active.setAttribute('aria-current', 'page');
    document.title = 'reqord | ' + active.textContent;
    panel.refresh?.();
    if (hadFocus) active.focus({preventScroll:true});
    window.scrollTo(0, 0);
    active.scrollIntoView({block:'nearest', inline:'nearest'});
  }
  window.addEventListener('hashchange', activate);
  activate();
})();
