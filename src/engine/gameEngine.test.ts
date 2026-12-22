import { describe, expect, it } from 'vitest';
import {
  BASE_POSITION,
  HOME_COLUMN_START_POSITION,
  HOME_FINISH_POSITION,
  MAIN_TRACK_COORDS,
  SAFE_TRACK_INDICES,
  START_TRACK_INDEX,
  getGlobalTrackIndex,
} from './board';
import {
  calculateNextGameState,
  captureToken,
  changeTurn,
  checkWinner,
  createInitialGameState,
  getValidMoves,
  rollDice,
} from './gameEngine';
import type { GameState } from './types';

function make4PlayerGame(): GameState {
  return createInitialGameState({
    id: 'test-game',
    players: [
      { id: 'p1', nickname: 'Raju', color: 'red' },
      { id: 'p2', nickname: 'Meena', color: 'green' },
      { id: 'p3', nickname: 'Chintu', color: 'yellow' },
      { id: 'p4', nickname: 'Bunty', color: 'blue' },
    ],
  });
}

describe('Ludo board geometry', () => {
  it('has 52 unique outer track coordinates', () => {
    expect(MAIN_TRACK_COORDS).toHaveLength(52);
    const keys = new Set(MAIN_TRACK_COORDS.map((c) => `${c.row},${c.col}`));
    expect(keys.size).toBe(52);
  });

  it('spaces start squares symmetrically by 13 steps', () => {
    expect(START_TRACK_INDEX.green - START_TRACK_INDEX.red).toBe(13);
    expect(START_TRACK_INDEX.yellow - START_TRACK_INDEX.green).toBe(13);
    expect(START_TRACK_INDEX.blue - START_TRACK_INDEX.yellow).toBe(13);
  });

  it('marks all 4 start squares and 4 star squares as safe', () => {
    expect(SAFE_TRACK_INDICES.size).toBe(8);
    expect(SAFE_TRACK_INDICES.has(0)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(8)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(13)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(21)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(26)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(34)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(39)).toBe(true);
    expect(SAFE_TRACK_INDICES.has(47)).toBe(true);
  });

  it('wraps global track indices correctly around 52', () => {
    expect(getGlobalTrackIndex('blue', 13)).toBe(0);
    expect(getGlobalTrackIndex('red', 51)).toBeNull();
    expect(getGlobalTrackIndex('red', -1)).toBeNull();
  });
});

describe('Ludo game engine rules', () => {
  it('supports 2, 3, and 4 players with clockwise turn ordering', () => {
    const g2 = createInitialGameState({
      id: 'g2',
      players: [
        { id: 'a', nickname: 'A', color: 'yellow' },
        { id: 'b', nickname: 'B', color: 'red' },
      ],
    });
    expect(g2.turnOrder).toEqual(['red', 'yellow']);
    expect(g2.currentTurn).toBe('red');

    const g3 = createInitialGameState({
      id: 'g3',
      players: [
        { id: 'a', nickname: 'A', color: 'blue' },
        { id: 'b', nickname: 'B', color: 'green' },
        { id: 'c', nickname: 'C', color: 'red' },
      ],
    });
    expect(g3.turnOrder).toEqual(['red', 'green', 'blue']);
  });

  it('rollDice always returns integers from 1 to 6', () => {
    expect(rollDice(() => 0)).toBe(1);
    expect(rollDice(() => 0.9999)).toBe(6);
    for (let i = 0; i < 100; i++) {
      const value = rollDice();
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
  });

  it('requires a 6 to exit base and skips turn when no valid moves exist', () => {
    const initial = make4PlayerGame();
    const res = calculateNextGameState(initial, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 4,
    });

    expect(res.error).toBeUndefined();
    expect(res.state.diceValue).toBe(4);
    expect(res.state.currentTurn).toBe('green');
    expect(res.state.turnPhase).toBe('awaiting_roll');
    expect(res.events.some((e) => e.type === 'NO_VALID_MOVES')).toBe(true);
  });

  it('allows exiting base on a 6 and grants an extra turn', () => {
    const initial = make4PlayerGame();
    const rolled = calculateNextGameState(initial, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 6,
    });

    expect(rolled.state.validMoves).toHaveLength(4);
    expect(rolled.events.some((e) => e.type === 'ROLL_A_SIX' && e.actorColor === 'red')).toBe(true);

    const moved = calculateNextGameState(rolled.state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_0',
    });

    expect(moved.state.players[0].tokens[0].position).toBe(0);
    expect(moved.state.currentTurn).toBe('red');
    expect(moved.state.turnPhase).toBe('awaiting_roll');
    expect(moved.state.consecutiveSixes).toBe(1);
  });

  it('forfeits turn on three consecutive sixes', () => {
    let state = make4PlayerGame();
    // Roll 6 #1 and exit base
    state = calculateNextGameState(state, { type: 'ROLL_DICE', actorColor: 'red', forcedRoll: 6 }).state;
    state = calculateNextGameState(state, { type: 'MOVE_TOKEN', actorColor: 'red', tokenId: 'red_0' }).state;
    // Roll 6 #2 and move forward
    state = calculateNextGameState(state, { type: 'ROLL_DICE', actorColor: 'red', forcedRoll: 6 }).state;
    state = calculateNextGameState(state, { type: 'MOVE_TOKEN', actorColor: 'red', tokenId: 'red_0' }).state;
    // Roll 6 #3 -> forfeit!
    const third = calculateNextGameState(state, { type: 'ROLL_DICE', actorColor: 'red', forcedRoll: 6 });

    expect(third.events.some((e) => e.type === 'THREE_SIXES_FORFEIT')).toBe(true);
    expect(third.state.currentTurn).toBe('green');
    expect(third.state.consecutiveSixes).toBe(0);
    expect(third.state.players[0].stats.threeSixesForfeits).toBe(1);
  });

  it('captures opponent on unsafe cell, returns victim to base, grants extra turn, and emits ONLY attacker KILL_OPPONENT event', () => {
    const state = make4PlayerGame();
    // Red token 0 at relative 3 (global 3, unsafe)
    state.players[0].tokens[0].position = 3;
    // Green token 0 at global 5 => green relative = (5 - 13 + 52) % 52 = 44
    state.players[1].tokens[0].position = 44;

    expect(getGlobalTrackIndex('green', 44)).toBe(5);
    const rolled = calculateNextGameState(state, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 2,
    });
    const moveRes = calculateNextGameState(rolled.state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_0',
    });

    expect(moveRes.state.players[0].tokens[0].position).toBe(5);
    expect(moveRes.state.players[1].tokens[0].position).toBe(BASE_POSITION);
    expect(moveRes.state.players[0].stats.captures).toBe(1);
    expect(moveRes.state.players[1].stats.tokensLost).toBe(1);
    expect(moveRes.state.currentTurn).toBe('red'); // Extra turn on capture!

    const killEvents = moveRes.events.filter((e) => e.type === 'KILL_OPPONENT');
    expect(killEvents).toHaveLength(1);
    expect(killEvents[0].actorId).toBe('p1');
    expect(killEvents[0].actorColor).toBe('red');
    // Ensure NO victim-owned reaction event exists anywhere
    expect(moveRes.events.every((e) => e.actorColor === 'red')).toBe(true);
  });

  it('does NOT capture opponent on safe start or star cells', () => {
    const state = make4PlayerGame();
    // Star safe cell is global index 8 (red relative 8, green relative 47)
    state.players[1].tokens[0].position = 47;
    expect(getGlobalTrackIndex('green', 47)).toBe(8);

    const { capturedTokens } = captureToken(state, 'red', 8);
    expect(capturedTokens).toHaveLength(0);
  });

  it('detects home column entry, requires exact roll to finish, and grants extra turn on home', () => {
    const state = make4PlayerGame();
    state.players[0].tokens[0].position = 49;

    const enterRoll = calculateNextGameState(state, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 3,
    });
    const enterMove = calculateNextGameState(enterRoll.state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_0',
    });

    expect(enterMove.state.players[0].tokens[0].position).toBe(52);
    expect(enterMove.state.players[0].tokens[0].position).toBeGreaterThanOrEqual(HOME_COLUMN_START_POSITION);
    expect(enterMove.events.some((e) => e.type === 'ENTER_HOME_COLUMN' && e.actorColor === 'red')).toBe(true);

    // Move to 54, then test overshoot (roll 3 would land on 57 -> invalid!)
    const nearHome = enterMove.state;
    nearHome.players[0].tokens[0].position = 54;
    nearHome.currentTurn = 'red';
    nearHome.turnPhase = 'awaiting_roll';

    expect(getValidMoves(nearHome, 'red', 3)).toHaveLength(0);
    expect(getValidMoves(nearHome, 'red', 2)).toHaveLength(1);

    const finishRoll = calculateNextGameState(nearHome, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 2,
    });
    const finishMove = calculateNextGameState(finishRoll.state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_0',
    });

    expect(finishMove.state.players[0].tokens[0].position).toBe(HOME_FINISH_POSITION);
    expect(finishMove.events.some((e) => e.type === 'TOKEN_REACHES_HOME')).toBe(true);
    expect(finishMove.state.currentTurn).toBe('red'); // Extra turn on reaching home!
  });

  it('declares winner and emits WIN_GAME when all 4 tokens reach home', () => {
    const state = make4PlayerGame();
    state.players[0].tokens[0].position = HOME_FINISH_POSITION;
    state.players[0].tokens[1].position = HOME_FINISH_POSITION;
    state.players[0].tokens[2].position = HOME_FINISH_POSITION;
    state.players[0].tokens[3].position = 55;

    const rolled = calculateNextGameState(state, {
      type: 'ROLL_DICE',
      actorColor: 'red',
      forcedRoll: 1,
    });
    const won = calculateNextGameState(rolled.state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_3',
    });

    expect(checkWinner(won.state)).toBe('red');
    expect(won.state.status).toBe('finished');
    expect(won.state.winnerColor).toBe('red');
    expect(won.state.turnPhase).toBe('game_over');
    expect(won.events.some((e) => e.type === 'WIN_GAME' && e.actorColor === 'red')).toBe(true);
  });

  it('rejects out-of-turn and invalid moves safely', () => {
    const state = make4PlayerGame();
    const outOfTurn = calculateNextGameState(state, {
      type: 'ROLL_DICE',
      actorColor: 'green',
      forcedRoll: 5,
    });
    expect(outOfTurn.error).toBeDefined();

    const moveBeforeRoll = calculateNextGameState(state, {
      type: 'MOVE_TOKEN',
      actorColor: 'red',
      tokenId: 'red_0',
    });
    expect(moveBeforeRoll.error).toBeDefined();
  });

  it('changeTurn cycles cleanly around all active players', () => {
    let state = make4PlayerGame();
    state = changeTurn(state, false);
    expect(state.currentTurn).toBe('green');
    state = changeTurn(state, false);
    expect(state.currentTurn).toBe('yellow');
    state = changeTurn(state, false);
    expect(state.currentTurn).toBe('blue');
    state = changeTurn(state, false);
    expect(state.currentTurn).toBe('red');
  });

  it('produces an unbiased uniform dice distribution across 1..6', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    const samples = 6000;
    for (let i = 0; i < samples; i++) {
      counts[rollDice() - 1] += 1;
    }
    for (const c of counts) {
      // Expected ~1000 per face; generous bounds avoid flaky CI failures
      expect(c).toBeGreaterThan(850);
      expect(c).toBeLessThan(1150);
    }
  });

  it('fair-start protection guarantees a 6 after max consecutive misses stuck in base', () => {
    let state = make4PlayerGame();
    // Simulate Blue stuck in base for 6 rolls with deterministic non-6 RNG
    state.currentTurn = 'blue';
    for (let i = 0; i < 6; i++) {
      const res = calculateNextGameState(
        state,
        { type: 'ROLL_DICE', actorColor: 'blue' },
        () => 0.2 // Always rolls 2
      );
      expect(res.state.diceValue).toBe(2);
      state = res.state;
      state.currentTurn = 'blue';
      state.turnPhase = 'awaiting_roll';
    }

    expect(state.players[3].stats.rollsWithoutSixInBase).toBe(6);

    // Next roll MUST trigger fair-start 6 even though RNG would roll a 2
    const pityRes = calculateNextGameState(
      state,
      { type: 'ROLL_DICE', actorColor: 'blue' },
      () => 0.2
    );
    expect(pityRes.state.diceValue).toBe(6);
    expect(pityRes.state.players[3].stats.rollsWithoutSixInBase).toBe(0);
  });

  it('does NOT trigger fair-start boost once a player already has a token on the board', () => {
    const state = make4PlayerGame();
    state.currentTurn = 'blue';
    state.players[3].tokens[0].position = 4; // Already out on the track
    state.players[3].stats.rollsWithoutSixInBase = 10;

    const res = calculateNextGameState(
      state,
      { type: 'ROLL_DICE', actorColor: 'blue' },
      () => 0.2 // Always rolls 2
    );
    expect(res.state.diceValue).toBe(2);
    expect(res.state.players[3].stats.rollsWithoutSixInBase).toBe(0);
  });
});
