import crypto from 'node:crypto';
import { db } from '../db/database.js';

export const DEFAULT_ROOM = 'lobby';
export const ALLOWED_EMOJIS = ['👍', '❤️', '😂', '🎉', '😮', '🚀'] as const;
const ALLOWED_EMOJI_SET = new Set<string>(ALLOWED_EMOJIS);

export type ChatMessageType = 'text' | 'code' | 'image' | 'audio';

export interface ReactionSummary {
  emoji: string;
  count: number;
  users: string[];
}

export interface ChatMessage {
  id: number;
  room: string;
  user: string;
  isVerified: boolean;
  ownerTag: string | null;
  body: string;
  messageType: ChatMessageType;
  codeLang: string | null;
  imageUrl: string | null;
  audioUrl: string | null;
  audioDuration: number | null;
  isPinned: boolean;
  pinnedBy: string | null;
  pinnedAt: string | null;
  editedAt: string | null;
  replyCount: number;
  lastReplyAt: string | null;
  reactions: ReactionSummary[];
  timestamp: string;
  createdAt: string;
}

export interface RoomSummary {
  name: string;
  description: string;
  latestMessageId: number;
  messageCount: number;
}

export interface MessageOwnership {
  id: number;
  room: string;
  messageType: ChatMessageType;
  authorId: number | null;
  guestOwnerId: string | null;
  imageUrl: string | null;
  audioUrl: string | null;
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
  author_id: number | null;
  guest_owner_id: string | null;
  body: string;
  message_type: string;
  code_lang: string | null;
  image_url: string | null;
  audio_url: string | null;
  audio_duration: number | null;
  is_pinned: number;
  pinned_by: string | null;
  pinned_at: string | null;
  edited_at: string | null;
  timestamp: string;
  created_at: string;
}

export function computeOwnerTag(
  authorId: number | null | undefined,
  guestOwnerId: string | null | undefined
): string | null {
  if (typeof authorId === 'number' && Number.isInteger(authorId) && authorId > 0) {
    return crypto.createHash('sha256').update(`user:${authorId}`).digest('hex').slice(0, 16);
  }
  if (typeof guestOwnerId === 'string' && guestOwnerId.trim()) {
    return crypto
      .createHash('sha256')
      .update(`guest:${guestOwnerId.trim()}`)
      .digest('hex')
      .slice(0, 16);
  }
  return null;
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

export function sanitizeAudioUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return null;
  if (/^\/uploads\/chat\/audio\/[a-z0-9-]+\.(webm|ogg|m4a|mp3|wav)$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function normalizeAudioDuration(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null;
  return Math.round(Math.min(600, raw) * 10) / 10;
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
  if (raw === 'code' || raw === 'image' || raw === 'audio') return raw;
  return 'text';
}

const insertRoomStmt = db.prepare<[string]>('INSERT OR IGNORE INTO chat_rooms (name) VALUES (?)');

const selectRoomStmt = db.prepare<[string], { name: string; description: string }>(
  'SELECT name, description FROM chat_rooms WHERE name = ? LIMIT 1'
);

const updateRoomDescStmt = db.prepare<[string, string]>(
  'UPDATE chat_rooms SET description = ? WHERE name = ?'
);

const deleteRoomMessagesStmt = db.prepare<[string]>('DELETE FROM chat_messages WHERE room = ?');
const deleteRoomStmt = db.prepare<[string]>('DELETE FROM chat_rooms WHERE name = ?');
const selectRoomUploadsStmt = db.prepare<
  [string],
  { image_url: string | null; audio_url: string | null }
>('SELECT image_url, audio_url FROM chat_messages WHERE room = ? AND (image_url IS NOT NULL OR audio_url IS NOT NULL)');

const listRoomsStmt = db.prepare<[], { name: string }>(
  `SELECT name FROM chat_rooms
   UNION
   SELECT DISTINCT room AS name FROM chat_messages
   ORDER BY name ASC`
);

const insertStmt = db.prepare<
  [
    string,
    string,
    number | null,
    string | null,
    string,
    string,
    string | null,
    string | null,
    string | null,
    number | null,
    string,
  ]
>(
  `INSERT INTO chat_messages (room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, timestamp)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

const selectByIdStmt = db.prepare<[number], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM chat_messages
   WHERE id = ?`
);

const selectAllStmt = db.prepare<[], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM chat_messages
   ORDER BY id ASC`
);

const selectAllByRoomStmt = db.prepare<[string], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM chat_messages
   WHERE room = ?
   ORDER BY id ASC`
);

const recentByRoomStmt = db.prepare<[string, number], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM (
     SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
     FROM chat_messages
     WHERE room = ?
     ORDER BY id DESC
     LIMIT ?
   )
   ORDER BY id ASC`
);

const pinnedByRoomStmt = db.prepare<[string, number], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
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

const updateBodyStmt = db.prepare<[string, string, number]>(
  `UPDATE chat_messages
   SET body = ?, edited_at = ?
   WHERE id = ?`
);

const deleteMessageStmt = db.prepare<[number]>('DELETE FROM chat_messages WHERE id = ?');

const roomSummariesStmt = db.prepare<
  [],
  { name: string; description: string; latest_message_id: number; message_count: number }
>(
  `SELECT r.name AS name,
          COALESCE(cr.description, '') AS description,
          COALESCE(MAX(m.id), 0) AS latest_message_id,
          COUNT(m.id) AS message_count
   FROM (
     SELECT name FROM chat_rooms
     UNION
     SELECT DISTINCT room AS name FROM chat_messages
   ) r
   LEFT JOIN chat_rooms cr ON cr.name = r.name
   LEFT JOIN chat_messages m ON m.room = r.name
   GROUP BY r.name, cr.description
   ORDER BY r.name ASC`
);

const searchAllStmt = db.prepare<[string, string, string, number], ChatMessageRow>(
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM (
     SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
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
  `SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
   FROM (
     SELECT id, room, user, author_id, guest_owner_id, body, message_type, code_lang, image_url, audio_url, audio_duration, is_pinned, pinned_by, pinned_at, edited_at, timestamp, created_at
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
      isVerified: row.author_id !== null,
      ownerTag: computeOwnerTag(row.author_id, row.guest_owner_id),
      body: row.body,
      messageType: normalizeMessageType(row.message_type),
      codeLang: row.code_lang,
      imageUrl: row.image_url,
      audioUrl: row.audio_url ?? null,
      audioDuration: typeof row.audio_duration === 'number' ? row.audio_duration : null,
      isPinned: Boolean(row.is_pinned),
      pinnedBy: row.pinned_by ?? null,
      pinnedAt: row.pinned_at ?? null,
      editedAt: row.edited_at ?? null,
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
  authorId?: number | null;
  guestOwnerId?: string | null;
  body: string;
  room?: string;
  messageType?: ChatMessageType;
  codeLang?: string | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
  audioDuration?: number | null;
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

  roomSummaries(): RoomSummary[] {
    const rows = roomSummariesStmt.all().map((row) => ({
      name: row.name,
      description: row.description || '',
      latestMessageId: Number(row.latest_message_id) || 0,
      messageCount: Number(row.message_count) || 0,
    }));
    return rows.sort((a, b) => {
      if (a.name === DEFAULT_ROOM) return -1;
      if (b.name === DEFAULT_ROOM) return 1;
      return a.name.localeCompare(b.name);
    });
  },

  getRoomDescription(room: string): string {
    const cleanRoom = normalizeRoom(room);
    const row = selectRoomStmt.get(cleanRoom);
    return row?.description ?? '';
  },

  updateRoomDescription(room: string, rawDescription: string): { name: string; description: string } | null {
    const cleanRoom = normalizeRoom(room);
    const existing = selectRoomStmt.get(cleanRoom);
    if (!existing) return null;
    const cleanDescription = String(rawDescription ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    updateRoomDescStmt.run(cleanDescription, cleanRoom);
    return { name: cleanRoom, description: cleanDescription };
  },

  deleteRoom(room: string): { deleted: boolean; imageUrls: string[]; audioUrls: string[] } {
    const cleanRoom = normalizeRoom(room);
    if (cleanRoom === DEFAULT_ROOM) {
      return { deleted: false, imageUrls: [], audioUrls: [] };
    }
    const runDelete = db.transaction((target: string) => {
      const uploads = selectRoomUploadsStmt.all(target);
      const imageUrls = uploads.map((u) => u.image_url).filter((u): u is string => Boolean(u));
      const audioUrls = uploads.map((u) => u.audio_url).filter((u): u is string => Boolean(u));
      const msgRes = deleteRoomMessagesStmt.run(target);
      const roomRes = deleteRoomStmt.run(target);
      return {
        deleted: roomRes.changes > 0 || msgRes.changes > 0,
        imageUrls,
        audioUrls,
      };
    });
    return runDelete(cleanRoom);
  },

  getById(id: number): ChatMessage | undefined {
    const row = selectByIdStmt.get(id);
    return row ? mapRows([row])[0] : undefined;
  },

  getOwnership(id: number): MessageOwnership | undefined {
    const row = selectByIdStmt.get(id);
    if (!row) return undefined;
    return {
      id: row.id,
      room: row.room,
      messageType: normalizeMessageType(row.message_type),
      authorId: row.author_id ?? null,
      guestOwnerId: row.guest_owner_id ?? null,
      imageUrl: row.image_url ?? null,
      audioUrl: row.audio_url ?? null,
    };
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
    const cleanAuthorId =
      typeof input.authorId === 'number' && Number.isInteger(input.authorId) && input.authorId > 0
        ? input.authorId
        : null;
    const cleanGuestOwnerId =
      cleanAuthorId === null && typeof input.guestOwnerId === 'string' && input.guestOwnerId.trim()
        ? input.guestOwnerId.trim().slice(0, 128)
        : null;
    const messageType = normalizeMessageType(input.messageType);
    const cleanLang = messageType === 'code' ? normalizeCodeLang(input.codeLang) || 'plaintext' : null;
    const cleanImageUrl = messageType === 'image' ? sanitizeImageUrl(input.imageUrl) : null;
    const cleanAudioUrl = messageType === 'audio' ? sanitizeAudioUrl(input.audioUrl) : null;
    const cleanAudioDuration =
      messageType === 'audio' ? normalizeAudioDuration(input.audioDuration) : null;
    const maxLen = messageType === 'code' ? 8000 : 2000;
    const cleanBody =
      messageType === 'code'
        ? input.body.replace(/\r\n/g, '\n').slice(0, maxLen)
        : input.body.trim().slice(0, maxLen);
    const timestamp = new Date().toLocaleTimeString();

    const info = insertStmt.run(
      cleanRoom,
      cleanUser,
      cleanAuthorId,
      cleanGuestOwnerId,
      cleanBody,
      messageType,
      cleanLang,
      cleanImageUrl,
      cleanAudioUrl,
      cleanAudioDuration,
      timestamp
    );

    return {
      id: Number(info.lastInsertRowid),
      room: cleanRoom,
      user: cleanUser,
      isVerified: cleanAuthorId !== null,
      ownerTag: computeOwnerTag(cleanAuthorId, cleanGuestOwnerId),
      body: cleanBody,
      messageType,
      codeLang: cleanLang,
      imageUrl: cleanImageUrl,
      audioUrl: cleanAudioUrl,
      audioDuration: cleanAudioDuration,
      isPinned: false,
      pinnedBy: null,
      pinnedAt: null,
      editedAt: null,
      replyCount: 0,
      lastReplyAt: null,
      reactions: [],
      timestamp,
      createdAt: new Date().toISOString(),
    };
  },

  editMessage(messageId: number, rawBody: string): ChatMessage | null {
    const runEdit = db.transaction((id: number, inputBody: string): ChatMessage | null => {
      const existing = selectByIdStmt.get(id);
      if (!existing) return null;
      const msgType = normalizeMessageType(existing.message_type);
      const maxLen = msgType === 'code' ? 8000 : 2000;
      const cleanBody =
        msgType === 'code'
          ? inputBody.replace(/\r\n/g, '\n').slice(0, maxLen)
          : inputBody.trim().slice(0, maxLen);
      if ((msgType === 'text' || msgType === 'code') && !cleanBody.trim()) {
        return null;
      }
      updateBodyStmt.run(cleanBody, new Date().toISOString(), id);
      const updated = selectByIdStmt.get(id);
      return updated ? mapRows([updated])[0] : null;
    });
    return runEdit(messageId, rawBody);
  },

  deleteMessage(messageId: number): MessageOwnership | null {
    const existing = this.getOwnership(messageId);
    if (!existing) return null;
    const info = deleteMessageStmt.run(messageId);
    return info.changes > 0 ? existing : null;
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
