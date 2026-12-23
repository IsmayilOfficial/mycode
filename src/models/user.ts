import crypto from 'node:crypto';
import { db } from '../db/database.js';

export interface User {
  id: number;
  name: string;
  username: string;
  insertedAt: string;
  updatedAt: string;
}

export interface UserInput {
  name?: string;
  username?: string;
  password?: string;
}

export interface UserChangeset {
  data: UserInput;
  action: 'insert' | 'update' | null;
  errors: Partial<Record<keyof UserInput, string>>;
  valid: boolean;
}

interface UserRow {
  id: number;
  name: string;
  username: string;
  password_hash: string;
  inserted_at: string;
  updated_at: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash || !/^[0-9a-f]+$/i.test(hexHash)) return false;
  try {
    const expected = Buffer.from(hexHash, 'hex');
    const derived = crypto.scryptSync(password, salt, expected.length);
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

function mapRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    insertedAt: row.inserted_at,
    updatedAt: row.updated_at,
  };
}

const selectAllStmt = db.prepare<[], UserRow>(
  'SELECT id, name, username, password_hash, inserted_at, updated_at FROM users ORDER BY id ASC'
);

const selectByIdStmt = db.prepare<[number], UserRow>(
  'SELECT id, name, username, password_hash, inserted_at, updated_at FROM users WHERE id = ?'
);

const selectByUsernameStmt = db.prepare<[string], UserRow>(
  'SELECT id, name, username, password_hash, inserted_at, updated_at FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1'
);

const insertStmt = db.prepare<[string, string, string]>(
  'INSERT INTO users (name, username, password_hash) VALUES (?, ?, ?)'
);

const updateWithPasswordStmt = db.prepare<[string, string, string, number]>(
  "UPDATE users SET name = ?, username = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?"
);

const updateWithoutPasswordStmt = db.prepare<[string, string, number]>(
  "UPDATE users SET name = ?, username = ?, updated_at = datetime('now') WHERE id = ?"
);

const deleteStmt = db.prepare<[number]>('DELETE FROM users WHERE id = ?');

export function buildChangeset(
  data: UserInput = {},
  action: 'insert' | 'update' | null = null
): UserChangeset {
  const normalized: UserInput = {
    name: typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '',
    username: typeof data.username === 'string' ? data.username.trim().slice(0, 120) : '',
    password: typeof data.password === 'string' ? data.password.trim().slice(0, 200) : '',
  };

  const errors: Partial<Record<keyof UserInput, string>> = {};
  if (action !== null) {
    if (!normalized.name) errors.name = "can't be blank";
    if (!normalized.username) errors.username = "can't be blank";
    if (action === 'insert' && !normalized.password) {
      errors.password = "can't be blank";
    }
  }

  return {
    data: {
      name: normalized.name,
      username: normalized.username,
      password: '',
    },
    action,
    errors,
    valid: Object.keys(errors).length === 0,
  };
}

export const UserRepo = {
  all(): User[] {
    return selectAllStmt.all().map(mapRow);
  },

  get(id: number): User | undefined {
    const row = selectByIdStmt.get(id);
    return row ? mapRow(row) : undefined;
  },

  findByUsername(username: string): User | undefined {
    const trimmed = username.trim().slice(0, 120);
    if (!trimmed) return undefined;
    const row = selectByUsernameStmt.get(trimmed);
    return row ? mapRow(row) : undefined;
  },

  verifyCredentials(username: string, password: string): User | null {
    const cleanUser = username.trim().slice(0, 120);
    const cleanPass = password.trim().slice(0, 200);
    if (!cleanUser || !cleanPass) return null;
    const row = selectByUsernameStmt.get(cleanUser);
    if (!row) return null;
    return verifyPassword(cleanPass, row.password_hash) ? mapRow(row) : null;
  },

  insert(input: UserInput): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'insert');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }

    const name = (input.name ?? '').trim().slice(0, 120);
    const username = (input.username ?? '').trim().slice(0, 120);
    if (selectByUsernameStmt.get(username)) {
      changeset.errors.username = 'has already been taken';
      changeset.valid = false;
      return { ok: false, changeset };
    }
    const passwordHash = hashPassword((input.password ?? '').trim().slice(0, 200));

    const info = insertStmt.run(name, username, passwordHash);
    const created = this.get(Number(info.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load newly created user');
    }
    return { ok: true, user: created };
  },

  update(
    existing: User,
    input: UserInput
  ): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'update');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }

    const name = (input.name ?? '').trim().slice(0, 120);
    const username = (input.username ?? '').trim().slice(0, 120);
    const conflict = selectByUsernameStmt.get(username);
    if (conflict && conflict.id !== existing.id) {
      changeset.errors.username = 'has already been taken';
      changeset.valid = false;
      return { ok: false, changeset };
    }
    const rawPassword = (input.password ?? '').trim().slice(0, 200);

    if (rawPassword) {
      updateWithPasswordStmt.run(name, username, hashPassword(rawPassword), existing.id);
    } else {
      updateWithoutPasswordStmt.run(name, username, existing.id);
    }

    const updated = this.get(existing.id);
    if (!updated) {
      throw new Error('Failed to load updated user');
    }
    return { ok: true, user: updated };
  },

  delete(id: number): boolean {
    const info = deleteStmt.run(id);
    return info.changes > 0;
  },

  getDetails(user: User): UserDetailsPayload {
    const messageRows = selectUserMessagesStmt.all(user.id, user.username, user.name);
    const replyRows = selectUserRepliesStmt.all(user.username, user.name);
    const reactionRows = selectUserReactionsStmt.all(user.username, user.name);
    const summaryRow = selectUserMessageStatsStmt.get(user.id, user.username, user.name);
    const replyCountRow = selectUserReplyCountStmt.get(user.username, user.name);
    const reactionCountRow = selectUserReactionCountStmt.get(user.username, user.name);
    const roomRows = selectUserRoomsStmt.all(user.id, user.username, user.name);

    const activeRooms = roomRows.map((r) => r.room);
    const activities: UserActivityItem[] = [];

    for (const msg of messageRows) {
      const preview = summarizeBody(msg.body, msg.message_type, msg.audio_duration);
      const isVoice = msg.message_type === 'audio' || Boolean(msg.audio_url);
      const isImage = Boolean(msg.image_url);
      const isCode = msg.message_type === 'code';

      let type: UserActivityType = 'message';
      let title = `Sent a message in #${msg.room}`;
      if (isVoice) {
        type = 'voice';
        title = `Shared a voice clip in #${msg.room}`;
      } else if (isImage) {
        type = 'image';
        title = `Shared an image in #${msg.room}`;
      } else if (isCode) {
        type = 'code';
        title = `Posted a code snippet in #${msg.room}`;
      }

      const metaParts: string[] = [`#${msg.room}`];
      if (msg.is_pinned) metaParts.push('Pinned');
      if (msg.edited_at) metaParts.push('Edited');

      activities.push({
        id: `msg-${msg.id}`,
        category: 'messages',
        type,
        title,
        detail: preview,
        room: msg.room,
        timestamp: msg.created_at,
        meta: metaParts.join(' · '),
      });
    }

    for (const reply of replyRows) {
      activities.push({
        id: `reply-${reply.id}`,
        category: 'replies',
        type: 'reply',
        title: `Replied in a thread in #${reply.room}`,
        detail: truncateText(reply.body, 140),
        room: reply.room,
        timestamp: reply.created_at,
        meta: `#${reply.room} · Thread #${reply.parent_id}`,
      });
    }

    for (const reaction of reactionRows) {
      activities.push({
        id: `react-${reaction.id}`,
        category: 'reactions',
        type: 'reaction',
        title: `Reacted ${reaction.emoji} in #${reaction.room}`,
        detail: reaction.message_body
          ? `On: "${truncateText(reaction.message_body, 100)}"`
          : `On message #${reaction.message_id}`,
        room: reaction.room,
        timestamp: reaction.created_at,
        meta: `#${reaction.room}`,
      });
    }

    if (user.updatedAt && user.updatedAt !== user.insertedAt) {
      activities.push({
        id: `acct-update-${user.id}`,
        category: 'account',
        type: 'account_updated',
        title: 'Profile updated',
        detail: `Account @${user.username} details were saved.`,
        room: null,
        timestamp: user.updatedAt,
        meta: 'Account',
      });
    }

    activities.push({
      id: `acct-create-${user.id}`,
      category: 'account',
      type: 'account_created',
      title: 'Account created',
      detail: `Joined TaksoChat as @${user.username}.`,
      room: null,
      timestamp: user.insertedAt,
      meta: 'Account',
    });

    activities.sort((a, b) => parseSqlTimestamp(b.timestamp) - parseSqlTimestamp(a.timestamp));

    const chatActivityTimestamps = activities
      .filter((item) => item.category !== 'account')
      .map((item) => item.timestamp);

    return {
      user,
      stats: {
        messagesCount: summaryRow?.messages_count ?? 0,
        repliesCount: replyCountRow?.count ?? 0,
        reactionsCount: reactionCountRow?.count ?? 0,
        voiceClipsCount: summaryRow?.voice_count ?? 0,
        pinnedCount: summaryRow?.pinned_count ?? 0,
        activeRoomsCount: activeRooms.length,
        activeRooms,
      },
      lastActiveAt: chatActivityTimestamps[0] ?? null,
      activities: activities.slice(0, 30),
    };
  },
};

export type UserActivityCategory = 'messages' | 'replies' | 'reactions' | 'account';
export type UserActivityType =
  | 'message'
  | 'voice'
  | 'image'
  | 'code'
  | 'reply'
  | 'reaction'
  | 'account_created'
  | 'account_updated';

export interface UserActivityItem {
  id: string;
  category: UserActivityCategory;
  type: UserActivityType;
  title: string;
  detail: string;
  room: string | null;
  timestamp: string;
  meta: string;
}

export interface UserDetailsPayload {
  user: User;
  stats: {
    messagesCount: number;
    repliesCount: number;
    reactionsCount: number;
    voiceClipsCount: number;
    pinnedCount: number;
    activeRoomsCount: number;
    activeRooms: string[];
  };
  lastActiveAt: string | null;
  activities: UserActivityItem[];
}

interface MessageActivityRow {
  id: number;
  room: string;
  body: string;
  message_type: string;
  image_url: string | null;
  audio_url: string | null;
  audio_duration: number | null;
  is_pinned: number;
  edited_at: string | null;
  created_at: string;
}

interface ReplyActivityRow {
  id: number;
  parent_id: number;
  room: string;
  body: string;
  created_at: string;
}

interface ReactionActivityRow {
  id: number;
  message_id: number;
  emoji: string;
  created_at: string;
  room: string;
  message_body: string | null;
}

interface MessageStatsRow {
  messages_count: number;
  voice_count: number;
  pinned_count: number;
}

const selectUserMessagesStmt = db.prepare<[number, string, string], MessageActivityRow>(`
  SELECT id, room, body, message_type, image_url, audio_url, audio_duration, is_pinned, edited_at, created_at
  FROM chat_messages
  WHERE author_id = ? OR (author_id IS NULL AND (LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)))
  ORDER BY created_at DESC, id DESC
  LIMIT 15
`);

const selectUserRepliesStmt = db.prepare<[string, string], ReplyActivityRow>(`
  SELECT id, parent_id, room, body, created_at
  FROM thread_replies
  WHERE LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)
  ORDER BY created_at DESC, id DESC
  LIMIT 10
`);

const selectUserReactionsStmt = db.prepare<[string, string], ReactionActivityRow>(`
  SELECT r.id, r.message_id, r.emoji, r.created_at, m.room, m.body AS message_body
  FROM message_reactions r
  INNER JOIN chat_messages m ON m.id = r.message_id
  WHERE LOWER(r.user) = LOWER(?) OR LOWER(r.user) = LOWER(?)
  ORDER BY r.created_at DESC, r.id DESC
  LIMIT 10
`);

const selectUserMessageStatsStmt = db.prepare<[number, string, string], MessageStatsRow>(`
  SELECT
    COUNT(*) AS messages_count,
    SUM(CASE WHEN message_type = 'audio' OR audio_url IS NOT NULL THEN 1 ELSE 0 END) AS voice_count,
    SUM(CASE WHEN is_pinned = 1 THEN 1 ELSE 0 END) AS pinned_count
  FROM chat_messages
  WHERE author_id = ? OR (author_id IS NULL AND (LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)))
`);

const selectUserReplyCountStmt = db.prepare<[string, string], { count: number }>(`
  SELECT COUNT(*) AS count
  FROM thread_replies
  WHERE LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)
`);

const selectUserReactionCountStmt = db.prepare<[string, string], { count: number }>(`
  SELECT COUNT(*) AS count
  FROM message_reactions
  WHERE LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)
`);

const selectUserRoomsStmt = db.prepare<[number, string, string], { room: string }>(`
  SELECT DISTINCT room
  FROM chat_messages
  WHERE author_id = ? OR (author_id IS NULL AND (LOWER(user) = LOWER(?) OR LOWER(user) = LOWER(?)))
  ORDER BY room ASC
`);

function truncateText(value: string | null | undefined, maxLen: number): string {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function summarizeBody(body: string, messageType: string, duration: number | null): string {
  if (messageType === 'audio') {
    const secs = typeof duration === 'number' && Number.isFinite(duration) ? Math.round(duration) : null;
    const base = truncateText(body, 90);
    if (base && base !== 'Voice message') return base;
    return secs !== null ? `Voice clip (${secs}s)` : 'Voice clip';
  }
  const text = truncateText(body, 140);
  if (text) return text;
  if (messageType === 'image') return 'Image attachment';
  return 'Message';
}

function parseSqlTimestamp(raw: string): number {
  if (!raw) return 0;
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}
