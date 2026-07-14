const THEME_STORAGE_KEY = 'gps-theme';

function getPreferredTheme() {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function syncThemeToggles(theme) {
  const toggles = document.querySelectorAll('.js-theme-toggle');
  for (const toggle of toggles) {
    toggle.textContent = theme === 'dark' ? 'Modo claro' : 'Modo dark';
    toggle.setAttribute('aria-pressed', String(theme === 'dark'));
  }
}

function applyTheme(theme, updateToggles = true) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);

  if (updateToggles) {
    syncThemeToggles(theme);
  }
}

function initThemeToggle() {
  const current = document.documentElement.getAttribute('data-theme') || getPreferredTheme();
  syncThemeToggles(current);

  const toggles = document.querySelectorAll('.js-theme-toggle');
  for (const toggle of toggles) {
    toggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }
}

// Apply as soon as the script is evaluated to prevent theme flash.
applyTheme(getPreferredTheme(), false);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initThemeToggle, { once: true });
} else {
  initThemeToggle();
}
