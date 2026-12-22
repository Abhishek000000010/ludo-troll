import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { createInitialGameState } from './engine/gameEngine';
import type { GameEngineEvent, GameState, PlayerColor } from './engine/types';
import {
  clearOnlineSession,
  createRoomSocket,
  fetchRoomMediaSummary,
  joinOnlineRoom,
  loadOnlineSession,
  saveOnlineSession,
} from './lib/api';
import { GameResultScreen } from './screens/GameResultScreen';
import { LandingScreen } from './screens/LandingScreen';
import { LocalGameScreen } from './screens/LocalGameScreen';
import { OnlineGameScreen } from './screens/OnlineGameScreen';
import { PlayerSetupScreen } from './screens/PlayerSetupScreen';
import { RoomLobbyScreen } from './screens/RoomLobbyScreen';
import { TrollSetupScreen } from './screens/TrollSetupScreen';
import type {
  AppScreen,
  OnlineSession,
  PlayerSetupEntry,
  PublicRoomSnapshot,
  RoomMediaSummary,
  SetupMode,
  TrollReactionPayload,
} from './types/app';

export function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [setupMode, setSetupMode] = useState<SetupMode>('local');
  const [initialRoomCode, setInitialRoomCode] = useState('');
  const [lastSetupPlayers, setLastSetupPlayers] = useState<PlayerSetupEntry[]>([]);
  const [lastFairStartDice, setLastFairStartDice] = useState(true);
  const [gameState, setGameState] = useState<GameState | null>(null);

  // Online multiplayer state
  const [onlineSession, setOnlineSession] = useState<OnlineSession | null>(null);
  const [room, setRoom] = useState<PublicRoomSnapshot | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [latestOnlineEvents, setLatestOnlineEvents] = useState<GameEngineEvent[]>([]);
  const [incomingTrollReactions, setIncomingTrollReactions] = useState<TrollReactionPayload[]>([]);
  const [mediaSummary, setMediaSummary] = useState<RoomMediaSummary>({
    byPlayer: {},
    preloadUrls: [],
  });
  const [trollSetupContext, setTrollSetupContext] = useState<{
    mode: 'online' | 'local';
    localNames?: Partial<Record<PlayerColor, string>>;
  }>({ mode: 'local' });
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setSocketConnected(false);
  }, []);

  const connectToRoomSocket = useCallback(
    (session: OnlineSession) => {
      disconnectSocket();
      const socket = createRoomSocket();
      socketRef.current = socket;

      const emitJoin = () => {
        socket.emit('room:join', {
          roomCode: session.roomCode,
          sessionToken: session.sessionToken,
        });
      };

      socket.on('connect', () => {
        setSocketConnected(true);
        setOnlineError(null);
        emitJoin();
        fetchRoomMediaSummary(session.roomCode)
          .then((summary) => setMediaSummary(summary))
          .catch(() => {});
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
      });

      socket.on('room:media-summary', (summary: RoomMediaSummary) => {
        setMediaSummary(summary);
      });

      socket.on('troll:event', (reaction: TrollReactionPayload) => {
        setIncomingTrollReactions((prev) => [...prev, reaction]);
      });

      socket.on('room:state', (payload: { room: PublicRoomSnapshot }) => {
        const nextRoom = payload.room;
        setRoom(nextRoom);
        setOnlineError(null);
        if (
          nextRoom.status === 'lobby' &&
          screenRef.current !== 'room-lobby' &&
          screenRef.current !== 'troll-setup'
        ) {
          setScreen('room-lobby');
        } else if (
          nextRoom.status === 'playing' &&
          nextRoom.gameState &&
          screenRef.current !== 'online-game'
        ) {
          setScreen('online-game');
        }
      });

      socket.on(
        'game:events',
        (payload: { events: GameEngineEvent[]; room: PublicRoomSnapshot }) => {
          setLatestOnlineEvents(payload.events);
          setRoom(payload.room);
        }
      );

      socket.on('room:error', (payload: { message: string }) => {
        setOnlineError(payload.message);
      });

      socket.on('room:closed', () => {
        clearOnlineSession();
        disconnectSocket();
        setRoom(null);
        setOnlineSession(null);
        setScreen('landing');
      });
    },
    [disconnectSocket]
  );

  // Check ?room=CODE invite links and attempt graceful reconnect on reload
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invitedCode = params.get('room')?.trim().toUpperCase();
    if (invitedCode) {
      setInitialRoomCode(invitedCode);
      setSetupMode('join-room');
      setScreen('setup');
      return;
    }

    const saved = loadOnlineSession();
    if (!saved) return;

    let cancelled = false;
    joinOnlineRoom({
      roomCode: saved.roomCode,
      nickname: saved.nickname,
      preferredColor: 'red',
      sessionToken: saved.sessionToken,
    })
      .then((res) => {
        if (cancelled) return;
        const verifiedSession: OnlineSession = {
          roomCode: res.room.roomCode,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          nickname: saved.nickname,
        };
        saveOnlineSession(verifiedSession);
        setOnlineSession(verifiedSession);
        setRoom(res.room);
        setLatestOnlineEvents([]);
        connectToRoomSocket(verifiedSession);
        if (res.room.status === 'playing' && res.room.gameState) {
          setScreen('online-game');
        } else if (res.room.status === 'finished' && res.room.gameState) {
          setGameState(res.room.gameState);
          setScreen('result');
        } else {
          setScreen('room-lobby');
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearOnlineSession();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [connectToRoomSocket]);

  // Clean up socket on app unmount
  useEffect(() => {
    return () => disconnectSocket();
  }, [disconnectSocket]);

  const handleOpenSetup = useCallback((mode: SetupMode) => {
    setSetupMode(mode);
    setScreen('setup');
  }, []);

  const handleStartLocalGame = useCallback(
    (players: PlayerSetupEntry[], options: { fairStartDice: boolean }) => {
      setLastSetupPlayers(players);
      setLastFairStartDice(options.fairStartDice);
      const nextState = createInitialGameState({
        id: `local_${Date.now().toString(36)}`,
        players,
        rules: { fairStartMaxMisses: options.fairStartDice ? 6 : 0 },
      });
      setOnlineSession(null);
      setRoom(null);
      setGameState(nextState);
      setScreen('local-game');
    },
    []
  );

  const handleEnterOnlineRoom = useCallback(
    (joinedRoom: PublicRoomSnapshot, session: OnlineSession) => {
      saveOnlineSession(session);
      setOnlineSession(session);
      setRoom(joinedRoom);
      setLatestOnlineEvents([]);
      setIncomingTrollReactions([]);
      setOnlineError(null);
      fetchRoomMediaSummary(joinedRoom.roomCode)
        .then((summary) => setMediaSummary(summary))
        .catch(() => {});
      connectToRoomSocket(session);
      // Clear invite query parameter cleanly
      if (window.location.search.includes('room=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      if (joinedRoom.status === 'playing' && joinedRoom.gameState) {
        setScreen('online-game');
      } else {
        setScreen('room-lobby');
      }
    },
    [connectToRoomSocket]
  );

  const handleLeaveOnlineRoom = useCallback(() => {
    if (socketRef.current && socketConnected) {
      socketRef.current.emit('room:leave');
    }
    clearOnlineSession();
    disconnectSocket();
    setRoom(null);
    setOnlineSession(null);
    setLatestOnlineEvents([]);
    setIncomingTrollReactions([]);
    setMediaSummary({ byPlayer: {}, preloadUrls: [] });
    setOnlineError(null);
    setScreen('landing');
  }, [disconnectSocket, socketConnected]);

  const handleRestartLocalMatch = useCallback(() => {
    if (lastSetupPlayers.length < 2) {
      setScreen('setup');
      return;
    }
    handleStartLocalGame(lastSetupPlayers, { fairStartDice: lastFairStartDice });
  }, [lastSetupPlayers, lastFairStartDice, handleStartLocalGame]);

  const handleGameFinished = useCallback((finalState: GameState) => {
    setGameState(finalState);
    setScreen('result');
  }, []);

  if (screen === 'setup') {
    return (
      <PlayerSetupScreen
        mode={setupMode}
        initialRoomCode={initialRoomCode}
        onBack={() => setScreen('landing')}
        onSwitchMode={setSetupMode}
        onOpenLocalTrollSetup={(names) => {
          setTrollSetupContext({ mode: 'local', localNames: names });
          setScreen('troll-setup');
        }}
        onStartLocalGame={handleStartLocalGame}
        onEnterOnlineRoom={handleEnterOnlineRoom}
      />
    );
  }

  if (screen === 'troll-setup') {
    const myRoomPlayer = room?.players.find((p) => p.playerId === onlineSession?.playerId);
    return (
      <TrollSetupScreen
        mode={trollSetupContext.mode}
        onlineSession={onlineSession}
        myColor={myRoomPlayer?.color ?? 'red'}
        localPlayerNames={trollSetupContext.localNames}
        onBack={() =>
          setScreen(trollSetupContext.mode === 'online' && room ? 'room-lobby' : 'setup')
        }
      />
    );
  }

  if (screen === 'room-lobby' && room && onlineSession) {
    return (
      <RoomLobbyScreen
        room={room}
        myPlayerId={onlineSession.playerId}
        connected={socketConnected}
        mediaSummary={mediaSummary}
        errorMessage={onlineError}
        onToggleReady={(ready) => socketRef.current?.emit('room:ready', { ready })}
        onChangeColor={(color: PlayerColor) => socketRef.current?.emit('room:color', { color })}
        onOpenTrollSetup={() => {
          setTrollSetupContext({ mode: 'online' });
          setScreen('troll-setup');
        }}
        onStartGame={() => socketRef.current?.emit('room:start')}
        onLeaveRoom={handleLeaveOnlineRoom}
      />
    );
  }

  if (screen === 'online-game' && room && room.gameState && onlineSession) {
    return (
      <OnlineGameScreen
        room={room}
        myPlayerId={onlineSession.playerId}
        connected={socketConnected}
        latestEvents={latestOnlineEvents}
        incomingTrollReactions={incomingTrollReactions}
        onTrollReactionsConsumed={() => setIncomingTrollReactions([])}
        preloadUrls={mediaSummary.preloadUrls}
        errorMessage={onlineError}
        onRoll={() => socketRef.current?.emit('game:roll')}
        onMoveToken={(tokenId) => socketRef.current?.emit('game:move', { tokenId })}
        onResetToLobby={() => socketRef.current?.emit('room:reset')}
        onLeaveRoom={handleLeaveOnlineRoom}
        onGameFinished={handleGameFinished}
      />
    );
  }

  if (screen === 'local-game' && gameState) {
    return (
      <LocalGameScreen
        initialState={gameState}
        onExit={() => setScreen('setup')}
        onRestart={handleRestartLocalMatch}
        onGameFinished={handleGameFinished}
      />
    );
  }

  if (screen === 'result' && gameState) {
    const isOnlineResult = Boolean(room && onlineSession);
    const isOnlineHost = Boolean(isOnlineResult && room?.hostPlayerId === onlineSession?.playerId);
    return (
      <GameResultScreen
        gameState={gameState}
        canPlayAgain={isOnlineResult ? isOnlineHost : true}
        playAgainLabel={isOnlineResult ? 'Back to Lobby' : 'Play Again'}
        returnLabel={isOnlineResult ? 'Leave Room' : 'Return Home'}
        onPlayAgain={
          isOnlineResult
            ? () => socketRef.current?.emit('room:reset')
            : handleRestartLocalMatch
        }
        onReturnHome={isOnlineResult ? handleLeaveOnlineRoom : () => setScreen('landing')}
      />
    );
  }

  return <LandingScreen onNavigateSetup={handleOpenSetup} />;
}

export default App;
