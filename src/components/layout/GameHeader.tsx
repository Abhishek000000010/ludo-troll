import { ArrowLeft, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

interface GameHeaderProps {
  onBack: () => void;
  badgeText?: string;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onReset?: () => void;
  resetLabel?: string;
}

export function GameHeader({
  onBack,
  badgeText,
  soundEnabled = true,
  onToggleSound,
  onReset,
  resetLabel = 'Reset match',
}: GameHeaderProps) {
  return (
    <header className="w-full max-w-6xl mx-auto px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1.5 sm:pb-2 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="btn-tactile h-10 w-10 rounded-xl bg-[#FFFDF8] flex items-center justify-center shrink-0 cursor-pointer"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5 text-[#1F1712]" />
        </button>
        <BrandLogo size="sm" />
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {badgeText && (
          <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full border-2 border-[#1F1712] bg-[#FFF6D6] font-mono-code text-xs font-bold text-[#1F1712]">
            {badgeText}
          </span>
        )}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="btn-tactile h-10 w-10 rounded-xl bg-[#FFFDF8] flex items-center justify-center cursor-pointer"
            aria-label={resetLabel}
            title={resetLabel}
          >
            <RotateCcw className="w-[18px] h-[18px] text-[#1F1712]" />
          </button>
        )}
        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            className="btn-tactile h-10 w-10 rounded-xl bg-[#FFFDF8] flex items-center justify-center cursor-pointer"
            aria-label={soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
            title={soundEnabled ? 'Mute SFX' : 'Enable SFX'}
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-[#1F1712]" />
            ) : (
              <VolumeX className="w-5 h-5 text-[#A61B26]" />
            )}
          </button>
        )}
      </div>
    </header>
  );
}
