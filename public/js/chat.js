(function () {
  var userEl = document.getElementById('User');
  var inputEl = document.getElementById('NewMessage');
  var messageListEl = document.getElementById('MessageList');
  var userListEl = document.getElementById('UserList');

  if (!userEl || !inputEl || !messageListEl || !userListEl) return;

  var username = (userEl.textContent || 'Guest').trim() || 'Guest';
  var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  var wsUrl = protocol + '//' + window.location.host + '/socket?user=' + encodeURIComponent(username);
  var socket = new WebSocket(wsUrl);

  function appendMessage(msg) {
    var li = document.createElement('li');
    var strong = document.createElement('strong');
    strong.textContent = msg.user + ': ';
    var text = document.createTextNode(msg.body + ' ');
    var small = document.createElement('small');
    small.className = 'text-muted';
    small.textContent = '(' + msg.timestamp + ')';

    li.appendChild(strong);
    li.appendChild(text);
    li.appendChild(small);
    messageListEl.appendChild(li);
  }

  function renderUsers(users) {
    userListEl.innerHTML = '';
    if (!users || users.length === 0) {
      var empty = document.createElement('li');
      empty.textContent = 'No users online';
      userListEl.appendChild(empty);
      return;
    }
    users.forEach(function (entry) {
      var li = document.createElement('li');
      li.textContent = entry.user + ' (online since ' + entry.onlineAt + ')';
      userListEl.appendChild(li);
    });
  }

  socket.addEventListener('message', function (event) {
    try {
      var data = JSON.parse(event.data);
      if (data.type === 'history' && Array.isArray(data.messages)) {
        messageListEl.innerHTML = '';
        data.messages.forEach(appendMessage);
      } else if (data.type === 'new_msg' && data.message) {
        appendMessage(data.message);
      } else if (data.type === 'presence_state') {
        renderUsers(data.users);
      }
    } catch (e) {
      // Ignore invalid messages
    }
  });

  inputEl.addEventListener('keypress', function (e) {
    if (e.key === 'Enter' && inputEl.value.trim() !== '') {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'new_msg', body: inputEl.value.trim() }));
        inputEl.value = '';
      }
    }
  });
})();
