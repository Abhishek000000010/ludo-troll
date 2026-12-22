import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GameHeader } from '../components/layout/GameHeader';
import { CLOCKWISE_COLORS } from '../engine/board';
import type { PlayerColor } from '../engine/types';
import { PLAYER_THEME } from '../lib/theme';
import type { PublicRoomSnapshot, RoomMediaSummary } from '../types/app';

interface RoomLobbyScreenProps {
  room: PublicRoomSnapshot;
  myPlayerId: string;
  connected: boolean;
  mediaSummary: RoomMediaSummary;
  errorMessage: string | null;
  onToggleReady: (ready: boolean) => void;
  onChangeColor: (color: PlayerColor) => void;
  onOpenTrollSetup: () => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export function RoomLobbyScreen({
  room,
  myPlayerId,
  connected,
  mediaSummary,
  errorMessage,
  onToggleReady,
  onChangeColor,
  onOpenTrollSetup,
  onStartGame,
  onLeaveRoom,
}: RoomLobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = room.players.find((p) => p.playerId === myPlayerId);
  const isHost = room.hostPlayerId === myPlayerId;
  const takenByOthers = new Set(
    room.players.filter((p) => p.playerId !== myPlayerId).map((p) => p.color)
  );
  const canStart = isHost && room.players.length >= 2;
  const inviteUrl = `${window.location.origin}/?room=${room.roomCode}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked on insecure context
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked on insecure context
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col safe-pb">
      <GameHeader onBack={onLeaveRoom} badgeText={`Room ${room.roomCode}`} />

      <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="card-sticker rounded-3xl p-4 sm:p-8 space-y-5 sm:space-y-6">
          {/* Room code + status */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-[#1F1712] bg-[#FFF6D6] p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono-code font-bold uppercase tracking-wider text-[#65574B]">
                  Private Room Code
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#1F1712] text-[10px] font-mono-code font-bold ${
                    connected
                      ? 'bg-[#E3F7EB] text-[#146638]'
                      : 'bg-[#FDE8EA] text-[#A61B26]'
                  }`}
                >
                  {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  {connected ? 'Live' : 'Reconnecting'}
                </span>
              </div>
              <p className="font-mono-code font-bold text-3xl sm:text-4xl tracking-[0.18em] text-[#1F1712]">
                {room.roomCode}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="btn-tactile px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] text-[#1F1712] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4 text-[#1F9D55]" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy Code
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-tactile px-3.5 py-2.5 rounded-xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    Invite Link
                  </>
                )}
              </button>
            </div>
          </div>

          {errorMessage && (
            <p className="text-sm font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-3.5 py-2">
              {errorMessage}
            </p>
          )}

          {/* Player slots */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#1F1712] inline-flex items-center gap-2">
                <Users className="w-5 h-5 text-[#FF6B2C]" />
                Players ({room.players.length}/{room.maxPlayers})
              </h2>
              <span className="font-mono-code text-[11px] font-bold text-[#65574B]">
                {room.fairStartDice ? 'Fair-start ON' : 'Pure random dice'}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 sm:gap-3">
              {room.players.map((player) => {
                const theme = PLAYER_THEME[player.color];
                const isMe = player.playerId === myPlayerId;
                return (
                  <div
                    key={player.playerId}
                    className="rounded-2xl border-2 border-[#1F1712] px-3.5 py-3 flex items-center justify-between gap-2.5"
                    style={{ backgroundColor: theme.soft }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-9 w-9 rounded-full border-2 border-[#1F1712] shrink-0 flex items-center justify-center font-display font-bold text-xs relative"
                        style={{ backgroundColor: theme.main, color: theme.textOnMain }}
                      >
                        {player.nickname.slice(0, 2).toUpperCase()}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-[1.5px] border-[#1F1712] ${
                            player.isConnected ? 'bg-[#1F9D55]' : 'bg-[#A61B26]'
                          }`}
                          title={player.isConnected ? 'Online' : 'Disconnected'}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#1F1712] truncate flex items-center gap-1">
                          <span className="truncate">{player.nickname}</span>
                          {isMe && (
                            <span className="text-[10px] font-mono-code uppercase text-[#65574B] shrink-0">
                              (you)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] font-mono-code font-bold text-[#1F1712]/70 flex items-center gap-1">
                          {player.isHost && <Crown className="w-3 h-3 text-[#9C7000]" />}
                          {player.isHost ? 'Host' : theme.label}
                          {' • '}
                          {mediaSummary.byPlayer[player.playerId] ?? 0}/5 memes
                          {!player.isConnected && ' • offline'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full border-2 border-[#1F1712] font-mono-code text-[10px] font-bold uppercase shrink-0 ${
                        player.isReady
                          ? 'bg-[#1F9D55] text-[#FFFDF8]'
                          : 'bg-[#FFFDF8] text-[#65574B]'
                      }`}
                    >
                      {player.isReady ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                );
              })}

              {/* Empty waiting seats */}
              {Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }).map(
                (_, idx) => (
                  <div
                    key={`empty-${idx}`}
                    className="rounded-2xl border-2 border-dashed border-[#1F1712]/35 bg-[#FBF4E4]/60 px-3.5 py-3 flex items-center gap-2.5 text-[#65574B]"
                  >
                    <span className="h-9 w-9 rounded-full border-2 border-dashed border-[#1F1712]/30 shrink-0" />
                    <span className="text-sm font-semibold">Waiting for friend…</span>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Color picker for yourself */}
          {me && (
            <div className="space-y-2">
              <p className="text-xs font-mono-code font-bold uppercase tracking-wider text-[#65574B]">
                Your pawn color
              </p>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                {CLOCKWISE_COLORS.map((color) => {
                  const theme = PLAYER_THEME[color];
                  const selected = me.color === color;
                  const disabled = takenByOthers.has(color);
                  return (
                    <button
                      key={color}
                      type="button"
                      disabled={disabled || !connected}
                      onClick={() => onChangeColor(color)}
                      className={`px-3.5 py-2.5 sm:py-2 rounded-xl border-2 border-[#1F1712] font-bold text-sm inline-flex items-center justify-center gap-2 transition-all ${
                        selected
                          ? 'shadow-[0_3px_0_#1F1712] -translate-y-0.5 cursor-default'
                          : disabled
                          ? 'opacity-35 cursor-not-allowed'
                          : 'cursor-pointer hover:bg-[#FFF6D6]'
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
                      {disabled && <span className="text-[10px]">(taken)</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
              {me && (
                <button
                  type="button"
                  onClick={onOpenTrollSetup}
                  className="btn-tactile justify-center px-5 py-3 rounded-2xl bg-[#FF6B2C] text-[#FFFDF8] font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  Troll Setup ({mediaSummary.byPlayer[me.playerId] ?? 0}/5)
                </button>
              )}

              {me && (
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onToggleReady(!me.isReady)}
                  className={`btn-tactile justify-center px-5 py-3 rounded-2xl font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer ${
                    me.isReady
                      ? 'bg-[#FFFDF8] text-[#1F1712]'
                      : 'bg-[#F4B400] text-[#1F1712]'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {me.isReady ? 'Mark Not Ready' : 'I’m Ready!'}
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={!canStart || !connected}
                  onClick={onStartGame}
                  className="btn-tactile justify-center px-6 py-3 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  {room.players.length < 2 ? 'Need 2+ Players' : 'Start Match'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="btn-tactile justify-center px-4 py-2.5 rounded-2xl bg-[#FFFDF8] text-[#A61B26] font-display font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Leave Room
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
