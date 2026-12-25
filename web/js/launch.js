// Keep all views at one file path. Browsers may isolate storage per file.
(async () => {
  if (location.hostname === 'budife.github.io' && /^\/reqord\/web\/(?:index\.html)?$/.test(location.pathname)) {
    location.replace('/reqord/' + location.search);
    return;
  }
  const currentView = () => {
    const name = history.state?.view || new URLSearchParams(location.search).get('view');
    return ['calendar', 'board', 'public', 'summary', 'history', 'data'].includes(name) ? name : 'index';
  };
  // Accept old bookmarks once, then keep the active tab in this history entry.
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    if (url.searchParams.has('view')) {
      url.searchParams.delete('view');
      history.replaceState({ ...history.state, view: currentView() }, '', url);
    }
  }
  try {
    await reqordStore.init();
  } catch (error) {
    console.error('Penyimpanan tidak dapat dibuka', error);
    const warning = document.getElementById('storageWarning');
    warning.hidden = false;
    warning.textContent = reqordStore.disk ? 'Penyimpanan disk tidak tersedia. Jalankan node serve.js dan muat ulang. Data lama tidak dihapus.' : 'Database tidak dapat dibuka. Izinkan penyimpanan browser lalu muat ulang. Data lama tidak dihapus.';
    return;
  }

  const navigation = document.querySelector('.workspace-header');
  const panels = new Map();
  const slot = document.getElementById('startup');

  function createPanel(page) {
    const template = document.getElementById('view-' + page);
    const panel = document.createElement('div');
    panel.append(template.content.cloneNode(true));
    if (page === 'board') {
      const source = document.getElementById('view-index').content;
      const intro = source.querySelector('.intro').cloneNode(true);
      intro.querySelector('#addWorkOrderButton').classList.remove('auth-only');
      intro.querySelector('.intro-status-sep').remove();
      intro.querySelector('#saveState').remove();
      const toolbar = source.querySelector('.toolbar').cloneNode(true);
      toolbar.querySelectorAll('input[type=file]').forEach(input => input.remove());
      panel.querySelector('#orderControls').replaceWith(intro, toolbar);
    }
    panels.set(page, panel);
    const script = document.createElement('script');
    script.async = false;
    script.panel = panel;
    if (page === 'board') {
      panel.openEdit = id => panels.get('index').openEdit(id, panel);
      panel.openAdd = status => panels.get('index').openAdd(status, panel);
    }
    script.src = template.dataset.script;
    script.onerror = () => {
      panels.delete(page);
      panel.append('Gagal membuka tab. Periksa folder web/js lalu coba lagi.');
    };
    document.head.appendChild(script);
    return panel;
  }

  function showPanel(panel, page) {
    if (slot.firstChild === panel) return;
    // Reattaching a cached panel can also reload its stylesheets.
    const sheets = [...panel.querySelectorAll('link[rel="stylesheet"]')];
    panel.hidden = true;
    const reveal = () => {
      if (panel.isConnected && sheets.every(link => link.sheet)) panel.hidden = false;
    };
    for (const sheet of sheets) {
      sheet.onload = reveal;
      sheet.onerror = () => {
        if (!panel.isConnected) return;
        panels.delete(page);
        panel.replaceChildren('Tampilan gagal dimuat. Periksa folder web/css lalu muat ulang.');
        panel.hidden = false;
      };
    }
    slot.replaceChildren(panel);
    reveal();
  }

  const positions = new Map();
  let previousView;
  let pendingExit;
  let step = history.state?.step || 0;
  history.scrollRestoration = 'manual';
  history.replaceState({...history.state, step}, '');
  function activate() {
    const name = currentView();
    const nextStep = history.state?.step || 0;
    if (previousView === name && nextStep === step) {
      const ask = pendingExit;
      pendingExit = null;
      ask?.();
      return;
    }
    const dialogs = [...slot.querySelectorAll('dialog[open]')].reverse();
    const draft = dialogs.find(dialog => dialog.hasDraft?.());
    if (draft) {
      // Restore the editor's history entry before asking whether to leave.
      pendingExit = () => {
        if (document.getElementById('discardDialog').open) return;
        draft.resumeNavigation = () => history.go(nextStep - step);
        draft.requestDiscard();
      };
      history.go(step - nextStep);
      return;
    }
    if (previousView) positions.set(previousView, window.scrollY);
    for (const dialog of dialogs) {
      if (dialog.discard) dialog.discard();
      else dialog.close();
    }
    step = nextStep;
    previousView = name;
    const page = ['calendar', 'history', 'data'].includes(name) ? 'index' : name;
    const panel = panels.get(page) || createPanel(page);
    const hadFocus = document.activeElement.closest('.view-tabs');
    const switching = document.activeElement.closest('.order-switch');
    document.body.dataset.view = name;
    document.body.classList.toggle('is-admin', page === 'index');
    showPanel(panel, page);
    if (page === 'index') {
      panel.querySelector('.calendar').hidden = name !== 'calendar';
      panel.querySelector('#activityPanel').hidden = name !== 'history';
      panel.querySelector('#settingsDialog').hidden = name !== 'data';
    }
    navigation.querySelector('.view-tabs [aria-current]')?.removeAttribute('aria-current');
    const current = name === 'board' ? 'index' : name;
    const active = navigation.querySelector('.view-tabs a[href="?view=' + current + '"]');
    for (const link of panel.querySelectorAll('.order-switch a')) {
      if (link.search === '?view=' + name) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    active.setAttribute('aria-current', 'page');
    document.title = 'reqord | ' + active.textContent;
    panel.refresh?.();
    if (hadFocus) active.focus({preventScroll:true});
    if (switching) panel.querySelector('.order-switch [aria-current]')?.focus({preventScroll:true});
    const restore = () => {
      if (previousView !== name || !panel.isConnected) return;
      if (panel.hidden) { requestAnimationFrame(restore); return; }
      window.scrollTo({top: positions.get(name) || 0, behavior:'instant'});
      active.scrollIntoView({block:'nearest', inline:'nearest', behavior:'instant'});
    };
    requestAnimationFrame(restore);
  }
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="?view="]');
    if (!link) return;
    const view = new URL(link.href).searchParams.get('view');
    event.preventDefault();
    if (view !== currentView()) {
      history.pushState({ view, step: step + 1 }, '');
    }
    activate();
  });
  window.addEventListener('popstate', activate);
  // The shared add dialog and folder backup belong to the orders panel.
  if (['board', 'summary', 'public'].includes(currentView())) createPanel('index');
  activate();
})();
