import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Wifi, WifiOff } from 'lucide-react';
import { DiceWidget } from '../components/board/DiceWidget';
import { LudoBoard } from '../components/board/LudoBoard';
import { GameHeader } from '../components/layout/GameHeader';
import { TrollReactionOverlay } from '../components/troll/TrollReactionOverlay';
import { rollDice } from '../engine/gameEngine';
import type { GameEngineEvent, GameState } from '../engine/types';
import { gameSfx } from '../lib/soundFx';
import { PLAYER_THEME } from '../lib/theme';
import type { PublicRoomSnapshot, TrollReactionPayload } from '../types/app';

interface OnlineGameScreenProps {
  room: PublicRoomSnapshot;
  myPlayerId: string;
  connected: boolean;
  latestEvents: GameEngineEvent[];
  incomingTrollReactions: TrollReactionPayload[];
  onTrollReactionsConsumed: () => void;
  preloadUrls: string[];
  errorMessage: string | null;
  onRoll: () => void;
  onMoveToken: (tokenId: string) => void;
  onResetToLobby: () => void;
  onLeaveRoom: () => void;
  onGameFinished: (finalState: GameState) => void;
}

export function OnlineGameScreen({
  room,
  myPlayerId,
  connected,
  latestEvents,
  incomingTrollReactions,
  onTrollReactionsConsumed,
  preloadUrls,
  errorMessage,
  onRoll,
  onMoveToken,
  onResetToLobby,
  onLeaveRoom,
  onGameFinished,
}: OnlineGameScreenProps) {
  const gameState = room.gameState!;
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isRollingPreview, setIsRollingPreview] = useState(false);
  const [displayDice, setDisplayDice] = useState<number | null>(gameState.diceValue);
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [hopState, setHopState] = useState<{ tokenId: string; tick: number } | null>(null);
  const [isAnimatingMove, setIsAnimatingMove] = useState(false);

  const lastHandledVersionRef = useRef<number>(gameState.version);
  const finishedNotifiedRef = useRef(false);
  const moveTimerRef = useRef<number | null>(null);
  const hopTickRef = useRef(0);
  const autoMoveTimerRef = useRef<number | null>(null);

  const me = room.players.find((p) => p.playerId === myPlayerId);
  const isHost = room.hostPlayerId === myPlayerId;
  const currentPlayer = gameState.players.find((p) => p.color === gameState.currentTurn)!;
  const currentTheme = PLAYER_THEME[currentPlayer.color];
  const isMyTurn = me?.color === gameState.currentTurn && gameState.status === 'playing';
  const canRollNow =
    isMyTurn &&
    connected &&
    !isRollingPreview &&
    !isAnimatingMove &&
    gameState.turnPhase === 'awaiting_roll';

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (moveTimerRef.current !== null) window.clearTimeout(moveTimerRef.current);
      if (autoMoveTimerRef.current !== null) window.clearTimeout(autoMoveTimerRef.current);
    };
  }, []);

  // Animate authoritative server state transitions & play SFX once per version
  useEffect(() => {
    if (gameState.version === lastHandledVersionRef.current) return;
    lastHandledVersionRef.current = gameState.version;
    setIsRollingPreview(false);
    setDisplayDice(gameState.diceValue);

    const events = latestEvents.length > 0 ? latestEvents : gameState.lastEvents;

    if (soundEnabled) {
      if (events.some((e) => e.type === 'WIN_GAME')) {
        gameSfx.win();
      } else if (events.some((e) => e.type === 'KILL_OPPONENT')) {
        gameSfx.capture();
      } else if (events.some((e) => e.type === 'TOKEN_REACHES_HOME')) {
        gameSfx.home();
      } else if (events.some((e) => e.type === 'ROLL_A_SIX')) {
        gameSfx.six();
      } else if (events.some((e) => e.type === 'TOKEN_MOVED')) {
        gameSfx.move();
      }
    }

    const moveEvent = events.find((e) => e.type === 'TOKEN_MOVED');
    if (
      moveEvent?.payload?.tokenId &&
      typeof moveEvent.payload.fromPosition === 'number' &&
      typeof moveEvent.payload.toPosition === 'number'
    ) {
      const tokenId = moveEvent.payload.tokenId;
      const fromPos = moveEvent.payload.fromPosition;
      const toPos = moveEvent.payload.toPosition;
      const steps: number[] = [];
      if (fromPos === -1) {
        steps.push(toPos);
      } else {
        for (let pos = fromPos + 1; pos <= toPos; pos++) {
          steps.push(pos);
        }
      }

      if (steps.length > 0) {
        if (moveTimerRef.current !== null) window.clearTimeout(moveTimerRef.current);
        setIsAnimatingMove(true);
        const HOP_MS = 145;
        const runStep = (idx: number) => {
          hopTickRef.current += 1;
          setDisplayPositions({ [tokenId]: steps[idx] });
          setHopState({ tokenId, tick: hopTickRef.current });
          if (soundEnabled) gameSfx.hop();
          if (idx + 1 < steps.length) {
            moveTimerRef.current = window.setTimeout(() => runStep(idx + 1), HOP_MS);
          } else {
            moveTimerRef.current = window.setTimeout(() => {
              moveTimerRef.current = null;
              setDisplayPositions({});
              setHopState(null);
              setIsAnimatingMove(false);
            }, HOP_MS);
          }
        };
        runStep(0);
      }
    }
  }, [gameState, latestEvents, soundEnabled]);

  // Trigger brief tumble animation when I roll (server commits the true roll!)
  const handleRollClick = () => {
    if (!canRollNow) return;
    setIsRollingPreview(true);
    if (soundEnabled) gameSfx.roll();
    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      setDisplayDice(rollDice());
      if (ticks >= 4) {
        window.clearInterval(interval);
        onRoll();
      }
    }, 55);
  };

  // Auto-move when the active player has only 1 valid move
  useEffect(() => {
    if (autoMoveTimerRef.current !== null) {
      window.clearTimeout(autoMoveTimerRef.current);
      autoMoveTimerRef.current = null;
    }
    if (
      isMyTurn &&
      connected &&
      !isAnimatingMove &&
      !isRollingPreview &&
      gameState.turnPhase === 'awaiting_move' &&
      gameState.validMoves.length === 1
    ) {
      const soloTokenId = gameState.validMoves[0].tokenId;
      autoMoveTimerRef.current = window.setTimeout(() => {
        onMoveToken(soloTokenId);
      }, 420);
    }
  }, [
    isMyTurn,
    connected,
    isAnimatingMove,
    isRollingPreview,
    gameState.turnPhase,
    gameState.validMoves,
    gameState.version,
    onMoveToken,
  ]);

  // Transition to Result screen on game finish
  useEffect(() => {
    if (gameState.status === 'finished' && !finishedNotifiedRef.current) {
      finishedNotifiedRef.current = true;
      const timer = window.setTimeout(() => onGameFinished(gameState), 1000);
      return () => window.clearTimeout(timer);
    }
  }, [gameState, onGameFinished]);

  const handleSelectToken = (tokenId: string) => {
    if (!isMyTurn || !connected || isAnimatingMove || gameState.turnPhase !== 'awaiting_move') {
      return;
    }
    onMoveToken(tokenId);
  };

  const statusMessage = (() => {
    if (!connected) return 'Reconnecting to room…';
    if (gameState.status === 'finished') {
      const winner = gameState.players.find((p) => p.color === gameState.winnerColor);
      return `${winner?.nickname ?? 'Winner'} wins the game!`;
    }
    if (isMyTurn) {
      if (gameState.turnPhase === 'awaiting_roll') return 'Your turn — tap the die to roll!';
      if (gameState.validMoves.length === 1) return `Rolled ${gameState.diceValue} — auto-moving!`;
      return `Rolled ${gameState.diceValue} — pick a glowing token!`;
    }
    if (gameState.turnPhase === 'awaiting_move') {
      return `${currentPlayer.nickname} rolled ${gameState.diceValue} — choosing a token…`;
    }
    return `Waiting for ${currentPlayer.nickname} to roll…`;
  })();

  return (
    <div className="min-h-[100dvh] flex flex-col safe-pb">
      <GameHeader
        onBack={onLeaveRoom}
        badgeText={`Room ${room.roomCode}`}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onReset={isHost ? onResetToLobby : undefined}
        resetLabel="Back to lobby"
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-4 py-2 sm:py-4 flex flex-col lg:flex-row items-center justify-center gap-3.5 sm:gap-5 lg:gap-8">
        <div className="w-full max-w-[580px] flex flex-col items-center gap-3 sm:gap-4 min-w-0">
          {/* Active Turn Banner */}
          <motion.div
            key={`${gameState.currentTurn}-${gameState.turnPhase}-${isMyTurn}`}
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
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#1F1712] font-mono-code text-[10px] font-bold ${
                  connected ? 'bg-[#E3F7EB] text-[#146638]' : 'bg-[#FDE8EA] text-[#A61B26]'
                }`}
              >
                {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span className="hidden sm:inline">{connected ? 'Live' : 'Offline'}</span>
              </span>
              <span className="font-mono-code text-[10px] sm:text-[11px] font-bold uppercase px-2 sm:px-2.5 py-0.5 rounded-full border-2 border-[#1F1712] bg-[#FFFDF8]">
                {gameState.turnPhase === 'awaiting_roll'
                  ? 'Roll'
                  : gameState.turnPhase === 'awaiting_move'
                  ? 'Move'
                  : 'Done'}
              </span>
            </div>
          </motion.div>

          {errorMessage && (
            <p className="w-full text-xs font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-3 py-1.5">
              {errorMessage}
            </p>
          )}

          {/* Authoritative Ludo Board (tokens only selectable on YOUR turn) */}
          <LudoBoard
            gameState={gameState}
            displayPositions={displayPositions}
            hopState={hopState}
            interactionLocked={!isMyTurn || !connected || isAnimatingMove}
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
                  {isMyTurn ? 'Your Turn' : `${currentPlayer.nickname}’s Turn`}
                </h2>
              </div>
              {isMyTurn && gameState.turnPhase === 'awaiting_move' && (
                <span className="font-mono-code text-[10px] font-bold text-[#65574B] bg-[#FFF6D6] border border-[#1F1712] rounded-full px-2 py-0.5 shrink-0">
                  Tap glowing token
                </span>
              )}
            </div>

            <DiceWidget
              layout="horizontal"
              value={displayDice}
              color={currentPlayer.color}
              isRolling={isRollingPreview}
              canRoll={canRollNow}
              consecutiveSixes={gameState.consecutiveSixes}
              onRoll={handleRollClick}
            />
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
              {isMyTurn ? 'Your Turn!' : `${currentPlayer.nickname}’s Turn`}
            </h2>
          </div>

          <DiceWidget
            value={displayDice}
            color={currentPlayer.color}
            isRolling={isRollingPreview}
            canRoll={canRollNow}
            consecutiveSixes={gameState.consecutiveSixes}
            onRoll={handleRollClick}
          />

          {!isMyTurn && gameState.status === 'playing' && (
            <p className="text-xs font-bold text-[#65574B] bg-[#FBF4E4] border-2 border-[#1F1712] rounded-xl px-3 py-1.5">
              Server-synced — waiting for {currentPlayer.nickname}
            </p>
          )}

          {isMyTurn && gameState.turnPhase === 'awaiting_move' && (
            <p className="text-xs font-bold text-[#65574B] bg-[#FFF6D6] border-2 border-[#1F1712] rounded-xl px-3 py-1.5">
              Tap any glowing {currentTheme.label} token on the board
            </p>
          )}
        </section>
      </main>

      <TrollReactionOverlay
        incomingQueue={incomingTrollReactions}
        onConsumed={onTrollReactionsConsumed}
        preloadUrls={preloadUrls}
        soundEnabled={soundEnabled}
      />
    </div>
  );
}
