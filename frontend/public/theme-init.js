(function () {
  var theme = 'system';

  try {
    var saved = localStorage.getItem('lumio_theme');

    if (['light', 'dark', 'system'].includes(saved)) theme = saved;
  } catch {}

  var dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);

  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#1b1815' : '#f5ead8');
})();
