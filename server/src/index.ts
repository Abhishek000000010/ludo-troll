import 'dotenv/config';
import http from 'node:http';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { Server } from 'socket.io';
import type { PlayerColor } from '../../src/engine/types.ts';
import { closeDatabase, connectToDatabase, getMediaBucket, isDbConnected } from './db.ts';
import {
  MAX_IMAGE_BYTES,
  getGridFsFileInfo,
  getPlayerMediaConfigs,
  getRoomMediaSummary,
  isValidTrollEventType,
  removePlayerMediaSlot,
  upsertPlayerMediaSlot,
} from './mediaService.ts';
import {
  RoomError,
  applyGameAction,
  authenticateRoomMember,
  createRoom,
  getRoomSnapshot,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
  resetRoomToLobby,
  sanitizeRoom,
  setPlayerColor,
  setPlayerConnection,
  setPlayerReady,
  startRoomGame,
} from './roomService.ts';

const PORT = Number(process.env.PORT || 4000);
const MONGODB_URI = process.env.MONGODB_URI || '';
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || 'ludo_kalesh';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

if (!MONGODB_URI) {
  console.error('[server] Missing MONGODB_URI in server/.env');
  process.exit(1);
}

const allowedOrigins = CLIENT_ORIGIN.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) return true;
  // Allow local LAN dev testing from phones on the same Wi-Fi (port 5173 / 4173)
  if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(normalized)) {
    return true;
  }
  return false;
}

const app = express();
app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));

function sendError(res: Response, err: unknown) {
  if (err instanceof RoomError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error('[api] Unexpected error:', err);
  res.status(500).json({ error: 'Internal server error.' });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: isDbConnected(),
    db: isDbConnected() ? 'connected' : 'disconnected',
  });
});

app.post('/api/rooms', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      nickname?: string;
      preferredColor?: PlayerColor;
      maxPlayers?: number;
      fairStartDice?: boolean;
    };
    const result = await createRoom({
      nickname: String(body.nickname ?? ''),
      preferredColor: body.preferredColor,
      maxPlayers: body.maxPlayers,
      fairStartDice: body.fairStartDice,
    });
    res.status(201).json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/rooms/join', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      roomCode?: string;
      nickname?: string;
      preferredColor?: PlayerColor;
      sessionToken?: string;
    };
    const result = await joinRoom({
      roomCode: String(body.roomCode ?? ''),
      nickname: String(body.nickname ?? ''),
      preferredColor: body.preferredColor,
      sessionToken: body.sessionToken,
    });
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/rooms/:roomCode', async (req: Request, res: Response) => {
  try {
    const room = await getRoomSnapshot(String(req.params.roomCode ?? ''));
    res.json({ room });
  } catch (err) {
    sendError(res, err);
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES, // Per-kind limits (4MB image / 2MB audio) also enforced in mediaService
  },
});

function getSessionTokenHeader(req: Request): string {
  const token = req.header('x-session-token');
  if (!token || !token.trim()) {
    throw new RoomError('Missing session token.', 401);
  }
  return token.trim();
}

app.get('/api/rooms/:roomCode/media/summary', async (req: Request, res: Response) => {
  try {
    const roomCode = normalizeRoomCode(String(req.params.roomCode ?? ''));
    await getRoomSnapshot(roomCode);
    const summary = await getRoomMediaSummary(roomCode);
    res.json(summary);
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/rooms/:roomCode/media/me', async (req: Request, res: Response) => {
  try {
    const sessionToken = getSessionTokenHeader(req);
    const { doc, player } = await authenticateRoomMember(
      String(req.params.roomCode ?? ''),
      sessionToken
    );
    const configs = await getPlayerMediaConfigs(doc.roomCode, player.playerId);
    res.json({ configs });
  } catch (err) {
    sendError(res, err);
  }
});

app.post(
  '/api/rooms/:roomCode/media/:eventType/:kind',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const sessionToken = getSessionTokenHeader(req);
      const { doc, player } = await authenticateRoomMember(
        String(req.params.roomCode ?? ''),
        sessionToken
      );

      const eventTypeRaw = String(req.params.eventType ?? '');
      if (!isValidTrollEventType(eventTypeRaw)) {
        throw new RoomError('Invalid troll event type.', 400);
      }

      const kind = String(req.params.kind ?? '');
      if (kind !== 'image' && kind !== 'audio') {
        throw new RoomError('Invalid media kind (expected image or audio).', 400);
      }

      const file = req.file;
      if (!file) {
        throw new RoomError('No file received.', 400);
      }

      const durationMsRaw = (req.body as { durationMs?: string })?.durationMs;
      const config = await upsertPlayerMediaSlot({
        roomCode: doc.roomCode,
        playerId: player.playerId,
        eventType: eventTypeRaw,
        kind,
        buffer: file.buffer,
        originalName: file.originalname,
        claimedMime: file.mimetype,
        durationMs: durationMsRaw ? Number(durationMsRaw) : undefined,
      });

      const summary = await getRoomMediaSummary(doc.roomCode);
      io.to(doc.roomCode).emit('room:media-summary', summary);

      res.json({ config, summary });
    } catch (err) {
      const multerErr = err as { code?: string };
      if (multerErr?.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File too large (max 4 MB image/GIF, 2 MB audio).' });
        return;
      }
      sendError(res, err);
    }
  }
);

app.delete(
  '/api/rooms/:roomCode/media/:eventType/:kind',
  async (req: Request, res: Response) => {
    try {
      const sessionToken = getSessionTokenHeader(req);
      const { doc, player } = await authenticateRoomMember(
        String(req.params.roomCode ?? ''),
        sessionToken
      );

      const eventTypeRaw = String(req.params.eventType ?? '');
      if (!isValidTrollEventType(eventTypeRaw)) {
        throw new RoomError('Invalid troll event type.', 400);
      }

      const kind = String(req.params.kind ?? 'all');
      if (kind !== 'image' && kind !== 'audio' && kind !== 'all') {
        throw new RoomError('Invalid media kind.', 400);
      }

      const config = await removePlayerMediaSlot({
        roomCode: doc.roomCode,
        playerId: player.playerId,
        eventType: eventTypeRaw,
        kind,
      });

      const summary = await getRoomMediaSummary(doc.roomCode);
      io.to(doc.roomCode).emit('room:media-summary', summary);

      res.json({ config, summary });
    } catch (err) {
      sendError(res, err);
    }
  }
);

// Stream stored GridFS images/GIFs and audio clips with HTTP Range support for mobile Safari
app.get('/api/media/:fileId', async (req: Request, res: Response) => {
  try {
    const fileId = String(req.params.fileId ?? '');
    const fileInfo = await getGridFsFileInfo(fileId);
    if (!fileInfo) {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }

    const contentType =
      (fileInfo.metadata as { contentType?: string } | undefined)?.contentType ||
      'application/octet-stream';
    const totalLength = fileInfo.length;
    const rangeHeader = req.headers.range;
    const bucket = getMediaBucket();

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Accept-Ranges', 'bytes');

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = Math.max(0, Number.parseInt(startStr || '0', 10));
      const end = endStr
        ? Math.min(totalLength - 1, Number.parseInt(endStr, 10))
        : totalLength - 1;

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalLength) {
        res.status(416).setHeader('Content-Range', `bytes */${totalLength}`).end();
        return;
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLength}`);
      res.setHeader('Content-Length', String(end - start + 1));

      bucket
        .openDownloadStream(fileInfo._id, { start, end: end + 1 })
        .on('error', () => {
          if (!res.headersSent) res.status(404).end();
        })
        .pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalLength));
    bucket
      .openDownloadStream(fileInfo._id)
      .on('error', () => {
        if (!res.headersSent) res.status(404).end();
      })
      .pipe(res);
  } catch (err) {
    sendError(res, err);
  }
});

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    credentials: true,
  },
});

interface SocketData {
  roomCode?: string;
  playerId?: string;
  sessionToken?: string;
}

io.on('connection', (socket) => {
  const data = socket.data as SocketData;

  const emitRoomError = (err: unknown) => {
    const message = err instanceof RoomError ? err.message : 'Something went wrong.';
    socket.emit('room:error', { message });
  };

  socket.on(
    'room:join',
    async (payload: { roomCode?: string; sessionToken?: string }) => {
      try {
        const roomCode = normalizeRoomCode(String(payload?.roomCode ?? ''));
        const sessionToken = String(payload?.sessionToken ?? '');
        if (!roomCode || !sessionToken) {
          throw new RoomError('Missing room code or session token.', 400);
        }

        const { doc, player } = await authenticateRoomMember(roomCode, sessionToken);
        data.roomCode = doc.roomCode;
        data.playerId = player.playerId;
        data.sessionToken = sessionToken;

        await socket.join(doc.roomCode);
        const updated = await setPlayerConnection(doc.roomCode, player.playerId, true);
        io.to(doc.roomCode).emit('room:state', { room: updated ?? sanitizeRoom(doc) });
      } catch (err) {
        emitRoomError(err);
      }
    }
  );

  socket.on('room:ready', async (payload: { ready?: boolean }) => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const room = await setPlayerReady(data.roomCode, data.playerId, Boolean(payload?.ready));
      io.to(data.roomCode).emit('room:state', { room });
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('room:color', async (payload: { color?: PlayerColor }) => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const room = await setPlayerColor(
        data.roomCode,
        data.playerId,
        payload?.color as PlayerColor
      );
      io.to(data.roomCode).emit('room:state', { room });
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('room:start', async () => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const room = await startRoomGame(data.roomCode, data.playerId);
      io.to(data.roomCode).emit('room:state', { room });
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('room:reset', async () => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const room = await resetRoomToLobby(data.roomCode, data.playerId);
      io.to(data.roomCode).emit('room:state', { room });
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('game:roll', async () => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const { room, events, reactions } = await applyGameAction(data.roomCode, data.playerId, {
        type: 'ROLL_DICE',
      });
      // Single broadcast cuts WebSocket payload & client re-renders in half
      io.to(data.roomCode).emit('game:events', { events, room });
      for (const reaction of reactions) {
        io.to(data.roomCode).emit('troll:event', reaction);
      }
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('game:move', async (payload: { tokenId?: string }) => {
    try {
      if (!data.roomCode || !data.playerId) {
        throw new RoomError('Not connected to a room.', 401);
      }
      const tokenId = String(payload?.tokenId ?? '');
      if (!tokenId) {
        throw new RoomError('Missing tokenId.', 400);
      }
      const { room, events, reactions } = await applyGameAction(data.roomCode, data.playerId, {
        type: 'MOVE_TOKEN',
        tokenId,
      });
      // Single broadcast cuts WebSocket payload & client re-renders in half
      io.to(data.roomCode).emit('game:events', { events, room });
      for (const reaction of reactions) {
        io.to(data.roomCode).emit('troll:event', reaction);
      }
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('room:leave', async () => {
    try {
      if (!data.roomCode || !data.playerId) return;
      const roomCode = data.roomCode;
      const playerId = data.playerId;
      data.roomCode = undefined;
      data.playerId = undefined;
      data.sessionToken = undefined;
      await socket.leave(roomCode);

      const { closed, room } = await leaveRoom(roomCode, playerId);
      if (closed) {
        io.to(roomCode).emit('room:closed', { message: 'Room was closed.' });
      } else if (room) {
        io.to(roomCode).emit('room:state', { room });
      }
    } catch (err) {
      emitRoomError(err);
    }
  });

  socket.on('disconnect', async () => {
    if (!data.roomCode || !data.playerId) return;
    try {
      const room = await setPlayerConnection(data.roomCode, data.playerId, false);
      if (room) {
        io.to(data.roomCode).emit('room:state', { room });
      }
    } catch (err) {
      console.error('[socket] Disconnect update failed:', err);
    }
  });
});

async function bootstrap() {
  try {
    await connectToDatabase(MONGODB_URI, MONGODB_DB_NAME);
    console.log(`[server] Connected to MongoDB database "${MONGODB_DB_NAME}"`);
  } catch (err) {
    console.error('[server] Failed to connect to MongoDB:', err);
    process.exit(1);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Ludo Kalesh server listening on http://localhost:${PORT}`);
  });
}

process.on('SIGINT', async () => {
  await closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await closeDatabase();
  process.exit(0);
});

bootstrap();
