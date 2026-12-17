(function () {
  var userEl = document.getElementById('User');
  var currentRoomEl = document.getElementById('CurrentRoom');
  var messagesRoomHeadingEl = document.getElementById('MessagesRoomHeading');
  var joinRoomHiddenEl = document.getElementById('JoinRoomHidden');
  var exportJsonBtn = document.getElementById('ExportJsonBtn');
  var exportCsvBtn = document.getElementById('ExportCsvBtn');
  var roomListEl = document.getElementById('RoomList');
  var newRoomForm = document.getElementById('NewRoomForm');
  var newRoomInput = document.getElementById('NewRoomInput');
  var inputEl = document.getElementById('NewMessage');
  var typingIndicatorEl = document.getElementById('TypingIndicator');
  var searchEl = document.getElementById('MessageSearch');
  var clearSearchBtn = document.getElementById('ClearSearchBtn');
  var searchStatusEl = document.getElementById('SearchStatus');
  var pinnedPanel = document.getElementById('PinnedPanel');
  var pinnedCountEl = document.getElementById('PinnedCount');
  var togglePinnedBtn = document.getElementById('TogglePinnedBtn');
  var pinnedListEl = document.getElementById('PinnedList');
  var threadPanel = document.getElementById('ThreadPanel');
  var threadReplyCountEl = document.getElementById('ThreadReplyCount');
  var closeThreadBtn = document.getElementById('CloseThreadBtn');
  var threadParentEl = document.getElementById('ThreadParent');
  var threadReplyListEl = document.getElementById('ThreadReplyList');
  var threadReplyForm = document.getElementById('ThreadReplyForm');
  var threadReplyInput = document.getElementById('ThreadReplyInput');
  var messageListEl = document.getElementById('MessageList');
  var userListEl = document.getElementById('UserList');

  var toggleCodeBtn = document.getElementById('ToggleCodeBtn');
  var toggleImageBtn = document.getElementById('ToggleImageBtn');
  var codeComposer = document.getElementById('CodeComposer');
  var codeLangSelect = document.getElementById('CodeLangSelect');
  var codeSnippetInput = document.getElementById('CodeSnippetInput');
  var sendCodeBtn = document.getElementById('SendCodeBtn');
  var cancelCodeBtn = document.getElementById('CancelCodeBtn');

  var imageComposer = document.getElementById('ImageComposer');
  var imageFileInput = document.getElementById('ImageFileInput');
  var imageUrlInput = document.getElementById('ImageUrlInput');
  var imageCaptionInput = document.getElementById('ImageCaptionInput');
  var sendImageBtn = document.getElementById('SendImageBtn');
  var cancelImageBtn = document.getElementById('CancelImageBtn');
  var imageUploadStatus = document.getElementById('ImageUploadStatus');

  if (!userEl || !inputEl || !messageListEl || !userListEl || typeof io !== 'function') return;

  var username = (userEl.textContent || 'Guest').trim() || 'Guest';
  var currentRoom = (currentRoomEl && currentRoomEl.textContent ? currentRoomEl.textContent : 'lobby').trim() || 'lobby';
  var availableRooms = [];

  var socket = io({
    auth: { user: username, room: currentRoom },
  });

  var renderedIds = new Set();
  var roomMessages = [];
  var pinnedMessages = [];
  var pinnedCollapsed = false;
  var activeThreadParentId = null;
  var renderedThreadReplyIds = new Set();
  var pendingQueue = [];
  var activeQuery = '';
  var searchTimer = null;
  var searchSeq = 0;
  var isTyping = false;
  var typingTimer = null;

  function isSafeImageUrl(url) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (/^\/uploads\/chat\/[a-z0-9-]+\.(png|jpg|gif|webp)$/i.test(trimmed)) {
      return true;
    }
    try {
      var parsed = new URL(trimmed, window.location.origin);
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && /^https?:\/\//i.test(trimmed);
    } catch (e) {
      return false;
    }
  }

  function emitTypingStop() {
    if (typingTimer) {
      clearTimeout(typingTimer);
      typingTimer = null;
    }
    if (isTyping) {
      isTyping = false;
      if (socket.connected) {
        socket.emit('typing:stop');
      }
    }
  }

  function renderTypingUsers(users) {
    if (!typingIndicatorEl) return;
    if (!Array.isArray(users)) {
      typingIndicatorEl.classList.add('hidden');
      typingIndicatorEl.textContent = '';
      return;
    }
    var others = users.filter(function (name) {
      return typeof name === 'string' && name.trim() !== '' && name !== username;
    });
    if (others.length === 0) {
      typingIndicatorEl.classList.add('hidden');
      typingIndicatorEl.textContent = '';
      return;
    }
    typingIndicatorEl.classList.remove('hidden');
    if (others.length === 1) {
      typingIndicatorEl.textContent = others[0] + ' is typing...';
    } else if (others.length === 2) {
      typingIndicatorEl.textContent = others[0] + ' and ' + others[1] + ' are typing...';
    } else {
      typingIndicatorEl.textContent =
        others[0] + ', ' + others[1] + ' and ' + (others.length - 2) + ' other' + (others.length - 2 === 1 ? '' : 's') + ' are typing...';
    }
  }

  function matchesActiveQuery(msg) {
    if (!activeQuery) return true;
    var needle = activeQuery.toLowerCase();
    return (
      String(msg.user || '').toLowerCase().indexOf(needle) !== -1 ||
      String(msg.body || '').toLowerCase().indexOf(needle) !== -1 ||
      String(msg.codeLang || '').toLowerCase().indexOf(needle) !== -1
    );
  }

  function createCodeBlockElement(codeText, lang) {
    var wrapper = document.createElement('div');
    wrapper.className = 'panel panel-default';

    var heading = document.createElement('div');
    heading.className = 'panel-heading clearfix';

    var langLabel = document.createElement('span');
    langLabel.className = 'label label-default';
    langLabel.textContent = lang || 'plaintext';
    heading.appendChild(langLabel);

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-default btn-xs pull-right';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', function () {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(codeText).then(function () {
          copyBtn.textContent = 'Copied!';
          setTimeout(function () {
            copyBtn.textContent = 'Copy';
          }, 1500);
        });
      }
    });
    heading.appendChild(copyBtn);

    var pre = document.createElement('pre');
    var code = document.createElement('code');
    code.textContent = codeText;
    pre.appendChild(code);

    wrapper.appendChild(heading);
    wrapper.appendChild(pre);
    return wrapper;
  }

  function renderRichText(container, bodyText) {
    var pattern = /```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```/g;
    var lastIndex = 0;
    var match;
    var hasBlocks = false;

    while ((match = pattern.exec(bodyText)) !== null) {
      hasBlocks = true;
      if (match.index > lastIndex) {
        var beforeText = bodyText.slice(lastIndex, match.index);
        if (beforeText.trim() !== '') {
          var pBefore = document.createElement('span');
          pBefore.textContent = beforeText;
          container.appendChild(pBefore);
        }
      }
      var lang = match[1] || 'plaintext';
      var snippet = match[2] || '';
      container.appendChild(createCodeBlockElement(snippet, lang));
      lastIndex = pattern.lastIndex;
    }

    if (!hasBlocks) {
      container.appendChild(document.createTextNode(bodyText + ' '));
    } else if (lastIndex < bodyText.length) {
      var afterText = bodyText.slice(lastIndex);
      if (afterText.trim() !== '') {
        var pAfter = document.createElement('span');
        pAfter.textContent = afterText;
        container.appendChild(pAfter);
      }
    }
  }

  function formatPinnedPreview(msg) {
    var body = String(msg.body || '').trim();
    if (msg.messageType === 'code') {
      var snippet = body.replace(/\s+/g, ' ').slice(0, 100);
      return '[Code: ' + (msg.codeLang || 'plaintext') + '] ' + snippet + (body.length > 100 ? '...' : '');
    }
    if (msg.messageType === 'image') {
      return '[Image]' + (body ? ' ' + body.slice(0, 100) + (body.length > 100 ? '...' : '') : '');
    }
    return body.length > 140 ? body.slice(0, 140) + '...' : body;
  }

  function jumpToMessage(msg) {
    if (!msg || typeof msg.id !== 'number') return;
    upsertRoomMessage(msg);
    if (activeQuery && !matchesActiveQuery(msg)) {
      if (searchTimer) clearTimeout(searchTimer);
      if (searchEl) searchEl.value = '';
      applyLocalFilter('');
    } else if (!messageListEl.querySelector('li[data-message-id="' + String(msg.id) + '"]')) {
      renderFilteredList(activeQuery ? roomMessages.filter(matchesActiveQuery) : roomMessages);
    }
    var targetLi = messageListEl.querySelector('li[data-message-id="' + String(msg.id) + '"]');
    if (targetLi && typeof targetLi.scrollIntoView === 'function') {
      targetLi.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function renderPinnedMessages(list) {
    pinnedMessages = Array.isArray(list) ? list : [];
    if (!pinnedPanel || !pinnedListEl) return;

    if (pinnedCountEl) {
      pinnedCountEl.textContent = String(pinnedMessages.length);
    }

    if (pinnedMessages.length === 0) {
      pinnedPanel.classList.add('hidden');
      pinnedListEl.innerHTML = '';
      return;
    }

    pinnedPanel.classList.remove('hidden');
    if (togglePinnedBtn) {
      togglePinnedBtn.textContent = pinnedCollapsed ? 'Show' : 'Hide';
    }
    pinnedListEl.classList.toggle('hidden', pinnedCollapsed);
    pinnedListEl.innerHTML = '';

    if (pinnedCollapsed) return;

    pinnedMessages.forEach(function (msg) {
      var li = document.createElement('li');
      li.className = 'list-group-item clearfix';
      li.setAttribute('data-pinned-id', String(msg.id));

      var actions = document.createElement('span');
      actions.className = 'pull-right btn-group btn-group-xs';

      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'btn btn-default btn-xs';
      jumpBtn.textContent = 'Jump';
      jumpBtn.addEventListener('click', function () {
        jumpToMessage(msg);
      });
      actions.appendChild(jumpBtn);

      var unpinBtn = document.createElement('button');
      unpinBtn.type = 'button';
      unpinBtn.className = 'btn btn-warning btn-xs';
      unpinBtn.textContent = 'Unpin';
      unpinBtn.addEventListener('click', function () {
        if (socket.connected) {
          socket.emit('pin:toggle', { messageId: msg.id });
        }
      });
      actions.appendChild(unpinBtn);
      li.appendChild(actions);

      var content = document.createElement('div');
      var author = document.createElement('strong');
      author.textContent = msg.user + ': ';
      content.appendChild(author);

      var preview = document.createElement('span');
      preview.textContent = formatPinnedPreview(msg);
      content.appendChild(preview);

      var meta = document.createElement('div');
      meta.className = 'small text-muted';
      meta.textContent =
        'Pinned by ' + (msg.pinnedBy || 'Guest') + (msg.timestamp ? ' · ' + msg.timestamp : '');
      content.appendChild(meta);

      li.appendChild(content);
      pinnedListEl.appendChild(li);
    });
  }

  function updateMessagePinUi(li, msg) {
    if (!li || !msg) return;
    var isPinned = Boolean(msg.isPinned);
    li.classList.toggle('bg-warning', isPinned);

    var badge = li.querySelector('.pin-badge');
    if (badge) {
      badge.classList.toggle('hidden', !isPinned);
      badge.textContent = msg.pinnedBy ? 'Pinned by ' + msg.pinnedBy : 'Pinned';
    }

    var pinBtn = li.querySelector('.pin-toggle-btn');
    if (pinBtn) {
      pinBtn.className = isPinned ? 'btn btn-warning btn-xs pin-toggle-btn' : 'btn btn-default btn-xs pin-toggle-btn';
      pinBtn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
      pinBtn.setAttribute('title', isPinned ? 'Unpin message' : 'Pin message');
      var labelSpan = pinBtn.querySelector('.pin-btn-label');
      if (labelSpan) {
        labelSpan.textContent = isPinned ? 'Unpin' : 'Pin';
      }
    }
  }

  function formatReplyLabel(count) {
    if (!count || count <= 0) return 'Reply';
    return count === 1 ? '1 reply' : String(count) + ' replies';
  }

  function updateMessageReplyUi(li, replyCount) {
    if (!li) return;
    var btn = li.querySelector('.thread-reply-btn');
    if (!btn) return;
    var label = btn.querySelector('.thread-btn-label');
    if (label) {
      label.textContent = formatReplyLabel(replyCount);
    }
    btn.className = replyCount > 0 ? 'btn btn-info btn-xs thread-reply-btn' : 'btn btn-default btn-xs thread-reply-btn';
  }

  function renderThreadParent(msg) {
    if (!threadParentEl) return;
    threadParentEl.innerHTML = '';
    if (!msg) {
      var loadingP = document.createElement('p');
      loadingP.className = 'text-muted small';
      loadingP.textContent = 'Loading thread...';
      threadParentEl.appendChild(loadingP);
      return;
    }

    var header = document.createElement('div');
    var strong = document.createElement('strong');
    strong.textContent = msg.user + ' ';
    header.appendChild(strong);

    var small = document.createElement('small');
    small.className = 'text-muted';
    small.textContent = '(' + (msg.timestamp || '') + ')';
    header.appendChild(small);
    threadParentEl.appendChild(header);

    var contentDiv = document.createElement('div');
    if (msg.messageType === 'code') {
      contentDiv.appendChild(createCodeBlockElement(msg.body || '', msg.codeLang || 'plaintext'));
    } else if (msg.messageType === 'image' && isSafeImageUrl(msg.imageUrl)) {
      if (msg.body) {
        var cap = document.createElement('p');
        cap.textContent = msg.body;
        contentDiv.appendChild(cap);
      }
      var img = document.createElement('img');
      img.setAttribute('src', msg.imageUrl);
      img.setAttribute('alt', msg.body || 'Shared image from ' + msg.user);
      img.className = 'img-responsive img-thumbnail';
      contentDiv.appendChild(img);
    } else {
      renderRichText(contentDiv, msg.body || '');
    }
    threadParentEl.appendChild(contentDiv);
  }

  function appendThreadReply(reply) {
    if (!threadReplyListEl || !reply || typeof reply.id !== 'number') return;
    if (renderedThreadReplyIds.has(reply.id)) return;
    renderedThreadReplyIds.add(reply.id);

    var emptyEl = threadReplyListEl.querySelector('.thread-empty-state');
    if (emptyEl && emptyEl.parentNode) {
      emptyEl.parentNode.removeChild(emptyEl);
    }

    var li = document.createElement('li');
    li.className = 'list-group-item';
    li.setAttribute('data-reply-id', String(reply.id));

    var meta = document.createElement('div');
    var author = document.createElement('strong');
    author.textContent = reply.user + ' ';
    meta.appendChild(author);

    var ts = document.createElement('small');
    ts.className = 'text-muted';
    ts.textContent = '(' + (reply.timestamp || '') + ')';
    meta.appendChild(ts);
    li.appendChild(meta);

    var bodyDiv = document.createElement('div');
    renderRichText(bodyDiv, reply.body || '');
    li.appendChild(bodyDiv);

    threadReplyListEl.appendChild(li);
  }

  function renderThreadReplies(replies) {
    if (!threadReplyListEl) return;
    renderedThreadReplyIds.clear();
    threadReplyListEl.innerHTML = '';

    var list = Array.isArray(replies) ? replies : [];
    if (threadReplyCountEl) {
      threadReplyCountEl.textContent = String(list.length);
    }

    if (list.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'list-group-item text-muted small thread-empty-state';
      emptyLi.textContent = 'No replies yet. Start the thread below.';
      threadReplyListEl.appendChild(emptyLi);
      return;
    }

    list.forEach(appendThreadReply);
  }

  function closeThreadPanel() {
    activeThreadParentId = null;
    renderedThreadReplyIds.clear();
    if (threadPanel) threadPanel.classList.add('hidden');
    if (threadParentEl) threadParentEl.innerHTML = '';
    if (threadReplyListEl) threadReplyListEl.innerHTML = '';
    if (threadReplyCountEl) threadReplyCountEl.textContent = '0';
    if (threadReplyInput) threadReplyInput.value = '';
  }

  function openThread(messageId) {
    if (!threadPanel || typeof messageId !== 'number') return;
    activeThreadParentId = messageId;
    threadPanel.classList.remove('hidden');

    var cached = null;
    for (var i = 0; i < roomMessages.length; i++) {
      if (roomMessages[i].id === messageId) {
        cached = roomMessages[i];
        break;
      }
    }
    renderThreadParent(cached);
    renderThreadReplies([]);

    if (socket.connected) {
      socket.emit('thread:open', { messageId: messageId });
    } else {
      fetch('/api/chat/messages/' + String(messageId) + '/thread?room=' + encodeURIComponent(currentRoom), {
        headers: { Accept: 'application/json' },
      })
        .then(function (res) {
          if (!res.ok) throw new Error('Failed to load thread');
          return res.json();
        })
        .then(function (data) {
          if (activeThreadParentId !== messageId) return;
          if (data.parent) renderThreadParent(data.parent);
          renderThreadReplies(data.replies || []);
        })
        .catch(function () {
          // Wait for socket reconnect if offline
        });
    }

    if (threadReplyInput) {
      threadReplyInput.focus();
    }
  }

  function appendMessage(msg) {
    if (!msg || typeof msg.id !== 'number') return;
    if (msg.room && msg.room !== currentRoom) return;
    if (!matchesActiveQuery(msg)) return;
    if (renderedIds.has(msg.id)) return;
    renderedIds.add(msg.id);

    var li = document.createElement('li');
    li.setAttribute('data-message-id', String(msg.id));
    if (msg.isPinned) {
      li.className = 'bg-warning';
    }

    var strong = document.createElement('strong');
    strong.textContent = msg.user + ': ';
    li.appendChild(strong);

    var small = document.createElement('small');
    small.className = 'text-muted';
    small.textContent = '(' + msg.timestamp + ')';

    var pinBadge = document.createElement('span');
    pinBadge.className = msg.isPinned ? 'label label-warning pin-badge' : 'label label-warning pin-badge hidden';
    pinBadge.textContent = msg.pinnedBy ? 'Pinned by ' + msg.pinnedBy : 'Pinned';

    if (msg.messageType === 'code') {
      li.appendChild(small);
      li.appendChild(document.createTextNode(' '));
      li.appendChild(pinBadge);
      li.appendChild(createCodeBlockElement(msg.body || '', msg.codeLang || 'plaintext'));
    } else if (msg.messageType === 'image' && isSafeImageUrl(msg.imageUrl)) {
      if (msg.body) {
        var caption = document.createElement('span');
        caption.textContent = msg.body + ' ';
        li.appendChild(caption);
      }
      li.appendChild(small);
      li.appendChild(document.createTextNode(' '));
      li.appendChild(pinBadge);
      var imgDiv = document.createElement('div');
      var img = document.createElement('img');
      img.setAttribute('src', msg.imageUrl);
      img.setAttribute('alt', msg.body || 'Shared image from ' + msg.user);
      img.className = 'img-responsive img-thumbnail';
      imgDiv.appendChild(img);
      li.appendChild(imgDiv);
    } else {
      renderRichText(li, msg.body || '');
      li.appendChild(small);
      li.appendChild(document.createTextNode(' '));
      li.appendChild(pinBadge);
    }

    var toolbar = document.createElement('div');
    toolbar.className = 'btn-toolbar';

    var reactionBar = document.createElement('div');
    reactionBar.className = 'btn-group btn-group-xs reaction-bar';
    reactionBar.setAttribute('role', 'group');
    reactionBar.setAttribute('aria-label', 'Message reactions');
    renderReactionBar(reactionBar, msg.id, msg.reactions || []);
    toolbar.appendChild(reactionBar);

    var pinGroup = document.createElement('div');
    pinGroup.className = 'btn-group btn-group-xs';
    var pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = msg.isPinned ? 'btn btn-warning btn-xs pin-toggle-btn' : 'btn btn-default btn-xs pin-toggle-btn';
    pinBtn.setAttribute('aria-pressed', msg.isPinned ? 'true' : 'false');
    pinBtn.setAttribute('title', msg.isPinned ? 'Unpin message' : 'Pin message');

    var pinIcon = document.createElement('span');
    pinIcon.className = 'glyphicon glyphicon-pushpin';
    pinIcon.setAttribute('aria-hidden', 'true');
    pinBtn.appendChild(pinIcon);
    pinBtn.appendChild(document.createTextNode(' '));

    var pinLabel = document.createElement('span');
    pinLabel.className = 'pin-btn-label';
    pinLabel.textContent = msg.isPinned ? 'Unpin' : 'Pin';
    pinBtn.appendChild(pinLabel);

    pinBtn.addEventListener('click', function () {
      if (socket.connected) {
        socket.emit('pin:toggle', { messageId: msg.id });
      }
    });
    pinGroup.appendChild(pinBtn);

    var replyCount = typeof msg.replyCount === 'number' ? msg.replyCount : 0;
    var replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = replyCount > 0 ? 'btn btn-info btn-xs thread-reply-btn' : 'btn btn-default btn-xs thread-reply-btn';
    replyBtn.setAttribute('title', 'Open thread replies');

    var replyIcon = document.createElement('span');
    replyIcon.className = 'glyphicon glyphicon-comment';
    replyIcon.setAttribute('aria-hidden', 'true');
    replyBtn.appendChild(replyIcon);
    replyBtn.appendChild(document.createTextNode(' '));

    var replyLabel = document.createElement('span');
    replyLabel.className = 'thread-btn-label';
    replyLabel.textContent = formatReplyLabel(replyCount);
    replyBtn.appendChild(replyLabel);

    replyBtn.addEventListener('click', function () {
      openThread(msg.id);
    });
    pinGroup.appendChild(replyBtn);

    toolbar.appendChild(pinGroup);

    li.appendChild(toolbar);

    messageListEl.appendChild(li);
  }

  var ALLOWED_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '🚀'];

  function renderReactionBar(container, messageId, reactions) {
    container.innerHTML = '';
    var reactionMap = {};
    if (Array.isArray(reactions)) {
      reactions.forEach(function (r) {
        if (r && typeof r.emoji === 'string') {
          reactionMap[r.emoji] = r;
        }
      });
    }

    ALLOWED_EMOJIS.forEach(function (emoji) {
      var info = reactionMap[emoji];
      var count = info && typeof info.count === 'number' ? info.count : 0;
      var users = info && Array.isArray(info.users) ? info.users : [];
      var reactedByMe = users.indexOf(username) !== -1;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = reactedByMe ? 'btn btn-info btn-xs' : 'btn btn-default btn-xs';
      btn.textContent = count > 0 ? emoji + ' ' + count : emoji;
      if (users.length > 0) {
        btn.setAttribute('title', 'Reacted by: ' + users.join(', '));
      } else {
        btn.setAttribute('title', 'React with ' + emoji);
      }
      btn.addEventListener('click', function () {
        if (socket.connected) {
          socket.emit('reaction:toggle', { messageId: messageId, emoji: emoji });
        }
      });
      container.appendChild(btn);
    });
  }

  function upsertRoomMessage(msg) {
    if (!msg || typeof msg.id !== 'number') return;
    if (msg.room && msg.room !== currentRoom) return;
    for (var i = 0; i < roomMessages.length; i++) {
      if (roomMessages[i].id === msg.id) {
        roomMessages[i] = msg;
        return;
      }
    }
    roomMessages.push(msg);
    roomMessages.sort(function (a, b) {
      return a.id - b.id;
    });
  }

  function renderFilteredList(messages) {
    renderedIds.clear();
    messageListEl.innerHTML = '';
    if (!Array.isArray(messages) || messages.length === 0) {
      if (activeQuery) {
        var emptyLi = document.createElement('li');
        emptyLi.className = 'text-muted search-empty-state';
        emptyLi.textContent = 'No messages match "' + activeQuery + '" in #' + currentRoom + '.';
        messageListEl.appendChild(emptyLi);
      }
      return;
    }
    messages.forEach(appendMessage);
  }

  function replaceMessages(messages) {
    roomMessages = [];
    if (Array.isArray(messages)) {
      messages.forEach(upsertRoomMessage);
    }
    renderFilteredList(
      activeQuery ? roomMessages.filter(matchesActiveQuery) : roomMessages
    );
  }

  function updateSearchStatus(count) {
    if (clearSearchBtn) {
      clearSearchBtn.disabled = activeQuery === '';
    }
    if (!searchStatusEl) return;
    if (!activeQuery) {
      searchStatusEl.classList.add('hidden');
      searchStatusEl.textContent = '';
      return;
    }
    searchStatusEl.classList.remove('hidden');
    searchStatusEl.textContent =
      'Showing ' +
      count +
      ' of ' +
      roomMessages.length +
      ' message' +
      (roomMessages.length === 1 ? '' : 's') +
      ' in #' +
      currentRoom +
      ' for "' +
      activeQuery +
      '"';
  }

  function applyLocalFilter(query) {
    activeQuery = (query || '').trim();
    var filtered = activeQuery ? roomMessages.filter(matchesActiveQuery) : roomMessages;
    renderFilteredList(filtered);
    updateSearchStatus(filtered.length);
  }

  function updateRoomUi(room) {
    currentRoom = room;
    if (currentRoomEl) currentRoomEl.textContent = room;
    if (messagesRoomHeadingEl) messagesRoomHeadingEl.textContent = room;
    if (joinRoomHiddenEl) joinRoomHiddenEl.value = room;
    if (searchEl) {
      searchEl.setAttribute('placeholder', 'Filter messages in #' + room + '...');
    }
    if (exportJsonBtn) {
      exportJsonBtn.setAttribute('href', '/api/chat/export?format=json&room=' + encodeURIComponent(room));
      exportJsonBtn.setAttribute('download', 'chat-messages-' + room + '.json');
    }
    if (exportCsvBtn) {
      exportCsvBtn.setAttribute('href', '/api/chat/export?format=csv&room=' + encodeURIComponent(room));
      exportCsvBtn.setAttribute('download', 'chat-messages-' + room + '.csv');
    }
    if (window.history && typeof window.history.replaceState === 'function') {
      var nextUrl =
        '/chat?user=' + encodeURIComponent(username) + '&room=' + encodeURIComponent(room);
      window.history.replaceState(null, '', nextUrl);
    }
    renderTypingUsers([]);
    renderRooms(availableRooms);
  }

  function renderRooms(rooms) {
    if (!roomListEl || !Array.isArray(rooms) || rooms.length === 0) return;
    availableRooms = rooms;
    roomListEl.innerHTML = '';
    rooms.forEach(function (roomName) {
      var li = document.createElement('li');
      if (roomName === currentRoom) {
        li.className = 'active';
      }
      var link = document.createElement('a');
      link.setAttribute(
        'href',
        '/chat?user=' + encodeURIComponent(username) + '&room=' + encodeURIComponent(roomName)
      );
      link.setAttribute('data-room', roomName);
      link.textContent = '#' + roomName;
      link.addEventListener('click', function (e) {
        e.preventDefault();
        switchRoom(roomName);
      });
      li.appendChild(link);
      roomListEl.appendChild(li);
    });
  }

  function switchRoom(targetRoom) {
    var trimmed = (targetRoom || '').trim();
    if (!trimmed || trimmed === currentRoom) return;
    emitTypingStop();
    if (searchTimer) clearTimeout(searchTimer);
    activeQuery = '';
    if (searchEl) searchEl.value = '';
    updateSearchStatus(0);
    renderPinnedMessages([]);
    closeThreadPanel();
    socket.emit('room:join', { room: trimmed });
  }

  function runSearch(query) {
    applyLocalFilter(query);
    if (!activeQuery) return;
    var requestSeq = ++searchSeq;
    var url =
      '/api/chat/messages?q=' +
      encodeURIComponent(activeQuery) +
      '&room=' +
      encodeURIComponent(currentRoom);

    fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Search request failed');
        return res.json();
      })
      .then(function (data) {
        if (requestSeq !== searchSeq || !activeQuery) return;
        var list = Array.isArray(data.messages) ? data.messages : [];
        list.forEach(upsertRoomMessage);
        var filtered = roomMessages.filter(matchesActiveQuery);
        renderFilteredList(filtered);
        updateSearchStatus(filtered.length);
      })
      .catch(function () {
        // Local filter remains active if background persistence query fails
      });
  }

  function renderUsers(users) {
    userListEl.innerHTML = '';
    if (!users || users.length === 0) {
      var empty = document.createElement('li');
      empty.textContent = 'No users online in #' + currentRoom;
      userListEl.appendChild(empty);
      return;
    }
    users.forEach(function (entry) {
      var li = document.createElement('li');
      li.textContent = entry.user + ' (online since ' + entry.onlineAt + ')';
      userListEl.appendChild(li);
    });
  }

  function sendPayload(payload) {
    emitTypingStop();
    if (socket.connected) {
      socket.emit('chat:message', payload);
    } else {
      pendingQueue.push({ payload: payload, room: currentRoom });
    }
  }

  socket.on('connect', function () {
    socket.auth = { user: username, room: currentRoom };
    while (pendingQueue.length > 0 && socket.connected) {
      var nextItem = pendingQueue.shift();
      if (nextItem && nextItem.room === currentRoom) {
        socket.emit('chat:message', nextItem.payload);
      }
    }
    if (activeThreadParentId !== null && socket.connected) {
      socket.emit('thread:open', { messageId: activeThreadParentId });
    }
  });

  socket.on('room:joined', function (payload) {
    if (!payload || typeof payload.room !== 'string') return;
    updateRoomUi(payload.room);
  });

  socket.on('rooms:state', function (rooms) {
    renderRooms(rooms);
  });

  socket.on('chat:history', function (payload) {
    if (!payload || payload.room !== currentRoom) return;
    renderPinnedMessages(Array.isArray(payload.pinnedMessages) ? payload.pinnedMessages : []);
    replaceMessages(Array.isArray(payload.messages) ? payload.messages : []);
    if (activeQuery) {
      updateSearchStatus(renderedIds.size);
    }
  });

  socket.on('chat:message', function (message) {
    upsertRoomMessage(message);
    if (activeQuery && message && message.room === currentRoom && matchesActiveQuery(message)) {
      var emptyPlaceholder = messageListEl.querySelector('.search-empty-state');
      if (emptyPlaceholder && emptyPlaceholder.parentNode) {
        emptyPlaceholder.parentNode.removeChild(emptyPlaceholder);
      }
    }
    appendMessage(message);
    if (activeQuery && message && message.room === currentRoom) {
      updateSearchStatus(renderedIds.size);
    }
  });

  socket.on('reaction:updated', function (payload) {
    if (!payload || payload.room !== currentRoom || typeof payload.messageId !== 'number') return;
    for (var i = 0; i < roomMessages.length; i++) {
      if (roomMessages[i].id === payload.messageId) {
        roomMessages[i].reactions = payload.reactions || [];
        break;
      }
    }
    var li = messageListEl.querySelector('li[data-message-id="' + String(payload.messageId) + '"]');
    if (!li) return;
    var bar = li.querySelector('.reaction-bar');
    if (bar) {
      renderReactionBar(bar, payload.messageId, payload.reactions || []);
    }
  });

  socket.on('pin:updated', function (payload) {
    if (!payload || payload.room !== currentRoom || typeof payload.messageId !== 'number') return;
    var updatedMsg = payload.message && typeof payload.message === 'object' ? payload.message : null;
    if (updatedMsg) {
      for (var i = 0; i < roomMessages.length; i++) {
        if (roomMessages[i].id === payload.messageId) {
          roomMessages[i] = updatedMsg;
          break;
        }
      }
    } else {
      for (var j = 0; j < roomMessages.length; j++) {
        if (roomMessages[j].id === payload.messageId) {
          roomMessages[j].isPinned = Boolean(payload.isPinned);
          roomMessages[j].pinnedBy = payload.pinnedBy || null;
          roomMessages[j].pinnedAt = payload.pinnedAt || null;
          updatedMsg = roomMessages[j];
          break;
        }
      }
    }

    if (Array.isArray(payload.pinnedMessages)) {
      renderPinnedMessages(payload.pinnedMessages);
    }

    var li = messageListEl.querySelector('li[data-message-id="' + String(payload.messageId) + '"]');
    if (li && updatedMsg) {
      updateMessagePinUi(li, updatedMsg);
    }
  });

  socket.on('thread:history', function (payload) {
    if (!payload || payload.room !== currentRoom || payload.parentId !== activeThreadParentId) return;
    if (payload.parent) {
      upsertRoomMessage(payload.parent);
      renderThreadParent(payload.parent);
    }
    renderThreadReplies(Array.isArray(payload.replies) ? payload.replies : []);
  });

  socket.on('thread:reply_created', function (payload) {
    if (!payload || payload.room !== currentRoom || typeof payload.parentId !== 'number') return;
    var nextCount = typeof payload.replyCount === 'number' ? payload.replyCount : 0;
    for (var i = 0; i < roomMessages.length; i++) {
      if (roomMessages[i].id === payload.parentId) {
        roomMessages[i].replyCount = nextCount;
        roomMessages[i].lastReplyAt = payload.lastReplyAt || null;
        break;
      }
    }
    var li = messageListEl.querySelector('li[data-message-id="' + String(payload.parentId) + '"]');
    if (li) {
      updateMessageReplyUi(li, nextCount);
    }
    if (activeThreadParentId === payload.parentId && payload.reply) {
      appendThreadReply(payload.reply);
      if (threadReplyCountEl) {
        threadReplyCountEl.textContent = String(nextCount || renderedThreadReplyIds.size);
      }
    }
  });

  socket.on('presence:state', function (payload) {
    if (!payload || payload.room !== currentRoom) return;
    renderUsers(payload.users);
  });

  socket.on('typing:state', function (payload) {
    if (!payload || payload.room !== currentRoom) return;
    renderTypingUsers(payload.users);
  });

  inputEl.addEventListener('input', function () {
    if (inputEl.value.trim() === '') {
      emitTypingStop();
      return;
    }
    if (!isTyping) {
      isTyping = true;
      if (socket.connected) {
        socket.emit('typing:start');
      }
    }
    if (typingTimer) clearTimeout(typingTimer);
    typingTimer = setTimeout(function () {
      emitTypingStop();
    }, 2000);
  });

  inputEl.addEventListener('blur', function () {
    emitTypingStop();
  });

  inputEl.addEventListener('keypress', function (e) {
    if (e.key === 'Enter' && inputEl.value.trim() !== '') {
      sendPayload({ body: inputEl.value.trim(), messageType: 'text', room: currentRoom });
      inputEl.value = '';
    }
  });

  if (toggleCodeBtn && codeComposer) {
    toggleCodeBtn.addEventListener('click', function () {
      if (imageComposer) imageComposer.classList.add('hidden');
      codeComposer.classList.toggle('hidden');
    });
  }

  if (cancelCodeBtn && codeComposer) {
    cancelCodeBtn.addEventListener('click', function () {
      codeComposer.classList.add('hidden');
    });
  }

  if (sendCodeBtn && codeSnippetInput && codeLangSelect) {
    sendCodeBtn.addEventListener('click', function () {
      var codeText = codeSnippetInput.value;
      if (!codeText.trim()) return;
      sendPayload({
        body: codeText,
        messageType: 'code',
        codeLang: codeLangSelect.value,
        room: currentRoom,
      });
      codeSnippetInput.value = '';
      if (codeComposer) codeComposer.classList.add('hidden');
    });
  }

  if (toggleImageBtn && imageComposer) {
    toggleImageBtn.addEventListener('click', function () {
      if (codeComposer) codeComposer.classList.add('hidden');
      imageComposer.classList.toggle('hidden');
      if (imageUploadStatus) imageUploadStatus.textContent = '';
    });
  }

  if (cancelImageBtn && imageComposer) {
    cancelImageBtn.addEventListener('click', function () {
      imageComposer.classList.add('hidden');
      if (imageUploadStatus) imageUploadStatus.textContent = '';
    });
  }

  if (sendImageBtn) {
    sendImageBtn.addEventListener('click', function () {
      var file = imageFileInput && imageFileInput.files && imageFileInput.files[0];
      var urlValue = imageUrlInput ? imageUrlInput.value.trim() : '';
      var caption = imageCaptionInput ? imageCaptionInput.value.trim() : '';

      if (file) {
        if (file.size > 2 * 1024 * 1024) {
          if (imageUploadStatus) imageUploadStatus.textContent = 'Image must be 2 MB or smaller.';
          return;
        }
        if (imageUploadStatus) imageUploadStatus.textContent = 'Uploading...';
        fetch('/api/chat/images', {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        })
          .then(function (res) {
            return res.json().then(function (data) {
              if (!res.ok) throw new Error(data.error || 'Upload failed');
              return data;
            });
          })
          .then(function (data) {
            sendPayload({
              body: caption,
              messageType: 'image',
              imageUrl: data.url,
              room: currentRoom,
            });
            if (imageFileInput) imageFileInput.value = '';
            if (imageUrlInput) imageUrlInput.value = '';
            if (imageCaptionInput) imageCaptionInput.value = '';
            if (imageUploadStatus) imageUploadStatus.textContent = '';
            if (imageComposer) imageComposer.classList.add('hidden');
          })
          .catch(function (err) {
            if (imageUploadStatus) imageUploadStatus.textContent = err.message || 'Upload failed.';
          });
        return;
      }

      if (urlValue) {
        if (!isSafeImageUrl(urlValue)) {
          if (imageUploadStatus) imageUploadStatus.textContent = 'Enter a valid http:// or https:// image URL.';
          return;
        }
        sendPayload({
          body: caption,
          messageType: 'image',
          imageUrl: urlValue,
          room: currentRoom,
        });
        if (imageUrlInput) imageUrlInput.value = '';
        if (imageCaptionInput) imageCaptionInput.value = '';
        if (imageUploadStatus) imageUploadStatus.textContent = '';
        if (imageComposer) imageComposer.classList.add('hidden');
      } else if (imageUploadStatus) {
        imageUploadStatus.textContent = 'Select an image file or enter an image URL.';
      }
    });
  }

  if (roomListEl) {
    var existingLinks = roomListEl.querySelectorAll('a[data-room]');
    var initialRooms = [];
    existingLinks.forEach(function (link) {
      var r = link.getAttribute('data-room');
      if (r) initialRooms.push(r);
      link.addEventListener('click', function (e) {
        e.preventDefault();
        if (r) switchRoom(r);
      });
    });
    availableRooms = initialRooms;
  }

  if (newRoomForm && newRoomInput) {
    newRoomForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var raw = newRoomInput.value.trim();
      if (raw) {
        switchRoom(raw);
        newRoomInput.value = '';
      }
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', function () {
      var value = searchEl.value;
      applyLocalFilter(value);
      if (searchTimer) clearTimeout(searchTimer);
      if (value.trim() !== '') {
        searchTimer = setTimeout(function () {
          runSearch(value);
        }, 200);
      }
    });

    searchEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (searchTimer) clearTimeout(searchTimer);
        runSearch(searchEl.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (searchTimer) clearTimeout(searchTimer);
        searchEl.value = '';
        applyLocalFilter('');
      }
    });
  }

  if (togglePinnedBtn) {
    togglePinnedBtn.addEventListener('click', function () {
      pinnedCollapsed = !pinnedCollapsed;
      renderPinnedMessages(pinnedMessages);
    });
  }

  if (closeThreadBtn) {
    closeThreadBtn.addEventListener('click', function () {
      closeThreadPanel();
    });
  }

  if (threadReplyForm && threadReplyInput) {
    threadReplyForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (activeThreadParentId === null) return;
      var body = threadReplyInput.value.trim();
      if (!body) return;
      if (socket.connected) {
        socket.emit('thread:reply', {
          parentId: activeThreadParentId,
          body: body,
        });
        threadReplyInput.value = '';
      }
    });
  }

  if (clearSearchBtn && searchEl) {
    clearSearchBtn.addEventListener('click', function () {
      if (searchTimer) clearTimeout(searchTimer);
      searchEl.value = '';
      applyLocalFilter('');
      searchEl.focus();
    });
  }
})();
