import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { DiceWidget } from '../components/board/DiceWidget';
import { LudoBoard } from '../components/board/LudoBoard';
import { GameHeader } from '../components/layout/GameHeader';
import { TrollReactionOverlay } from '../components/troll/TrollReactionOverlay';
import { calculateNextGameState, rollDice } from '../engine/gameEngine';
import type { GameEngineEvent, GameState, PlayerColor, TrollEventType } from '../engine/types';
import { gameSfx } from '../lib/soundFx';
import { PLAYER_THEME } from '../lib/theme';
import { loadAllLocalMediaByColor, resolveLocalTrollReactions } from '../lib/trollMedia';
import type { TrollMediaConfig, TrollReactionPayload } from '../types/app';

interface LocalGameScreenProps {
  initialState: GameState;
  onExit: () => void;
  onRestart: () => void;
  onGameFinished: (finalState: GameState) => void;
}

export function LocalGameScreen({
  initialState,
  onExit,
  onRestart,
  onGameFinished,
}: LocalGameScreenProps) {
  const [gameState, setGameState] = useState<GameState>(initialState);
  const [isRolling, setIsRolling] = useState(false);
  const [isAnimatingMove, setIsAnimatingMove] = useState(false);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [hopState, setHopState] = useState<{ tokenId: string; tick: number } | null>(null);
  const [displayDice, setDisplayDice] = useState<number | null>(initialState.diceValue);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string>(
    `${initialState.players[0].nickname}, roll the die!`
  );
  const [reactionQueue, setReactionQueue] = useState<TrollReactionPayload[]>([]);
  const localMediaRef = useRef<Record<PlayerColor, Record<TrollEventType, TrollMediaConfig>> | null>(
    null
  );
  const localObjectUrlsRef = useRef<string[]>([]);
  const finishedNotifiedRef = useRef(false);
  const moveTimerRef = useRef<number | null>(null);
  const hopTickRef = useRef(0);

  // Load locally saved troll memes & audio (IndexedDB) once for this match
  useEffect(() => {
    let active = true;
    loadAllLocalMediaByColor()
      .then((res) => {
        if (!active) {
          for (const url of res.objectUrls) URL.revokeObjectURL(url);
          return;
        }
        localObjectUrlsRef.current = res.objectUrls;
        localMediaRef.current = res.byColor;
      })
      .catch(() => {});

    return () => {
      active = false;
      for (const url of localObjectUrlsRef.current) URL.revokeObjectURL(url);
      localObjectUrlsRef.current = [];
      localMediaRef.current = null;
    };
  }, []);

  const triggerLocalReactions = (events: GameEngineEvent[], state: GameState) => {
    if (!localMediaRef.current) return;
    const reactions = resolveLocalTrollReactions(events, state.players, localMediaRef.current);
    if (reactions.length > 0) {
      setReactionQueue((prev) => [...prev, ...reactions]);
    }
  };

  const currentPlayer = gameState.players.find((p) => p.color === gameState.currentTurn)!;
  const currentTheme = PLAYER_THEME[currentPlayer.color];

  useEffect(() => {
    if (moveTimerRef.current !== null) {
      window.clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    setGameState(initialState);
    setDisplayDice(initialState.diceValue);
    setIsRolling(false);
    setIsAnimatingMove(false);
    setDisplayPositions({});
    setHopState(null);
    finishedNotifiedRef.current = false;
    setStatusMessage(`${initialState.players[0].nickname}, roll the die!`);
  }, [initialState]);

  useEffect(() => {
    return () => {
      if (moveTimerRef.current !== null) {
        window.clearTimeout(moveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (gameState.status === 'finished' && !finishedNotifiedRef.current) {
      finishedNotifiedRef.current = true;
      const timer = setTimeout(() => {
        onGameFinished(gameState);
      }, 950);
      return () => clearTimeout(timer);
    }
  }, [gameState, onGameFinished]);

  const playEventsSfx = (events: GameEngineEvent[]) => {
    if (!soundEnabled) return;
    if (events.some((e) => e.type === 'WIN_GAME')) {
      gameSfx.win();
      return;
    }
    if (events.some((e) => e.type === 'KILL_OPPONENT')) {
      gameSfx.capture();
      return;
    }
    if (events.some((e) => e.type === 'TOKEN_REACHES_HOME')) {
      gameSfx.home();
      return;
    }
    if (events.some((e) => e.type === 'ROLL_A_SIX')) {
      gameSfx.six();
      return;
    }
    if (events.some((e) => e.type === 'TOKEN_MOVED')) {
      gameSfx.move();
    }
  };

  const executeTokenMove = (sourceState: GameState, tokenId: string) => {
    const move = sourceState.validMoves.find((m) => m.tokenId === tokenId);
    if (!move) {
      setIsAnimatingMove(false);
      setStatusMessage('Selected move is not valid.');
      return;
    }

    const movingPlayer = sourceState.players.find((p) => p.color === sourceState.currentTurn)!;
    const result = calculateNextGameState(sourceState, {
      type: 'MOVE_TOKEN',
      actorColor: sourceState.currentTurn,
      tokenId,
    });

    if (result.error) {
      setIsAnimatingMove(false);
      setStatusMessage(result.error);
      return;
    }

    // Build step-by-step square path (single leap out of base, otherwise 1 square per hop)
    const steps: number[] = [];
    if (move.exitsBase) {
      steps.push(move.toPosition);
    } else {
      for (let pos = move.fromPosition + 1; pos <= move.toPosition; pos++) {
        steps.push(pos);
      }
    }

    const commitFinalState = () => {
      moveTimerRef.current = null;
      setDisplayPositions({});
      setHopState(null);
      setIsAnimatingMove(false);
      setGameState(result.state);
      playEventsSfx(result.events);
      triggerLocalReactions(result.events, result.state);

      const nextPlayer = result.state.players.find((p) => p.color === result.state.currentTurn)!;
      if (result.state.status === 'finished') {
        setStatusMessage(`${movingPlayer.nickname} wins the game!`);
      } else if (result.events.some((e) => e.type === 'KILL_OPPONENT')) {
        setStatusMessage(`K.O.! ${movingPlayer.nickname} gets an extra roll!`);
      } else if (result.events.some((e) => e.type === 'TOKEN_REACHES_HOME')) {
        setStatusMessage(`Token HOME! ${movingPlayer.nickname} gets an extra roll!`);
      } else if (result.state.currentTurn === movingPlayer.color) {
        setStatusMessage(`Extra turn! ${movingPlayer.nickname}, roll again.`);
      } else {
        setStatusMessage(`${nextPlayer.nickname}, roll the die!`);
      }
    };

    if (steps.length === 0) {
      commitFinalState();
      return;
    }

    setIsAnimatingMove(true);
    const HOP_INTERVAL_MS = 185;

    const runStep = (idx: number) => {
      const targetPos = steps[idx];
      hopTickRef.current += 1;
      setDisplayPositions({ [tokenId]: targetPos });
      setHopState({ tokenId, tick: hopTickRef.current });
      if (soundEnabled) {
        gameSfx.hop();
      }

      if (idx + 1 < steps.length) {
        moveTimerRef.current = window.setTimeout(() => runStep(idx + 1), HOP_INTERVAL_MS);
      } else {
        moveTimerRef.current = window.setTimeout(commitFinalState, HOP_INTERVAL_MS + 40);
      }
    };

    runStep(0);
  };

  const handleRoll = () => {
    if (
      isRolling ||
      isAnimatingMove ||
      gameState.turnPhase !== 'awaiting_roll' ||
      gameState.status !== 'playing'
    ) {
      return;
    }

    setIsRolling(true);
    if (soundEnabled) gameSfx.roll();

    // Short tactile tumble preview before committing authoritative engine roll
    let ticks = 0;
    const interval = setInterval(() => {
      ticks += 1;
      setDisplayDice(rollDice());
      if (ticks >= 6) {
        clearInterval(interval);
        const result = calculateNextGameState(gameState, {
          type: 'ROLL_DICE',
          actorColor: gameState.currentTurn,
        });

        setIsRolling(false);
        if (result.error) {
          setStatusMessage(result.error);
          return;
        }

        setGameState(result.state);
        setDisplayDice(result.state.diceValue);
        playEventsSfx(result.events);
        triggerLocalReactions(result.events, result.state);

        const nextPlayer = result.state.players.find(
          (p) => p.color === result.state.currentTurn
        )!;
        if (result.events.some((e) => e.type === 'THREE_SIXES_FORFEIT')) {
          setStatusMessage(`3 sixes in a row! Forfeited to ${nextPlayer.nickname}.`);
        } else if (result.events.some((e) => e.type === 'NO_VALID_MOVES')) {
          setStatusMessage(
            `Rolled ${result.state.diceValue} — no moves. ${nextPlayer.nickname}’s turn!`
          );
        } else if (result.state.turnPhase === 'awaiting_move') {
          if (result.state.validMoves.length === 1) {
            const soloMove = result.state.validMoves[0];
            setIsAnimatingMove(true);
            setStatusMessage(
              `${currentPlayer.nickname} rolled ${result.state.diceValue} — auto-moving!`
            );
            moveTimerRef.current = window.setTimeout(() => {
              executeTokenMove(result.state, soloMove.tokenId);
            }, 380);
          } else {
            setStatusMessage(
              `${currentPlayer.nickname} rolled ${result.state.diceValue}. Pick a glowing token!`
            );
          }
        }
      }
    }, 55);
  };

  const handleSelectToken = (tokenId: string) => {
    if (
      isRolling ||
      isAnimatingMove ||
      gameState.turnPhase !== 'awaiting_move' ||
      gameState.status !== 'playing'
    ) {
      return;
    }
    executeTokenMove(gameState, tokenId);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col safe-pb">
      <GameHeader
        onBack={onExit}
        badgeText="Local Pass & Play"
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onReset={onRestart}
        resetLabel="Reset match"
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-4 py-2 sm:py-4 flex flex-col lg:flex-row items-center justify-center gap-3.5 sm:gap-5 lg:gap-8">
        {/* Centered Board Column */}
        <div className="w-full max-w-[580px] flex flex-col items-center gap-3 sm:gap-4 min-w-0">
          {/* Active Turn Banner */}
          <motion.div
            key={`${gameState.currentTurn}-${gameState.turnPhase}`}
            initial={{ y: -6, opacity: 0.7 }}
            animate={{ y: 0, opacity: 1 }}
            className="w-full card-sticker-sm rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 sm:gap-3"
            style={{ backgroundColor: currentTheme.soft }}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span
                className="h-3.5 w-3.5 sm:h-4 sm:w-4 rounded-full border-2 border-[#1F1712] shrink-0"
                style={{ backgroundColor: currentTheme.main }}
              />
              <p className="font-bold text-xs sm:text-base text-[#1F1712] leading-snug line-clamp-2">
                {statusMessage}
              </p>
            </div>
            <span className="font-mono-code text-[10px] sm:text-[11px] font-bold uppercase px-2 sm:px-2.5 py-0.5 rounded-full border-2 border-[#1F1712] bg-[#FFFDF8] shrink-0">
              {gameState.turnPhase === 'awaiting_roll'
                ? 'Roll'
                : gameState.turnPhase === 'awaiting_move'
                ? 'Move'
                : 'Done'}
            </span>
          </motion.div>

          {/* The Ludo Board */}
          <LudoBoard
            gameState={gameState}
            displayPositions={displayPositions}
            hopState={hopState}
            interactionLocked={isAnimatingMove}
            onSelectToken={handleSelectToken}
          />

          {/* Compact Mobile Dice Dock (centered directly beneath the board) */}
          <section
            className="lg:hidden w-full card-sticker rounded-2xl px-3.5 py-3 space-y-2"
            style={{ backgroundColor: currentTheme.soft }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-3 w-3 rounded-full border-2 border-[#1F1712] shrink-0"
                  style={{ backgroundColor: currentTheme.main }}
                />
                <h2 className="font-display font-bold text-base text-[#1F1712] truncate">
                  {currentPlayer.nickname}’s Turn
                </h2>
              </div>
              {gameState.turnPhase === 'awaiting_move' && (
                <span className="font-mono-code text-[10px] font-bold text-[#65574B] bg-[#FFF6D6] border border-[#1F1712] rounded-full px-2 py-0.5 shrink-0">
                  Tap glowing token
                </span>
              )}
            </div>

            <DiceWidget
              layout="horizontal"
              value={displayDice}
              color={currentPlayer.color}
              isRolling={isRolling}
              canRoll={
                !isAnimatingMove &&
                gameState.turnPhase === 'awaiting_roll' &&
                gameState.status === 'playing'
              }
              consecutiveSixes={gameState.consecutiveSixes}
              onRoll={handleRoll}
            />

            {gameState.turnPhase === 'awaiting_roll' &&
              gameState.rules.fairStartMaxMisses > 0 &&
              currentPlayer.stats.rollsWithoutSixInBase >= gameState.rules.fairStartMaxMisses && (
                <p className="text-[11px] font-bold text-[#146638] bg-[#E3F7EB] border-2 border-[#1F1712] rounded-xl px-2.5 py-1 text-center">
                  Fair-start boost ready — guaranteed 6!
                </p>
              )}
          </section>
        </div>

        {/* Desktop Dice Panel (centered beside the board) */}
        <section
          className="hidden lg:flex w-[300px] shrink-0 card-sticker rounded-3xl p-6 flex-col items-center text-center gap-5"
          style={{ backgroundColor: currentTheme.soft }}
        >
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-3.5 rounded-full border-2 border-[#1F1712]"
              style={{ backgroundColor: currentTheme.main }}
            />
            <h2 className="font-display font-bold text-xl text-[#1F1712]">
              {currentPlayer.nickname}’s Turn
            </h2>
          </div>

          <DiceWidget
            value={displayDice}
            color={currentPlayer.color}
            isRolling={isRolling}
            canRoll={
              !isAnimatingMove &&
              gameState.turnPhase === 'awaiting_roll' &&
              gameState.status === 'playing'
            }
            consecutiveSixes={gameState.consecutiveSixes}
            onRoll={handleRoll}
          />

          {gameState.turnPhase === 'awaiting_roll' &&
            gameState.rules.fairStartMaxMisses > 0 &&
            currentPlayer.stats.rollsWithoutSixInBase >= gameState.rules.fairStartMaxMisses && (
              <p className="text-xs font-bold text-[#146638] bg-[#E3F7EB] border-2 border-[#1F1712] rounded-xl px-3 py-1.5">
                Fair-start boost ready — guaranteed 6 on this roll!
              </p>
            )}

          {gameState.turnPhase === 'awaiting_move' && (
            <p className="text-xs font-bold text-[#65574B] bg-[#FFF6D6] border-2 border-[#1F1712] rounded-xl px-3 py-1.5">
              Tap any glowing {currentTheme.label} token on the board
            </p>
          )}
        </section>
      </main>

      <TrollReactionOverlay
        incomingQueue={reactionQueue}
        onConsumed={() => setReactionQueue([])}
        soundEnabled={soundEnabled}
      />
    </div>
  );
}
