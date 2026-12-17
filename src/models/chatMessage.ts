import { db } from '../db/database.js';

export const DEFAULT_ROOM = 'lobby';
export const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '🚀'] as const;
const ALLOWED_EMOJI_SET = new Set<string>(ALLOWED_EMOJIS);

export type ChatMessageType = 'text' | 'code' | 'image';

export interface ReactionSummary {
  emoji: string;
  count: number;
  users: string[];
}

export interface ChatMessage {
  id: number;
  room: string;
  user: string;
  body: string;
  messageType: ChatMessageType;
  codeLang: string | null;
  imageUrl: string | null;
  isPinned: boolean;
  pinnedBy: string | null;
  pinnedAt: string | null;
  replyCount: number;
  lastReplyAt: string | null;
  reactions: ReactionSummary[];
  timestamp: string;
  createdAt: string;
}

export interface ThreadReply {
  id: number;
  parentId: number;
  room: string;
  user: string;
  body: string;
  timestamp: string;
  createdAt: string;
}

interface ChatMessageRow {
  id: number;
  room: string;
  user: string;
  body: string;
  message_type: string;
  code_lang: string | null;
  image_url: string | null;
  is_pinned: number;
  pinned_by: string | null;
  pinned_at: string | null;
  timestamp: string;
  created_at: string;
}

interface ReactionRow {
  message_id: number;
  user: string;
  emoji: string;
}

interface ThreadReplyRow {
  id: number;
  parent_id: number;
  room: string;
  user: string;
  body: string;
  timestamp: string;
  created_at: string;
}

interface ThreadSummary {
  replyCount: number;
  lastReplyAt: string | null;
}

export function isAllowedEmoji(raw: unknown): raw is string {
  return typeof raw === 'string' && ALLOWED_EMOJI_SET.has(raw);
}

export function normalizeRoom(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_ROOM;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || DEFAULT_ROOM;
}

export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/^\/uploads\/chat\/[a-z0-9-]+\.(png|jpg|gif|webp)$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeCodeLang(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_+#-]+/g, '')
    .slice(0, 32);
  return cleaned || null;
}

function normalizeMessageType(raw: unknown): ChatMessageType {
  if (raw === 'code' || raw === 'image') return raw;
  return 'text';
}

const insertRoomStmt = db.prepare<[string]>('INSERT OR IGNORE INTO chat_rooms (name) VALUES (?)');

const listRoomsStmt = db.prepare<[], { name: string }>(
  `SELECT name FROM chat_rooms
   UNION
   SELECT DISTINCT room AS name FROM chat_messages
   ORDER BY name ASC`
);

const insertStmt = db.prepare<[string, string, string, string, string | null, string | null, string]>(
  `INSERT INTO chat_messages (room, user, body, message_type, code_lang, image_url, timestamp)
   VALUES (?, ?, ?, ?, ?, ?, ?)`
);

const selectByIdStmt = db.prepare<[number], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM chat_messages
   WHERE id = ?`
);

const selectAllStmt = db.prepare<[], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM chat_messages
   ORDER BY id ASC`
);

const selectAllByRoomStmt = db.prepare<[string], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM chat_messages
   WHERE room = ?
   ORDER BY id ASC`
);

const recentByRoomStmt = db.prepare<[string, number], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM (
     SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
     FROM chat_messages
     WHERE room = ?
     ORDER BY id DESC
     LIMIT ?
   )
   ORDER BY id ASC`
);

const pinnedByRoomStmt = db.prepare<[string, number], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM chat_messages
   WHERE room = ? AND is_pinned = 1
   ORDER BY pinned_at DESC, id DESC
   LIMIT ?`
);

const updatePinStmt = db.prepare<[number, string | null, string | null, number]>(
  `UPDATE chat_messages
   SET is_pinned = ?, pinned_by = ?, pinned_at = ?
   WHERE id = ?`
);

const searchAllStmt = db.prepare<[string, string, string, number], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM (
     SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
     FROM chat_messages
     WHERE LOWER(body) LIKE LOWER(?) ESCAPE '\\'
        OR LOWER(user) LIKE LOWER(?) ESCAPE '\\'
        OR LOWER(COALESCE(code_lang, '')) LIKE LOWER(?) ESCAPE '\\'
     ORDER BY id DESC
     LIMIT ?
   )
   ORDER BY id ASC`
);

const searchByRoomStmt = db.prepare<[string, string, string, string, number], ChatMessageRow>(
  `SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
   FROM (
     SELECT id, room, user, body, message_type, code_lang, image_url, is_pinned, pinned_by, pinned_at, timestamp, created_at
     FROM chat_messages
     WHERE room = ?
       AND (LOWER(body) LIKE LOWER(?) ESCAPE '\\'
         OR LOWER(user) LIKE LOWER(?) ESCAPE '\\'
         OR LOWER(COALESCE(code_lang, '')) LIKE LOWER(?) ESCAPE '\\')
     ORDER BY id DESC
     LIMIT ?
   )
   ORDER BY id ASC`
);

const reactionsForMessageStmt = db.prepare<[number], ReactionRow>(
  `SELECT message_id, user, emoji
   FROM message_reactions
   WHERE message_id = ?
   ORDER BY id ASC`
);

const hasReactionStmt = db.prepare<[number, string, string], { id: number }>(
  `SELECT id FROM message_reactions WHERE message_id = ? AND user = ? AND emoji = ?`
);

const insertReactionStmt = db.prepare<[number, string, string]>(
  `INSERT OR IGNORE INTO message_reactions (message_id, user, emoji) VALUES (?, ?, ?)`
);

const deleteReactionStmt = db.prepare<[number, string, string]>(
  `DELETE FROM message_reactions WHERE message_id = ? AND user = ? AND emoji = ?`
);

function summarizeReactionRows(rows: ReactionRow[]): ReactionSummary[] {
  const byEmoji = new Map<string, string[]>();
  for (const row of rows) {
    const existing = byEmoji.get(row.emoji);
    if (existing) {
      existing.push(row.user);
    } else {
      byEmoji.set(row.emoji, [row.user]);
    }
  }
  const summaries: ReactionSummary[] = [];
  for (const [emoji, users] of byEmoji.entries()) {
    summaries.push({ emoji, count: users.length, users });
  }
  return summaries;
}

function getReactionsMap(messageIds: number[]): Map<number, ReactionSummary[]> {
  const result = new Map<number, ReactionSummary[]>();
  if (messageIds.length === 0) return result;

  const placeholders = messageIds.map(() => '?').join(',');
  const stmt = db.prepare<number[], ReactionRow>(
    `SELECT message_id, user, emoji
     FROM message_reactions
     WHERE message_id IN (${placeholders})
     ORDER BY id ASC`
  );
  const rows = stmt.all(...messageIds);
  const grouped = new Map<number, ReactionRow[]>();
  for (const row of rows) {
    const list = grouped.get(row.message_id);
    if (list) {
      list.push(row);
    } else {
      grouped.set(row.message_id, [row]);
    }
  }
  for (const [msgId, msgRows] of grouped.entries()) {
    result.set(msgId, summarizeReactionRows(msgRows));
  }
  return result;
}

const insertThreadReplyStmt = db.prepare<[number, string, string, string, string]>(
  `INSERT INTO thread_replies (parent_id, room, user, body, timestamp)
   VALUES (?, ?, ?, ?, ?)`
);

const selectThreadRepliesStmt = db.prepare<[number, number], ThreadReplyRow>(
  `SELECT id, parent_id, room, user, body, timestamp, created_at
   FROM thread_replies
   WHERE parent_id = ?
   ORDER BY id ASC
   LIMIT ?`
);

const countThreadRepliesStmt = db.prepare<[number], { count: number; last_reply_at: string | null }>(
  `SELECT COUNT(*) AS count, MAX(timestamp) AS last_reply_at
   FROM thread_replies
   WHERE parent_id = ?`
);

function getThreadSummaryMap(messageIds: number[]): Map<number, ThreadSummary> {
  const result = new Map<number, ThreadSummary>();
  if (messageIds.length === 0) return result;

  const placeholders = messageIds.map(() => '?').join(',');
  const stmt = db.prepare<number[], { parent_id: number; count: number; last_reply_at: string | null }>(
    `SELECT parent_id, COUNT(*) AS count, MAX(timestamp) AS last_reply_at
     FROM thread_replies
     WHERE parent_id IN (${placeholders})
     GROUP BY parent_id`
  );
  const rows = stmt.all(...messageIds);
  for (const row of rows) {
    result.set(row.parent_id, {
      replyCount: Number(row.count) || 0,
      lastReplyAt: row.last_reply_at ?? null,
    });
  }
  return result;
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function mapThreadReplyRow(row: ThreadReplyRow): ThreadReply {
  return {
    id: row.id,
    parentId: row.parent_id,
    room: row.room,
    user: row.user,
    body: row.body,
    timestamp: row.timestamp,
    createdAt: row.created_at,
  };
}

function mapRows(rows: ChatMessageRow[]): ChatMessage[] {
  const ids = rows.map((r) => r.id);
  const reactionsMap = getReactionsMap(ids);
  const threadMap = getThreadSummaryMap(ids);
  return rows.map((row) => {
    const thread = threadMap.get(row.id);
    return {
      id: row.id,
      room: row.room,
      user: row.user,
      body: row.body,
      messageType: normalizeMessageType(row.message_type),
      codeLang: row.code_lang,
      imageUrl: row.image_url,
      isPinned: Boolean(row.is_pinned),
      pinnedBy: row.pinned_by ?? null,
      pinnedAt: row.pinned_at ?? null,
      replyCount: thread?.replyCount ?? 0,
      lastReplyAt: thread?.lastReplyAt ?? null,
      reactions: reactionsMap.get(row.id) ?? [],
      timestamp: row.timestamp,
      createdAt: row.created_at,
    };
  });
}

export interface CreateMessageInput {
  user: string;
  body: string;
  room?: string;
  messageType?: ChatMessageType;
  codeLang?: string | null;
  imageUrl?: string | null;
}

export const ChatMessageRepo = {
  ensureRoom(room: unknown): string {
    const cleanRoom = normalizeRoom(room);
    insertRoomStmt.run(cleanRoom);
    return cleanRoom;
  },

  rooms(): string[] {
    const list = listRoomsStmt.all().map((row) => row.name);
    return list.sort((a, b) => {
      if (a === DEFAULT_ROOM) return -1;
      if (b === DEFAULT_ROOM) return 1;
      return a.localeCompare(b);
    });
  },

  getById(id: number): ChatMessage | undefined {
    const row = selectByIdStmt.get(id);
    return row ? mapRows([row])[0] : undefined;
  },

  all(room?: string): ChatMessage[] {
    if (room && room.trim()) {
      return mapRows(selectAllByRoomStmt.all(normalizeRoom(room)));
    }
    return mapRows(selectAllStmt.all());
  },

  recent(room = DEFAULT_ROOM, limit = 100): ChatMessage[] {
    const cleanRoom = normalizeRoom(room);
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return mapRows(recentByRoomStmt.all(cleanRoom, safeLimit));
  },

  pinned(room = DEFAULT_ROOM, limit = 50): ChatMessage[] {
    const cleanRoom = normalizeRoom(room);
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    return mapRows(pinnedByRoomStmt.all(cleanRoom, safeLimit));
  },

  search(query: string, room?: string, limit = 100): ChatMessage[] {
    const trimmed = query.trim().slice(0, 200);
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    if (!trimmed) {
      return this.recent(room || DEFAULT_ROOM, safeLimit);
    }
    const pattern = `%${escapeLike(trimmed)}%`;
    if (room && room.trim()) {
      return mapRows(
        searchByRoomStmt.all(normalizeRoom(room), pattern, pattern, pattern, safeLimit)
      );
    }
    return mapRows(searchAllStmt.all(pattern, pattern, pattern, safeLimit));
  },

  create(input: CreateMessageInput): ChatMessage {
    const cleanRoom = this.ensureRoom(input.room);
    const cleanUser = input.user.trim().slice(0, 64) || 'Guest';
    const messageType = normalizeMessageType(input.messageType);
    const cleanLang = messageType === 'code' ? normalizeCodeLang(input.codeLang) || 'plaintext' : null;
    const cleanImageUrl = messageType === 'image' ? sanitizeImageUrl(input.imageUrl) : null;
    const maxLen = messageType === 'code' ? 8000 : 2000;
    const cleanBody =
      messageType === 'code'
        ? input.body.replace(/\r\n/g, '\n').slice(0, maxLen)
        : input.body.trim().slice(0, maxLen);
    const timestamp = new Date().toLocaleTimeString();

    const info = insertStmt.run(
      cleanRoom,
      cleanUser,
      cleanBody,
      messageType,
      cleanLang,
      cleanImageUrl,
      timestamp
    );

    return {
      id: Number(info.lastInsertRowid),
      room: cleanRoom,
      user: cleanUser,
      body: cleanBody,
      messageType,
      codeLang: cleanLang,
      imageUrl: cleanImageUrl,
      isPinned: false,
      pinnedBy: null,
      pinnedAt: null,
      replyCount: 0,
      lastReplyAt: null,
      reactions: [],
      timestamp,
      createdAt: new Date().toISOString(),
    };
  },

  getThreadReplies(parentId: number, limit = 200): ThreadReply[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return selectThreadRepliesStmt.all(parentId, safeLimit).map(mapThreadReplyRow);
  },

  createReply(input: {
    parentId: number;
    user: string;
    body: string;
  }): { reply: ThreadReply; replyCount: number; lastReplyAt: string | null } | null {
    const cleanUser = input.user.trim().slice(0, 64) || 'Guest';
    const cleanBody = input.body.trim().slice(0, 2000);
    if (!cleanBody) return null;

    const runInsert = db.transaction(
      (parentId: number, actor: string, body: string) => {
        const parent = selectByIdStmt.get(parentId);
        if (!parent) return null;
        const timestamp = new Date().toLocaleTimeString();
        const info = insertThreadReplyStmt.run(parent.id, parent.room, actor, body, timestamp);
        const summary = countThreadRepliesStmt.get(parent.id);
        return {
          reply: {
            id: Number(info.lastInsertRowid),
            parentId: parent.id,
            room: parent.room,
            user: actor,
            body,
            timestamp,
            createdAt: new Date().toISOString(),
          },
          replyCount: Number(summary?.count) || 1,
          lastReplyAt: summary?.last_reply_at ?? timestamp,
        };
      }
    );

    return runInsert(input.parentId, cleanUser, cleanBody);
  },

  togglePin(messageId: number, user: string): ChatMessage | null {
    const cleanUser = user.trim().slice(0, 64) || 'Guest';
    const runToggle = db.transaction((id: number, actor: string): ChatMessage | null => {
      const existing = selectByIdStmt.get(id);
      if (!existing) return null;
      const nextPinned = existing.is_pinned ? 0 : 1;
      const nextPinnedBy = nextPinned ? actor : null;
      const nextPinnedAt = nextPinned ? new Date().toISOString() : null;
      updatePinStmt.run(nextPinned, nextPinnedBy, nextPinnedAt, id);
      const updated = selectByIdStmt.get(id);
      return updated ? mapRows([updated])[0] : null;
    });
    return runToggle(messageId, cleanUser);
  },

  toggleReaction(messageId: number, user: string, emoji: string): ReactionSummary[] | null {
    if (!isAllowedEmoji(emoji)) return null;
    const cleanUser = user.trim().slice(0, 64) || 'Guest';
    const existing = hasReactionStmt.get(messageId, cleanUser, emoji);
    if (existing) {
      deleteReactionStmt.run(messageId, cleanUser, emoji);
    } else {
      insertReactionStmt.run(messageId, cleanUser, emoji);
    }
    return summarizeReactionRows(reactionsForMessageStmt.all(messageId));
  },
};
