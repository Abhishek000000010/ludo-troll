interface BrandLogoProps {
  size?: 'sm' | 'lg';
}

export function BrandLogo({ size = 'sm' }: BrandLogoProps) {
  const isLarge = size === 'lg';

  return (
    <div className="inline-flex items-center gap-2 sm:gap-3 select-none min-w-0">
      <div
        className={`relative grid grid-cols-2 grid-rows-2 overflow-hidden border-[2.5px] border-[#1F1712] bg-[#FFFDF8] shrink-0 ${
          isLarge
            ? 'h-14 w-14 rounded-2xl shadow-[4px_4px_0_#1F1712]'
            : 'h-9 w-9 sm:h-10 sm:w-10 rounded-xl shadow-[2.5px_2.5px_0_#1F1712]'
        }`}
        aria-hidden="true"
      >
        <span className="bg-[#E63946] border-r border-b border-[#1F1712]" />
        <span className="bg-[#1F9D55] border-b border-[#1F1712]" />
        <span className="bg-[#2563EB] border-r border-[#1F1712]" />
        <span className="bg-[#F4B400]" />
        <span
          className={`absolute inset-0 m-auto flex items-center justify-center rounded-md border-[1.5px] border-[#1F1712] bg-[#FFFDF8] font-display font-bold text-[#1F1712] rotate-12 ${
            isLarge ? 'h-6 w-6 text-sm' : 'h-4 w-4 text-[10px]'
          }`}
        >
          6
        </span>
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight text-[#1F1712] whitespace-nowrap ${
            isLarge ? 'text-4xl sm:text-5xl' : 'text-lg sm:text-xl'
          }`}
        >
          Ludo{' '}
          <span className="relative inline-block text-[#FF6B2C]">
            Kalesh
            {isLarge && (
              <svg
                className="absolute -bottom-1.5 left-0 w-full h-2.5 text-[#1F1712]"
                viewBox="0 0 120 10"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M2 7 Q 30 1, 60 6 T 118 4"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </span>
        </span>
        {isLarge && (
          <span className="mt-2 font-mono-code text-[11px] font-bold uppercase tracking-[0.18em] text-[#65574B]">
            Multiplayer Edition • Custom Memes &amp; SFX
          </span>
        )}
      </div>
    </div>
  );
}
