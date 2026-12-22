import { motion } from 'framer-motion';
import { Dices, Gamepad2, LogIn, Plus, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import type { SetupMode } from '../types/app';

interface LandingScreenProps {
  onNavigateSetup: (mode: SetupMode) => void;
}

export function LandingScreen({ onNavigateSetup }: LandingScreenProps) {
  return (
    <div className="min-h-[100dvh] flex flex-col justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] safe-pb sm:px-6 sm:py-6 lg:px-10">
      {/* Top strip */}
      <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
        <BrandLogo size="sm" />
        <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 rounded-full border-2 border-[#1F1712] bg-[#FFF6D6] font-mono-code text-[10px] sm:text-[11px] font-bold text-[#1F1712] shrink-0 whitespace-nowrap">
          <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF6B2C]" />
          <span className="sm:hidden">Phase 3 Live</span>
          <span className="hidden sm:inline">Phase 3 Live • Memes &amp; Audio</span>
        </span>
      </div>

      {/* Main asymmetric tabletop hero */}
      <main className="w-full max-w-6xl mx-auto my-6 sm:my-12 grid lg:grid-cols-[1.12fr_0.88fr] gap-10 lg:gap-12 items-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5 sm:space-y-6"
        >
          <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full border-2 border-[#1F1712] bg-[#E3F7EB] font-bold text-[10px] sm:text-xs uppercase tracking-wider text-[#146638]">
            Classic Rules • Unhinged Friend-Group Chaos
          </div>

          <h1 className="font-display font-bold text-[2.6rem] sm:text-6xl lg:text-[4.25rem] leading-[1.0] sm:leading-[0.98] tracking-tight text-[#1F1712]">
            Roll a six.
            <br />
            Cut your friend.
            <br />
            <span className="text-[#FF6B2C]">Drop the meme.</span>
          </h1>

          <p className="text-[15px] sm:text-lg text-[#4B3F36] max-w-xl leading-relaxed font-medium">
            Traditional 4-player Ludo built for loud group calls. Upload your own GIFs, memes, and
            5-second audio clips that hijack everyone’s screen the moment you score a kill, roll a
            six, or take the crown.
          </p>

          {/* Primary actions */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3.5 pt-1 sm:pt-2">
            <button
              type="button"
              onClick={() => onNavigateSetup('local')}
              className="btn-tactile w-full sm:w-auto justify-center px-6 py-3.5 rounded-2xl bg-[#FF6B2C] text-[#FFFDF8] font-display font-bold text-lg inline-flex items-center gap-2.5 cursor-pointer"
            >
              <Gamepad2 className="w-5 h-5" />
              Play Local Pass &amp; Play
            </button>

            <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => onNavigateSetup('create-room')}
                className="btn-tactile justify-center px-3.5 sm:px-5 py-3 sm:py-3.5 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-sm sm:text-base inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>Create Room</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateSetup('join-room')}
                className="btn-tactile justify-center px-3.5 sm:px-5 py-3 sm:py-3.5 rounded-2xl bg-[#FFFDF8] text-[#1F1712] font-display font-bold text-sm sm:text-base inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>Join Room</span>
              </button>
            </div>
          </div>

          {/* 3 crisp pillars */}
          <div className="grid sm:grid-cols-3 gap-2.5 sm:gap-3 pt-2 sm:pt-4 max-w-2xl">
            <div className="card-sticker-sm rounded-2xl p-3.5">
              <Dices className="w-5 h-5 text-[#E63946] mb-1.5" />
              <p className="font-display font-bold text-sm leading-tight">Pure Ludo Engine</p>
              <p className="text-xs text-[#65574B] mt-1">
                Safe stars, 3-sixes rule, exact finish, 2–4 players.
              </p>
            </div>
            <div className="card-sticker-sm rounded-2xl p-3.5">
              <Volume2 className="w-5 h-5 text-[#2563EB] mb-1.5" />
              <p className="font-display font-bold text-sm leading-tight">One Actor, One Meme</p>
              <p className="text-xs text-[#65574B] mt-1">
                Attacker owns the reaction. Never double, never victim.
              </p>
            </div>
            <div className="card-sticker-sm rounded-2xl p-3.5">
              <ShieldCheck className="w-5 h-5 text-[#1F9D55] mb-1.5" />
              <p className="font-display font-bold text-sm leading-tight">No Sign-Up Friction</p>
              <p className="text-xs text-[#65574B] mt-1">
                Guest nicknames, room codes, instant play with friends.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Right decorative miniature board card */}
        <motion.div
          initial={{ opacity: 0, rotate: 3, scale: 0.94 }}
          animate={{ opacity: 1, rotate: 1.5, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto w-full max-w-[310px] sm:max-w-[390px] my-2 sm:my-0"
        >
          {/* Floating meme callout sticker */}
          <motion.div
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-4 left-0 sm:-top-5 sm:-left-4 z-20 card-sticker-sm -rotate-3 sm:-rotate-6 rounded-2xl px-3 sm:px-3.5 py-1.5 sm:py-2 bg-[#FFF6D6]"
          >
            <p className="font-display font-bold text-xs sm:text-sm text-[#1F1712]">
              K.O.! Back to base 😂
            </p>
            <p className="font-mono-code text-[9px] sm:text-[10px] text-[#65574B]">
              attacker_reaction.mp3 • 3.2s
            </p>
          </motion.div>

          {/* Tilted miniature board preview */}
          <div className="board-frame rounded-3xl p-2 bg-[#FFFDF8]">
            <svg viewBox="0 0 15 15" className="w-full h-auto rounded-2xl border-2 border-[#1F1712]">
              <rect width="15" height="15" fill="#FFFDF7" />
              {/* Quadrants */}
              <rect x="0" y="0" width="6" height="6" fill="#E63946" />
              <rect x="9" y="0" width="6" height="6" fill="#1F9D55" />
              <rect x="9" y="9" width="6" height="6" fill="#F4B400" />
              <rect x="0" y="9" width="6" height="6" fill="#2563EB" />
              {/* Inner cards */}
              <rect x="0.9" y="0.9" width="4.2" height="4.2" rx="0.45" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.1" />
              <rect x="9.9" y="0.9" width="4.2" height="4.2" rx="0.45" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.1" />
              <rect x="9.9" y="9.9" width="4.2" height="4.2" rx="0.45" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.1" />
              <rect x="0.9" y="9.9" width="4.2" height="4.2" rx="0.45" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.1" />
              {/* Home columns */}
              <rect x="1" y="7" width="5" height="1" fill="#E63946" />
              <rect x="7" y="1" width="1" height="5" fill="#1F9D55" />
              <rect x="9" y="7" width="5" height="1" fill="#F4B400" />
              <rect x="7" y="9" width="1" height="5" fill="#2563EB" />
              {/* Center triangles */}
              <polygon points="6,6 7.5,7.5 6,9" fill="#E63946" stroke="#1F1712" strokeWidth="0.08" />
              <polygon points="6,6 9,6 7.5,7.5" fill="#1F9D55" stroke="#1F1712" strokeWidth="0.08" />
              <polygon points="9,6 9,9 7.5,7.5" fill="#F4B400" stroke="#1F1712" strokeWidth="0.08" />
              <polygon points="6,9 9,9 7.5,7.5" fill="#2563EB" stroke="#1F1712" strokeWidth="0.08" />
              {/* Grid lines */}
              {[6, 7, 8, 9].map((pos) => (
                <g key={pos}>
                  <line x1={pos} y1="0" x2={pos} y2="15" stroke="#1F1712" strokeWidth="0.06" />
                  <line x1="0" y1={pos} x2="15" y2={pos} stroke="#1F1712" strokeWidth="0.06" />
                </g>
              ))}
              {/* Pawns */}
              <circle cx="2" cy="2" r="0.48" fill="#E63946" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="4" cy="4" r="0.48" fill="#E63946" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="11" cy="2" r="0.48" fill="#1F9D55" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="13" cy="11" r="0.48" fill="#F4B400" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="2" cy="13" r="0.48" fill="#2563EB" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="4.5" cy="6.5" r="0.48" fill="#E63946" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="6.5" cy="6.5" r="0.48" fill="#F4B400" stroke="#1F1712" strokeWidth="0.12" />
              <circle cx="7.5" cy="7.5" r="0.34" fill="#FFFDF8" stroke="#1F1712" strokeWidth="0.1" />
            </svg>
          </div>

          {/* Bottom floating badge */}
          <div className="absolute -bottom-3 right-0 sm:-bottom-4 sm:-right-3 card-sticker-sm rotate-2 sm:rotate-3 rounded-xl px-2.5 sm:px-3 py-1 sm:py-1.5 bg-[#FFFDF8] flex items-center gap-1.5 sm:gap-2">
            <span className="h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-[#1F9D55]" />
            <span className="font-mono-code text-[10px] sm:text-[11px] font-bold text-[#1F1712]">
              2–4 players • 15×15 board
            </span>
          </div>
        </motion.div>
      </main>

      {/* Footer note */}
      <footer className="w-full max-w-6xl mx-auto pt-6 sm:pt-4 flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#65574B] font-medium text-center sm:text-left">
        <span>Built for friends. Zero bots, zero fake rooms.</span>
        <span className="font-mono-code">Next: Phase 4 — Soundboard &amp; Final Polish</span>
      </footer>
    </div>
  );
}
