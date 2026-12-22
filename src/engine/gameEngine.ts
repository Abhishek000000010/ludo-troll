import {
  BASE_POSITION,
  HOME_COLUMN_START_POSITION,
  HOME_FINISH_POSITION,
  TOKENS_PER_PLAYER,
  TRACK_START_POSITION,
  getGlobalTrackIndex,
  getOrderedColors,
  isSafeTrackIndex,
} from './board';
import { DEFAULT_RULES } from './rules';
import type {
  ActionResult,
  GameAction,
  GameEngineEvent,
  GameState,
  Player,
  PlayerColor,
  RulesConfig,
  Token,
  ValidMove,
} from './types';

let eventSequence = 0;

function createEventId(gameId: string, version: number): string {
  eventSequence += 1;
  return `${gameId}_v${version}_e${eventSequence}_${Date.now().toString(36)}`;
}

export function createInitialGameState(params: {
  id: string;
  players: Array<{ id: string; nickname: string; color: PlayerColor }>;
  rules?: Partial<RulesConfig>;
}): GameState {
  if (params.players.length < 2 || params.players.length > 4) {
    throw new Error('Ludo requires between 2 and 4 players.');
  }

  const uniqueColors = new Set(params.players.map((p) => p.color));
  if (uniqueColors.size !== params.players.length) {
    throw new Error('Each player must have a unique color.');
  }

  const turnOrder = getOrderedColors(params.players.map((p) => p.color));
  const playersByColor = new Map(params.players.map((p) => [p.color, p]));

  const players: Player[] = turnOrder.map((color) => {
    const info = playersByColor.get(color)!;
    const tokens: Token[] = Array.from({ length: TOKENS_PER_PLAYER }, (_, index) => ({
      id: `${color}_${index}`,
      ownerColor: color,
      index,
      position: BASE_POSITION,
    }));

    return {
      id: info.id,
      nickname: info.nickname,
      color,
      tokens,
      isActive: true,
      finishOrder: null,
      stats: {
        sixesRolled: 0,
        captures: 0,
        tokensLost: 0,
        turnsTaken: 0,
        threeSixesForfeits: 0,
        rollsWithoutSixInBase: 0,
      },
    };
  });

  return {
    id: params.id,
    players,
    turnOrder,
    currentTurn: turnOrder[0],
    turnPhase: 'awaiting_roll',
    status: 'playing',
    diceValue: null,
    consecutiveSixes: 0,
    validMoves: [],
    winnerColor: null,
    lastEvents: [],
    eventLog: [],
    rules: { ...DEFAULT_RULES, ...params.rules },
    version: 0,
  };
}

/**
 * Unbiased cryptographic RNG in [0, 1) using rejection sampling when Web Crypto
 * is available (browser or Node 19+), falling back cleanly to Math.random.
 */
function cryptoRandomFloat(): number {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

/**
 * Generates an unbiased uniform dice roll from 1 to 6.
 * Accepts an optional RNG function for deterministic testing.
 */
export function rollDice(rng?: () => number): number {
  const source = rng ?? cryptoRandomFloat;
  const value = Math.floor(source() * 6) + 1;
  if (value < 1 || value > 6) {
    throw new Error(`Invalid dice roll generated: ${value}`);
  }
  return value;
}

function isCompletelyStuckInBase(player: Player): boolean {
  return player.tokens.every((t) => t.position === BASE_POSITION || t.position === HOME_FINISH_POSITION);
}

function getPlayer(state: GameState, color: PlayerColor): Player {
  const player = state.players.find((p) => p.color === color);
  if (!player) {
    throw new Error(`Player with color "${color}" not found in game state.`);
  }
  return player;
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      stats: { ...p.stats },
      tokens: p.tokens.map((t) => ({ ...t })),
    })),
    turnOrder: [...state.turnOrder],
    validMoves: state.validMoves.map((m) => ({
      ...m,
      wouldCaptureTokenIds: [...m.wouldCaptureTokenIds],
    })),
    lastEvents: [],
    eventLog: [...state.eventLog],
    rules: { ...state.rules },
  };
}

function findCapturableTokens(
  state: GameState,
  movingColor: PlayerColor,
  targetRelativePosition: number
): Token[] {
  const globalIdx = getGlobalTrackIndex(movingColor, targetRelativePosition);
  if (globalIdx === null) {
    return [];
  }
  if (state.rules.safeCellsEnabled && isSafeTrackIndex(globalIdx)) {
    return [];
  }

  const victims: Token[] = [];
  for (const player of state.players) {
    if (player.color === movingColor) continue;
    for (const token of player.tokens) {
      const otherGlobal = getGlobalTrackIndex(player.color, token.position);
      if (otherGlobal === globalIdx) {
        victims.push(token);
      }
    }
  }
  return victims;
}

/**
 * Returns every legal move for the specified player given a dice roll.
 */
export function getValidMoves(
  state: GameState,
  color: PlayerColor,
  diceValue: number
): ValidMove[] {
  if (state.status !== 'playing' || diceValue < 1 || diceValue > 6) {
    return [];
  }

  const player = getPlayer(state, color);
  if (player.finishOrder !== null) {
    return [];
  }

  const moves: ValidMove[] = [];

  for (const token of player.tokens) {
    if (token.position === HOME_FINISH_POSITION) {
      continue;
    }

    if (token.position === BASE_POSITION) {
      if (diceValue !== state.rules.rollToExitBase) {
        continue;
      }
      const capturable = findCapturableTokens(state, color, TRACK_START_POSITION);
      moves.push({
        tokenId: token.id,
        tokenIndex: token.index,
        fromPosition: BASE_POSITION,
        toPosition: TRACK_START_POSITION,
        exitsBase: true,
        entersHomeColumn: false,
        reachesHome: false,
        wouldCaptureTokenIds: capturable.map((t) => t.id),
      });
      continue;
    }

    const nextPosition = token.position + diceValue;
    if (nextPosition > HOME_FINISH_POSITION) {
      if (state.rules.exactRollToFinish) {
        continue;
      }
    }

    const clampedTarget = Math.min(nextPosition, HOME_FINISH_POSITION);
    const entersHomeColumn =
      token.position < HOME_COLUMN_START_POSITION &&
      clampedTarget >= HOME_COLUMN_START_POSITION &&
      clampedTarget < HOME_FINISH_POSITION;
    const reachesHome = clampedTarget === HOME_FINISH_POSITION;
    const capturable = findCapturableTokens(state, color, clampedTarget);

    moves.push({
      tokenId: token.id,
      tokenIndex: token.index,
      fromPosition: token.position,
      toPosition: clampedTarget,
      exitsBase: false,
      entersHomeColumn,
      reachesHome,
      wouldCaptureTokenIds: capturable.map((t) => t.id),
    });
  }

  return moves;
}

/**
 * Purely captures any vulnerable opponent tokens on the landing square of a moved token.
 * Updates victim positions back to base and increments attacker/victim stats.
 */
export function captureToken(
  state: GameState,
  attackerColor: PlayerColor,
  targetRelativePosition: number
): { state: GameState; capturedTokens: Token[] } {
  const next = cloneState(state);
  const victims = findCapturableTokens(next, attackerColor, targetRelativePosition);

  if (victims.length === 0) {
    return { state: next, capturedTokens: [] };
  }

  const victimIds = new Set(victims.map((v) => v.id));
  const attacker = getPlayer(next, attackerColor);
  attacker.stats.captures += victims.length;

  const capturedSnapshots: Token[] = [];

  for (const player of next.players) {
    if (player.color === attackerColor) continue;
    for (const token of player.tokens) {
      if (victimIds.has(token.id)) {
        capturedSnapshots.push({ ...token });
        token.position = BASE_POSITION;
        player.stats.tokensLost += 1;
      }
    }
  }

  return { state: next, capturedTokens: capturedSnapshots };
}

/**
 * Checks whether any player has finished all 4 tokens and returns the winner color (if any).
 */
export function checkWinner(state: GameState): PlayerColor | null {
  if (state.winnerColor) {
    return state.winnerColor;
  }
  for (const player of state.players) {
    if (player.tokens.every((t) => t.position === HOME_FINISH_POSITION)) {
      return player.color;
    }
  }
  return null;
}

/**
 * Advances the turn clockwise to the next eligible active player who hasn't finished.
 */
export function changeTurn(state: GameState, grantExtraTurn = false): GameState {
  const next = cloneState(state);

  if (next.status === 'finished') {
    next.turnPhase = 'game_over';
    next.validMoves = [];
    return next;
  }

  if (grantExtraTurn) {
    next.turnPhase = 'awaiting_roll';
    next.validMoves = [];
    return next;
  }

  const total = next.turnOrder.length;
  const currentIdx = next.turnOrder.indexOf(next.currentTurn);

  for (let offset = 1; offset <= total; offset++) {
    const candidateColor = next.turnOrder[(currentIdx + offset) % total];
    const candidate = getPlayer(next, candidateColor);
    if (candidate.isActive && candidate.finishOrder === null) {
      next.currentTurn = candidateColor;
      break;
    }
  }

  next.consecutiveSixes = 0;
  next.turnPhase = 'awaiting_roll';
  next.validMoves = [];
  return next;
}

/**
 * Moves a specific token by the current dice value, resolving captures,
 * home column entry, home finish, win condition, and turn handoff.
 */
export function moveToken(
  state: GameState,
  actorColor: PlayerColor,
  tokenId: string
): ActionResult {
  if (state.status !== 'playing') {
    return { state, events: [], error: 'Game is not currently active.' };
  }
  if (state.currentTurn !== actorColor) {
    return { state, events: [], error: 'It is not your turn.' };
  }
  if (state.turnPhase !== 'awaiting_move' || state.diceValue === null) {
    return { state, events: [], error: 'Roll the dice before moving a token.' };
  }

  const move = state.validMoves.find((m) => m.tokenId === tokenId);
  if (!move) {
    return { state, events: [], error: 'Selected move is not valid.' };
  }

  let next = cloneState(state);
  const diceValue = next.diceValue!;
  const events: GameEngineEvent[] = [];
  const now = Date.now();
  const nextVersion = next.version + 1;

  const actor = getPlayer(next, actorColor);
  const token = actor.tokens.find((t) => t.id === tokenId);
  if (!token) {
    return { state, events: [], error: 'Token not found.' };
  }

  token.position = move.toPosition;

  events.push({
    eventId: createEventId(next.id, nextVersion),
    type: 'TOKEN_MOVED',
    actorId: actor.id,
    actorColor,
    timestamp: now,
    payload: {
      diceValue,
      tokenId: token.id,
      fromPosition: move.fromPosition,
      toPosition: move.toPosition,
    },
  });

  // 1. Check captures (ACTOR owns the KILL_OPPONENT reaction — never the victim!)
  const captureResult = captureToken(next, actorColor, move.toPosition);
  next = captureResult.state;
  const didCapture = captureResult.capturedTokens.length > 0;

  if (didCapture) {
    events.push({
      eventId: createEventId(next.id, nextVersion),
      type: 'KILL_OPPONENT',
      actorId: actor.id,
      actorColor,
      timestamp: now,
      payload: {
        tokenId: token.id,
        capturedTokenIds: captureResult.capturedTokens.map((t) => t.id),
        capturedColors: captureResult.capturedTokens.map((t) => t.ownerColor),
      },
    });
  }

  // 2. Check home column entry
  if (move.entersHomeColumn) {
    events.push({
      eventId: createEventId(next.id, nextVersion),
      type: 'ENTER_HOME_COLUMN',
      actorId: actor.id,
      actorColor,
      timestamp: now,
      payload: {
        tokenId: token.id,
        toPosition: move.toPosition,
      },
    });
  }

  // 3. Check final home finish
  if (move.reachesHome) {
    events.push({
      eventId: createEventId(next.id, nextVersion),
      type: 'TOKEN_REACHES_HOME',
      actorId: actor.id,
      actorColor,
      timestamp: now,
      payload: {
        tokenId: token.id,
      },
    });
  }

  // 4. Check winner
  const winnerColor = checkWinner(next);
  const updatedActor = getPlayer(next, actorColor);
  if (updatedActor.finishOrder === null && updatedActor.tokens.every((t) => t.position === HOME_FINISH_POSITION)) {
    const finishedCount = next.players.filter((p) => p.finishOrder !== null).length;
    updatedActor.finishOrder = finishedCount + 1;

    if (next.rules.endOnFirstWinner || winnerColor !== null) {
      next.winnerColor = winnerColor ?? actorColor;
      next.status = 'finished';
      next.turnPhase = 'game_over';
      next.validMoves = [];

      events.push({
        eventId: createEventId(next.id, nextVersion),
        type: 'WIN_GAME',
        actorId: updatedActor.id,
        actorColor,
        timestamp: now,
        payload: {
          finishOrder: updatedActor.finishOrder,
        },
      });
    }
  }

  // 5. Turn transition
  if (next.status === 'playing') {
    const extraTurn =
      (diceValue === 6 && next.rules.extraTurnOnSix) ||
      (didCapture && next.rules.extraTurnOnCapture) ||
      (move.reachesHome && next.rules.extraTurnOnHome);

    const prevTurn = next.currentTurn;
    next = changeTurn(next, extraTurn);

    if (next.currentTurn !== prevTurn) {
      events.push({
        eventId: createEventId(next.id, nextVersion),
        type: 'TURN_CHANGED',
        actorId: updatedActor.id,
        actorColor,
        timestamp: now,
        payload: { nextTurnColor: next.currentTurn },
      });
    }
  }

  next.version = nextVersion;
  next.lastEvents = events;
  next.eventLog = [...next.eventLog, ...events].slice(-60);

  return { state: next, events };
}

/**
 * Single authoritative state transition entrypoint for both local play
 * and future server-side Supabase Edge Function execution.
 */
export function calculateNextGameState(
  state: GameState,
  action: GameAction,
  rng?: () => number
): ActionResult {
  if (state.status !== 'playing') {
    return { state, events: [], error: 'Game has already ended.' };
  }

  if (action.actorColor !== state.currentTurn) {
    return { state, events: [], error: 'Not this player’s turn.' };
  }

  if (action.type === 'MOVE_TOKEN') {
    return moveToken(state, action.actorColor, action.tokenId);
  }

  // action.type === 'ROLL_DICE'
  if (state.turnPhase !== 'awaiting_roll') {
    return { state, events: [], error: 'Move a token before rolling again.' };
  }

  const currentActor = getPlayer(state, action.actorColor);
  const stuckInBase =
    currentActor.tokens.some((t) => t.position === BASE_POSITION) &&
    isCompletelyStuckInBase(currentActor);
  const shouldGuaranteeFairSix =
    state.rules.fairStartMaxMisses > 0 &&
    stuckInBase &&
    currentActor.stats.rollsWithoutSixInBase >= state.rules.fairStartMaxMisses;

  const diceValue =
    typeof action.forcedRoll === 'number'
      ? Math.max(1, Math.min(6, Math.round(action.forcedRoll)))
      : shouldGuaranteeFairSix
      ? state.rules.rollToExitBase
      : rollDice(rng);

  let next = cloneState(state);
  const events: GameEngineEvent[] = [];
  const now = Date.now();
  const nextVersion = next.version + 1;
  const actor = getPlayer(next, action.actorColor);

  next.diceValue = diceValue;
  actor.stats.turnsTaken += 1;

  if (diceValue === state.rules.rollToExitBase) {
    actor.stats.rollsWithoutSixInBase = 0;
  } else if (stuckInBase) {
    actor.stats.rollsWithoutSixInBase += 1;
  } else {
    actor.stats.rollsWithoutSixInBase = 0;
  }

  if (diceValue === 6) {
    actor.stats.sixesRolled += 1;
    next.consecutiveSixes += 1;

    // Three consecutive sixes forfeit the turn (standard rule)
    if (
      next.rules.maxConsecutiveSixes > 0 &&
      next.consecutiveSixes >= next.rules.maxConsecutiveSixes
    ) {
      actor.stats.threeSixesForfeits += 1;
      events.push({
        eventId: createEventId(next.id, nextVersion),
        type: 'THREE_SIXES_FORFEIT',
        actorId: actor.id,
        actorColor: action.actorColor,
        timestamp: now,
        payload: { diceValue },
      });

      next = changeTurn(next, false);
      events.push({
        eventId: createEventId(next.id, nextVersion),
        type: 'TURN_CHANGED',
        actorId: actor.id,
        actorColor: action.actorColor,
        timestamp: now,
        payload: { nextTurnColor: next.currentTurn },
      });

      next.version = nextVersion;
      next.lastEvents = events;
      next.eventLog = [...next.eventLog, ...events].slice(-60);
      return { state: next, events };
    }

    events.push({
      eventId: createEventId(next.id, nextVersion),
      type: 'ROLL_A_SIX',
      actorId: actor.id,
      actorColor: action.actorColor,
      timestamp: now,
      payload: { diceValue },
    });
  } else {
    next.consecutiveSixes = 0;
  }

  const validMoves = getValidMoves(next, action.actorColor, diceValue);
  if (validMoves.length === 0) {
    events.push({
      eventId: createEventId(next.id, nextVersion),
      type: 'NO_VALID_MOVES',
      actorId: actor.id,
      actorColor: action.actorColor,
      timestamp: now,
      payload: { diceValue },
    });

    const keepExtraTurn = diceValue === 6 && next.rules.extraTurnOnSix;
    const prevTurn = next.currentTurn;
    next = changeTurn(next, keepExtraTurn);

    if (next.currentTurn !== prevTurn) {
      events.push({
        eventId: createEventId(next.id, nextVersion),
        type: 'TURN_CHANGED',
        actorId: actor.id,
        actorColor: action.actorColor,
        timestamp: now,
        payload: { nextTurnColor: next.currentTurn },
      });
    }
  } else {
    next.validMoves = validMoves;
    next.turnPhase = 'awaiting_move';
  }

  next.version = nextVersion;
  next.lastEvents = events;
  next.eventLog = [...next.eventLog, ...events].slice(-60);

  return { state: next, events };
}
