(function () {
  'use strict';

  var STORAGE_KEY = 'tc-theme';

  function isDarkActive() {
    return document.documentElement.classList.contains('dark');
  }

  function syncThemeButtons() {
    var dark = isDarkActive();
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title', dark ? 'Switch to light mode' : 'Switch to dark mode');

      var sunIcon = btn.querySelector('[data-theme-icon="sun"]');
      var moonIcon = btn.querySelector('[data-theme-icon="moon"]');
      if (sunIcon) {
        sunIcon.classList.toggle('hidden', !dark);
      }
      if (moonIcon) {
        moonIcon.classList.toggle('hidden', dark);
      }
    }
  }

  function setTheme(nextTheme) {
    var dark = nextTheme === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    try {
      window.localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
    syncThemeButtons();
  }

  document.addEventListener('click', function (event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    var themeBtn = target.closest('[data-theme-toggle]');
    if (themeBtn) {
      event.preventDefault();
      setTheme(isDarkActive() ? 'light' : 'dark');
      return;
    }

    var pwBtn = target.closest('[data-password-toggle]');
    if (pwBtn) {
      var targetId = pwBtn.getAttribute('data-password-target') || 'user_password';
      var input = document.getElementById(targetId);
      if (!(input instanceof HTMLInputElement)) return;
      var openIcon = pwBtn.querySelector('[data-eye-open]');
      var closedIcon = pwBtn.querySelector('[data-eye-closed]');
      var reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      pwBtn.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
      pwBtn.setAttribute('aria-pressed', reveal ? 'true' : 'false');
      if (openIcon) openIcon.classList.toggle('hidden', reveal);
      if (closedIcon) closedIcon.classList.toggle('hidden', !reveal);
      input.focus();
    }
  });

  syncThemeButtons();
})();
