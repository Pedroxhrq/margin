// Restore appearance before the first paint, independently of calculator data.
(() => {
  let theme = 'frappe';
  let sidebarCollapsed = false;
  let boardDetailsCollapsed = false;
  let zoomWithWheel = false;
  let language = 'en';
  try {
    const saved = JSON.parse(localStorage.getItem('margin.appearance.v1'));
    if (['latte', 'frappe', 'macchiato', 'mocha'].includes(saved?.theme)) theme = saved.theme;
    sidebarCollapsed = saved?.sidebarCollapsed === true;
    boardDetailsCollapsed = saved?.boardDetailsCollapsed === true;
    zoomWithWheel = saved?.zoomWithWheel === true;
    if (saved?.language === 'pt-BR') language = 'pt-BR';
  } catch { /* Use the defaults when preferences cannot be read. */ }
  const root = document.documentElement;
  root.dataset.theme = theme;
  const toolbarColor = document.querySelector('meta[name="theme-color"]');
  toolbarColor.content = getComputedStyle(root).getPropertyValue('--base').trim();
  toolbarColor.removeAttribute('media');
  document.querySelector('link[rel="icon"]').setAttribute('href', `./assets/favicon${theme === 'frappe' ? '' : `-${theme}`}.svg`);
  root.dataset.sidebarCollapsed = String(sidebarCollapsed);
  root.dataset.boardDetailsCollapsed = String(boardDetailsCollapsed);
  root.dataset.zoomWithWheel = String(zoomWithWheel);
  root.lang = language;
})();
