import { motion } from 'framer-motion';
import type { PlayerColor } from '../../engine/types';
import { PLAYER_THEME } from '../../lib/theme';

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

interface DiceWidgetProps {
  value: number | null;
  color: PlayerColor;
  isRolling: boolean;
  canRoll: boolean;
  consecutiveSixes: number;
  onRoll: () => void;
  layout?: 'vertical' | 'horizontal';
}

export function DiceWidget({
  value,
  color,
  isRolling,
  canRoll,
  consecutiveSixes,
  onRoll,
  layout = 'vertical',
}: DiceWidgetProps) {
  const theme = PLAYER_THEME[color];
  const displayValue = value ?? 6;
  const pips = PIP_LAYOUTS[displayValue] ?? PIP_LAYOUTS[6];
  const isHorizontal = layout === 'horizontal';

  return (
    <div
      className={
        isHorizontal
          ? 'flex items-center justify-between gap-3 w-full'
          : 'flex flex-col items-center gap-3'
      }
    >
      <motion.button
        type="button"
        onClick={onRoll}
        disabled={!canRoll || isRolling}
        aria-label={canRoll ? `Roll dice for ${theme.label}` : 'Waiting for move'}
        animate={
          isRolling
            ? {
                rotate: [0, -14, 16, -12, 10, 0],
                scale: [1, 1.08, 0.94, 1.06, 1],
              }
            : canRoll
            ? { y: [0, -3, 0] }
            : { y: 0, rotate: 0, scale: 1 }
        }
        transition={
          isRolling
            ? { duration: 0.42, ease: 'easeInOut' }
            : canRoll
            ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.2 }
        }
        className={`relative shrink-0 rounded-2xl border-[3px] border-[#1F1712] bg-[#FFFDF8] flex items-center justify-center transition-shadow touch-manipulation ${
          isHorizontal ? 'h-16 w-16' : 'h-20 w-20 sm:h-24 sm:w-24'
        } ${
          canRoll
            ? 'cursor-pointer shadow-[0_5px_0_#1F1712] sm:shadow-[0_6px_0_#1F1712] hover:brightness-[1.02] active:translate-y-1 active:shadow-[0_2px_0_#1F1712]'
            : 'cursor-not-allowed opacity-75 shadow-[0_3px_0_#1F1712]'
        }`}
        style={{
          outline: canRoll ? `4px solid ${theme.ring}` : 'none',
          outlineOffset: '2px',
        }}
      >
        <svg viewBox="0 0 100 100" className="w-[82%] h-[82%]" aria-hidden="true">
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={displayValue === 1 ? 13 : 9.5}
              fill={displayValue === 6 || displayValue === 1 ? theme.main : '#1F1712'}
              stroke="#1F1712"
              strokeWidth="2"
            />
          ))}
        </svg>
      </motion.button>

      <div
        className={
          isHorizontal
            ? 'flex flex-col items-end gap-2 min-w-0'
            : 'flex flex-col items-center gap-3'
        }
      >
        {/* Consistent Roll callout pill placed cleanly beside or below the die */}
        <button
          type="button"
          onClick={onRoll}
          disabled={!canRoll || isRolling}
          className={`px-3.5 py-2 sm:py-1 rounded-full border-2 border-[#1F1712] font-mono-code text-[11px] font-bold uppercase tracking-wider transition-all whitespace-nowrap touch-manipulation ${
            canRoll && !isRolling
              ? 'bg-[#FFF6D6] text-[#1F1712] shadow-[0_2px_0_#1F1712] cursor-pointer hover:brightness-95 active:translate-y-0.5 active:shadow-none'
              : 'bg-[#EFE7D6] text-[#65574B] cursor-default'
          }`}
        >
          {isRolling ? 'Rolling…' : canRoll ? 'Tap to Roll' : 'Pick a Token'}
        </button>

        {/* Streak indicator for 3-sixes rule */}
        <div
          className="flex items-center gap-1.5"
          title="Three consecutive sixes forfeit your turn"
        >
          {[0, 1, 2].map((slot) => {
            const filled = slot < consecutiveSixes;
            return (
              <span
                key={slot}
                className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[#1F1712] transition-colors"
                style={{
                  backgroundColor: filled
                    ? consecutiveSixes === 2
                      ? '#FF6B2C'
                      : theme.main
                    : '#EFE7D6',
                }}
              />
            );
          })}
          <span className="ml-1 font-mono-code text-[10px] font-bold text-[#65574B] whitespace-nowrap">
            6s streak
          </span>
        </div>
      </div>
    </div>
  );
}
