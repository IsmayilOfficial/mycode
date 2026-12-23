import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const defaultDataDir = path.join(rootDir, 'data');

function resolveDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (!configured) {
    return path.join(defaultDataDir, 'app.db');
  }
  const resolved = path.resolve(rootDir, configured);
  if (!resolved.startsWith(rootDir + path.sep)) {
    throw new Error('SQLITE_DB_PATH must resolve inside the application directory');
  }
  return resolved;
}

const dbPath = resolveDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    inserted_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chat_rooms (
    name TEXT PRIMARY KEY,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT NOT NULL DEFAULT 'lobby',
    user TEXT NOT NULL,
    author_id INTEGER,
    guest_owner_id TEXT,
    body TEXT NOT NULL,
    message_type TEXT NOT NULL DEFAULT 'text',
    code_lang TEXT,
    image_url TEXT,
    audio_url TEXT,
    audio_duration REAL,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    pinned_by TEXT,
    pinned_at TEXT,
    edited_at TEXT,
    timestamp TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS message_reactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL,
    user TEXT NOT NULL,
    emoji TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(message_id, user, emoji),
    FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS thread_replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER NOT NULL,
    room TEXT NOT NULL,
    user TEXT NOT NULL,
    body TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (parent_id) REFERENCES chat_messages(id) ON DELETE CASCADE
  );
`);

db.exec('CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id ON message_reactions (message_id);');
db.exec('CREATE INDEX IF NOT EXISTS idx_thread_replies_parent_id ON thread_replies (parent_id, id);');

// Migrate pre-existing chat_messages table columns if missing
const columns = db.prepare('PRAGMA table_info(chat_messages)').all() as Array<{ name: string }>;
const colSet = new Set(columns.map((c) => c.name));

if (!colSet.has('room')) {
  db.exec("ALTER TABLE chat_messages ADD COLUMN room TEXT NOT NULL DEFAULT 'lobby';");
}
if (!colSet.has('author_id')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN author_id INTEGER;');
}
if (!colSet.has('guest_owner_id')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN guest_owner_id TEXT;');
}
if (!colSet.has('message_type')) {
  db.exec("ALTER TABLE chat_messages ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text';");
}
if (!colSet.has('code_lang')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN code_lang TEXT;');
}
if (!colSet.has('image_url')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN image_url TEXT;');
}
if (!colSet.has('audio_url')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN audio_url TEXT;');
}
if (!colSet.has('audio_duration')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN audio_duration REAL;');
}
if (!colSet.has('is_pinned')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0;');
}
if (!colSet.has('pinned_by')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN pinned_by TEXT;');
}
if (!colSet.has('pinned_at')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN pinned_at TEXT;');
}
if (!colSet.has('edited_at')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN edited_at TEXT;');
}

db.exec('CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON chat_messages (room, id);');
db.exec('CREATE INDEX IF NOT EXISTS idx_chat_messages_room_pinned ON chat_messages (room, is_pinned, id);');

// Migrate pre-existing chat_rooms table columns if missing
const roomColumns = db.prepare('PRAGMA table_info(chat_rooms)').all() as Array<{ name: string }>;
const roomColSet = new Set(roomColumns.map((c) => c.name));
if (!roomColSet.has('description')) {
  db.exec("ALTER TABLE chat_rooms ADD COLUMN description TEXT NOT NULL DEFAULT '';");
}

// Seed default channels and initial descriptions when empty
const seedRoomStmt = db.prepare('INSERT OR IGNORE INTO chat_rooms (name, description) VALUES (?, ?)');
const seedRoomDescStmt = db.prepare(
  "UPDATE chat_rooms SET description = ? WHERE name = ? AND TRIM(description) = ''"
);
const defaultRooms: Array<[string, string]> = [
  ['lobby', 'Welcome room for quick updates, introductions, and workspace announcements.'],
  ['general', 'Everyday team discussions, project check-ins, and shared notes.'],
  ['random', 'Casual chat, music links, interesting finds, and off-topic breaks.'],
  ['support', 'Questions, troubleshooting help, and bug reports for the workspace.'],
];
for (const [roomName, description] of defaultRooms) {
  seedRoomStmt.run(roomName, description);
  seedRoomDescStmt.run(description, roomName);
}
