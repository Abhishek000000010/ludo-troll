import { useEffect, useState } from 'react';
import { Loader2, LogIn, Play, Plus, Sparkles, Users } from 'lucide-react';
import { GameHeader } from '../components/layout/GameHeader';
import { CLOCKWISE_COLORS, COLOR_LABELS, getDefaultTurnOrderForCount } from '../engine/board';
import type { PlayerColor } from '../engine/types';
import { createOnlineRoom, joinOnlineRoom } from '../lib/api';
import { PLAYER_THEME } from '../lib/theme';
import type {
  OnlineSession,
  PlayerSetupEntry,
  PublicRoomSnapshot,
  SetupMode,
} from '../types/app';

interface PlayerSetupScreenProps {
  mode: SetupMode;
  initialRoomCode?: string;
  onBack: () => void;
  onSwitchMode: (mode: SetupMode) => void;
  onOpenLocalTrollSetup: (names: Record<PlayerColor, string>) => void;
  onStartLocalGame: (players: PlayerSetupEntry[], options: { fairStartDice: boolean }) => void;
  onEnterOnlineRoom: (room: PublicRoomSnapshot, session: OnlineSession) => void;
}

const DEFAULT_NAMES: Record<PlayerColor, string> = {
  red: 'Player 1',
  green: 'Player 2',
  yellow: 'Player 3',
  blue: 'Player 4',
};

export function PlayerSetupScreen({
  mode,
  initialRoomCode = '',
  onBack,
  onSwitchMode,
  onOpenLocalTrollSetup,
  onStartLocalGame,
  onEnterOnlineRoom,
}: PlayerSetupScreenProps) {
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [nicknames, setNicknames] = useState<Record<PlayerColor, string>>(DEFAULT_NAMES);
  const [fairStartDice, setFairStartDice] = useState(true);
  const [onlineNickname, setOnlineNickname] = useState('');
  const [preferredColor, setPreferredColor] = useState<PlayerColor>('red');
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode]);

  const activeColors = getDefaultTurnOrderForCount(playerCount);

  const handleStartLocal = () => {
    const entries: PlayerSetupEntry[] = activeColors.map((color, idx) => {
      const cleaned = nicknames[color].trim() || `Player ${idx + 1}`;
      return {
        id: `local_${color}_${idx}`,
        nickname: cleaned,
        color,
      };
    });
    setError(null);
    onStartLocalGame(entries, { fairStartDice });
  };

  const handleCreateRoom = async () => {
    const cleaned = onlineNickname.trim();
    if (!cleaned) {
      setError('Enter your nickname to create a room.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await createOnlineRoom({
        nickname: cleaned,
        preferredColor,
        maxPlayers: playerCount,
        fairStartDice,
      });
      onEnterOnlineRoom(res.room, {
        roomCode: res.room.roomCode,
        playerId: res.playerId,
        sessionToken: res.sessionToken,
        nickname: cleaned,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the multiplayer server. Make sure it is running.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinRoom = async () => {
    const cleanedName = onlineNickname.trim();
    const cleanedCode = roomCode.trim().toUpperCase();
    if (!cleanedName) {
      setError('Enter your nickname to join.');
      return;
    }
    if (cleanedCode.length < 4) {
      setError('Enter the room code shared by your friend.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await joinOnlineRoom({
        roomCode: cleanedCode,
        nickname: cleanedName,
        preferredColor,
      });
      onEnterOnlineRoom(res.room, {
        roomCode: res.room.roomCode,
        playerId: res.playerId,
        sessionToken: res.sessionToken,
        nickname: cleanedName,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not join room. Check the code and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col safe-pb">
      <GameHeader
        onBack={onBack}
        badgeText={mode === 'local' ? 'Local Pass & Play' : 'Online Multiplayer'}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="card-sticker rounded-3xl p-4 sm:p-8 space-y-5 sm:space-y-6">
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5 sm:gap-2">
            {(
              [
                { id: 'local', label: 'Local Pass & Play', short: 'Local' },
                { id: 'create-room', label: 'Create Online Room', short: 'Create' },
                { id: 'join-room', label: 'Join Online Room', short: 'Join' },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode(tab.id);
                  }}
                  className={`px-2.5 sm:px-4 py-2.5 sm:py-2 rounded-xl border-2 border-[#1F1712] font-display font-bold text-xs sm:text-sm cursor-pointer transition-all text-center ${
                    active
                      ? 'bg-[#1F1712] text-[#FFFDF8] shadow-[0_2px_0_#FF6B2C]'
                      : 'bg-[#FFFDF8] text-[#1F1712] hover:bg-[#FFF6D6]'
                  }`}
                >
                  <span className="sm:hidden">{tab.short}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {mode === 'local' ? (
            <>
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1F1712]">
                  Set up your table
                </h1>
                <p className="text-sm text-[#65574B] mt-1">
                  Pass the device around and test every real Ludo rule right now.
                </p>
              </div>

              {/* Player count */}
              <div className="space-y-2">
                <label className="text-xs font-mono-code font-bold uppercase tracking-wider text-[#65574B]">
                  Number of players
                </label>
                <div className="grid grid-cols-3 gap-3 max-w-sm">
                  {([2, 3, 4] as const).map((count) => {
                    const selected = playerCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setPlayerCount(count)}
                        className={`btn-tactile py-2.5 rounded-xl font-display font-bold text-base flex items-center justify-center gap-1.5 cursor-pointer ${
                          selected
                            ? 'bg-[#FF6B2C] text-[#FFFDF8]'
                            : 'bg-[#FFFDF8] text-[#1F1712]'
                        }`}
                      >
                        <Users className="w-4 h-4" />
                        {count}P
                      </button>
                    );
                  })}
                </div>
                {playerCount === 2 && (
                  <p className="text-xs text-[#65574B]">
                    2-player mode places Red and Yellow on opposite corners for fair play.
                  </p>
                )}
              </div>

              {/* Player nickname inputs */}
              <div className="grid sm:grid-cols-2 gap-3.5">
                {activeColors.map((color, idx) => {
                  const theme = PLAYER_THEME[color];
                  return (
                    <div
                      key={color}
                      className="rounded-2xl border-2 border-[#1F1712] p-3.5 flex items-center gap-3"
                      style={{ backgroundColor: theme.soft }}
                    >
                      <span
                        className="h-10 w-10 rounded-full border-2 border-[#1F1712] shrink-0 flex items-center justify-center font-display font-bold text-sm"
                        style={{
                          backgroundColor: theme.main,
                          color: theme.textOnMain,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={`player-name-${color}`}
                          className="block text-[11px] font-mono-code font-bold uppercase text-[#1F1712]/75"
                        >
                          {COLOR_LABELS[color]} player
                        </label>
                        <input
                          id={`player-name-${color}`}
                          type="text"
                          maxLength={18}
                          value={nicknames[color]}
                          onChange={(e) =>
                            setNicknames((prev) => ({ ...prev, [color]: e.target.value }))
                          }
                          placeholder={`Player ${idx + 1}`}
                          className="mt-1 w-full bg-[#FFFDF8] border-2 border-[#1F1712] rounded-lg px-2.5 py-2 sm:py-1.5 text-base sm:text-sm font-bold text-[#1F1712] focus:outline-none focus:ring-2 focus:ring-[#FF6B2C]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Fair Start Dice toggle */}
              <label className="flex items-start gap-3 rounded-2xl border-2 border-[#1F1712] bg-[#FBF4E4] px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fairStartDice}
                  onChange={(e) => setFairStartDice(e.target.checked)}
                  className="mt-0.5 h-5 w-5 sm:h-4 sm:w-4 shrink-0 accent-[#1F9D55] cursor-pointer"
                />
                <span className="text-sm">
                  <span className="font-display font-bold text-[#1F1712] block leading-tight">
                    Fair-start dice protection
                  </span>
                  <span className="text-xs text-[#65574B]">
                    Uses cryptographic random rolls, and if someone has all tokens stuck in base
                    after 6 turns without a 6, their next roll gives a 6 so nobody gets locked out.
                  </span>
                </span>
              </label>

              {error && (
                <p className="text-sm font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleStartLocal}
                  className="btn-tactile w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Start Local Match
                </button>

                <button
                  type="button"
                  onClick={() => onOpenLocalTrollSetup(nicknames)}
                  className="btn-tactile w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-[#FF6B2C] text-[#FFFDF8] font-display font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  Troll Setup (Memes &amp; Audio)
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1F1712]">
                  {mode === 'create-room' ? 'Create a private room' : 'Join a friend’s room'}
                </h1>
                <p className="text-sm text-[#65574B] mt-1">
                  Guest sessions stored in MongoDB — no login or Google account required.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="online-nick"
                    className="block text-xs font-mono-code font-bold uppercase text-[#65574B] mb-1.5"
                  >
                    Your nickname
                  </label>
                  <input
                    id="online-nick"
                    type="text"
                    maxLength={18}
                    value={onlineNickname}
                    onChange={(e) => setOnlineNickname(e.target.value)}
                    placeholder="e.g. Chintu"
                    className="w-full rounded-xl border-2 border-[#1F1712] bg-[#FFFDF8] px-3.5 py-2.5 text-base sm:text-sm font-bold text-[#1F1712] focus:outline-none focus:ring-2 focus:ring-[#FF6B2C]"
                  />
                </div>

                {mode === 'join-room' && (
                  <div>
                    <label
                      htmlFor="room-code-input"
                      className="block text-xs font-mono-code font-bold uppercase text-[#65574B] mb-1.5"
                    >
                      Room code
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      maxLength={8}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="KALESH"
                      className="w-full rounded-xl border-2 border-[#1F1712] bg-[#FFFDF8] px-3.5 py-2.5 text-base sm:text-sm font-mono-code font-bold tracking-widest uppercase text-[#1F1712] focus:outline-none focus:ring-2 focus:ring-[#FF6B2C]"
                    />
                  </div>
                )}

                {mode === 'create-room' && (
                  <div>
                    <span className="block text-xs font-mono-code font-bold uppercase text-[#65574B] mb-1.5">
                      Room size
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {([2, 3, 4] as const).map((count) => {
                        const selected = playerCount === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setPlayerCount(count)}
                            className={`btn-tactile py-2 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-1 cursor-pointer ${
                              selected
                                ? 'bg-[#FF6B2C] text-[#FFFDF8]'
                                : 'bg-[#FFFDF8] text-[#1F1712]'
                            }`}
                          >
                            <Users className="w-3.5 h-3.5" />
                            {count}P
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-mono-code font-bold uppercase text-[#65574B] mb-2">
                  Preferred color
                </p>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:gap-2.5">
                  {CLOCKWISE_COLORS.map((color) => {
                    const theme = PLAYER_THEME[color];
                    const selected = preferredColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setPreferredColor(color)}
                        className={`px-3.5 py-2.5 sm:py-2 rounded-xl border-2 border-[#1F1712] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                          selected ? 'shadow-[0_3px_0_#1F1712] -translate-y-0.5' : 'opacity-80'
                        }`}
                        style={{
                          backgroundColor: selected ? theme.main : '#FFFDF8',
                          color: selected ? theme.textOnMain : '#1F1712',
                        }}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-[#1F1712]"
                          style={{ backgroundColor: theme.main }}
                        />
                        {theme.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mode === 'create-room' && (
                <label className="flex items-start gap-3 rounded-2xl border-2 border-[#1F1712] bg-[#FBF4E4] px-4 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fairStartDice}
                    onChange={(e) => setFairStartDice(e.target.checked)}
                    className="mt-0.5 h-5 w-5 sm:h-4 sm:w-4 shrink-0 accent-[#1F9D55] cursor-pointer"
                  />
                  <span className="text-sm">
                    <span className="font-display font-bold text-[#1F1712] block leading-tight">
                      Fair-start dice protection
                    </span>
                    <span className="text-xs text-[#65574B]">
                      If someone is stuck in base after 6 turns without a 6, the server gives them
                      a 6 on their next roll.
                    </span>
                  </span>
                </label>
              )}

              {error && (
                <p className="text-sm font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                {mode === 'create-room' ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleCreateRoom}
                    className="btn-tactile w-full sm:w-auto justify-center px-7 py-3.5 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Plus className="w-5 h-5" />
                    )}
                    {isSubmitting ? 'Creating Room…' : 'Create Room'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleJoinRoom}
                    className="btn-tactile w-full sm:w-auto justify-center px-7 py-3.5 rounded-2xl bg-[#FF6B2C] text-[#FFFDF8] font-display font-bold text-lg inline-flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <LogIn className="w-5 h-5" />
                    )}
                    {isSubmitting ? 'Joining…' : 'Join Room'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
