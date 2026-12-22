import crypto from 'node:crypto';
import { CLOCKWISE_COLORS } from '../../src/engine/board.ts';
import {
  calculateNextGameState,
  createInitialGameState,
} from '../../src/engine/gameEngine.ts';
import type { GameEngineEvent, PlayerColor } from '../../src/engine/types.ts';
import { getEventsCollection, getRoomsCollection } from './db.ts';
import { deleteAllRoomMedia, resolveTrollReactions } from './mediaService.ts';
import type {
  PublicRoomSnapshot,
  RoomDocument,
  StoredRoomPlayer,
  TrollReactionPayload,
} from './types.ts';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

export class RoomError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  if (cleaned.length < 1) {
    throw new RoomError('Please enter a nickname.', 400);
  }
  return cleaned;
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function pickAvailableColor(
  takenColors: Set<PlayerColor>,
  preferred?: PlayerColor
): PlayerColor {
  if (preferred && CLOCKWISE_COLORS.includes(preferred) && !takenColors.has(preferred)) {
    return preferred;
  }
  // For a 2nd player joining Red, prefer opposite corner (Yellow) for classic fair 1v1.
  if (takenColors.size === 1 && takenColors.has('red') && !takenColors.has('yellow')) {
    return 'yellow';
  }
  for (const color of CLOCKWISE_COLORS) {
    if (!takenColors.has(color)) return color;
  }
  throw new RoomError('Room is full — all colors are taken.', 409);
}

export function sanitizeRoom(doc: RoomDocument): PublicRoomSnapshot {
  return {
    roomCode: doc.roomCode,
    hostPlayerId: doc.hostPlayerId,
    maxPlayers: doc.maxPlayers,
    fairStartDice: doc.fairStartDice,
    status: doc.status,
    players: doc.players.map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      color: p.color,
      isReady: p.isReady,
      isConnected: p.isConnected,
      isHost: p.playerId === doc.hostPlayerId,
      joinedAt: p.joinedAt,
    })),
    gameState: doc.gameState,
    updatedAt: doc.updatedAt.getTime(),
  };
}

export async function createRoom(params: {
  nickname: string;
  preferredColor?: PlayerColor;
  maxPlayers?: number;
  fairStartDice?: boolean;
}): Promise<{ room: PublicRoomSnapshot; playerId: string; sessionToken: string }> {
  const nickname = sanitizeNickname(params.nickname);
  const maxPlayers: 2 | 3 | 4 =
    params.maxPlayers === 2 || params.maxPlayers === 3 || params.maxPlayers === 4
      ? params.maxPlayers
      : 4;
  const preferredColor: PlayerColor =
    params.preferredColor && CLOCKWISE_COLORS.includes(params.preferredColor)
      ? params.preferredColor
      : 'red';
  const fairStartDice = params.fairStartDice !== false;

  const playerId = generateId('p');
  const sessionToken = generateSessionToken();
  const now = new Date();

  const hostPlayer: StoredRoomPlayer = {
    playerId,
    sessionToken,
    nickname,
    color: preferredColor,
    isReady: true,
    isConnected: true,
    joinedAt: now.getTime(),
  };

  const rooms = getRoomsCollection();

  for (let attempt = 0; attempt < 8; attempt++) {
    const roomCode = generateRoomCode();
    const doc: RoomDocument = {
      roomCode,
      hostPlayerId: playerId,
      maxPlayers,
      fairStartDice,
      status: 'lobby',
      players: [hostPlayer],
      gameState: null,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await rooms.insertOne(doc);
      return {
        room: sanitizeRoom(doc),
        playerId,
        sessionToken,
      };
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr.code === 11000) continue; // roomCode collision, retry
      throw err;
    }
  }

  throw new RoomError('Could not allocate a unique room code. Please try again.', 500);
}

export async function joinRoom(params: {
  roomCode: string;
  nickname: string;
  preferredColor?: PlayerColor;
  sessionToken?: string;
}): Promise<{ room: PublicRoomSnapshot; playerId: string; sessionToken: string }> {
  const roomCode = normalizeRoomCode(params.roomCode);
  if (roomCode.length < 4) {
    throw new RoomError('Enter a valid room code.', 400);
  }

  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    throw new RoomError(`Room "${roomCode}" not found.`, 404);
  }

  // Reconnect flow if the caller presents a matching sessionToken
  if (params.sessionToken) {
    const existing = doc.players.find((p) => p.sessionToken === params.sessionToken);
    if (existing) {
      const now = new Date();
      await rooms.updateOne(
        { roomCode, 'players.playerId': existing.playerId },
        {
          $set: {
            'players.$.isConnected': true,
            updatedAt: now,
          },
        }
      );
      const updated = await rooms.findOne({ roomCode });
      if (!updated) throw new RoomError('Room no longer exists.', 404);
      return {
        room: sanitizeRoom(updated),
        playerId: existing.playerId,
        sessionToken: existing.sessionToken,
      };
    }
  }

  if (doc.status !== 'lobby') {
    throw new RoomError('This match has already started.', 409);
  }

  if (doc.players.length >= doc.maxPlayers) {
    throw new RoomError(`Room "${roomCode}" is full (${doc.maxPlayers}/${doc.maxPlayers}).`, 409);
  }

  const nickname = sanitizeNickname(params.nickname);
  const takenColors = new Set(doc.players.map((p) => p.color));
  const assignedColor = pickAvailableColor(takenColors, params.preferredColor);

  const playerId = generateId('p');
  const sessionToken = generateSessionToken();
  const now = new Date();

  const newPlayer: StoredRoomPlayer = {
    playerId,
    sessionToken,
    nickname,
    color: assignedColor,
    isReady: false,
    isConnected: true,
    joinedAt: now.getTime(),
  };

  const result = await rooms.findOneAndUpdate(
    {
      roomCode,
      status: 'lobby',
      [`players.${doc.maxPlayers - 1}`]: { $exists: false },
    },
    {
      $push: { players: newPlayer },
      $set: { updatedAt: now },
    },
    { returnDocument: 'after' }
  );

  if (!result) {
    throw new RoomError('Could not join room (it may have filled or started).', 409);
  }

  return {
    room: sanitizeRoom(result),
    playerId,
    sessionToken,
  };
}

export async function authenticateRoomMember(
  roomCodeRaw: string,
  sessionToken: string
): Promise<{ doc: RoomDocument; player: StoredRoomPlayer }> {
  const roomCode = normalizeRoomCode(roomCodeRaw);
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    throw new RoomError(`Room "${roomCode}" not found.`, 404);
  }
  const player = doc.players.find((p) => p.sessionToken === sessionToken);
  if (!player) {
    throw new RoomError('Invalid session for this room.', 401);
  }
  return { doc, player };
}

export async function getRoomSnapshot(roomCodeRaw: string): Promise<PublicRoomSnapshot> {
  const roomCode = normalizeRoomCode(roomCodeRaw);
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    throw new RoomError(`Room "${roomCode}" not found.`, 404);
  }
  return sanitizeRoom(doc);
}

export async function setPlayerConnection(
  roomCode: string,
  playerId: string,
  isConnected: boolean
): Promise<PublicRoomSnapshot | null> {
  const rooms = getRoomsCollection();
  const result = await rooms.findOneAndUpdate(
    { roomCode, 'players.playerId': playerId },
    {
      $set: {
        'players.$.isConnected': isConnected,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );
  return result ? sanitizeRoom(result) : null;
}

export async function setPlayerReady(
  roomCode: string,
  playerId: string,
  ready: boolean
): Promise<PublicRoomSnapshot> {
  const rooms = getRoomsCollection();
  const result = await rooms.findOneAndUpdate(
    { roomCode, status: 'lobby', 'players.playerId': playerId },
    {
      $set: {
        'players.$.isReady': ready,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );
  if (!result) {
    throw new RoomError('Cannot update ready status right now.', 409);
  }
  return sanitizeRoom(result);
}

export async function setPlayerColor(
  roomCode: string,
  playerId: string,
  color: PlayerColor
): Promise<PublicRoomSnapshot> {
  if (!CLOCKWISE_COLORS.includes(color)) {
    throw new RoomError('Invalid player color.', 400);
  }

  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc || doc.status !== 'lobby') {
    throw new RoomError('Colors can only be changed in the lobby.', 409);
  }

  const takenByOther = doc.players.some(
    (p) => p.playerId !== playerId && p.color === color
  );
  if (takenByOther) {
    throw new RoomError('That color is already taken by another player.', 409);
  }

  const result = await rooms.findOneAndUpdate(
    {
      roomCode,
      status: 'lobby',
      'players.playerId': playerId,
      players: { $not: { $elemMatch: { playerId: { $ne: playerId }, color } } },
    },
    {
      $set: {
        'players.$.color': color,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!result) {
    throw new RoomError('That color was just taken by someone else.', 409);
  }
  return sanitizeRoom(result);
}

export async function startRoomGame(
  roomCode: string,
  requesterPlayerId: string
): Promise<PublicRoomSnapshot> {
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    throw new RoomError('Room not found.', 404);
  }
  if (doc.hostPlayerId !== requesterPlayerId) {
    throw new RoomError('Only the host can start the game.', 403);
  }
  if (doc.status !== 'lobby') {
    throw new RoomError('Game has already started.', 409);
  }
  if (doc.players.length < 2) {
    throw new RoomError('Need at least 2 players to start.', 400);
  }

  const gameState = createInitialGameState({
    id: `room_${roomCode}_${Date.now().toString(36)}`,
    players: doc.players.map((p) => ({
      id: p.playerId,
      nickname: p.nickname,
      color: p.color,
    })),
    rules: {
      fairStartMaxMisses: doc.fairStartDice ? 6 : 0,
    },
  });

  const result = await rooms.findOneAndUpdate(
    { roomCode, status: 'lobby' },
    {
      $set: {
        status: 'playing',
        gameState,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!result) {
    throw new RoomError('Could not start game. Please try again.', 409);
  }
  return sanitizeRoom(result);
}

export async function resetRoomToLobby(
  roomCode: string,
  requesterPlayerId: string
): Promise<PublicRoomSnapshot> {
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    throw new RoomError('Room not found.', 404);
  }
  if (doc.hostPlayerId !== requesterPlayerId) {
    throw new RoomError('Only the host can reset the room.', 403);
  }

  const updatedPlayers = doc.players.map((p) => ({
    ...p,
    isReady: p.playerId === doc.hostPlayerId,
  }));

  const result = await rooms.findOneAndUpdate(
    { roomCode },
    {
      $set: {
        status: 'lobby',
        gameState: null,
        players: updatedPlayers,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  if (!result) {
    throw new RoomError('Could not reset room.', 409);
  }
  return sanitizeRoom(result);
}

export async function applyGameAction(
  roomCode: string,
  playerId: string,
  action: { type: 'ROLL_DICE' } | { type: 'MOVE_TOKEN'; tokenId: string }
): Promise<{
  room: PublicRoomSnapshot;
  events: GameEngineEvent[];
  reactions: TrollReactionPayload[];
}> {
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc || !doc.gameState) {
    throw new RoomError('No active match in this room.', 409);
  }

  const player = doc.players.find((p) => p.playerId === playerId);
  if (!player) {
    throw new RoomError('You are not part of this room.', 403);
  }

  const expectedVersion = doc.gameState.version;
  const engineAction =
    action.type === 'ROLL_DICE'
      ? ({ type: 'ROLL_DICE', actorColor: player.color } as const)
      : ({ type: 'MOVE_TOKEN', actorColor: player.color, tokenId: action.tokenId } as const);

  const transition = calculateNextGameState(doc.gameState, engineAction);
  if (transition.error) {
    throw new RoomError(transition.error, 409);
  }

  const nextStatus = transition.state.status === 'finished' ? 'finished' : 'playing';
  const now = new Date();

  // Optimistic concurrency lock: reject duplicate/stale concurrent actions.
  const updatedDoc = await rooms.findOneAndUpdate(
    {
      roomCode,
      'gameState.version': expectedVersion,
    },
    {
      $set: {
        status: nextStatus,
        gameState: transition.state,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedDoc) {
    throw new RoomError('State changed — please wait a moment and try again.', 409);
  }

  if (transition.events.length > 0) {
    const eventsCol = getEventsCollection();
    const eventDocs = transition.events.map((ev) => ({
      roomCode,
      eventId: ev.eventId,
      type: ev.type,
      actorId: ev.actorId,
      actorColor: ev.actorColor,
      payload: ev.payload as Record<string, unknown> | undefined,
      timestamp: ev.timestamp,
      createdAt: now,
    }));
    await eventsCol.insertMany(eventDocs, { ordered: false }).catch(() => {
      // Ignore duplicate eventId inserts safely
    });
  }

  const reactions = await resolveTrollReactions(
    roomCode,
    transition.events,
    updatedDoc.players
  );

  return {
    room: sanitizeRoom(updatedDoc),
    events: transition.events,
    reactions,
  };
}

export async function leaveRoom(
  roomCode: string,
  playerId: string
): Promise<{ closed: boolean; room: PublicRoomSnapshot | null }> {
  const rooms = getRoomsCollection();
  const doc = await rooms.findOne({ roomCode });
  if (!doc) {
    return { closed: true, room: null };
  }

  // Mid-game: keep seat so the player can reconnect without breaking the match.
  if (doc.status === 'playing') {
    const updated = await setPlayerConnection(roomCode, playerId, false);
    return { closed: false, room: updated };
  }

  const remaining = doc.players.filter((p) => p.playerId !== playerId);
  if (remaining.length === 0) {
    await deleteAllRoomMedia(roomCode);
    await rooms.deleteOne({ roomCode });
    return { closed: true, room: null };
  }

  const nextHostId =
    doc.hostPlayerId === playerId ? remaining[0].playerId : doc.hostPlayerId;

  const updated = await rooms.findOneAndUpdate(
    { roomCode },
    {
      $set: {
        players: remaining,
        hostPlayerId: nextHostId,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  return { closed: !updated, room: updated ? sanitizeRoom(updated) : null };
}
