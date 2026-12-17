import express, { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import usersRouter from './routes/users.js';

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

app.set('view engine', 'ejs');
app.set('views', path.join(rootDir, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { sameSite: 'lax' },
  })
);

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
  const user = rawUser || 'Guest';
  res.render('chat/index', {
    title: 'Hello PhoenixChat!',
    user,
  });
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).render('page/not_found', { title: 'Page Not Found' });
});

const server = http.createServer(app);

// WebSocket server for PhoenixChat presence & messages multiplexed on port 3000
interface ChatClient {
  ws: WebSocket;
  user: string;
  onlineAt: string;
}

const clients = new Set<ChatClient>();
const messageHistory: Array<{ user: string; body: string; timestamp: string }> = [];

function broadcast(payload: unknown) {
  const data = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastPresence() {
  const userMap = new Map<string, { user: string; onlineAt: string }>();
  for (const client of clients) {
    if (!userMap.has(client.user)) {
      userMap.set(client.user, { user: client.user, onlineAt: client.onlineAt });
    }
  }
  broadcast({
    type: 'presence_state',
    users: Array.from(userMap.values()),
  });
}

const wss = new WebSocketServer({ server, path: '/socket' });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/socket', `http://${req.headers.host || 'localhost'}`);
  const user = (url.searchParams.get('user') || 'Guest').trim().slice(0, 64) || 'Guest';
  const client: ChatClient = {
    ws,
    user,
    onlineAt: new Date().toLocaleTimeString(),
  };

  clients.add(client);

  // Send recent message history to newly connected client
  ws.send(JSON.stringify({ type: 'history', messages: messageHistory }));
  broadcastPresence();

  ws.on('message', (raw) => {
    try {
      const parsed = JSON.parse(raw.toString()) as { type?: string; body?: string };
      if (parsed.type === 'new_msg' && typeof parsed.body === 'string') {
        const body = parsed.body.trim();
        if (!body) return;
        const msg = {
          user: client.user,
          body,
          timestamp: new Date().toLocaleTimeString(),
        };
        messageHistory.push(msg);
        if (messageHistory.length > 100) {
          messageHistory.shift();
        }
        broadcast({ type: 'new_msg', message: msg });
      }
    } catch {
      // Ignore malformed WebSocket payloads
    }
  });

  ws.on('close', () => {
    clients.delete(client);
    broadcastPresence();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
