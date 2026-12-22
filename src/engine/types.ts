export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

/**
 * Relative progress of a token for its owning color:
 * -1     = inside home base yard
 * 0..50  = on the 52-cell shared outer track
 * 51..55 = inside the player's private 5-cell home column
 * 56     = reached final home triangle (finished)
 */
export type TokenPosition = number;

export interface Token {
  id: string;
  ownerColor: PlayerColor;
  /** 0..3 index within owner's base */
  index: number;
  position: TokenPosition;
}

export interface PlayerStats {
  sixesRolled: number;
  captures: number;
  tokensLost: number;
  turnsTaken: number;
  threeSixesForfeits: number;
  /** Consecutive non-6 rolls while all remaining un-finished tokens are stuck in base. */
  rollsWithoutSixInBase: number;
}

export interface Player {
  id: string;
  nickname: string;
  color: PlayerColor;
  tokens: Token[];
  isActive: boolean;
  finishOrder: number | null;
  stats: PlayerStats;
}

export type TurnPhase = 'awaiting_roll' | 'awaiting_move' | 'game_over';

export type GameStatus = 'waiting' | 'playing' | 'finished';

/**
 * Canonical game events.
 * Golden rule of Ludo Kalesh: ONLY the actor who performed the action owns
 * any troll/meme reaction. There is intentionally NO victim-triggered event
 * such as TOKEN_KILLED or DEATH.
 */
export type TrollEventType =
  | 'KILL_OPPONENT'
  | 'TOKEN_REACHES_HOME'
  | 'ROLL_A_SIX'
  | 'ENTER_HOME_COLUMN'
  | 'WIN_GAME';

export interface GameEngineEvent {
  eventId: string;
  type: TrollEventType | 'THREE_SIXES_FORFEIT' | 'NO_VALID_MOVES' | 'TURN_CHANGED' | 'TOKEN_MOVED';
  actorId: string;
  actorColor: PlayerColor;
  timestamp: number;
  payload?: {
    diceValue?: number;
    tokenId?: string;
    fromPosition?: number;
    toPosition?: number;
    capturedTokenIds?: string[];
    capturedColors?: PlayerColor[];
    nextTurnColor?: PlayerColor;
    finishOrder?: number;
  };
}

export interface RulesConfig {
  /** Dice roll required to move a token out of base. Standard: 6 */
  rollToExitBase: number;
  /** Grant an extra turn when rolling a 6. Standard: true */
  extraTurnOnSix: boolean;
  /** Grant an extra turn when capturing an opponent token. Standard: true */
  extraTurnOnCapture: boolean;
  /** Grant an extra turn when a token reaches final home (56). Standard: true */
  extraTurnOnHome: boolean;
  /** Forfeit turn on N consecutive sixes (0 disables). Standard: 3 */
  maxConsecutiveSixes: number;
  /** Require exact dice value to land on position 56. Standard: true */
  exactRollToFinish: boolean;
  /** Protect tokens on start squares and star squares. Standard: true */
  safeCellsEnabled: boolean;
  /** End game immediately when first player finishes all 4 tokens. Standard: true */
  endOnFirstWinner: boolean;
  /**
   * Fair-start bad-luck protection: if a player has NO token on the board
   * (all unfinished tokens stuck in base) for this many consecutive non-6 rolls,
   * the next roll guarantees a 6 so nobody sits locked out. Set to 0 for pure random.
   */
  fairStartMaxMisses: number;
}

export interface ValidMove {
  tokenId: string;
  tokenIndex: number;
  fromPosition: number;
  toPosition: number;
  exitsBase: boolean;
  entersHomeColumn: boolean;
  reachesHome: boolean;
  wouldCaptureTokenIds: string[];
}

export interface GameState {
  id: string;
  players: Player[];
  turnOrder: PlayerColor[];
  currentTurn: PlayerColor;
  turnPhase: TurnPhase;
  status: GameStatus;
  diceValue: number | null;
  consecutiveSixes: number;
  validMoves: ValidMove[];
  winnerColor: PlayerColor | null;
  lastEvents: GameEngineEvent[];
  eventLog: GameEngineEvent[];
  rules: RulesConfig;
  version: number;
}

export type GameAction =
  | { type: 'ROLL_DICE'; actorColor: PlayerColor; forcedRoll?: number }
  | { type: 'MOVE_TOKEN'; actorColor: PlayerColor; tokenId: string };

export interface ActionResult {
  state: GameState;
  events: GameEngineEvent[];
  error?: string;
}

export interface GridCoord {
  row: number;
  col: number;
}
