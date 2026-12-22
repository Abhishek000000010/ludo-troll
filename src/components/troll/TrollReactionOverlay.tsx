import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { resolveMediaUrl } from '../../lib/api';
import { PLAYER_THEME } from '../../lib/theme';
import { TROLL_EVENT_META, type TrollReactionPayload } from '../../types/app';

interface TrollReactionOverlayProps {
  /** Newly incoming reaction payloads to enqueue. */
  incomingQueue: TrollReactionPayload[];
  /** Called once queued items are consumed into the overlay's internal FIFO buffer. */
  onConsumed?: () => void;
  /** Optional media URLs to preload silently before reactions fire. */
  preloadUrls?: string[];
  soundEnabled?: boolean;
}

export function TrollReactionOverlay({
  incomingQueue,
  onConsumed,
  preloadUrls = [],
  soundEnabled = true,
}: TrollReactionOverlayProps) {
  const [active, setActive] = useState<TrollReactionPayload | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const pendingQueueRef = useRef<TrollReactionPayload[]>([]);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);

  // Silently preload configured reaction media so popups appear instantaneously
  useEffect(() => {
    for (const rawUrl of preloadUrls) {
      const url = resolveMediaUrl(rawUrl);
      if (!url) continue;
      if (/\.(mp3|wav|ogg|webm)$/i.test(url)) {
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.src = url;
      } else {
        const img = new Image();
        img.src = url;
      }
    }
  }, [preloadUrls]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
  }, []);

  const playNext = useCallback(() => {
    if (isPlayingRef.current) return;
    const next = pendingQueueRef.current.shift();
    if (!next) {
      setActive(null);
      return;
    }

    isPlayingRef.current = true;
    setImageFailed(false);
    setActive(next);
    stopAudio();

    const audioUrl = resolveMediaUrl(next.audioUrl);
    if (audioUrl && soundEnabled) {
      const audio = new Audio(audioUrl);
      audio.volume = 0.95;
      audioRef.current = audio;
      audio
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    }

    const durationMs = Math.max(1800, Math.min(5400, next.durationMs || 3500));
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      stopAudio();
      isPlayingRef.current = false;
      setActive(null);
      // Small breathing room between queued reactions so audio never overlaps
      window.setTimeout(() => playNext(), 160);
    }, durationMs);
  }, [soundEnabled, stopAudio]);

  // Ingest incoming reactions with strict eventId deduplication
  useEffect(() => {
    if (incomingQueue.length === 0) return;

    let added = false;
    for (const item of incomingQueue) {
      if (seenEventIdsRef.current.has(item.eventId)) continue;
      seenEventIdsRef.current.add(item.eventId);
      // Cap dedupe set size cleanly
      if (seenEventIdsRef.current.size > 120) {
        const first = seenEventIdsRef.current.values().next().value;
        if (first) seenEventIdsRef.current.delete(first);
      }
      pendingQueueRef.current.push(item);
      added = true;
    }

    onConsumed?.();
    if (added && !isPlayingRef.current) {
      playNext();
    }
  }, [incomingQueue, onConsumed, playNext]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      stopAudio();
    };
  }, [stopAudio]);

  const handleEnableAudio = () => {
    setAutoplayBlocked(false);
    // Unlock audio playback on user gesture
    const url = resolveMediaUrl(active?.audioUrl);
    if (url && soundEnabled) {
      const audio = new Audio(url);
      audio.volume = 0.95;
      audioRef.current = audio;
      audio.play().catch(() => {});
    }
  };

  const activeImageUrl = resolveMediaUrl(active?.imageUrl);
  const activeTheme = active ? PLAYER_THEME[active.actorColor] : null;
  const activeMeta = active ? TROLL_EVENT_META[active.eventType] : null;

  return (
    <>
      {/* Autoplay unlock prompt (only appears if browser blocked audio) */}
      {autoplayBlocked && soundEnabled && (
        <button
          type="button"
          onClick={handleEnableAudio}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[75] btn-tactile px-4 py-2 rounded-full bg-[#F4B400] text-[#1F1712] font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
        >
          <VolumeX className="w-4 h-4" />
          Tap to enable troll audio
        </button>
      )}

      {/* Centered reaction overlay — pointer-events-none so gameplay is NEVER blocked */}
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 pointer-events-none"
        aria-live="polite"
      >
        <AnimatePresence>
          {active && activeTheme && activeMeta && (
            <motion.div
              key={active.eventId}
              initial={{ scale: 0.55, opacity: 0, rotate: -6, y: 20 }}
              animate={{ scale: 1, opacity: 1, rotate: 0, y: 0 }}
              exit={{ scale: 0.78, opacity: 0, y: -18 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="w-full max-w-[300px] sm:max-w-[360px] rounded-3xl border-[3px] border-[#1F1712] overflow-hidden shadow-[0_12px_0_#1F1712,0_24px_50px_rgba(31,23,18,0.45)]"
              style={{ backgroundColor: '#FFFDF8' }}
            >
              {/* Actor & Action Header */}
              <div
                className="px-4 py-2.5 border-b-[2.5px] border-[#1F1712] flex items-center justify-between gap-2"
                style={{ backgroundColor: activeTheme.soft }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3.5 w-3.5 rounded-full border-2 border-[#1F1712] shrink-0"
                    style={{ backgroundColor: activeTheme.main }}
                  />
                  <span className="font-display font-bold text-sm sm:text-base text-[#1F1712] truncate">
                    {active.actorNickname}
                  </span>
                </div>
                <span
                  className="px-2.5 py-0.5 rounded-full border-2 border-[#1F1712] font-mono-code text-[10px] font-bold uppercase shrink-0"
                  style={{
                    backgroundColor: activeTheme.main,
                    color: activeTheme.textOnMain,
                  }}
                >
                  {activeMeta.shortLabel}
                </span>
              </div>

              {/* Meme / GIF Content (or audio-only badge) */}
              {activeImageUrl && !imageFailed ? (
                <div className="bg-[#1F1712] flex items-center justify-center max-h-[42dvh] overflow-hidden">
                  <img
                    src={activeImageUrl}
                    alt={`${active.actorNickname} ${activeMeta.label} meme`}
                    onError={() => setImageFailed(true)}
                    className="w-full max-h-[42dvh] object-contain"
                  />
                </div>
              ) : active.audioUrl ? (
                <div className="px-5 py-7 flex flex-col items-center gap-2.5 bg-[#FFF6D6]">
                  <motion.div
                    animate={{ scale: [1, 1.18, 1] }}
                    transition={{ duration: 0.65, repeat: Infinity, ease: 'easeInOut' }}
                    className="h-14 w-14 rounded-2xl border-[2.5px] border-[#1F1712] flex items-center justify-center shadow-[3px_3px_0_#1F1712]"
                    style={{ backgroundColor: activeTheme.main, color: activeTheme.textOnMain }}
                  >
                    <Volume2 className="w-7 h-7" />
                  </motion.div>
                  <p className="font-display font-bold text-lg text-[#1F1712] text-center">
                    {activeMeta.label}!
                  </p>
                </div>
              ) : null}

              {/* Audio indicator strip when both image + audio are playing */}
              {activeImageUrl && !imageFailed && active.audioUrl && (
                <div className="px-3.5 py-1.5 border-t-2 border-[#1F1712] bg-[#FFF6D6] flex items-center justify-center gap-1.5 text-[11px] font-mono-code font-bold text-[#1F1712]">
                  <Volume2 className="w-3.5 h-3.5 text-[#FF6B2C]" />
                  <span>{soundEnabled ? 'Playing audio reaction' : 'Audio muted'}</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
