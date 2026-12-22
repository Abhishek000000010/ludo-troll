import type { GameState, PlayerColor, TrollEventType } from '../engine/types';

export type AppScreen =
  | 'landing'
  | 'setup'
  | 'room-lobby'
  | 'troll-setup'
  | 'local-game'
  | 'online-game'
  | 'result';

export type SetupMode = 'local' | 'create-room' | 'join-room';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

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

export interface OnlineSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  nickname: string;
}

export interface PlayerSetupEntry {
  id: string;
  nickname: string;
  color: PlayerColor;
}

export interface TrollMediaConfig {
  eventType: TrollEventType;
  imageUrl: string | null;
  imageName?: string | null;
  audioUrl: string | null;
  audioName?: string | null;
  audioDurationMs?: number | null;
  durationMs: number;
}

export interface RoomMediaSummary {
  byPlayer: Record<string, number>;
  preloadUrls: string[];
}

export interface TrollReactionPayload {
  type: 'TROLL_EVENT';
  eventId: string;
  roomCode?: string;
  eventType: TrollEventType;
  actorId: string;
  actorColor: PlayerColor;
  actorNickname: string;
  imageUrl: string | null;
  audioUrl: string | null;
  durationMs: number;
}

export const TROLL_EVENT_ORDER: readonly TrollEventType[] = [
  'KILL_OPPONENT',
  'ROLL_A_SIX',
  'ENTER_HOME_COLUMN',
  'TOKEN_REACHES_HOME',
  'WIN_GAME',
];

export const TROLL_EVENT_META: Record<
  TrollEventType,
  { label: string; shortLabel: string; description: string }
> = {
  KILL_OPPONENT: {
    label: 'Kill Opponent',
    shortLabel: 'K.O.!',
    description: 'Plays when YOU send someone back to base. Never plays for the victim.',
  },
  ROLL_A_SIX: {
    label: 'Roll a Six',
    shortLabel: 'Rolled 6',
    description: 'Plays when you roll a lucky six.',
  },
  ENTER_HOME_COLUMN: {
    label: 'Enter Home Column',
    shortLabel: 'Final Stretch',
    description: 'Plays when your token enters the safe colored home lane.',
  },
  TOKEN_REACHES_HOME: {
    label: 'Token Reaches Home',
    shortLabel: 'Safe Home',
    description: 'Plays when one of your tokens completes its lap.',
  },
  WIN_GAME: {
    label: 'Win Game',
    shortLabel: 'Victory!',
    description: 'Plays on everyone’s screen when you win the match.',
  },
};
