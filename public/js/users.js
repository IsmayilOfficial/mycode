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
        btn.classList.toggle('dark:bg-slate-900', isActive);
        btn.classList.toggle('text-slate-900', isActive);
        btn.classList.toggle('dark:text-white', isActive);
        btn.classList.toggle('shadow-xs', isActive);
        btn.classList.toggle('text-slate-600', !isActive);
        btn.classList.toggle('dark:text-slate-400', !isActive);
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

  function createSvgIcon(type) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    function addPath(d) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    function addLine(x1, y1, x2, y2) {
      var l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', String(x1));
      l.setAttribute('y1', String(y1));
      l.setAttribute('x2', String(x2));
      l.setAttribute('y2', String(y2));
      svg.appendChild(l);
    }
    function addPolyline(points) {
      var pl = document.createElementNS(ns, 'polyline');
      pl.setAttribute('points', points);
      svg.appendChild(pl);
    }
    function addCircle(cx, cy, r) {
      var c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', String(cx));
      c.setAttribute('cy', String(cy));
      c.setAttribute('r', String(r));
      svg.appendChild(c);
    }
    function addRect(x, y, w, h, rx) {
      var r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      if (rx) r.setAttribute('rx', String(rx));
      svg.appendChild(r);
    }

    if (type === 'voice') {
      addPath('M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z');
      addPath('M19 10v2a7 7 0 0 1-14 0v-2');
      addLine(12, 19, 12, 23);
      addLine(8, 23, 16, 23);
    } else if (type === 'image') {
      addRect(3, 3, 18, 18, 2);
      addCircle(8.5, 8.5, 1.5);
      addPolyline('21 15 16 10 5 21');
    } else if (type === 'code') {
      addPolyline('16 18 22 12 16 6');
      addPolyline('8 6 2 12 8 18');
    } else if (type === 'reply') {
      addPolyline('9 17 4 12 9 7');
      addPath('M20 18v-2a4 4 0 0 0-4-4H4');
    } else if (type === 'reaction') {
      addCircle(12, 12, 10);
      addPath('M8 14s1.5 2 4 2 4-2 4-2');
      addLine(9, 9, 9.01, 9);
      addLine(15, 9, 15.01, 9);
    } else if (type === 'account_created') {
      addPath('M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2');
      addCircle(8.5, 7, 4);
      addLine(20, 8, 20, 14);
      addLine(23, 11, 17, 11);
    } else if (type === 'account_updated') {
      addPath('M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7');
      addPath('M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z');
    } else {
      addPath('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
    }
    return svg;
  }

  function formatModalDate(raw) {
    if (!raw) return '—';
    var normalized = String(raw).indexOf('T') !== -1 ? String(raw) : String(raw).replace(' ', 'T') + 'Z';
    var date = new Date(normalized);
    if (isNaN(date.getTime())) return String(raw);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  function getAvatarInitials(name, username) {
    var src = String(name || username || 'U').trim();
    var parts = src.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }
    return src.slice(0, 2).toUpperCase();
  }

  function getActivityTone(type) {
    if (type === 'voice') return 'bg-indigo-50 text-indigo-600 border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    if (type === 'reply') return 'bg-sky-50 text-sky-600 border-sky-200/70 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30';
    if (type === 'reaction') return 'bg-amber-50 text-amber-700 border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    if (type === 'account_created' || type === 'account_updated') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }

  function initUserDetailModal() {
    var modal = document.getElementById('UserDetailModal');
    if (!modal) return;

    var backdrop = document.getElementById('UserDetailModalBackdrop');
    var closeBtn = document.getElementById('UserModalCloseBtn');
    var footerCloseBtn = document.getElementById('UserModalFooterClose');
    var retryBtn = document.getElementById('UserModalRetryBtn');
    var loadingEl = document.getElementById('UserModalLoading');
    var errorEl = document.getElementById('UserModalError');
    var errorTextEl = document.getElementById('UserModalErrorText');
    var contentEl = document.getElementById('UserModalContent');
    var avatarEl = document.getElementById('UserModalAvatar');
    var titleEl = document.getElementById('UserModalTitle');
    var youEl = document.getElementById('UserModalYou');
    var handleEl = document.getElementById('UserModalHandle');
    var fullLink = document.getElementById('UserModalFullLink');
    var editLink = document.getElementById('UserModalEditLink');
    var filterButtons = modal.querySelectorAll('[data-activity-filter]');
    var activityList = document.getElementById('UserActivityList');
    var activityEmpty = document.getElementById('UserActivityEmpty');
    var activityCount = document.getElementById('UserActivityCount');

    var activeUserId = null;
    var activeFilter = 'all';
    var loadedActivities = [];
    var lastFocused = null;
    var requestSeq = 0;

    function setSectionVisibility(state) {
      if (loadingEl) {
        loadingEl.classList.toggle('hidden', state !== 'loading');
      }
      if (errorEl) {
        errorEl.classList.toggle('hidden', state !== 'error');
        errorEl.classList.toggle('flex', state === 'error');
      }
      if (contentEl) {
        contentEl.classList.toggle('hidden', state !== 'content');
      }
    }

    function updateFilterButtons() {
      for (var i = 0; i < filterButtons.length; i++) {
        var btn = filterButtons[i];
        var filterKey = btn.getAttribute('data-activity-filter');
        var isActive = filterKey === activeFilter;
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        btn.classList.toggle('bg-slate-900', isActive);
        btn.classList.toggle('dark:bg-blue-600', isActive);
        btn.classList.toggle('text-white', isActive);
        btn.classList.toggle('bg-slate-100', !isActive);
        btn.classList.toggle('dark:bg-slate-800', !isActive);
        btn.classList.toggle('text-slate-600', !isActive);
        btn.classList.toggle('dark:text-slate-300', !isActive);
      }
    }

    function renderActivities() {
      if (!activityList || !activityEmpty || !activityCount) return;
      while (activityList.firstChild) {
        activityList.removeChild(activityList.firstChild);
      }

      var filtered = loadedActivities.filter(function (item) {
        return activeFilter === 'all' || item.category === activeFilter;
      });

      activityCount.textContent =
        filtered.length + (filtered.length === 1 ? ' event' : ' events');

      if (filtered.length === 0) {
        activityList.classList.add('hidden');
        activityEmpty.classList.remove('hidden');
        return;
      }

      activityList.classList.remove('hidden');
      activityEmpty.classList.add('hidden');

      for (var i = 0; i < filtered.length; i++) {
        var item = filtered[i];
        var li = document.createElement('li');
        li.className = 'flex items-start gap-3 px-4 py-3';

        var iconWrap = document.createElement('span');
        iconWrap.className =
          'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ' +
          getActivityTone(item.type);
        iconWrap.appendChild(createSvgIcon(item.type));

        var bodyWrap = document.createElement('div');
        bodyWrap.className = 'min-w-0 flex-1 space-y-0.5';

        var topLine = document.createElement('div');
        topLine.className = 'flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3';

        var itemTitle = document.createElement('p');
        itemTitle.className = 'text-sm font-medium text-slate-900 dark:text-white';
        itemTitle.textContent = item.title || 'Activity';

        var timeEl = document.createElement('time');
        timeEl.className = 'shrink-0 text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400';
        timeEl.textContent = formatModalDate(item.timestamp);

        topLine.appendChild(itemTitle);
        topLine.appendChild(timeEl);
        bodyWrap.appendChild(topLine);

        if (item.detail) {
          var detailEl = document.createElement('p');
          detailEl.className = 'text-xs text-slate-600 break-words dark:text-slate-300';
          detailEl.textContent = item.detail;
          bodyWrap.appendChild(detailEl);
        }

        if (item.meta) {
          var metaEl = document.createElement('p');
          metaEl.className = 'text-[11px] font-medium text-slate-400 dark:text-slate-500';
          metaEl.textContent = item.meta;
          bodyWrap.appendChild(metaEl);
        }

        li.appendChild(iconWrap);
        li.appendChild(bodyWrap);
        activityList.appendChild(li);
      }
    }

    function populateDetails(data) {
      var u = data.user || {};
      var stats = data.stats || {};

      if (avatarEl) avatarEl.textContent = getAvatarInitials(u.name, u.username);
      if (titleEl) titleEl.textContent = u.name || u.username || 'User';
      if (handleEl) handleEl.textContent = '@' + (u.username || '');
      if (youEl) youEl.classList.toggle('hidden', !data.isCurrentUser);
      if (fullLink && u.id) fullLink.setAttribute('href', '/users/' + u.id);
      if (editLink && u.id) editLink.setAttribute('href', '/users/' + u.id + '/edit');

      var setText = function (id, value) {
        var el = document.getElementById(id);
        if (el) el.textContent = value;
      };

      setText('UserStatMessages', String(stats.messagesCount || 0));
      setText('UserStatReplies', String(stats.repliesCount || 0));
      setText('UserStatReactions', String(stats.reactionsCount || 0));
      setText('UserStatRooms', String(stats.activeRoomsCount || 0));

      setText('UserDetailName', u.name || '—');
      setText('UserDetailUsername', '@' + (u.username || ''));
      setText('UserDetailId', '#' + (u.id || ''));
      setText('UserDetailCreated', formatModalDate(u.insertedAt));
      setText('UserDetailUpdated', formatModalDate(u.updatedAt));
      setText(
        'UserDetailLastActive',
        data.lastActiveAt ? formatModalDate(data.lastActiveAt) : 'No chat activity yet'
      );

      var roomsList = Array.isArray(stats.activeRooms) ? stats.activeRooms : [];
      setText(
        'UserDetailRooms',
        roomsList.length > 0
          ? roomsList.map(function (r) { return '#' + r; }).join(' · ')
          : 'None yet'
      );

      loadedActivities = Array.isArray(data.activities) ? data.activities : [];
      activeFilter = 'all';
      updateFilterButtons();
      renderActivities();
      setSectionVisibility('content');
    }

    function fetchUserDetails(userId) {
      var seq = ++requestSeq;
      setSectionVisibility('loading');

      fetch('/users/' + encodeURIComponent(String(userId)) + '/details', {
        headers: { Accept: 'application/json' },
      })
        .then(function (res) {
          if (!res.ok) {
            throw new Error(res.status === 404 ? 'User not found.' : 'Request failed (' + res.status + ').');
          }
          return res.json();
        })
        .then(function (data) {
          if (seq !== requestSeq) return;
          populateDetails(data);
        })
        .catch(function (err) {
          if (seq !== requestSeq) return;
          if (errorTextEl) {
            errorTextEl.textContent = err && err.message ? err.message : 'Unable to fetch user details.';
          }
          setSectionVisibility('error');
        });
    }

    function openModalForRow(row) {
      var userId = row.getAttribute('data-user-id');
      if (!userId) return;
      var name = row.getAttribute('data-user-name') || '';
      var username = row.getAttribute('data-user-username') || '';

      closeAllDeleteConfirmations(null);
      activeUserId = userId;
      lastFocused = row;

      if (avatarEl) avatarEl.textContent = getAvatarInitials(name, username);
      if (titleEl) titleEl.textContent = name || username || 'User';
      if (handleEl) handleEl.textContent = '@' + username;
      if (youEl) youEl.classList.add('hidden');
      if (fullLink) fullLink.setAttribute('href', '/users/' + userId);
      if (editLink) editLink.setAttribute('href', '/users/' + userId + '/edit');

      modal.classList.remove('hidden');
      modal.classList.add('flex');
      document.body.classList.add('overflow-hidden');

      if (closeBtn instanceof HTMLElement) {
        closeBtn.focus();
      }
      fetchUserDetails(userId);
    }

    function closeModal() {
      if (modal.classList.contains('hidden')) return;
      requestSeq += 1;
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      document.body.classList.remove('overflow-hidden');
      if (lastFocused instanceof HTMLElement) {
        lastFocused.focus();
      }
      lastFocused = null;
      activeUserId = null;
    }

    document.addEventListener('click', function (event) {
      var target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      var nameTrigger = target.closest('[data-open-user-modal]');
      if (nameTrigger && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
        var triggerRow = nameTrigger.closest('[data-user-item]');
        if (triggerRow) {
          event.preventDefault();
          openModalForRow(triggerRow);
          return;
        }
      }
      if (target.closest('a, button, form, input, [data-delete-group]')) return;
      var row = target.closest('[data-user-item]');
      if (!row) return;
      openModalForRow(row);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        var target = event.target instanceof Element ? event.target : null;
        if (!target || !target.matches('[data-user-item]')) return;
        event.preventDefault();
        openModalForRow(target);
      }
    });

    if (backdrop) backdrop.addEventListener('click', closeModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (footerCloseBtn) footerCloseBtn.addEventListener('click', closeModal);
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        if (activeUserId) fetchUserDetails(activeUserId);
      });
    }

    for (var f = 0; f < filterButtons.length; f++) {
      filterButtons[f].addEventListener('click', function (event) {
        var btn = event.currentTarget;
        if (!(btn instanceof HTMLElement)) return;
        activeFilter = btn.getAttribute('data-activity-filter') || 'all';
        updateFilterButtons();
        renderActivities();
      });
    }
  }

  initInlineDelete();
  initDirectoryControls();
  initUserDetailModal();
})();
