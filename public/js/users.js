(function () {
  'use strict';

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function closeAllDeleteConfirmations(exceptContainer) {
    var openConfirmations = document.querySelectorAll('[data-delete-confirm]');
    for (var i = 0; i < openConfirmations.length; i++) {
      var confirmEl = openConfirmations[i];
      if (exceptContainer && confirmEl.parentElement === exceptContainer) {
        continue;
      }
      confirmEl.classList.add('hidden');
      confirmEl.classList.remove('inline-flex', 'flex');
      var trigger = confirmEl.parentElement
        ? confirmEl.parentElement.querySelector('[data-delete-toggle]')
        : null;
      if (trigger) {
        trigger.classList.remove('hidden');
        trigger.classList.add('inline-flex');
        trigger.setAttribute('aria-expanded', 'false');
      }
    }
  }

  function initInlineDelete() {
    document.addEventListener('click', function (event) {
      var target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      var toggleBtn = target.closest('[data-delete-toggle]');
      if (toggleBtn) {
        event.preventDefault();
        var container = toggleBtn.closest('[data-delete-group]');
        if (!container) return;
        var confirmBox = container.querySelector('[data-delete-confirm]');
        if (!confirmBox) return;

        closeAllDeleteConfirmations(container);
        toggleBtn.classList.remove('inline-flex');
        toggleBtn.classList.add('hidden');
        toggleBtn.setAttribute('aria-expanded', 'true');
        confirmBox.classList.remove('hidden');
        confirmBox.classList.add('inline-flex');

        var cancelBtn = confirmBox.querySelector('[data-delete-cancel]');
        if (cancelBtn instanceof HTMLElement) {
          cancelBtn.focus();
        }
        return;
      }

      var cancelBtn = target.closest('[data-delete-cancel]');
      if (cancelBtn) {
        event.preventDefault();
        var group = cancelBtn.closest('[data-delete-group]');
        if (!group) return;
        var box = group.querySelector('[data-delete-confirm]');
        var trigger = group.querySelector('[data-delete-toggle]');
        if (box) {
          box.classList.add('hidden');
          box.classList.remove('inline-flex', 'flex');
        }
        if (trigger) {
          trigger.classList.remove('hidden');
          trigger.classList.add('inline-flex');
          trigger.setAttribute('aria-expanded', 'false');
          if (trigger instanceof HTMLElement) {
            trigger.focus();
          }
        }
        return;
      }

      if (!target.closest('[data-delete-group]')) {
        closeAllDeleteConfirmations(null);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeAllDeleteConfirmations(null);
      }
    });
  }

  function initDirectoryControls() {
    var searchInput = document.getElementById('UserSearchInput');
    var clearBtn = document.getElementById('ClearUserSearch');
    var emptyClearBtn = document.getElementById('EmptyClearUserSearch');
    var countLabel = document.getElementById('UserVisibleCount');
    var noResultsRow = document.getElementById('UserSearchEmptyDesktop');
    var noResultsMobile = document.getElementById('UserSearchEmptyMobile');
    var desktopBody = document.getElementById('UsersTableBody');
    var mobileList = document.getElementById('UsersMobileList');
    var sortButtons = document.querySelectorAll('[data-sort-users]');

    if (!searchInput && sortButtons.length === 0) return;

    var allDesktopRows = desktopBody
      ? Array.prototype.slice.call(desktopBody.querySelectorAll('[data-user-item]'))
      : [];
    var allMobileRows = mobileList
      ? Array.prototype.slice.call(mobileList.querySelectorAll('[data-user-item]'))
      : [];
    var totalCount = allDesktopRows.length || allMobileRows.length;
    var activeSort = 'newest';

    function sortElements(elements, container, mode) {
      if (!container || elements.length < 2) return;
      var sorted = elements.slice().sort(function (a, b) {
        if (mode === 'name') {
          var nameA = normalizeText(a.getAttribute('data-user-name'));
          var nameB = normalizeText(b.getAttribute('data-user-name'));
          return nameA.localeCompare(nameB);
        }
        var idA = Number(a.getAttribute('data-user-id') || '0');
        var idB = Number(b.getAttribute('data-user-id') || '0');
        return mode === 'oldest' ? idA - idB : idB - idA;
      });
      for (var i = 0; i < sorted.length; i++) {
        container.appendChild(sorted[i]);
      }
    }

    function applyFilters() {
      var rawQuery = searchInput instanceof HTMLInputElement ? searchInput.value : '';
      var query = normalizeText(rawQuery);
      var visible = 0;

      for (var i = 0; i < allDesktopRows.length; i++) {
        var row = allDesktopRows[i];
        var hay = normalizeText(
          (row.getAttribute('data-user-name') || '') +
            ' ' +
            (row.getAttribute('data-user-username') || '')
        );
        var match = !query || hay.indexOf(query) !== -1;
        row.classList.toggle('hidden', !match);
        if (match) visible += 1;
      }

      var mobileVisible = 0;
      for (var j = 0; j < allMobileRows.length; j++) {
        var card = allMobileRows[j];
        var hayMobile = normalizeText(
          (card.getAttribute('data-user-name') || '') +
            ' ' +
            (card.getAttribute('data-user-username') || '')
        );
        var matchMobile = !query || hayMobile.indexOf(query) !== -1;
        card.classList.toggle('hidden', !matchMobile);
        if (matchMobile) mobileVisible += 1;
      }

      if (allDesktopRows.length === 0) {
        visible = mobileVisible;
      }

      if (clearBtn) {
        var hasQuery = query.length > 0;
        clearBtn.classList.toggle('hidden', !hasQuery);
        clearBtn.classList.toggle('inline-flex', hasQuery);
      }

      if (countLabel) {
        if (totalCount === 0) {
          countLabel.textContent = '0 accounts';
        } else if (query) {
          countLabel.textContent =
            'Showing ' + visible + ' of ' + totalCount + (totalCount === 1 ? ' account' : ' accounts');
        } else {
          countLabel.textContent = totalCount + (totalCount === 1 ? ' account' : ' accounts');
        }
      }

      var showNoResults = totalCount > 0 && visible === 0;
      if (noResultsRow) {
        noResultsRow.classList.toggle('hidden', !showNoResults);
      }
      if (noResultsMobile) {
        noResultsMobile.classList.toggle('hidden', !showNoResults);
      }
    }

    function updateSortButtons() {
      for (var i = 0; i < sortButtons.length; i++) {
        var btn = sortButtons[i];
        var mode = btn.getAttribute('data-sort-users');
        var isActive = mode === activeSort;
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        btn.classList.toggle('bg-white', isActive);
        btn.classList.toggle('text-slate-900', isActive);
        btn.classList.toggle('shadow-xs', isActive);
        btn.classList.toggle('text-slate-600', !isActive);
      }
    }

    function clearSearch() {
      if (searchInput instanceof HTMLInputElement) {
        searchInput.value = '';
        searchInput.focus();
      }
      applyFilters();
    }

    if (searchInput) {
      searchInput.addEventListener('input', applyFilters);
      searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && searchInput instanceof HTMLInputElement && searchInput.value) {
          event.stopPropagation();
          clearSearch();
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', clearSearch);
    }

    if (emptyClearBtn) {
      emptyClearBtn.addEventListener('click', clearSearch);
    }

    for (var s = 0; s < sortButtons.length; s++) {
      sortButtons[s].addEventListener('click', function (event) {
        var btn = event.currentTarget;
        if (!(btn instanceof HTMLElement)) return;
        var mode = btn.getAttribute('data-sort-users') || 'newest';
        activeSort = mode;
        sortElements(allDesktopRows, desktopBody, activeSort);
        sortElements(allMobileRows, mobileList, activeSort);
        if (noResultsRow && desktopBody) {
          desktopBody.appendChild(noResultsRow);
        }
        if (noResultsMobile && mobileList) {
          mobileList.appendChild(noResultsMobile);
        }
        updateSortButtons();
        applyFilters();
      });
    }

    sortElements(allDesktopRows, desktopBody, activeSort);
    sortElements(allMobileRows, mobileList, activeSort);
    if (noResultsRow && desktopBody) {
      desktopBody.appendChild(noResultsRow);
    }
    if (noResultsMobile && mobileList) {
      mobileList.appendChild(noResultsMobile);
    }
    updateSortButtons();
    applyFilters();
  }

  function initPasswordToggle() {
    var toggleBtn = document.querySelector('[data-password-toggle]');
    if (!toggleBtn) return;

    toggleBtn.addEventListener('click', function () {
      var input = document.getElementById('user_password');
      if (!(input instanceof HTMLInputElement)) return;
      var showIcon = toggleBtn.querySelector('[data-eye-open]');
      var hideIcon = toggleBtn.querySelector('[data-eye-closed]');
      var reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      toggleBtn.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
      toggleBtn.setAttribute('aria-pressed', reveal ? 'true' : 'false');
      if (showIcon) showIcon.classList.toggle('hidden', reveal);
      if (hideIcon) hideIcon.classList.toggle('hidden', !reveal);
      input.focus();
    });
  }

  initInlineDelete();
  initDirectoryControls();
  initPasswordToggle();
})();
