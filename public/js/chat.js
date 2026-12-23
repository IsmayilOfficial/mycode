(function () {
  var chatAppEl = document.getElementById('ChatApp');
  var userEl = document.getElementById('User');
  var currentRoomEl = document.getElementById('CurrentRoom');
  var ownerTagEl = document.getElementById('OwnerTag');
  var messagesRoomHeadingEl = document.getElementById('MessagesRoomHeading');
  var onlineCountBadgeEl = document.getElementById('OnlineCountBadge');
  var joinRoomHiddenEl = document.getElementById('JoinRoomHidden');
  var exportJsonBtn = document.getElementById('ExportJsonBtn');
  var exportCsvBtn = document.getElementById('ExportCsvBtn');
  var roomListEl = document.getElementById('RoomList');
  var newRoomForm = document.getElementById('NewRoomForm');
  var newRoomInput = document.getElementById('NewRoomInput');
  var inputEl = document.getElementById('NewMessage');
  var sendMessageBtn = document.getElementById('SendMessageBtn');
  var typingIndicatorEl = document.getElementById('TypingIndicator');
  var messageActionErrorEl = document.getElementById('MessageActionError');
  var searchEl = document.getElementById('MessageSearch');
  var searchScopeBtn = document.getElementById('SearchScopeBtn');
  var clearSearchBtn = document.getElementById('ClearSearchBtn');
  var searchStatusEl = document.getElementById('SearchStatus');
  var roomDescriptionEl = document.getElementById('RoomDescriptionText');
  var channelSettingsBtn = document.getElementById('ChannelSettingsBtn');
  var channelModal = document.getElementById('ChannelSettingsModal');
  var channelModalBackdrop = document.getElementById('ChannelSettingsBackdrop');
  var closeChannelModalBtn = document.getElementById('CloseChannelModalBtn');
  var channelModalNameEl = document.getElementById('ChannelModalName');
  var channelDescForm = document.getElementById('ChannelDescForm');
  var channelDescInput = document.getElementById('ChannelDescInput');
  var channelSettingsStatusEl = document.getElementById('ChannelSettingsStatus');
  var channelDeleteHintEl = document.getElementById('ChannelDeleteHint');
  var deleteChannelToggleBtn = document.getElementById('DeleteChannelToggleBtn');
  var deleteChannelConfirmBox = document.getElementById('DeleteChannelConfirmBox');
  var deleteChannelConfirmBtn = document.getElementById('DeleteChannelConfirmBtn');
  var deleteChannelCancelBtn = document.getElementById('DeleteChannelCancelBtn');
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
  var messageFeedScrollEl = document.getElementById('MessageFeedScroll');
  var messageListEl = document.getElementById('MessageList');
  var userListEl = document.getElementById('UserList');

  var toggleCodeBtn = document.getElementById('ToggleCodeBtn');
  var toggleImageBtn = document.getElementById('ToggleImageBtn');
  var toggleVoiceBtn = document.getElementById('ToggleVoiceBtn');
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

  var voiceComposer = document.getElementById('VoiceComposer');
  var voiceTimerEl = document.getElementById('VoiceTimer');
  var startRecordBtn = document.getElementById('StartRecordBtn');
  var stopRecordBtn = document.getElementById('StopRecordBtn');
  var discardRecordBtn = document.getElementById('DiscardRecordBtn');
  var voiceStatusEl = document.getElementById('VoiceStatus');
  var voicePreviewWrap = document.getElementById('VoicePreviewWrap');
  var voicePreviewEl = document.getElementById('VoicePreview');
  var voiceCaptionInput = document.getElementById('VoiceCaptionInput');
  var sendVoiceBtn = document.getElementById('SendVoiceBtn');
  var cancelVoiceBtn = document.getElementById('CancelVoiceBtn');

  if (!userEl || !inputEl || !messageListEl || !userListEl || typeof io !== 'function') return;

  var username = (userEl.textContent || 'Guest').trim() || 'Guest';
  var currentRoom = (currentRoomEl && currentRoomEl.textContent ? currentRoomEl.textContent : 'lobby').trim() || 'lobby';
  var myOwnerTag =
    (chatAppEl && chatAppEl.getAttribute('data-owner-tag')) ||
    (ownerTagEl && ownerTagEl.textContent ? ownerTagEl.textContent.trim() : '') ||
    '';
  var isSignedIn = Boolean(chatAppEl && chatAppEl.getAttribute('data-signed-in') === 'true');
  var availableRooms = [];

  var LAST_SEEN_KEY = 'taksochat_last_seen_v1';
  var lastSeenByRoom = loadLastSeen();
  var unreadCounts = {};

  var socket = io({
    auth: { user: username, room: currentRoom },
  });

  var renderedIds = new Set();
  var roomMessages = [];
  var pinnedMessages = [];
  var pinnedCollapsed = false;
  var activeThreadParentId = null;
  var renderedThreadReplyIds = new Set();
  var editingMessageId = null;
  var pendingDeleteId = null;
  var pendingQueue = [];
  var activeQuery = '';
  var searchScope = 'room';
  var searchTimer = null;
  var searchSeq = 0;
  var isTyping = false;
  var typingTimer = null;
  var actionErrorTimer = null;
  var roomDescriptions = Object.create(null);
  var pendingJumpMessageId = null;

  var mediaRecorder = null;
  var mediaStream = null;
  var recordedChunks = [];
  var recordedBlob = null;
  var recordedMimeType = 'audio/webm';
  var recordedDurationSec = 0;
  var previewObjectUrl = null;
  var recordInterval = null;
  var recordStartedAt = 0;
  var recordSessionId = 0;
  var discardAfterStop = false;
  var MAX_RECORD_SECONDS = 120;
  var MAX_AUDIO_BYTES = 5 * 1024 * 1024;
  var ALLOWED_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '🚀'];

  function loadLastSeen() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(LAST_SEEN_KEY) : null;
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveLastSeen() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(LAST_SEEN_KEY, JSON.stringify(lastSeenByRoom));
      }
    } catch (e) {
      // Ignore storage quota or privacy-mode errors
    }
  }

  function markRoomRead(roomName, latestMessageId) {
    if (!roomName) return;
    var prev = typeof lastSeenByRoom[roomName] === 'number' ? lastSeenByRoom[roomName] : 0;
    if (typeof latestMessageId === 'number' && latestMessageId > prev) {
      lastSeenByRoom[roomName] = latestMessageId;
    } else if (typeof lastSeenByRoom[roomName] !== 'number') {
      lastSeenByRoom[roomName] = prev;
    }
    unreadCounts[roomName] = 0;
    saveLastSeen();
    updateRoomUnreadBadge(roomName);
  }

  function updateRoomUnreadBadge(roomName) {
    if (!roomListEl || !roomName) return;
    var badge = roomListEl.querySelector('[data-unread-room="' + roomName.replace(/"/g, '') + '"]');
    if (!badge) return;
    var count = unreadCounts[roomName] || 0;
    if (count > 0 && roomName !== currentRoom) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.remove('hidden');
    } else {
      badge.textContent = '0';
      badge.classList.add('hidden');
    }
  }

  function hydrateUnreadSummaries() {
    fetch('/api/chat/rooms/summary', { headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Summary failed');
        return res.json();
      })
      .then(function (data) {
        var rooms = Array.isArray(data.rooms) ? data.rooms : [];
        var names = [];
        rooms.forEach(function (summary) {
          if (!summary || typeof summary.name !== 'string') return;
          var rName = summary.name;
          var latestId = typeof summary.latestMessageId === 'number' ? summary.latestMessageId : 0;
          if (typeof summary.description === 'string') {
            roomDescriptions[rName] = summary.description;
          }
          names.push(rName);

          if (rName === currentRoom) {
            markRoomRead(rName, latestId);
          } else if (typeof lastSeenByRoom[rName] !== 'number') {
            lastSeenByRoom[rName] = latestId;
            unreadCounts[rName] = 0;
          } else if (latestId > lastSeenByRoom[rName]) {
            unreadCounts[rName] = Math.max(1, unreadCounts[rName] || 0);
          }
        });
        saveLastSeen();
        updateRoomDescriptionUi(roomDescriptions[currentRoom] || '');
        if (names.length > 0 && availableRooms.length === 0) {
          renderRooms(names);
        } else {
          names.forEach(updateRoomUnreadBadge);
        }
      })
      .catch(function () {
        // Non-fatal: live socket events still drive unread badges
      });
  }

  function showActionError(message) {
    if (!messageActionErrorEl) return;
    if (actionErrorTimer) clearTimeout(actionErrorTimer);
    if (!message) {
      messageActionErrorEl.classList.add('hidden');
      messageActionErrorEl.textContent = '';
      return;
    }
    messageActionErrorEl.textContent = message;
    messageActionErrorEl.classList.remove('hidden');
    actionErrorTimer = setTimeout(function () {
      messageActionErrorEl.classList.add('hidden');
      messageActionErrorEl.textContent = '';
    }, 4500);
  }

  function isNearBottom() {
    if (!messageFeedScrollEl) return true;
    return (
      messageFeedScrollEl.scrollHeight -
        messageFeedScrollEl.scrollTop -
        messageFeedScrollEl.clientHeight <
      140
    );
  }

  function scrollFeedToBottom() {
    if (!messageFeedScrollEl) return;
    messageFeedScrollEl.scrollTop = messageFeedScrollEl.scrollHeight;
  }

  function isOwnMessage(msg) {
    if (!msg || !msg.ownerTag || !myOwnerTag) return false;
    return msg.ownerTag === myOwnerTag;
  }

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

  function isSafeAudioUrl(url) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    return /^\/uploads\/chat\/audio\/[a-z0-9-]+\.(webm|ogg|m4a|mp3|wav)$/i.test(trimmed);
  }

  function formatDuration(seconds) {
    var total = typeof seconds === 'number' && isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : 0;
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return String(mins) + ':' + (secs < 10 ? '0' : '') + String(secs);
  }

  function createAudioPlayerElement(audioUrl, durationSec) {
    var wrap = document.createElement('div');
    wrap.className = 'voice-clip-wrap';

    var label = document.createElement('span');
    label.className = 'voice-clip-label';
    var durationText = typeof durationSec === 'number' && durationSec > 0 ? ' · ' + formatDuration(durationSec) : '';
    label.textContent = 'Voice clip' + durationText;
    wrap.appendChild(label);

    var audio = document.createElement('audio');
    audio.className = 'voice-audio-player';
    audio.setAttribute('controls', '');
    audio.setAttribute('preload', 'metadata');
    audio.setAttribute('src', audioUrl);
    wrap.appendChild(audio);
    return wrap;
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
      container.appendChild(document.createTextNode(bodyText));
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
    if (msg.messageType === 'audio') {
      var dur = typeof msg.audioDuration === 'number' && msg.audioDuration > 0 ? ' ' + formatDuration(msg.audioDuration) : '';
      return '[Voice clip' + dur + ']' + (body ? ' ' + body.slice(0, 100) + (body.length > 100 ? '...' : '') : '');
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
      li.className = 'pinned-item';
      li.setAttribute('data-pinned-id', String(msg.id));

      var content = document.createElement('div');
      content.className = 'pinned-item-body';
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

      var actions = document.createElement('span');
      actions.className = 'btn-group btn-group-xs';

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

      pinnedListEl.appendChild(li);
    });
  }

  function updateMessagePinUi(li, msg) {
    if (!li || !msg) return;
    var isPinned = Boolean(msg.isPinned);
    li.classList.toggle('msg-pinned', isPinned);

    var badge = li.querySelector('.pin-badge');
    if (badge) {
      badge.classList.toggle('hidden', !isPinned);
      badge.textContent = msg.pinnedBy ? 'Pinned by ' + msg.pinnedBy : 'Pinned';
    }

    var pinBtn = li.querySelector('.pin-toggle-btn');
    if (pinBtn) {
      pinBtn.className = isPinned ? 'btn btn-warning btn-xs pin-toggle-btn btn-with-icon' : 'btn btn-default btn-xs pin-toggle-btn btn-with-icon';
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
    btn.className = replyCount > 0 ? 'btn btn-info btn-xs thread-reply-btn btn-with-icon' : 'btn btn-default btn-xs thread-reply-btn btn-with-icon';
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
    header.className = 'msg-header';
    var strong = document.createElement('strong');
    strong.textContent = msg.user;
    header.appendChild(strong);

    if (msg.isVerified) {
      var vBadge = document.createElement('span');
      vBadge.className = 'verified-badge-inline';
      vBadge.textContent = '✓';
      vBadge.setAttribute('title', 'Signed-in account');
      header.appendChild(vBadge);
    }

    var small = document.createElement('small');
    small.className = 'text-muted';
    small.textContent = msg.timestamp || '';
    header.appendChild(small);

    if (msg.editedAt) {
      var edited = document.createElement('span');
      edited.className = 'msg-edited';
      edited.textContent = '(edited)';
      header.appendChild(edited);
    }

    threadParentEl.appendChild(header);

    var contentDiv = document.createElement('div');
    contentDiv.className = 'msg-body';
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
      img.className = 'img-responsive img-thumbnail msg-image';
      contentDiv.appendChild(img);
    } else if (msg.messageType === 'audio' && isSafeAudioUrl(msg.audioUrl)) {
      if (msg.body) {
        var voiceCap = document.createElement('p');
        voiceCap.textContent = msg.body;
        contentDiv.appendChild(voiceCap);
      }
      contentDiv.appendChild(createAudioPlayerElement(msg.audioUrl, msg.audioDuration));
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
    li.className = 'thread-reply-item';
    li.setAttribute('data-reply-id', String(reply.id));

    var meta = document.createElement('div');
    meta.className = 'msg-header';
    var author = document.createElement('strong');
    author.textContent = reply.user;
    meta.appendChild(author);

    var ts = document.createElement('small');
    ts.className = 'text-muted';
    ts.textContent = reply.timestamp || '';
    meta.appendChild(ts);
    li.appendChild(meta);

    var bodyDiv = document.createElement('div');
    bodyDiv.className = 'msg-body';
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
      emptyLi.className = 'thread-reply-item text-muted small thread-empty-state';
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

  function buildMessageElement(msg) {
    var own = isOwnMessage(msg);
    var li = document.createElement('li');
    li.setAttribute('data-message-id', String(msg.id));
    li.className = 'msg-card' + (msg.isPinned ? ' msg-pinned' : '');

    var avatar = document.createElement('div');
    avatar.className =
      'msg-avatar' + (msg.isVerified ? ' msg-avatar-verified' : own ? ' msg-avatar-own' : '');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = String(msg.user || 'G').trim().charAt(0).toUpperCase() || 'G';
    li.appendChild(avatar);

    var main = document.createElement('div');
    main.className = 'msg-main';

    var header = document.createElement('div');
    header.className = 'msg-header';

    var strong = document.createElement('span');
    strong.className = 'msg-author';
    strong.textContent = msg.user;
    header.appendChild(strong);

    if (msg.isVerified) {
      var verifiedBadge = document.createElement('span');
      verifiedBadge.className = 'verified-badge-inline';
      verifiedBadge.textContent = '✓ Verified';
      verifiedBadge.setAttribute('title', 'Signed-in account');
      header.appendChild(verifiedBadge);
    }

    var small = document.createElement('span');
    small.className = 'msg-timestamp';
    small.textContent = msg.timestamp || '';
    header.appendChild(small);

    if (msg.editedAt) {
      var editedSpan = document.createElement('span');
      editedSpan.className = 'msg-edited';
      editedSpan.textContent = '(edited)';
      header.appendChild(editedSpan);
    }

    var pinBadge = document.createElement('span');
    pinBadge.className = msg.isPinned ? 'label label-warning pin-badge' : 'label label-warning pin-badge hidden';
    pinBadge.textContent = msg.pinnedBy ? 'Pinned by ' + msg.pinnedBy : 'Pinned';
    header.appendChild(pinBadge);

    main.appendChild(header);

    var bodyContainer = document.createElement('div');
    bodyContainer.className = 'msg-body';

    if (editingMessageId === msg.id) {
      var editForm = document.createElement('form');
      editForm.className = 'msg-edit-form';

      var useTextarea = msg.messageType === 'code';
      var editor = useTextarea ? document.createElement('textarea') : document.createElement('input');
      editor.className = useTextarea ? 'form-control input-sm tc-code-textarea' : 'form-control input-sm';
      if (useTextarea) {
        editor.setAttribute('rows', '4');
      } else {
        editor.setAttribute('type', 'text');
        if (msg.messageType === 'image' || msg.messageType === 'audio') {
          editor.setAttribute('placeholder', 'Caption (optional)');
        }
      }
      editor.value = msg.body || '';
      editForm.appendChild(editor);

      var errorSpan = document.createElement('div');
      errorSpan.className = 'msg-edit-error hidden';
      editForm.appendChild(errorSpan);

      var editActions = document.createElement('div');
      editActions.className = 'msg-edit-actions';

      var saveBtn = document.createElement('button');
      saveBtn.type = 'submit';
      saveBtn.className = 'btn tc-btn-primary btn-xs';
      saveBtn.textContent = 'Save';
      editActions.appendChild(saveBtn);

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-default btn-xs';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', function () {
        editingMessageId = null;
        replaceMessageDomNode(msg);
      });
      editActions.appendChild(cancelBtn);

      editForm.appendChild(editActions);

      editor.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          editingMessageId = null;
          replaceMessageDomNode(msg);
        }
      });

      editForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var nextBody = editor.value;
        if ((msg.messageType === 'text' || msg.messageType === 'code') && !nextBody.trim()) {
          errorSpan.textContent = 'Message cannot be empty.';
          errorSpan.classList.remove('hidden');
          return;
        }
        if (!socket.connected) {
          errorSpan.textContent = 'Offline — reconnect to save edits.';
          errorSpan.classList.remove('hidden');
          return;
        }
        saveBtn.disabled = true;
        socket.emit('message:edit', { messageId: msg.id, body: nextBody }, function (resp) {
          saveBtn.disabled = false;
          if (!resp || !resp.ok) {
            errorSpan.textContent = (resp && resp.error) || 'Could not save edit.';
            errorSpan.classList.remove('hidden');
            return;
          }
          editingMessageId = null;
          if (resp.message) {
            upsertRoomMessage(resp.message);
            replaceMessageDomNode(resp.message);
          }
        });
      });

      bodyContainer.appendChild(editForm);
      setTimeout(function () {
        editor.focus();
      }, 0);
    } else if (msg.messageType === 'code') {
      bodyContainer.appendChild(createCodeBlockElement(msg.body || '', msg.codeLang || 'plaintext'));
    } else if (msg.messageType === 'image' && isSafeImageUrl(msg.imageUrl)) {
      if (msg.body) {
        var caption = document.createElement('p');
        caption.textContent = msg.body;
        bodyContainer.appendChild(caption);
      }
      var img = document.createElement('img');
      img.setAttribute('src', msg.imageUrl);
      img.setAttribute('alt', msg.body || 'Shared image from ' + msg.user);
      img.className = 'img-responsive img-thumbnail msg-image';
      bodyContainer.appendChild(img);
    } else if (msg.messageType === 'audio' && isSafeAudioUrl(msg.audioUrl)) {
      if (msg.body) {
        var audioCaption = document.createElement('p');
        audioCaption.textContent = msg.body;
        bodyContainer.appendChild(audioCaption);
      }
      bodyContainer.appendChild(createAudioPlayerElement(msg.audioUrl, msg.audioDuration));
    } else {
      renderRichText(bodyContainer, msg.body || '');
    }

    main.appendChild(bodyContainer);

    var toolbar = document.createElement('div');
    toolbar.className = 'msg-toolbar';

    var reactionBar = document.createElement('div');
    reactionBar.className = 'reaction-bar';
    reactionBar.setAttribute('role', 'group');
    reactionBar.setAttribute('aria-label', 'Message reactions');
    renderReactionBar(reactionBar, msg.id, msg.reactions || []);
    toolbar.appendChild(reactionBar);

    var actionGroup = document.createElement('div');
    actionGroup.className = 'msg-action-group';

    function createSvgIcon(kind) {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'tc-icon');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '12');
      svg.setAttribute('height', '12');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');

      if (kind === 'pin') {
        var line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', '12');
        line.setAttribute('y1', '17');
        line.setAttribute('x2', '12');
        line.setAttribute('y2', '22');
        svg.appendChild(line);
        var path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z');
        svg.appendChild(path);
      } else {
        var bubble = document.createElementNS(ns, 'path');
        bubble.setAttribute('d', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
        svg.appendChild(bubble);
      }
      return svg;
    }

    var pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = msg.isPinned ? 'btn btn-warning btn-xs pin-toggle-btn btn-with-icon' : 'btn btn-default btn-xs pin-toggle-btn btn-with-icon';
    pinBtn.setAttribute('aria-pressed', msg.isPinned ? 'true' : 'false');
    pinBtn.setAttribute('title', msg.isPinned ? 'Unpin message' : 'Pin message');
    pinBtn.appendChild(createSvgIcon('pin'));
    var pinLabel = document.createElement('span');
    pinLabel.className = 'pin-btn-label';
    pinLabel.textContent = msg.isPinned ? 'Unpin' : 'Pin';
    pinBtn.appendChild(pinLabel);
    pinBtn.addEventListener('click', function () {
      if (socket.connected) {
        socket.emit('pin:toggle', { messageId: msg.id });
      }
    });
    actionGroup.appendChild(pinBtn);

    var replyCount = typeof msg.replyCount === 'number' ? msg.replyCount : 0;
    var replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = replyCount > 0 ? 'btn btn-info btn-xs thread-reply-btn btn-with-icon' : 'btn btn-default btn-xs thread-reply-btn btn-with-icon';
    replyBtn.setAttribute('title', 'Open thread replies');
    replyBtn.appendChild(createSvgIcon('reply'));
    var replyLabel = document.createElement('span');
    replyLabel.className = 'thread-btn-label';
    replyLabel.textContent = formatReplyLabel(replyCount);
    replyBtn.appendChild(replyLabel);
    replyBtn.addEventListener('click', function () {
      openThread(msg.id);
    });
    actionGroup.appendChild(replyBtn);

    if (own) {
      if (pendingDeleteId === msg.id) {
        var confirmWrap = document.createElement('span');
        confirmWrap.className = 'msg-delete-confirm';
        confirmWrap.appendChild(document.createTextNode('Delete? '));

        var yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.className = 'btn btn-danger btn-xs';
        yesBtn.textContent = 'Confirm';
        yesBtn.addEventListener('click', function () {
          if (!socket.connected) {
            showActionError('Offline — reconnect to delete messages.');
            return;
          }
          yesBtn.disabled = true;
          socket.emit('message:delete', { messageId: msg.id }, function (resp) {
            yesBtn.disabled = false;
            pendingDeleteId = null;
            if (!resp || !resp.ok) {
              showActionError((resp && resp.error) || 'Could not delete message.');
              replaceMessageDomNode(msg);
            }
          });
        });
        confirmWrap.appendChild(yesBtn);

        var noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.className = 'btn btn-default btn-xs';
        noBtn.textContent = 'Cancel';
        noBtn.addEventListener('click', function () {
          pendingDeleteId = null;
          replaceMessageDomNode(msg);
        });
        confirmWrap.appendChild(noBtn);
        actionGroup.appendChild(confirmWrap);
      } else {
        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-default btn-xs';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', function () {
          pendingDeleteId = null;
          editingMessageId = msg.id;
          replaceMessageDomNode(msg);
        });
        actionGroup.appendChild(editBtn);

        var deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn-default btn-xs';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', function () {
          editingMessageId = null;
          pendingDeleteId = msg.id;
          replaceMessageDomNode(msg);
        });
        actionGroup.appendChild(deleteBtn);
      }
    }

    toolbar.appendChild(actionGroup);
    main.appendChild(toolbar);
    li.appendChild(main);
    return li;
  }

  function replaceMessageDomNode(msg) {
    if (!msg || typeof msg.id !== 'number') return;
    var existing = messageListEl.querySelector('li[data-message-id="' + String(msg.id) + '"]');
    if (!existing || !existing.parentNode) return;
    var nextEl = buildMessageElement(msg);
    existing.parentNode.replaceChild(nextEl, existing);
  }

  function appendMessage(msg) {
    if (!msg || typeof msg.id !== 'number') return;
    if (msg.room && msg.room !== currentRoom) return;
    if (!matchesActiveQuery(msg)) return;
    if (renderedIds.has(msg.id)) return;
    renderedIds.add(msg.id);
    messageListEl.appendChild(buildMessageElement(msg));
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

  function removeRoomMessage(messageId) {
    roomMessages = roomMessages.filter(function (m) {
      return m.id !== messageId;
    });
    renderedIds.delete(messageId);
    var li = messageListEl.querySelector('li[data-message-id="' + String(messageId) + '"]');
    if (li && li.parentNode) {
      li.parentNode.removeChild(li);
    }
  }

  function renderFilteredList(messages) {
    renderedIds.clear();
    messageListEl.innerHTML = '';
    if (!Array.isArray(messages) || messages.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'search-empty-state';
      emptyLi.textContent = activeQuery
        ? 'No messages match "' + activeQuery + '" in #' + currentRoom + '.'
        : 'No messages in #' + currentRoom + ' yet. Say hello below!';
      messageListEl.appendChild(emptyLi);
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
    if (searchScope === 'all') {
      searchStatusEl.textContent =
        'Found ' +
        count +
        ' matching message' +
        (count === 1 ? '' : 's') +
        ' across all channels for "' +
        activeQuery +
        '" — click a result to jump there';
      return;
    }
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

  function updateRoomDescriptionUi(desc) {
    if (!roomDescriptionEl) return;
    var clean = typeof desc === 'string' ? desc.trim() : '';
    roomDescriptionEl.textContent = clean;
    roomDescriptionEl.classList.toggle('hidden', !clean);
  }

  function syncSearchScopeUi() {
    if (searchScopeBtn) {
      var isAll = searchScope === 'all';
      searchScopeBtn.setAttribute('data-scope', searchScope);
      searchScopeBtn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
      searchScopeBtn.classList.toggle('is-active', isAll);
      searchScopeBtn.textContent = isAll ? 'All rooms' : 'This room';
    }
    if (searchEl) {
      searchEl.setAttribute(
        'placeholder',
        searchScope === 'all'
          ? 'Search all channels...'
          : 'Filter messages in #' + currentRoom + '...'
      );
    }
  }

  function renderGlobalSearchResults(results) {
    messageListEl.innerHTML = '';
    if (!Array.isArray(results) || results.length === 0) {
      var emptyLi = document.createElement('li');
      emptyLi.className = 'search-empty-state';
      emptyLi.textContent = 'No messages match "' + activeQuery + '" across any channel.';
      messageListEl.appendChild(emptyLi);
      return;
    }
    results.forEach(function (msg) {
      var li = document.createElement('li');
      li.className = 'global-search-item';
      li.setAttribute('tabindex', '0');
      li.setAttribute('role', 'button');

      var top = document.createElement('div');
      top.className = 'global-search-top';

      var roomBadge = document.createElement('span');
      roomBadge.className = 'global-search-room';
      roomBadge.textContent = '#' + (msg.room || 'lobby');

      var userSpan = document.createElement('strong');
      userSpan.className = 'global-search-user';
      userSpan.textContent = msg.user || 'Guest';

      var timeSpan = document.createElement('span');
      timeSpan.className = 'global-search-time';
      timeSpan.textContent = msg.timestamp || '';

      top.appendChild(roomBadge);
      top.appendChild(userSpan);
      top.appendChild(timeSpan);
      li.appendChild(top);

      var body = document.createElement('p');
      body.className = 'global-search-body';
      body.textContent = msg.body || (msg.messageType === 'audio' ? 'Voice clip' : msg.messageType === 'image' ? 'Image attachment' : '');
      li.appendChild(body);

      function jumpToResult() {
        var targetRoom = msg.room || 'lobby';
        pendingJumpMessageId = typeof msg.id === 'number' ? msg.id : null;
        searchScope = 'room';
        syncSearchScopeUi();
        if (targetRoom === currentRoom) {
          activeQuery = '';
          if (searchEl) searchEl.value = '';
          updateSearchStatus(0);
          renderFilteredList(roomMessages);
          highlightMessageById(pendingJumpMessageId);
          pendingJumpMessageId = null;
        } else {
          switchRoom(targetRoom);
        }
      }

      li.addEventListener('click', jumpToResult);
      li.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          jumpToResult();
        }
      });
      messageListEl.appendChild(li);
    });
  }

  function highlightMessageById(msgId) {
    if (!msgId) return;
    var el = messageListEl.querySelector('[data-message-id="' + String(msgId) + '"]');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('message-flash-highlight');
    setTimeout(function () {
      el.classList.remove('message-flash-highlight');
    }, 2200);
  }

  function applyLocalFilter(query) {
    activeQuery = (query || '').trim();
    if (searchScope === 'all' && activeQuery) {
      if (searchStatusEl) {
        searchStatusEl.classList.remove('hidden');
        searchStatusEl.textContent =
          'Searching across all channels for "' + activeQuery + '"...';
      }
      return;
    }
    var filtered = activeQuery ? roomMessages.filter(matchesActiveQuery) : roomMessages;
    renderFilteredList(filtered);
    updateSearchStatus(filtered.length);
  }

  function updateRoomUi(room, description) {
    currentRoom = room;
    unreadCounts[room] = 0;
    if (typeof description === 'string') {
      roomDescriptions[room] = description;
    }
    if (currentRoomEl) currentRoomEl.textContent = room;
    if (messagesRoomHeadingEl) messagesRoomHeadingEl.textContent = room;
    updateRoomDescriptionUi(roomDescriptions[room] || '');
    if (joinRoomHiddenEl) joinRoomHiddenEl.value = room;
    if (inputEl) {
      inputEl.setAttribute('placeholder', 'Message #' + room + ' (press Enter to send, or use ```lang code```)');
    }
    syncSearchScopeUi();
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
      link.className = 'room-link';
      link.setAttribute(
        'href',
        '/chat?user=' + encodeURIComponent(username) + '&room=' + encodeURIComponent(roomName)
      );
      link.setAttribute('data-room', roomName);

      var labelSpan = document.createElement('span');
      labelSpan.className = 'room-link-label';
      var hashSpan = document.createElement('span');
      hashSpan.className = 'room-hash';
      hashSpan.setAttribute('aria-hidden', 'true');
      hashSpan.textContent = '#';
      labelSpan.appendChild(hashSpan);
      labelSpan.appendChild(document.createTextNode(roomName));
      link.appendChild(labelSpan);

      var badge = document.createElement('span');
      var count = unreadCounts[roomName] || 0;
      badge.className = count > 0 && roomName !== currentRoom ? 'badge unread-badge' : 'badge unread-badge hidden';
      badge.setAttribute('data-unread-room', roomName);
      badge.textContent = count > 99 ? '99+' : String(count);
      link.appendChild(badge);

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
    editingMessageId = null;
    pendingDeleteId = null;
    if (searchTimer) clearTimeout(searchTimer);
    activeQuery = '';
    if (searchEl) searchEl.value = '';
    updateSearchStatus(0);
    renderPinnedMessages([]);
    closeThreadPanel();
    closeVoiceComposer();
    socket.emit('room:join', { room: trimmed });
  }

  function runSearch(query) {
    activeQuery = (query || '').trim();
    if (!activeQuery) {
      renderFilteredList(roomMessages);
      updateSearchStatus(0);
      return;
    }
    if (searchScope !== 'all') {
      applyLocalFilter(query);
    }
    var requestSeq = ++searchSeq;
    var url =
      '/api/chat/messages?q=' +
      encodeURIComponent(activeQuery) +
      (searchScope === 'all' ? '' : '&room=' + encodeURIComponent(currentRoom));

    fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('Search request failed');
        return res.json();
      })
      .then(function (data) {
        if (requestSeq !== searchSeq || !activeQuery) return;
        var list = Array.isArray(data.messages) ? data.messages : [];
        if (searchScope === 'all') {
          renderGlobalSearchResults(list);
          updateSearchStatus(list.length);
          return;
        }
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
    var list = Array.isArray(users) ? users : [];
    if (onlineCountBadgeEl) {
      onlineCountBadgeEl.textContent = String(list.length);
    }
    if (list.length === 0) {
      var empty = document.createElement('li');
      empty.className = 'presence-empty';
      empty.textContent = 'No users online in #' + currentRoom;
      userListEl.appendChild(empty);
      return;
    }
    list.forEach(function (entry) {
      var li = document.createElement('li');
      li.className = 'presence-item';
      li.setAttribute('title', 'Click to mention @' + entry.user);

      var dot = document.createElement('span');
      dot.className = 'online-dot';
      dot.setAttribute('aria-hidden', 'true');
      li.appendChild(dot);

      var wrap = document.createElement('div');
      wrap.className = 'presence-name-wrap';

      var nameSpan = document.createElement('span');
      nameSpan.className = 'presence-name';
      nameSpan.appendChild(document.createTextNode(entry.user));
      if (entry.isVerified) {
        var vBadge = document.createElement('span');
        vBadge.className = 'verified-badge-sidebar';
        vBadge.textContent = '✓';
        vBadge.setAttribute('title', 'Signed-in account');
        nameSpan.appendChild(vBadge);
      }
      wrap.appendChild(nameSpan);

      var timeSpan = document.createElement('span');
      timeSpan.className = 'presence-time';
      timeSpan.textContent = 'since ' + (entry.onlineAt || '');
      wrap.appendChild(timeSpan);

      li.appendChild(wrap);
      li.addEventListener('click', function () {
        if (!inputEl) return;
        var mention = '@' + entry.user + ' ';
        var currentVal = inputEl.value;
        inputEl.value = currentVal && !/\s$/.test(currentVal) ? currentVal + ' ' + mention : currentVal + mention;
        inputEl.focus();
      });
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

  function submitTextMessage() {
    var val = inputEl.value.trim();
    if (!val) return;
    sendPayload({ body: val, messageType: 'text', room: currentRoom });
    inputEl.value = '';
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
    if (typeof payload.ownerTag === 'string' && payload.ownerTag) {
      myOwnerTag = payload.ownerTag;
      if (ownerTagEl) ownerTagEl.textContent = payload.ownerTag;
      if (chatAppEl) chatAppEl.setAttribute('data-owner-tag', payload.ownerTag);
    }
    if (typeof payload.isVerified === 'boolean') {
      isSignedIn = payload.isVerified;
      if (chatAppEl) chatAppEl.setAttribute('data-signed-in', isSignedIn ? 'true' : 'false');
    }
    if (typeof payload.user === 'string' && payload.user.trim()) {
      username = payload.user.trim();
      userEl.textContent = username;
    }
    updateRoomUi(payload.room, typeof payload.description === 'string' ? payload.description : undefined);
  });

  socket.on('rooms:state', function (rooms) {
    renderRooms(rooms);
  });

  socket.on('room:updated', function (payload) {
    if (!payload || typeof payload.name !== 'string') return;
    roomDescriptions[payload.name] = typeof payload.description === 'string' ? payload.description : '';
    if (payload.name === currentRoom) {
      updateRoomDescriptionUi(roomDescriptions[payload.name]);
    }
  });

  socket.on('room:deleted', function (payload) {
    if (!payload || typeof payload.room !== 'string') return;
    delete roomDescriptions[payload.room];
    delete unreadCounts[payload.room];
    availableRooms = availableRooms.filter(function (r) { return r !== payload.room; });
    renderRooms(availableRooms);
    if (payload.room === currentRoom) {
      closeChannelModal();
    }
  });

  socket.on('room:activity', function (payload) {
    if (!payload || typeof payload.room !== 'string') return;
    var roomName = payload.room;
    var latestId = typeof payload.latestMessageId === 'number' ? payload.latestMessageId : 0;

    if (roomName === currentRoom) {
      markRoomRead(roomName, latestId);
      return;
    }

    if (availableRooms.indexOf(roomName) === -1) {
      availableRooms.push(roomName);
      renderRooms(availableRooms);
    }

    var lastSeen = typeof lastSeenByRoom[roomName] === 'number' ? lastSeenByRoom[roomName] : 0;
    if (latestId > lastSeen) {
      unreadCounts[roomName] = (unreadCounts[roomName] || 0) + 1;
      updateRoomUnreadBadge(roomName);
    }
  });

  socket.on('chat:history', function (payload) {
    if (!payload || payload.room !== currentRoom) return;
    var msgs = Array.isArray(payload.messages) ? payload.messages : [];
    var latestId = 0;
    msgs.forEach(function (m) {
      if (m && typeof m.id === 'number' && m.id > latestId) {
        latestId = m.id;
      }
    });
    markRoomRead(currentRoom, latestId);
    renderPinnedMessages(Array.isArray(payload.pinnedMessages) ? payload.pinnedMessages : []);
    replaceMessages(msgs);
    if (activeQuery) {
      updateSearchStatus(renderedIds.size);
    }
    if (pendingJumpMessageId !== null) {
      highlightMessageById(pendingJumpMessageId);
      pendingJumpMessageId = null;
    } else {
      scrollFeedToBottom();
    }
  });

  socket.on('chat:message', function (message) {
    var shouldScroll = isNearBottom() || (message && isOwnMessage(message));
    upsertRoomMessage(message);
    if (message && message.room === currentRoom && typeof message.id === 'number') {
      markRoomRead(currentRoom, message.id);
      var emptyPlaceholder = messageListEl.querySelector('.search-empty-state');
      if (emptyPlaceholder && emptyPlaceholder.parentNode) {
        emptyPlaceholder.parentNode.removeChild(emptyPlaceholder);
      }
    }
    appendMessage(message);
    if (activeQuery && message && message.room === currentRoom) {
      updateSearchStatus(renderedIds.size);
    }
    if (shouldScroll && message && message.room === currentRoom) {
      scrollFeedToBottom();
    }
  });

  socket.on('message:updated', function (payload) {
    if (!payload || payload.room !== currentRoom || !payload.message || typeof payload.message.id !== 'number') {
      return;
    }
    var updated = payload.message;
    upsertRoomMessage(updated);
    if (editingMessageId === updated.id) {
      editingMessageId = null;
    }
    replaceMessageDomNode(updated);
    if (Array.isArray(payload.pinnedMessages)) {
      renderPinnedMessages(payload.pinnedMessages);
    }
    if (activeThreadParentId === updated.id) {
      renderThreadParent(updated);
    }
    if (activeQuery) {
      updateSearchStatus(renderedIds.size);
    }
  });

  socket.on('message:deleted', function (payload) {
    if (!payload || payload.room !== currentRoom || typeof payload.messageId !== 'number') {
      return;
    }
    if (editingMessageId === payload.messageId) editingMessageId = null;
    if (pendingDeleteId === payload.messageId) pendingDeleteId = null;
    removeRoomMessage(payload.messageId);
    if (Array.isArray(payload.pinnedMessages)) {
      renderPinnedMessages(payload.pinnedMessages);
    }
    if (activeThreadParentId === payload.messageId) {
      closeThreadPanel();
    }
    if (roomMessages.length === 0 || (activeQuery && renderedIds.size === 0)) {
      renderFilteredList(activeQuery ? roomMessages.filter(matchesActiveQuery) : roomMessages);
    }
    if (activeQuery) {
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
      submitTextMessage();
    }
  });

  if (sendMessageBtn) {
    sendMessageBtn.addEventListener('click', function () {
      submitTextMessage();
      inputEl.focus();
    });
  }

  function stopMediaStreamTracks() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (track) {
        track.stop();
      });
      mediaStream = null;
    }
  }

  function clearRecordTimer() {
    if (recordInterval) {
      clearInterval(recordInterval);
      recordInterval = null;
    }
  }

  function setVoiceStatus(text) {
    if (voiceStatusEl) {
      voiceStatusEl.textContent = text || '';
    }
  }

  function resetVoiceState(keepStatus) {
    recordSessionId += 1;
    clearRecordTimer();
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      discardAfterStop = true;
      try {
        mediaRecorder.stop();
      } catch (e) {
        // Ignore stop errors if recorder already halted
      }
    }
    mediaRecorder = null;
    stopMediaStreamTracks();
    recordedChunks = [];
    recordedBlob = null;
    recordedDurationSec = 0;

    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    if (voicePreviewEl) {
      voicePreviewEl.pause();
      voicePreviewEl.removeAttribute('src');
      voicePreviewEl.load();
    }
    if (voicePreviewWrap) voicePreviewWrap.classList.add('hidden');
    if (voiceTimerEl) {
      voiceTimerEl.textContent = '0:00';
      voiceTimerEl.className = 'label label-default';
    }
    if (startRecordBtn) startRecordBtn.disabled = false;
    if (stopRecordBtn) stopRecordBtn.disabled = true;
    if (discardRecordBtn) discardRecordBtn.disabled = true;
    if (sendVoiceBtn) sendVoiceBtn.disabled = true;
    if (!keepStatus) setVoiceStatus('');
  }

  function pickSupportedAudioMimeType() {
    if (typeof window.MediaRecorder === 'undefined' || typeof window.MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    var candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg',
      'audio/mp4',
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (window.MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function startVoiceRecording() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof window.MediaRecorder === 'undefined') {
      setVoiceStatus('Microphone recording is not supported in this browser.');
      return;
    }

    resetVoiceState(false);
    var mySessionId = recordSessionId;
    discardAfterStop = false;
    setVoiceStatus('Requesting microphone access...');
    if (startRecordBtn) startRecordBtn.disabled = true;

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then(function (stream) {
        if (mySessionId !== recordSessionId) {
          stream.getTracks().forEach(function (track) {
            track.stop();
          });
          return;
        }
        mediaStream = stream;
        recordedChunks = [];
        var chosenMime = pickSupportedAudioMimeType();
        var options = chosenMime ? { mimeType: chosenMime } : undefined;
        var activeRecorder = options ? new window.MediaRecorder(stream, options) : new window.MediaRecorder(stream);
        mediaRecorder = activeRecorder;
        recordedMimeType = activeRecorder.mimeType || chosenMime || 'audio/webm';

        activeRecorder.addEventListener('dataavailable', function (e) {
          if (mySessionId !== recordSessionId) return;
          if (e.data && e.data.size > 0) {
            recordedChunks.push(e.data);
          }
        });

        activeRecorder.addEventListener('stop', function () {
          if (mySessionId !== recordSessionId) return;
          clearRecordTimer();
          stopMediaStreamTracks();
          if (mediaRecorder === activeRecorder) {
            mediaRecorder = null;
          }

          if (discardAfterStop) {
            discardAfterStop = false;
            return;
          }

          recordedDurationSec = Math.max(0.1, Math.round(((Date.now() - recordStartedAt) / 1000) * 10) / 10);
          if (recordedChunks.length === 0) {
            resetVoiceState(true);
            setVoiceStatus('No audio captured. Please try again.');
            return;
          }

          var baseMime = (recordedMimeType.split(';')[0] || 'audio/webm').trim().toLowerCase();
          recordedBlob = new Blob(recordedChunks, { type: baseMime });

          if (recordedBlob.size > MAX_AUDIO_BYTES) {
            resetVoiceState(true);
            setVoiceStatus('Recording exceeded the 5 MB limit. Please record a shorter clip.');
            return;
          }

          if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
          }
          previewObjectUrl = URL.createObjectURL(recordedBlob);
          if (voicePreviewEl) {
            voicePreviewEl.src = previewObjectUrl;
          }
          if (voicePreviewWrap) voicePreviewWrap.classList.remove('hidden');
          if (voiceTimerEl) {
            voiceTimerEl.textContent = formatDuration(recordedDurationSec);
            voiceTimerEl.className = 'label label-info';
          }
          if (startRecordBtn) startRecordBtn.disabled = false;
          if (stopRecordBtn) stopRecordBtn.disabled = true;
          if (discardRecordBtn) discardRecordBtn.disabled = false;
          if (sendVoiceBtn) sendVoiceBtn.disabled = false;
          setVoiceStatus('Ready to preview and send.');
        });

        recordStartedAt = Date.now();
        activeRecorder.start();
        if (voiceTimerEl) {
          voiceTimerEl.textContent = '0:00';
          voiceTimerEl.className = 'label label-danger';
        }
        if (stopRecordBtn) stopRecordBtn.disabled = false;
        if (discardRecordBtn) discardRecordBtn.disabled = false;
        if (sendVoiceBtn) sendVoiceBtn.disabled = true;
        setVoiceStatus('Recording... (max 2:00)');

        recordInterval = setInterval(function () {
          if (mySessionId !== recordSessionId) {
            clearRecordTimer();
            return;
          }
          var elapsed = (Date.now() - recordStartedAt) / 1000;
          if (voiceTimerEl) {
            voiceTimerEl.textContent = formatDuration(elapsed);
          }
          if (elapsed >= MAX_RECORD_SECONDS && activeRecorder.state === 'recording') {
            activeRecorder.stop();
          }
        }, 250);
      })
      .catch(function (err) {
        if (mySessionId !== recordSessionId) return;
        stopMediaStreamTracks();
        if (startRecordBtn) startRecordBtn.disabled = false;
        if (stopRecordBtn) stopRecordBtn.disabled = true;
        if (discardRecordBtn) discardRecordBtn.disabled = true;
        var msg = err && err.name === 'NotAllowedError'
          ? 'Microphone permission denied.'
          : 'Could not access microphone.';
        setVoiceStatus(msg);
      });
  }

  function closeVoiceComposer() {
    resetVoiceState(false);
    if (voiceCaptionInput) voiceCaptionInput.value = '';
    if (voiceComposer) voiceComposer.classList.add('hidden');
  }

  if (toggleCodeBtn && codeComposer) {
    toggleCodeBtn.addEventListener('click', function () {
      if (imageComposer) imageComposer.classList.add('hidden');
      closeVoiceComposer();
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
      closeVoiceComposer();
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

  if (toggleVoiceBtn && voiceComposer) {
    toggleVoiceBtn.addEventListener('click', function () {
      if (codeComposer) codeComposer.classList.add('hidden');
      if (imageComposer) imageComposer.classList.add('hidden');
      if (voiceComposer.classList.contains('hidden')) {
        voiceComposer.classList.remove('hidden');
      } else {
        closeVoiceComposer();
      }
    });
  }

  if (startRecordBtn) {
    startRecordBtn.addEventListener('click', function () {
      startVoiceRecording();
    });
  }

  if (stopRecordBtn) {
    stopRecordBtn.addEventListener('click', function () {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    });
  }

  if (discardRecordBtn) {
    discardRecordBtn.addEventListener('click', function () {
      resetVoiceState(false);
    });
  }

  if (cancelVoiceBtn) {
    cancelVoiceBtn.addEventListener('click', function () {
      closeVoiceComposer();
    });
  }

  if (sendVoiceBtn) {
    sendVoiceBtn.addEventListener('click', function () {
      if (!recordedBlob) {
        setVoiceStatus('Record a voice clip first.');
        return;
      }
      if (recordedBlob.size > MAX_AUDIO_BYTES) {
        setVoiceStatus('Voice clip must be 5 MB or smaller.');
        return;
      }
      var caption = voiceCaptionInput ? voiceCaptionInput.value.trim() : '';
      var durationToSend = recordedDurationSec;
      var contentType = (recordedBlob.type || 'audio/webm').split(';')[0].trim().toLowerCase();

      sendVoiceBtn.disabled = true;
      if (startRecordBtn) startRecordBtn.disabled = true;
      if (discardRecordBtn) discardRecordBtn.disabled = true;
      setVoiceStatus('Uploading voice clip...');

      fetch('/api/chat/audio', {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body: recordedBlob,
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Voice upload failed');
            return data;
          });
        })
        .then(function (data) {
          sendPayload({
            body: caption,
            messageType: 'audio',
            audioUrl: data.url,
            audioDuration: durationToSend,
            room: currentRoom,
          });
          closeVoiceComposer();
        })
        .catch(function (err) {
          if (sendVoiceBtn) sendVoiceBtn.disabled = false;
          if (startRecordBtn) startRecordBtn.disabled = false;
          if (discardRecordBtn) discardRecordBtn.disabled = false;
          setVoiceStatus(err && err.message ? err.message : 'Voice upload failed.');
        });
    });
  }

  window.addEventListener('beforeunload', function () {
    clearRecordTimer();
    stopMediaStreamTracks();
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
  });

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
      activeQuery = '';
      renderFilteredList(roomMessages);
      updateSearchStatus(0);
      searchEl.focus();
    });
  }

  if (searchScopeBtn) {
    searchScopeBtn.addEventListener('click', function () {
      searchScope = searchScope === 'all' ? 'room' : 'all';
      syncSearchScopeUi();
      if (searchEl && searchEl.value.trim()) {
        if (searchTimer) clearTimeout(searchTimer);
        if (searchScope === 'all') {
          runSearch(searchEl.value);
        } else {
          applyLocalFilter(searchEl.value);
        }
      }
    });
  }

  function resetChannelDeleteConfirm() {
    if (deleteChannelConfirmBox) deleteChannelConfirmBox.classList.add('hidden');
    if (deleteChannelToggleBtn) {
      deleteChannelToggleBtn.classList.remove('hidden');
      deleteChannelToggleBtn.disabled = currentRoom === 'lobby';
    }
  }

  function openChannelModal() {
    if (!channelModal) return;
    if (channelModalNameEl) channelModalNameEl.textContent = '#' + currentRoom;
    if (channelDescInput) channelDescInput.value = roomDescriptions[currentRoom] || '';
    if (channelSettingsStatusEl) {
      channelSettingsStatusEl.textContent = '';
      channelSettingsStatusEl.className = 'channel-settings-status';
    }
    if (channelDeleteHintEl) {
      channelDeleteHintEl.textContent =
        currentRoom === 'lobby'
          ? 'The default #lobby channel cannot be deleted.'
          : 'Permanently remove #' + currentRoom + ' and all of its messages.';
    }
    resetChannelDeleteConfirm();
    channelModal.classList.remove('hidden');
    if (channelDescInput) channelDescInput.focus();
  }

  function closeChannelModal() {
    if (!channelModal) return;
    channelModal.classList.add('hidden');
    resetChannelDeleteConfirm();
  }

  if (channelSettingsBtn) {
    channelSettingsBtn.addEventListener('click', openChannelModal);
  }
  if (closeChannelModalBtn) {
    closeChannelModalBtn.addEventListener('click', closeChannelModal);
  }
  if (channelModalBackdrop) {
    channelModalBackdrop.addEventListener('click', closeChannelModal);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && channelModal && !channelModal.classList.contains('hidden')) {
      closeChannelModal();
    }
  });

  if (channelDescForm && channelDescInput) {
    channelDescForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var nextDesc = channelDescInput.value.trim().slice(0, 160);
      if (channelSettingsStatusEl) {
        channelSettingsStatusEl.textContent = 'Saving...';
        channelSettingsStatusEl.className = 'channel-settings-status';
      }
      fetch('/api/chat/rooms/' + encodeURIComponent(currentRoom), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ description: nextDesc }),
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Could not update channel.');
            return data;
          });
        })
        .then(function (updated) {
          roomDescriptions[updated.name] = updated.description || '';
          updateRoomDescriptionUi(roomDescriptions[updated.name]);
          if (channelSettingsStatusEl) {
            channelSettingsStatusEl.textContent = 'Saved.';
            channelSettingsStatusEl.className = 'channel-settings-status is-success';
          }
        })
        .catch(function (err) {
          if (channelSettingsStatusEl) {
            channelSettingsStatusEl.textContent = err.message || 'Unable to save.';
            channelSettingsStatusEl.className = 'channel-settings-status is-error';
          }
        });
    });
  }

  if (deleteChannelToggleBtn && deleteChannelConfirmBox) {
    deleteChannelToggleBtn.addEventListener('click', function () {
      if (currentRoom === 'lobby') return;
      deleteChannelToggleBtn.classList.add('hidden');
      deleteChannelConfirmBox.classList.remove('hidden');
    });
  }
  if (deleteChannelCancelBtn) {
    deleteChannelCancelBtn.addEventListener('click', resetChannelDeleteConfirm);
  }
  if (deleteChannelConfirmBtn) {
    deleteChannelConfirmBtn.addEventListener('click', function () {
      if (currentRoom === 'lobby') return;
      var targetRoom = currentRoom;
      fetch('/api/chat/rooms/' + encodeURIComponent(targetRoom), {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Could not delete channel.');
            return data;
          });
        })
        .then(function () {
          closeChannelModal();
        })
        .catch(function (err) {
          resetChannelDeleteConfirm();
          if (channelSettingsStatusEl) {
            channelSettingsStatusEl.textContent = err.message || 'Unable to delete.';
            channelSettingsStatusEl.className = 'channel-settings-status is-error';
          }
        });
    });
  }

  syncSearchScopeUi();
  hydrateUnreadSummaries();
})();
