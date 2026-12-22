import { motion } from 'framer-motion';
import { Swords } from 'lucide-react';
import type { PlayerColor } from '../../engine/types';
import { PLAYER_THEME } from '../../lib/theme';

interface LudoTokenProps {
  tokenId: string;
  color: PlayerColor;
  label: string;
  leftPercent: number;
  topPercent: number;
  scale?: number;
  zIndex?: number;
  isSelectable: boolean;
  wouldCapture: boolean;
  isFinished: boolean;
  hopTick?: number;
  onClick?: () => void;
}

export function LudoToken({
  tokenId,
  color,
  label,
  leftPercent,
  topPercent,
  scale = 1,
  zIndex = 10,
  isSelectable,
  wouldCapture,
  isFinished,
  hopTick = 0,
  onClick,
}: LudoTokenProps) {
  const theme = PLAYER_THEME[color];
  const isHopping = hopTick > 0;

  return (
    <motion.div
      layout={false}
      initial={false}
      animate={{
        left: `${leftPercent}%`,
        top: `${topPercent}%`,
      }}
      transition={
        isHopping
          ? { duration: 0.16, ease: 'easeInOut' }
          : { type: 'spring', stiffness: 360, damping: 28, mass: 0.7 }
      }
      style={{
        position: 'absolute',
        x: '-50%',
        y: '-50%',
        zIndex: isHopping ? 55 : isSelectable ? 40 : zIndex,
        width: '6.2%',
        height: '6.2%',
        minWidth: '18px',
        minHeight: '18px',
      }}
      className="flex items-center justify-center pointer-events-none"
    >
      {/* Dynamic ground shadow shrinks/fades slightly when hopping */}
      <motion.span
        key={`shadow-${hopTick}`}
        initial={isHopping ? { scaleX: 1, opacity: 0.38 } : false}
        animate={
          isHopping
            ? {
                scaleX: [1, 0.58, 1.08, 1],
                opacity: [0.38, 0.18, 0.42, 0.35],
              }
            : { scaleX: 1, opacity: 0.35 }
        }
        transition={isHopping ? { duration: 0.17, ease: 'easeInOut' } : { duration: 0.15 }}
        className="absolute inset-x-[12%] bottom-[-4%] h-[28%] rounded-full bg-[#1F1712]"
        aria-hidden="true"
      />

      {/* Inner hop wrapper triggers a fresh vertical arc on every square step */}
      <motion.div
        key={`hop-${hopTick}`}
        initial={isHopping ? { y: 0, scale: 1 } : false}
        animate={
          isHopping
            ? {
                y: [0, -16, 0],
                scale: [1, 1.22, 0.94, 1],
              }
            : { y: 0, scale: 1 }
        }
        transition={
          isHopping
            ? {
                duration: 0.17,
                times: [0, 0.45, 0.85, 1],
                ease: 'easeOut',
              }
            : { duration: 0.12 }
        }
        className="w-full h-full flex items-center justify-center"
      >
        <motion.button
          type="button"
          initial={false}
          animate={
            isSelectable
              ? {
                  scale: [scale * 1.06, scale * 1.18, scale * 1.06],
                  y: [0, -2.5, 0],
                }
              : {
                  scale: isFinished ? scale * 0.78 : scale,
                  y: 0,
                }
          }
          transition={
            isSelectable
              ? { duration: 1.05, repeat: Infinity, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 380, damping: 28 }
          }
          whileHover={isSelectable ? { scale: scale * 1.26, y: -4 } : undefined}
          whileTap={isSelectable ? { scale: scale * 0.96 } : undefined}
          onClick={isSelectable ? onClick : undefined}
          disabled={!isSelectable}
          aria-label={
            isSelectable
              ? `Move ${theme.label} token ${label}${wouldCapture ? ' (captures opponent!)' : ''}`
              : `${theme.label} token ${label}`
          }
          className={`relative w-full h-full rounded-full flex items-center justify-center focus:outline-none touch-manipulation ${
            isSelectable
              ? 'cursor-pointer pointer-events-auto before:content-[""] before:absolute before:inset-[-9px] before:rounded-full'
              : 'cursor-default pointer-events-none'
          }`}
        >
          {/* Valid move pulsing halo */}
          {isSelectable && (
            <span
              className="token-valid-ring absolute inset-[-4px] sm:inset-[-6px] rounded-full border-[3px] sm:border-[3.5px]"
              style={{
                borderColor: wouldCapture ? '#FF6B2C' : '#1F1712',
                backgroundColor: wouldCapture
                  ? 'rgba(255,107,44,0.28)'
                  : 'rgba(255,246,214,0.65)',
              }}
            />
          )}

          {/* Solid high-contrast ring for selectable tokens so yard tokens pop immediately */}
          {isSelectable && (
            <span
              className="absolute inset-[-2px] sm:inset-[-3px] rounded-full border-[2px] sm:border-[2.5px] border-[#FFFDF8]"
              style={{
                boxShadow: wouldCapture ? '0 0 0 2px #FF6B2C' : '0 0 0 2px #1F1712',
              }}
              aria-hidden="true"
            />
          )}

          {/* Pawn body */}
          <span
            data-token-id={tokenId}
            className="relative w-full h-full rounded-full border-[2.5px] border-[#1F1712] flex items-center justify-center transition-transform"
            style={{
              background: `radial-gradient(circle at 32% 28%, #ffffff55 0%, ${theme.main} 45%, ${theme.dark} 100%)`,
              boxShadow: isSelectable
                ? '0 3px 0 #1F1712, 0 0 12px rgba(255,107,44,0.45)'
                : '0 2px 0 #1F1712',
            }}
          >
            {/* Inner glossy crown cap */}
            <span
              className="w-[46%] h-[46%] rounded-full border-[1.5px] border-[#1F1712]/80 flex items-center justify-center"
              style={{ backgroundColor: '#FFFDF8' }}
            >
              <span
                className="w-[56%] h-[56%] rounded-full"
                style={{ backgroundColor: theme.main }}
              />
            </span>
          </span>

          {/* Capture preview indicator */}
          {isSelectable && wouldCapture && (
            <span
              className="absolute -top-2.5 -right-2 sm:-top-3.5 sm:-right-2.5 h-4 w-4 sm:h-5 sm:w-5 rounded-full border-[1.5px] sm:border-2 border-[#1F1712] bg-[#FF6B2C] text-[#FFFDF8] flex items-center justify-center shadow-[1px_1px_0_#1F1712]"
              title="Capture opponent!"
            >
              <Swords className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            </span>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
