import { motion } from 'framer-motion';
import { Home, RotateCcw, Swords, Trophy } from 'lucide-react';
import { HOME_FINISH_POSITION } from '../engine/board';
import type { GameState } from '../engine/types';
import { PLAYER_THEME } from '../lib/theme';

interface GameResultScreenProps {
  gameState: GameState;
  playAgainLabel?: string;
  canPlayAgain?: boolean;
  returnLabel?: string;
  onPlayAgain: () => void;
  onReturnHome: () => void;
}

export function GameResultScreen({
  gameState,
  playAgainLabel = 'Play Again',
  canPlayAgain = true,
  returnLabel = 'Return Home',
  onPlayAgain,
  onReturnHome,
}: GameResultScreenProps) {
  const winner =
    gameState.players.find((p) => p.color === gameState.winnerColor) ?? gameState.players[0];
  const winnerTheme = PLAYER_THEME[winner.color];

  const sortedPlayers = [...gameState.players].sort((a, b) => {
    const aHome = a.tokens.filter((t) => t.position === HOME_FINISH_POSITION).length;
    const bHome = b.tokens.filter((t) => t.position === HOME_FINISH_POSITION).length;
    if (a.color === gameState.winnerColor) return -1;
    if (b.color === gameState.winnerColor) return 1;
    return bHome - aHome;
  });

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-3 sm:p-4 safe-pb">
      <motion.div
        initial={{ scale: 0.92, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="w-full max-w-2xl card-sticker rounded-3xl p-4 sm:p-8 space-y-5 sm:space-y-6"
      >
        <div
          className="rounded-2xl border-[2.5px] border-[#1F1712] p-4 sm:p-6 text-center space-y-2"
          style={{ backgroundColor: winnerTheme.soft }}
        >
          <div className="mx-auto h-12 w-12 sm:h-14 sm:w-14 rounded-2xl border-[2.5px] border-[#1F1712] bg-[#F4B400] flex items-center justify-center shadow-[3px_3px_0_#1F1712]">
            <Trophy className="w-6 h-6 sm:w-7 sm:h-7 text-[#1F1712]" />
          </div>
          <p className="font-mono-code text-[11px] sm:text-xs font-bold uppercase tracking-widest text-[#65574B] pt-1">
            Match Complete
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#1F1712]">
            {winner.nickname} Wins!
          </h1>
          <p className="text-sm font-semibold text-[#4B3F36]">
            {winnerTheme.label} finished all 4 tokens with {winner.stats.captures} capture
            {winner.stats.captures === 1 ? '' : 's'} and {winner.stats.sixesRolled} six
            {winner.stats.sixesRolled === 1 ? '' : 'es'}.
          </p>
        </div>

        {/* Final stats table */}
        <div className="space-y-2.5">
          <h2 className="font-display font-bold text-lg text-[#1F1712]">Final Stats</h2>
          <div className="overflow-x-auto rounded-2xl border-2 border-[#1F1712]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#FBF4E4] border-b-2 border-[#1F1712] font-mono-code text-[10px] sm:text-[11px] uppercase">
                <tr>
                  <th className="py-2 sm:py-2.5 px-2 sm:px-3">Player</th>
                  <th className="py-2 sm:py-2.5 px-2 sm:px-3 text-center">Home</th>
                  <th className="py-2 sm:py-2.5 px-2 sm:px-3 text-center">
                    <span className="inline-flex items-center gap-1">
                      <Swords className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> K.O.
                    </span>
                  </th>
                  <th className="py-2 sm:py-2.5 px-2 sm:px-3 text-center">6s</th>
                  <th className="py-2 sm:py-2.5 px-2 sm:px-3 text-center">Lost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1712]/20 bg-[#FFFDF8]">
                {sortedPlayers.map((player) => {
                  const theme = PLAYER_THEME[player.color];
                  const homeCount = player.tokens.filter(
                    (t) => t.position === HOME_FINISH_POSITION
                  ).length;

                  return (
                    <tr key={player.id}>
                      <td className="py-2.5 px-2 sm:px-3 font-bold">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span
                            className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full border border-[#1F1712] shrink-0"
                            style={{ backgroundColor: theme.main }}
                          />
                          <span className="truncate max-w-[110px] sm:max-w-none">
                            {player.nickname}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center font-mono-code font-bold">
                        {homeCount}/4
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center font-mono-code font-bold">
                        {player.stats.captures}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center font-mono-code font-bold">
                        {player.stats.sixesRolled}
                      </td>
                      <td className="py-2.5 px-2 sm:px-3 text-center font-mono-code font-bold">
                        {player.stats.tokensLost}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 justify-center pt-1">
          {canPlayAgain && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="btn-tactile justify-center px-6 py-3 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {playAgainLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHome}
            className="btn-tactile justify-center px-6 py-3 rounded-2xl bg-[#FFFDF8] text-[#1F1712] font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            {returnLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
