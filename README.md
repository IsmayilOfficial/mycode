# TaksoChat

**TaksoChat** is a real-time team chat workspace and user management app built with **Node.js, Express 5, TypeScript, Socket.io, EJS, and SQLite**. Chat across persistent channels as a guest or sign in with a registered account for verified badges and server-enforced edit/delete ownership.

---

## Languages & Tech Stack

<p align="left">
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/typescript/typescript-original.svg" alt="TypeScript" title="TypeScript" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg" alt="JavaScript" title="JavaScript" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/nodejs/nodejs-original.svg" alt="Node.js" title="Node.js" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/express/express-original.svg" alt="Express" title="Express 5" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/socketio/socketio-original.svg" alt="Socket.io" title="Socket.io" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/sqlite/sqlite-original.svg" alt="SQLite" title="SQLite (better-sqlite3)" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/html5/html5-original.svg" alt="HTML5" title="HTML5" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/tailwindcss/tailwindcss-original.svg" alt="Tailwind CSS" title="Tailwind CSS v4" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/css3/css3-original.svg" alt="CSS3" title="CSS3" width="46" height="46" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/bootstrap/bootstrap-original.svg" alt="Bootstrap" title="Bootstrap 3" width="46" height="46" />
</p>

| Icon | Language / Tool | Role in TaksoChat |
| --- | --- | --- |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/typescript/typescript-original.svg" width="20" height="20" alt="TypeScript" /> | **TypeScript** | Backend server (`src/server.ts`), database setup, models, and Express routes |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg" width="20" height="20" alt="JavaScript" /> | **JavaScript** | Browser client scripts (`chat.js`, `users.js`, `theme.js`) for live sockets, audio recording, modals, and theme switching |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/nodejs/nodejs-original.svg" width="20" height="20" alt="Node.js" /> | **Node.js** | Runtime powering the HTTP server, `crypto` (`scrypt` password hashing), and file validation |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/express/express-original.svg" width="20" height="20" alt="Express" /> | **Express 5** | Routing, sessions (`express-session`), REST API endpoints, and raw media upload handlers |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/socketio/socketio-original.svg" width="20" height="20" alt="Socket.io" /> | **Socket.io 4** | Real-time messaging, presence, typing indicators, reactions, pins, threads, channel updates, and unread activity |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/sqlite/sqlite-original.svg" width="20" height="20" alt="SQLite" /> | **SQLite (`better-sqlite3`)** | WAL-mode relational database storing users, rooms, descriptions, messages, reactions, and threaded replies |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/html5/html5-original.svg" width="20" height="20" alt="HTML5" /> | **HTML5 & EJS** | Server-rendered templates (`views/**/*.ejs`), native `<audio>` playback, and `MediaRecorder` voice capture |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/tailwindcss/tailwindcss-original.svg" width="20" height="20" alt="Tailwind CSS" /> | **Tailwind CSS v4** | Utility-first design system with dark mode (`src/styles/users.css`) powering Home, Login, 404, and Users pages |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/css3/css3-original.svg" width="20" height="20" alt="CSS3" /> | **CSS3** | Split-pane workspace layout and dark theme overrides (`public/css/app.css`) |
| <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/bootstrap/bootstrap-original.svg" width="20" height="20" alt="Bootstrap" /> | **Bootstrap 3** | Base grid and button utilities (`public/css/phoenix.css`) used inside the `/chat` workspace |

> **Migration note:** This application was migrated from an Elixir/Phoenix starter repo to Node.js/Express while preserving the original Takso user management routes and PhoenixChat concepts.

---

## Video Walkthroughs

Animated GIF previews play inline below. Click any **Watch MP4** link for the crisp H.264 video file.

### 1. Core Chat Flow: Channels, Live Editing, Threads, Search & Unread Badges

[![Core Chat Walkthrough](docs/media/walkthrough-chat.gif)](docs/media/walkthrough-chat.mp4)

**[▶ Watch / Download MP4 (`walkthrough-chat.mp4`)](docs/media/walkthrough-chat.mp4)**

What this walkthrough shows:
1. Starting on the modernized **Home Page** and launching the split-pane **Chat Workspace**.
2. Sending a new message in `#lobby` with a verified signed-in badge (`@maya`).
3. Clicking **Edit** on your own message, updating the text inline, and saving it in real time (showing the `(edited)` label).
4. Opening the right-side **Thread** drawer to view replies and closing it cleanly.
5. Filtering messages instantaneously with the **Search** bar and clearing the filter.
6. Receiving a live message in `#general` (triggering the red unread badge) and switching channels to clear the badge automatically.

### 2. Rich Media Composers & User Management

[![Rich Media and Users Walkthrough](docs/media/walkthrough-media-users.gif)](docs/media/walkthrough-media-users.mp4)

**[▶ Watch / Download MP4 (`walkthrough-media-users.mp4`)](docs/media/walkthrough-media-users.mp4)**

What this walkthrough shows:
1. Opening the **Code** snippet popover, choosing a language (`JavaScript`), and posting a formatted code block with a one-click **Copy** button.
2. Opening the **Image** popover for validated file uploads (PNG, JPEG, GIF, WEBP up to 2 MB) or `http(s)` image URLs.
3. Opening the **Voice** recorder popover (`MediaRecorder` API with timer, preview player, optional label, and 5 MB upload cap).
4. Navigating to the **Users** directory (`/users`) to manage registered accounts.

---

## Screenshots & Explanations

### Home Page (`/`)

![TaksoChat Home Page](docs/media/home.png)

Built with Tailwind CSS v4 (`Plus Jakarta Sans` + `JetBrains Mono`) and persistent dark mode:
- **Top navigation bar** with crisp SVG icons, theme toggle (`localStorage`), and live sign-in status (`✓ @maya` + Sign Out, or Sign In when browsing as a guest).
- **Active Channels grid** pulling live message counts and channel descriptions straight from SQLite so users can jump into any room.
- **Feature highlights** summarizing channels, cross-channel search, voice/image/code composers, and optional accounts.

---

### Optional Sign-In (`/login`)

![TaksoChat Sign-In Page](docs/media/login.png)

Users can chat immediately as guests **or** optionally sign in with any account created under `/users`:
- Clean Tailwind v4 card with a show/hide password toggle and persistent dark mode support.
- Verifies passwords in constant time using `crypto.scryptSync` + `crypto.timingSafeEqual`.
- Regenerates the session on sign-in and validates the `next` redirect target.

---

### Split-Pane Chat Workspace (`/chat`)

![TaksoChat Split-Pane Chat Workspace](docs/media/chat-workspace.png)

A full-height three-pane workspace designed for fast team discussions:
- **Left dark slate sidebar:** Channel list with live red **unread message badges**, inline custom channel creation, clickable **Online** presence items (click any member to `@mention` them), and identity footer.
- **Center message stream:** Channel header displaying persisted **channel descriptions** and a **gear settings modal** (edit description or delete custom channels with inline confirmation), scope-switchable search (**This room** / **All rooms**), **JSON / CSV / All** exports, collapsible **Pinned Messages**, syntax-labeled code blocks, playable inline **voice clip** `<audio>` players, 6-emoji reactions, and owner-only **Edit / Delete** buttons.
- **Right thread drawer:** Opens per message to keep side discussions organized with persisted replies and live reply counts.

---

### Dark Mode Workspace & Live Typing Indicator

![TaksoChat Dark Mode Workspace](docs/media/chat-dark.png)

- A persistent **light/dark theme toggle** in the shared top bar switches all pages (`/`, `/login`, `/users`, `/chat`, and `404`) instantly without page reload flashes via `localStorage`.
- Live **typing indicators** with animated activity dots appear directly above the sticky composer when teammates type in the active room.

---

### Cross-Channel Search & Jump-to-Message

![Cross-Channel Search across All Rooms](docs/media/chat-search-edit.png)

- Toggle between **This room** and **All rooms** in the chat header to search persisted SQLite history across every channel at once (`GET /api/chat/messages`).
- Matching cards display the source `#room`, author, timestamp, and message snippet — clicking any result jumps directly to that channel and briefly highlights the matching message.

---

### Voice Clip Recorder & Multi-User Reactions

![Voice Clip Recorder and Multi-User Reactions](docs/media/chat-voice-composer.png)

- The **Record Voice Clip** popover sits above the sticky message composer with **Start Recording**, **Stop**, **Discard**, live duration timer (max 2:00), audio preview playback, and optional label.

---

### User Management Directory & Profile Activity Modal (`/users`)

![Users Management Directory](docs/media/users.png)

![User Detail and Activity Log Modal](docs/media/users-modal.png)

Modernized Tailwind CSS v4 directory with live search/sort (`Newest`, `Name`, `Oldest`), clean SVG icons, and an interactive **User Detail & Activity Modal** (`GET /users/:id/details`) showing stats, account metadata, and filterable activity logs across `Messages`, `Replies`, `Reactions`, and `Account` events.

---

### Responsive Mobile Layout

<p align="left">
  <img src="docs/media/chat-mobile.png" alt="TaksoChat Responsive Mobile Layout" width="320" />
</p>

On viewports `768px` and narrower, the split-pane workspace stacks vertically—placing channels/identity above the message feed and thread drawer—so every control stays accessible on phones without horizontal overflow.

---

## Key Features

- **Multi-room real-time chat:** Seeded default channels (`#lobby`, `#general`, `#random`, `#support`) plus instant custom channel creation.
- **Unread message badges:** Global `room:activity` notifications combined with `/api/chat/rooms/summary` and `localStorage` read tracking clear automatically when you open a channel.
- **Optional account authentication:** Chat as a guest with a display name or sign in using any `/users` account for verified identity across sessions.
- **Own-message editing & deletion:** Inline editor and confirmation prompt (no browser `alert`/`confirm`), strictly authorized server-side with automatic cleanup of deleted local image/audio files.
- **Threaded replies:** Side-panel replies persisted in `thread_replies` with live count badges.
- **Pinned messages:** Collapsible banner synced per room via SQLite and Socket.io.
- **Emoji reactions:** Toggleable `👍 ❤️ 😂 🎉 😮 🚀` reactions with voter tooltips.
- **Code snippets, images & voice clips:** Syntax-labeled fenced code blocks with Copy buttons, validated image uploads (PNG/JPEG/GIF/WEBP up to 2 MB) or `http(s)` links, and browser-recorded voice clips (WebM/OGG/M4A/MP3/WAV up to 5 MB).
- **Search & exports:** Live client + SQLite search (`GET /api/chat/messages`) and downloadable CSV/JSON exports (`GET /api/chat/export`) with CSV formula neutralization.

---

## Project Structure

```text
.
├── docs/media/            # README screenshots, GIF previews, and MP4 walkthroughs
├── public/
│   ├── css/
│   │   ├── app.css            # Chat workspace styles, modal & dark theme overrides
│   │   ├── phoenix.css        # Base Bootstrap 3.3.5 styles
│   │   └── users-tailwind.css # Compiled Tailwind CSS v4 bundle (Home, Login, 404, Users)
│   ├── js/
│   │   ├── chat.js            # Socket.io client, voice recorder, global search, channel modal
│   │   ├── theme.js           # Shared light/dark toggle and password visibility controller
│   │   └── users.js           # Users directory search/sort, inline delete & detail modal
│   └── uploads/chat/          # Runtime storage for validated image & audio uploads
├── src/
│   ├── db/database.ts         # SQLite connection (WAL mode), schema & migrations
│   ├── models/
│   │   ├── chatMessage.ts     # Rooms, descriptions, messages, reactions, pins, threads
│   │   └── user.ts            # User CRUD, activity log queries & scrypt hashing
│   ├── routes/users.ts        # /users CRUD & JSON detail endpoints
│   ├── styles/users.css       # Tailwind CSS v4 input source
│   └── server.ts              # Express 5 + session + Socket.io server entry point
└── views/
    ├── auth/login.ejs         # Optional sign-in page (Tailwind CSS v4)
    ├── chat/index.ejs         # Split-pane chat workspace & channel settings modal
    ├── page/                  # Home page & 404 view (Tailwind CSS v4)
    ├── partials/              # Shared topbar header, theme init script & footer
    └── user/                  # User directory, detail modal & CRUD forms (Tailwind CSS v4)
```

---

## API & Socket.io Reference

### HTTP Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Home page with live active channel descriptions & counts |
| `GET` / `POST` | `/login` | Optional sign-in using existing `/users` accounts |
| `POST` | `/logout` | Destroy current session and return to `/chat` |
| `GET` | `/chat` | Split-pane real-time chat workspace |
| `GET` | `/users`, `/users/new`, `/users/:id`, `/users/:id/edit` | User account CRUD pages |
| `GET` | `/users/:id/details` | JSON profile summary & activity log feed for the user modal |
| `GET` | `/api/chat/rooms` | List all persisted chat rooms and descriptions |
| `GET` | `/api/chat/rooms/summary` | Latest message ID, description & count per room (unread badges) |
| `PATCH` / `DELETE` | `/api/chat/rooms/:room` | Update channel description or delete custom channel (`#lobby` protected) |
| `GET` | `/api/chat/messages?q=...&room=...` | Search persisted messages in SQLite (single room or all rooms) |
| `GET` | `/api/chat/pinned?room=...` | List pinned messages in a room |
| `GET` | `/api/chat/messages/:id/thread` | Fetch a message and its threaded replies |
| `POST` | `/api/chat/images` | Upload validated image (magic-byte check, max 2 MB) |
| `POST` | `/api/chat/audio` | Upload validated voice clip (magic-byte check, max 5 MB) |
| `GET` | `/api/chat/export?format=json\|csv&room=...` | Download room or full history export |

### Socket.io Events

| Direction | Event | Purpose |
| --- | --- | --- |
| Client → Server | `room:join` | Switch or create a channel |
| Client → Server | `chat:message` | Send text, code snippet, image, or voice clip |
| Client → Server | `message:edit` / `message:delete` | Edit or delete your own message (server-authorized) |
| Client → Server | `reaction:toggle` / `pin:toggle` | Toggle emoji reaction or pinned state |
| Client → Server | `thread:open` / `thread:reply` | Load thread history or post a threaded reply |
| Client → Server | `typing:start` / `typing:stop` | Broadcast live typing status |
| Server → Client | `room:joined` / `rooms:state` / `room:activity` | Room switch ack, channel list, and global unread activity |
| Server → Client | `room:updated` / `room:deleted` | Real-time channel description edits and channel deletion sync |
| Server → Client | `chat:history` / `chat:message` | Initial room messages and new live messages |
| Server → Client | `message:updated` / `message:deleted` | Real-time edit and deletion sync |
| Server → Client | `reaction:updated` / `pin:updated` | Updated reactions and pinned drawer state |
| Server → Client | `thread:history` / `thread:reply_created` | Thread drawer sync and live reply counts |
| Server → Client | `presence:state` / `typing:state` | Online users list and active typists |

---

## Security Highlights

- **Parameterized SQL:** All SQLite queries use prepared statements.
- **Password & session safety:** `scrypt` hashing with random salts, constant-time `timingSafeEqual` checks, session regeneration on login, and safe `next` redirect validation.
- **Server-enforced ownership:** Edits and deletions verify either the signed-in `author_id` or session `guest_owner_id`; raw internal IDs are never exposed to clients.
- **Upload & path validation:** Image and audio uploads check magic-byte file headers and size limits; deletions verify resolved paths remain inside `public/uploads/chat/`.
- **Safe rendering & exports:** Untrusted chat text is rendered with `textContent` / `createTextNode`, and CSV exports neutralize formula prefixes.

---

## Getting Started

### Prerequisites

- **Node.js** 20+ (tested on Node 22)
- **npm**

### Environment Variables

See `.env.example`:

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP server port (bound to `0.0.0.0`) |
| `SQLITE_DB_PATH` | `data/app.db` | Path to the SQLite database file inside the project directory |
| `SESSION_SECRET` | random per boot | Optional secret used to sign session cookies |

### Commands

```bash
# Install dependencies
npm install

# Run in development with live reload
npm run dev

# Type-check without emitting build files
npm run lint

# Compile TypeScript to dist/
npm run build

# Start production server
npm start
```

Open `http://localhost:3000` in your browser to explore the home page, sign in at `/login`, manage accounts at `/users`, or start chatting immediately at `/chat`.
