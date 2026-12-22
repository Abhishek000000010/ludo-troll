import type { GameState, PlayerColor, TrollEventType } from '../../src/engine/types.ts';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export const TROLL_EVENT_TYPES: readonly TrollEventType[] = [
  'KILL_OPPONENT',
  'ROLL_A_SIX',
  'ENTER_HOME_COLUMN',
  'TOKEN_REACHES_HOME',
  'WIN_GAME',
];

export interface StoredPlayerMedia {
  roomCode: string;
  playerId: string;
  eventType: TrollEventType;
  imageFileId: string | null;
  imageContentType: string | null;
  imageName: string | null;
  audioFileId: string | null;
  audioContentType: string | null;
  audioName: string | null;
  audioDurationMs: number | null;
  updatedAt: Date;
}

export interface PublicPlayerMediaConfig {
  eventType: TrollEventType;
  imageUrl: string | null;
  imageName: string | null;
  audioUrl: string | null;
  audioName: string | null;
  audioDurationMs: number | null;
  durationMs: number;
}

export interface TrollReactionPayload {
  type: 'TROLL_EVENT';
  eventId: string;
  roomCode: string;
  eventType: TrollEventType;
  actorId: string;
  actorColor: PlayerColor;
  actorNickname: string;
  imageUrl: string | null;
  audioUrl: string | null;
  durationMs: number;
}

export interface StoredRoomPlayer {
  playerId: string;
  sessionToken: string;
  nickname: string;
  color: PlayerColor;
  isReady: boolean;
  isConnected: boolean;
  joinedAt: number;
}

export interface RoomDocument {
  roomCode: string;
  hostPlayerId: string;
  maxPlayers: 2 | 3 | 4;
  fairStartDice: boolean;
  status: RoomStatus;
  players: StoredRoomPlayer[];
  gameState: GameState | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicRoomPlayer {
  playerId: string;
  nickname: string;
  color: PlayerColor;
  isReady: boolean;
  isConnected: boolean;
  isHost: boolean;
  joinedAt: number;
}

export interface PublicRoomSnapshot {
  roomCode: string;
  hostPlayerId: string;
  maxPlayers: 2 | 3 | 4;
  fairStartDice: boolean;
  status: RoomStatus;
  players: PublicRoomPlayer[];
  gameState: GameState | null;
  updatedAt: number;
}

export interface StoredGameEvent {
  roomCode: string;
  eventId: string;
  type: string;
  actorId: string;
  actorColor: PlayerColor;
  payload?: Record<string, unknown>;
  timestamp: number;
  createdAt: Date;
}
