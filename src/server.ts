import express, { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import usersRouter from './routes/users.js';
import { ChatMessageRepo, normalizeRoom, sanitizeImageUrl, isAllowedEmoji } from './models/chatMessage.js';
import './db/database.js';

declare module 'express-session' {
  interface SessionData {
    flash?: {
      info?: string;
      error?: string;
    };
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(rootDir, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'none',
      secure: 'auto',
    },
  })
);

// Verify Origin matches Host/X-Forwarded-Host on state-changing requests
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin');
    const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return res.status(403).send('Forbidden: origin mismatch');
        }
      } catch {
        return res.status(403).send('Forbidden: invalid origin');
      }
    }
  }
  next();
});

// Expose flash messages and current path to templates
app.use((req: Request, res: Response, next: NextFunction) => {
  res.locals.flash = req.session.flash || {};
  delete req.session.flash;
  res.locals.currentPath = req.path;
  next();
});

app.use(express.static(path.join(rootDir, 'public')));

// Takso home page
app.get('/', (_req: Request, res: Response) => {
  res.render('page/index', { title: 'Hello Takso!' });
});

// Takso Users CRUD
app.use('/users', usersRouter);

// PhoenixChat room page
app.get('/chat', (req: Request, res: Response) => {
  const rawUser = typeof req.query.user === 'string' ? req.query.user.trim() : '';
  const user = rawUser.slice(0, 64) || 'Guest';
  const room = ChatMessageRepo.ensureRoom(req.query.room);
  res.render('chat/index', {
    title: 'Hello PhoenixChat!',
    user,
    room,
    rooms: ChatMessageRepo.rooms(),
  });
});

// List available persisted chat rooms
app.get('/api/chat/rooms', (_req: Request, res: Response) => {
  res.json({ rooms: ChatMessageRepo.rooms() });
});

// Search persisted chat messages in SQLite (optionally scoped to a room)
app.get('/api/chat/messages', (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
  const query = rawQuery.trim().slice(0, 200);
  const rawRoom = typeof req.query.room === 'string' ? req.query.room.trim() : '';
  const room = rawRoom ? normalizeRoom(rawRoom) : undefined;
  const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 100;
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, rawLimit)) : 100;

  const messages = ChatMessageRepo.search(query, room, limit);
  res.json({ query, room: room || null, messages });
});

// List pinned messages for a room
app.get('/api/chat/pinned', (req: Request, res: Response) => {
  const rawRoom = typeof req.query.room === 'string' ? req.query.room.trim() : '';
  const room = ChatMessageRepo.ensureRoom(rawRoom);
  res.json({ room, messages: ChatMessageRepo.pinned(room) });
});

// Get a message and its persisted threaded replies
app.get('/api/chat/messages/:id/thread', (req: Request, res: Response) => {
  const idParam = typeof req.params.id === 'string' ? req.params.id : '';
  const rawId = Number.parseInt(idParam, 10);
  if (!Number.isInteger(rawId) || rawId <= 0 || String(rawId) !== idParam) {
    return res.status(400).json({ error: 'Valid message id is required' });
  }
  const parent = ChatMessageRepo.getById(rawId);
  if (!parent) {
    return res.status(404).json({ error: 'Message not found' });
  }
  const rawRoom = typeof req.query.room === 'string' ? req.query.room.trim() : '';
  if (rawRoom && parent.room !== normalizeRoom(rawRoom)) {
    return res.status(404).json({ error: 'Message not found in specified room' });
  }
  return res.json({
    parent,
    replies: ChatMessageRepo.getThreadReplies(parent.id),
  });
});

const uploadDir = path.resolve(rootDir, 'public', 'uploads', 'chat');
fs.mkdirSync(uploadDir, { recursive: true });

function detectImageExtension(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // GIF: GIF8
  if (buf.subarray(0, 4).toString('ascii') === 'GIF8') {
    return '.gif';
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

// Upload an image file (PNG, JPEG, GIF, WEBP up to 2 MB) for sharing in chat rooms
app.post(
  '/api/chat/images',
  express.raw({
    type: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
    limit: '2mb',
  }),
  (req: Request, res: Response) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: 'Please upload a valid PNG, JPEG, GIF, or WEBP image.' });
    }
    const ext = detectImageExtension(req.body);
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported or corrupted image file.' });
    }

    const filename = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(uploadDir, filename);
    if (!targetPath.startsWith(uploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path.' });
    }

    fs.writeFileSync(targetPath, req.body);
    return res.status(201).json({ url: `/uploads/chat/${filename}` });
  }
);

function formatCsvCell(value: string | number): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

// Export persisted chat messages (all or by room) as downloadable JSON or CSV
app.get('/api/chat/export', (req: Request, res: Response) => {
  const rawFormat = typeof req.query.format === 'string' ? req.query.format.trim().toLowerCase() : 'json';
  if (rawFormat !== 'json' && rawFormat !== 'csv') {
    return res.status(400).json({ error: 'Invalid format. Supported values are json and csv.' });
  }

  const rawRoom = typeof req.query.room === 'string' ? req.query.room.trim() : '';
  const room = rawRoom ? normalizeRoom(rawRoom) : undefined;
  const messages = ChatMessageRepo.all(room);
  const fileSuffix = room ? `-${room}` : '';
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (rawFormat === 'csv') {
    const header = 'id,room,user,message_type,code_lang,image_url,is_pinned,pinned_by,pinned_at,body,timestamp,created_at';
    const rows = messages.map((msg) =>
      [
        formatCsvCell(msg.id),
        formatCsvCell(msg.room),
        formatCsvCell(msg.user),
        formatCsvCell(msg.messageType),
        formatCsvCell(msg.codeLang ?? ''),
        formatCsvCell(msg.imageUrl ?? ''),
        formatCsvCell(msg.isPinned ? 'true' : 'false'),
        formatCsvCell(msg.pinnedBy ?? ''),
        formatCsvCell(msg.pinnedAt ?? ''),
        formatCsvCell(msg.body),
        formatCsvCell(msg.timestamp),
        formatCsvCell(msg.createdAt),
      ].join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="chat-messages${fileSuffix}.csv"`);
    return res.send(csv);
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="chat-messages${fileSuffix}.json"`);
  return res.send(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        room: room || 'all',
        count: messages.length,
        messages,
      },
      null,
      2
    )
  );
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).render('page/not_found', { title: 'Page Not Found' });
});

const server = http.createServer(app);

// Socket.io server for PhoenixChat multi-room presence & SQLite-persisted messages on port 3000
interface OnlineClient {
  user: string;
  room: string;
  onlineAt: string;
  typing: boolean;
}

const onlineClients = new Map<string, OnlineClient>();

const io = new SocketIOServer(server, {
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || '').split(',')[0].trim();
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          return callback('Origin mismatch', false);
        }
      } catch {
        return callback('Invalid origin', false);
      }
    }
    callback(null, true);
  },
});

function broadcastPresence(room: string) {
  const userMap = new Map<string, { user: string; onlineAt: string }>();
  for (const entry of onlineClients.values()) {
    if (entry.room === room && !userMap.has(entry.user)) {
      userMap.set(entry.user, { user: entry.user, onlineAt: entry.onlineAt });
    }
  }
  io.to(room).emit('presence:state', {
    room,
    users: Array.from(userMap.values()),
  });
}

function broadcastTyping(room: string) {
  const typingUsers = new Set<string>();
  for (const entry of onlineClients.values()) {
    if (entry.room === room && entry.typing) {
      typingUsers.add(entry.user);
    }
  }
  io.to(room).emit('typing:state', {
    room,
    users: Array.from(typingUsers),
  });
}

function broadcastRooms() {
  io.emit('rooms:state', ChatMessageRepo.rooms());
}

io.on('connection', (socket) => {
  const authUser = socket.handshake.auth?.user;
  const queryUser = socket.handshake.query?.user;
  const rawUser =
    typeof authUser === 'string'
      ? authUser
      : typeof queryUser === 'string'
        ? queryUser
        : '';
  const user = rawUser.trim().slice(0, 64) || 'Guest';

  const authRoom = socket.handshake.auth?.room;
  const queryRoom = socket.handshake.query?.room;
  const rawRoom =
    typeof authRoom === 'string'
      ? authRoom
      : typeof queryRoom === 'string'
        ? queryRoom
        : '';
  const initialRoom = ChatMessageRepo.ensureRoom(rawRoom);

  socket.join(initialRoom);
  onlineClients.set(socket.id, {
    user,
    room: initialRoom,
    onlineAt: new Date().toLocaleTimeString(),
    typing: false,
  });

  socket.emit('room:joined', { room: initialRoom });
  socket.emit('chat:history', {
    room: initialRoom,
    messages: ChatMessageRepo.recent(initialRoom, 100),
    pinnedMessages: ChatMessageRepo.pinned(initialRoom),
  });
  broadcastPresence(initialRoom);
  broadcastTyping(initialRoom);
  broadcastRooms();

  socket.on(
    'room:join',
    (
      payload: unknown,
      ack?: (response: { ok: boolean; room?: string; error?: string }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid room payload' });
        return;
      }
      const rawTarget = (payload as { room?: unknown }).room;
      if (typeof rawTarget !== 'string' || !rawTarget.trim()) {
        ack?.({ ok: false, error: 'Room name is required' });
        return;
      }

      const nextRoom = ChatMessageRepo.ensureRoom(rawTarget);
      const client = onlineClients.get(socket.id);
      if (client && client.room !== nextRoom) {
        const prevRoom = client.room;
        const wasTyping = client.typing;
        socket.leave(prevRoom);
        client.room = nextRoom;
        client.typing = false;
        client.onlineAt = new Date().toLocaleTimeString();
        socket.join(nextRoom);
        broadcastPresence(prevRoom);
        if (wasTyping) {
          broadcastTyping(prevRoom);
        }
      } else if (client) {
        client.typing = false;
        socket.join(nextRoom);
      }

      socket.emit('room:joined', { room: nextRoom });
      socket.emit('chat:history', {
        room: nextRoom,
        messages: ChatMessageRepo.recent(nextRoom, 100),
        pinnedMessages: ChatMessageRepo.pinned(nextRoom),
      });
      broadcastPresence(nextRoom);
      broadcastTyping(nextRoom);
      broadcastRooms();
      ack?.({ ok: true, room: nextRoom });
    }
  );

  socket.on('typing:start', () => {
    const client = onlineClients.get(socket.id);
    if (!client || client.typing) return;
    client.typing = true;
    broadcastTyping(client.room);
  });

  socket.on('typing:stop', () => {
    const client = onlineClients.get(socket.id);
    if (!client || !client.typing) return;
    client.typing = false;
    broadcastTyping(client.room);
  });

  socket.on(
    'chat:message',
    (
      payload: unknown,
      ack?: (response: { ok: boolean; error?: string; message?: ReturnType<typeof ChatMessageRepo.create> }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid message payload' });
        return;
      }

      const data = payload as {
        body?: unknown;
        messageType?: unknown;
        codeLang?: unknown;
        imageUrl?: unknown;
      };

      const messageType =
        data.messageType === 'code' || data.messageType === 'image' ? data.messageType : 'text';
      const rawBody = typeof data.body === 'string' ? data.body : '';

      let validatedImageUrl: string | null = null;
      if (messageType === 'image') {
        validatedImageUrl = sanitizeImageUrl(data.imageUrl);
        if (!validatedImageUrl) {
          ack?.({ ok: false, error: 'A valid image URL or uploaded image is required' });
          return;
        }
      } else if (!rawBody.trim()) {
        ack?.({ ok: false, error: 'Message cannot be empty' });
        return;
      }

      const client = onlineClients.get(socket.id);
      const activeRoom = client?.room || initialRoom;
      if (client && client.typing) {
        client.typing = false;
        broadcastTyping(activeRoom);
      }

      const message = ChatMessageRepo.create({
        user: client?.user || user,
        body: rawBody,
        room: activeRoom,
        messageType,
        codeLang: typeof data.codeLang === 'string' ? data.codeLang : null,
        imageUrl: validatedImageUrl,
      });

      io.to(activeRoom).emit('chat:message', message);
      ack?.({ ok: true, message });
    }
  );

  socket.on(
    'reaction:toggle',
    (
      payload: unknown,
      ack?: (response: {
        ok: boolean;
        error?: string;
        messageId?: number;
        reactions?: ReturnType<typeof ChatMessageRepo.toggleReaction>;
      }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid reaction payload' });
        return;
      }

      const data = payload as { messageId?: unknown; emoji?: unknown };
      const messageId =
        typeof data.messageId === 'number' && Number.isInteger(data.messageId) && data.messageId > 0
          ? data.messageId
          : null;
      if (messageId === null) {
        ack?.({ ok: false, error: 'Valid messageId is required' });
        return;
      }
      if (!isAllowedEmoji(data.emoji)) {
        ack?.({ ok: false, error: 'Unsupported reaction emoji' });
        return;
      }

      const client = onlineClients.get(socket.id);
      const activeRoom = client?.room || initialRoom;
      const targetMessage = ChatMessageRepo.getById(messageId);
      if (!targetMessage || targetMessage.room !== activeRoom) {
        ack?.({ ok: false, error: 'Message not found in current room' });
        return;
      }

      const reactions = ChatMessageRepo.toggleReaction(messageId, client?.user || user, data.emoji);
      if (!reactions) {
        ack?.({ ok: false, error: 'Unable to update reaction' });
        return;
      }

      io.to(activeRoom).emit('reaction:updated', {
        messageId,
        room: activeRoom,
        reactions,
      });
      ack?.({ ok: true, messageId, reactions });
    }
  );

  socket.on(
    'pin:toggle',
    (
      payload: unknown,
      ack?: (response: {
        ok: boolean;
        error?: string;
        message?: ReturnType<typeof ChatMessageRepo.togglePin>;
      }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid pin payload' });
        return;
      }

      const data = payload as { messageId?: unknown };
      const messageId =
        typeof data.messageId === 'number' && Number.isInteger(data.messageId) && data.messageId > 0
          ? data.messageId
          : null;
      if (messageId === null) {
        ack?.({ ok: false, error: 'Valid messageId is required' });
        return;
      }

      const client = onlineClients.get(socket.id);
      const activeRoom = client?.room || initialRoom;
      const targetMessage = ChatMessageRepo.getById(messageId);
      if (!targetMessage || targetMessage.room !== activeRoom) {
        ack?.({ ok: false, error: 'Message not found in current room' });
        return;
      }

      const updated = ChatMessageRepo.togglePin(messageId, client?.user || user);
      if (!updated) {
        ack?.({ ok: false, error: 'Unable to update pinned status' });
        return;
      }

      io.to(activeRoom).emit('pin:updated', {
        room: activeRoom,
        messageId: updated.id,
        isPinned: updated.isPinned,
        pinnedBy: updated.pinnedBy,
        pinnedAt: updated.pinnedAt,
        message: updated,
        pinnedMessages: ChatMessageRepo.pinned(activeRoom),
      });
      ack?.({ ok: true, message: updated });
    }
  );

  socket.on(
    'thread:open',
    (
      payload: unknown,
      ack?: (response: {
        ok: boolean;
        error?: string;
        parent?: ReturnType<typeof ChatMessageRepo.getById>;
        replies?: ReturnType<typeof ChatMessageRepo.getThreadReplies>;
      }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid thread payload' });
        return;
      }

      const data = payload as { messageId?: unknown };
      const messageId =
        typeof data.messageId === 'number' && Number.isInteger(data.messageId) && data.messageId > 0
          ? data.messageId
          : null;
      if (messageId === null) {
        ack?.({ ok: false, error: 'Valid messageId is required' });
        return;
      }

      const client = onlineClients.get(socket.id);
      const activeRoom = client?.room || initialRoom;
      const parent = ChatMessageRepo.getById(messageId);
      if (!parent || parent.room !== activeRoom) {
        ack?.({ ok: false, error: 'Message not found in current room' });
        return;
      }

      const replies = ChatMessageRepo.getThreadReplies(parent.id);
      socket.emit('thread:history', {
        room: activeRoom,
        parentId: parent.id,
        parent,
        replies,
      });
      ack?.({ ok: true, parent, replies });
    }
  );

  socket.on(
    'thread:reply',
    (
      payload: unknown,
      ack?: (response: {
        ok: boolean;
        error?: string;
        reply?: NonNullable<ReturnType<typeof ChatMessageRepo.createReply>>['reply'];
        replyCount?: number;
      }) => void
    ) => {
      if (!payload || typeof payload !== 'object') {
        ack?.({ ok: false, error: 'Invalid reply payload' });
        return;
      }

      const data = payload as { parentId?: unknown; body?: unknown };
      const parentId =
        typeof data.parentId === 'number' && Number.isInteger(data.parentId) && data.parentId > 0
          ? data.parentId
          : null;
      if (parentId === null) {
        ack?.({ ok: false, error: 'Valid parentId is required' });
        return;
      }

      const rawBody = typeof data.body === 'string' ? data.body : '';
      if (!rawBody.trim()) {
        ack?.({ ok: false, error: 'Reply cannot be empty' });
        return;
      }

      const client = onlineClients.get(socket.id);
      const activeRoom = client?.room || initialRoom;
      const targetMessage = ChatMessageRepo.getById(parentId);
      if (!targetMessage || targetMessage.room !== activeRoom) {
        ack?.({ ok: false, error: 'Parent message not found in current room' });
        return;
      }

      const created = ChatMessageRepo.createReply({
        parentId,
        user: client?.user || user,
        body: rawBody,
      });
      if (!created) {
        ack?.({ ok: false, error: 'Unable to save threaded reply' });
        return;
      }

      io.to(activeRoom).emit('thread:reply_created', {
        room: activeRoom,
        parentId,
        reply: created.reply,
        replyCount: created.replyCount,
        lastReplyAt: created.lastReplyAt,
      });
      ack?.({ ok: true, reply: created.reply, replyCount: created.replyCount });
    }
  );

  socket.on('disconnect', () => {
    const client = onlineClients.get(socket.id);
    onlineClients.delete(socket.id);
    if (client) {
      broadcastPresence(client.room);
      if (client.typing) {
        broadcastTyping(client.room);
      }
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
