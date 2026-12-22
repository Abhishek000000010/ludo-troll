import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  Loader2,
  Play,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { GameHeader } from '../components/layout/GameHeader';
import { TrollReactionOverlay } from '../components/troll/TrollReactionOverlay';
import { CLOCKWISE_COLORS } from '../engine/board';
import type { PlayerColor, TrollEventType } from '../engine/types';
import {
  deleteRoomMediaSlot,
  fetchMyMediaConfigs,
  resolveMediaUrl,
  uploadRoomMediaSlot,
} from '../lib/api';
import { PLAYER_THEME } from '../lib/theme';
import {
  AUDIO_ACCEPT,
  IMAGE_ACCEPT,
  deleteLocalMediaSlot,
  emptyTrollConfig,
  loadLocalMediaConfigsForColor,
  saveLocalMediaSlot,
  validateAndMeasureAudioFile,
  validateImageFile,
} from '../lib/trollMedia';
import {
  TROLL_EVENT_META,
  TROLL_EVENT_ORDER,
  type OnlineSession,
  type TrollMediaConfig,
  type TrollReactionPayload,
} from '../types/app';

interface TrollSetupScreenProps {
  mode: 'online' | 'local';
  /** Required when mode === 'online' */
  onlineSession?: OnlineSession | null;
  myColor?: PlayerColor;
  /** Optional player labels for local mode color tabs */
  localPlayerNames?: Partial<Record<PlayerColor, string>>;
  onBack: () => void;
}

export function TrollSetupScreen({
  mode,
  onlineSession,
  myColor = 'red',
  localPlayerNames,
  onBack,
}: TrollSetupScreenProps) {
  const [selectedColor, setSelectedColor] = useState<PlayerColor>(myColor);
  const [configs, setConfigs] = useState<Record<TrollEventType, TrollMediaConfig>>(() => {
    const init = {} as Record<TrollEventType, TrollMediaConfig>;
    for (const ev of TROLL_EVENT_ORDER) init[ev] = emptyTrollConfig(ev);
    return init;
  });
  const [loading, setLoading] = useState(true);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [playingEvent, setPlayingEvent] = useState<TrollEventType | null>(null);
  const [previewQueue, setPreviewQueue] = useState<TrollReactionPayload[]>([]);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const localObjectUrlsRef = useRef<string[]>([]);

  const revokeLocalUrls = useCallback(() => {
    for (const url of localObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    localObjectUrlsRef.current = [];
  }, []);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPlayingEvent(null);
  }, []);

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    setSlotErrors({});
    stopPreviewAudio();
    try {
      if (mode === 'online' && onlineSession) {
        const res = await fetchMyMediaConfigs(onlineSession.roomCode, onlineSession.sessionToken);
        const map = {} as Record<TrollEventType, TrollMediaConfig>;
        for (const ev of TROLL_EVENT_ORDER) map[ev] = emptyTrollConfig(ev);
        for (const cfg of res.configs) map[cfg.eventType] = cfg;
        setConfigs(map);
      } else {
        revokeLocalUrls();
        const res = await loadLocalMediaConfigsForColor(selectedColor);
        localObjectUrlsRef.current = res.objectUrls;
        const map = {} as Record<TrollEventType, TrollMediaConfig>;
        for (const cfg of res.configs) map[cfg.eventType] = cfg;
        setConfigs(map);
      }
    } catch (err) {
      setSlotErrors({
        global: err instanceof Error ? err.message : 'Failed to load your troll reactions.',
      });
    } finally {
      setLoading(false);
    }
  }, [mode, onlineSession, selectedColor, revokeLocalUrls, stopPreviewAudio]);

  useEffect(() => {
    void loadConfigs();
  }, [loadConfigs]);

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      revokeLocalUrls();
    };
  }, [stopPreviewAudio, revokeLocalUrls]);

  const setEventError = (eventType: TrollEventType, message: string | null) => {
    setSlotErrors((prev) => {
      const next = { ...prev };
      if (message) next[eventType] = message;
      else delete next[eventType];
      return next;
    });
  };

  const handleUploadImage = async (eventType: TrollEventType, file: File | null) => {
    if (!file) return;
    const validationError = validateImageFile(file);
    if (validationError) {
      setEventError(eventType, validationError);
      return;
    }

    setEventError(eventType, null);
    setBusySlot(`${eventType}:image`);
    try {
      if (mode === 'online' && onlineSession) {
        const res = await uploadRoomMediaSlot({
          roomCode: onlineSession.roomCode,
          sessionToken: onlineSession.sessionToken,
          eventType,
          kind: 'image',
          file,
        });
        setConfigs((prev) => ({ ...prev, [eventType]: res.config }));
      } else {
        await saveLocalMediaSlot({ color: selectedColor, eventType, kind: 'image', file });
        await loadConfigs();
      }
    } catch (err) {
      setEventError(eventType, err instanceof Error ? err.message : 'Could not upload image.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleUploadAudio = async (eventType: TrollEventType, file: File | null) => {
    if (!file) return;
    setEventError(eventType, null);
    setBusySlot(`${eventType}:audio`);
    try {
      const { durationMs, error } = await validateAndMeasureAudioFile(file);
      if (error) {
        setEventError(eventType, error);
        return;
      }

      if (mode === 'online' && onlineSession) {
        const res = await uploadRoomMediaSlot({
          roomCode: onlineSession.roomCode,
          sessionToken: onlineSession.sessionToken,
          eventType,
          kind: 'audio',
          file,
          durationMs,
        });
        setConfigs((prev) => ({ ...prev, [eventType]: res.config }));
      } else {
        await saveLocalMediaSlot({
          color: selectedColor,
          eventType,
          kind: 'audio',
          file,
          durationMs,
        });
        await loadConfigs();
      }
    } catch (err) {
      setEventError(eventType, err instanceof Error ? err.message : 'Could not upload audio.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleRemoveSlot = async (
    eventType: TrollEventType,
    kind: 'image' | 'audio' | 'all'
  ) => {
    if (kind === 'audio' || kind === 'all') {
      if (playingEvent === eventType) stopPreviewAudio();
    }
    setEventError(eventType, null);
    setBusySlot(`${eventType}:${kind}`);
    try {
      if (mode === 'online' && onlineSession) {
        const res = await deleteRoomMediaSlot({
          roomCode: onlineSession.roomCode,
          sessionToken: onlineSession.sessionToken,
          eventType,
          kind,
        });
        setConfigs((prev) => ({ ...prev, [eventType]: res.config }));
      } else {
        await deleteLocalMediaSlot({ color: selectedColor, eventType, kind });
        await loadConfigs();
      }
    } catch (err) {
      setEventError(eventType, err instanceof Error ? err.message : 'Could not remove media.');
    } finally {
      setBusySlot(null);
    }
  };

  const handlePlayAudioPreview = (eventType: TrollEventType) => {
    if (playingEvent === eventType) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const url = resolveMediaUrl(configs[eventType]?.audioUrl);
    if (!url) return;

    const audio = new Audio(url);
    previewAudioRef.current = audio;
    setPlayingEvent(eventType);
    audio.onended = () => setPlayingEvent(null);
    audio.onerror = () => {
      setPlayingEvent(null);
      setEventError(eventType, 'Could not play this audio clip.');
    };
    audio.play().catch(() => {
      setPlayingEvent(null);
      setEventError(eventType, 'Browser blocked playback — tap play again.');
    });
  };

  const handlePreviewPopup = (eventType: TrollEventType) => {
    stopPreviewAudio();
    const cfg = configs[eventType];
    if (!cfg.imageUrl && !cfg.audioUrl) return;
    const activeColor = mode === 'online' ? myColor : selectedColor;
    const nickname =
      mode === 'online'
        ? onlineSession?.nickname || 'You'
        : localPlayerNames?.[selectedColor] || PLAYER_THEME[selectedColor].label;

    setPreviewQueue([
      {
        type: 'TROLL_EVENT',
        eventId: `preview_${eventType}_${Date.now()}`,
        eventType,
        actorId: 'preview',
        actorColor: activeColor,
        actorNickname: nickname,
        imageUrl: cfg.imageUrl,
        audioUrl: cfg.audioUrl,
        durationMs: cfg.durationMs,
      },
    ]);
  };

  const configuredCount = TROLL_EVENT_ORDER.filter((ev) => {
    const cfg = configs[ev];
    return Boolean(cfg.imageUrl || cfg.audioUrl);
  }).length;

  const activeTheme = PLAYER_THEME[mode === 'online' ? myColor : selectedColor];

  return (
    <div className="min-h-[100dvh] flex flex-col safe-pb">
      <GameHeader
        onBack={onBack}
        badgeText={mode === 'online' ? 'Online Sync • GridFS' : 'Saved On Device'}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-4 py-3 sm:py-6 space-y-4 sm:space-y-5">
        {/* Intro Header Card */}
        <section
          className="card-sticker rounded-3xl p-4 sm:p-6 space-y-3"
          style={{ backgroundColor: activeTheme.soft }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1F1712] inline-flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-[#FF6B2C]" />
              Troll Setup
            </h1>
            <span className="px-3 py-1 rounded-full border-2 border-[#1F1712] bg-[#FFFDF8] font-mono-code text-xs font-bold text-[#1F1712]">
              {configuredCount} / {TROLL_EVENT_ORDER.length} Ready
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[#4B3F36] font-medium leading-relaxed">
            Pick a <strong>meme/GIF</strong> and/or a <strong>≤5s audio clip</strong> for each
            action. When <strong>you</strong> trigger that action, your reaction hijacks everyone’s
            screen. Leave an action empty for silence —{' '}
            <strong>victims never trigger a reaction.</strong>
          </p>

          {/* Local Mode Player Color Tabs */}
          {mode === 'local' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {CLOCKWISE_COLORS.map((color) => {
                const theme = PLAYER_THEME[color];
                const selected = selectedColor === color;
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-3 py-2 rounded-xl border-2 border-[#1F1712] font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      selected ? 'shadow-[0_3px_0_#1F1712] -translate-y-0.5' : 'opacity-80'
                    }`}
                    style={{
                      backgroundColor: selected ? theme.main : '#FFFDF8',
                      color: selected ? theme.textOnMain : '#1F1712',
                    }}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-[#1F1712]"
                      style={{ backgroundColor: theme.main }}
                    />
                    <span className="truncate">{localPlayerNames?.[color] || theme.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {slotErrors.global && (
          <p className="text-sm font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-4 py-2.5">
            {slotErrors.global}
          </p>
        )}

        {/* 5 Event Action Cards */}
        {loading ? (
          <div className="card-sticker-sm rounded-3xl p-10 flex items-center justify-center gap-2.5 text-[#65574B] font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-[#FF6B2C]" />
            Loading your meme deck…
          </div>
        ) : (
          <div className="space-y-3.5 sm:space-y-4">
            {TROLL_EVENT_ORDER.map((eventType) => {
              const meta = TROLL_EVENT_META[eventType];
              const cfg = configs[eventType];
              const imageUrl = resolveMediaUrl(cfg.imageUrl);
              const audioUrl = resolveMediaUrl(cfg.audioUrl);
              const isConfigured = Boolean(imageUrl || audioUrl);
              const isImageBusy = busySlot === `${eventType}:image`;
              const isAudioBusy = busySlot === `${eventType}:audio`;
              const isPlaying = playingEvent === eventType;
              const errMsg = slotErrors[eventType];

              return (
                <article
                  key={eventType}
                  className="card-sticker-sm rounded-3xl p-4 sm:p-5 space-y-3.5 bg-[#FFFDF8]"
                >
                  {/* Event Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display font-bold text-lg sm:text-xl text-[#1F1712]">
                          {meta.label}
                        </h2>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border-[1.5px] border-[#1F1712] font-mono-code text-[10px] font-bold uppercase ${
                            isConfigured
                              ? 'bg-[#E3F7EB] text-[#146638]'
                              : 'bg-[#FBF4E4] text-[#65574B]'
                          }`}
                        >
                          {isConfigured && <Check className="w-3 h-3" />}
                          {isConfigured ? 'Active' : 'No reaction'}
                        </span>
                      </div>
                      <p className="text-xs text-[#65574B] mt-0.5">{meta.description}</p>
                    </div>

                    {isConfigured && (
                      <button
                        type="button"
                        onClick={() => handlePreviewPopup(eventType)}
                        className="btn-tactile px-3 py-1.5 rounded-xl bg-[#FFF6D6] text-[#1F1712] font-display font-bold text-xs shrink-0 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Test
                      </button>
                    )}
                  </div>

                  {/* Two Upload Slots: Image/GIF & Audio (≤5s) */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    {/* SLOT 1: IMAGE / GIF */}
                    <div className="rounded-2xl border-2 border-[#1F1712] bg-[#FBF4E4] p-3 flex flex-col justify-between gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono-code font-bold uppercase text-[#1F1712]">
                          <ImagePlus className="w-3.5 h-3.5 text-[#2563EB]" />
                          Image / GIF
                        </span>
                        <span className="text-[10px] font-mono-code font-bold text-[#65574B]">
                          max 4 MB
                        </span>
                      </div>

                      {imageUrl ? (
                        <div className="space-y-2">
                          <div className="relative h-28 rounded-xl border-2 border-[#1F1712] bg-[#1F1712] overflow-hidden flex items-center justify-center">
                            <img
                              src={imageUrl}
                              alt={`${meta.label} preview`}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="flex-1 text-center btn-tactile px-2.5 py-1.5 rounded-xl bg-[#FFFDF8] text-[#1F1712] font-display font-bold text-xs cursor-pointer">
                              {isImageBusy ? 'Uploading…' : 'Replace'}
                              <input
                                type="file"
                                accept={IMAGE_ACCEPT}
                                disabled={isImageBusy}
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = '';
                                  void handleUploadImage(eventType, f);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              disabled={isImageBusy}
                              onClick={() => void handleRemoveSlot(eventType, 'image')}
                              className="btn-tactile h-8 w-8 rounded-xl bg-[#FDE8EA] text-[#A61B26] flex items-center justify-center cursor-pointer shrink-0"
                              aria-label={`Remove ${meta.label} image`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="h-28 rounded-xl border-2 border-dashed border-[#1F1712]/40 bg-[#FFFDF8] flex flex-col items-center justify-center gap-1.5 text-center px-2 cursor-pointer hover:bg-[#FFF6D6] transition-colors">
                          {isImageBusy ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                              <span className="text-xs font-bold text-[#65574B]">Uploading…</span>
                            </>
                          ) : (
                            <>
                              <ImagePlus className="w-5 h-5 text-[#2563EB]" />
                              <span className="font-display font-bold text-xs text-[#1F1712]">
                                Choose meme or GIF
                              </span>
                              <span className="text-[10px] font-mono-code text-[#65574B]">
                                JPG • PNG • WebP • GIF
                              </span>
                            </>
                          )}
                          <input
                            type="file"
                            accept={IMAGE_ACCEPT}
                            disabled={isImageBusy}
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0] ?? null;
                              e.target.value = '';
                              void handleUploadImage(eventType, f);
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {/* SLOT 2: AUDIO (<= 5s) */}
                    <div className="rounded-2xl border-2 border-[#1F1712] bg-[#FBF4E4] p-3 flex flex-col justify-between gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono-code font-bold uppercase text-[#1F1712]">
                          <Volume2 className="w-3.5 h-3.5 text-[#FF6B2C]" />
                          Audio Clip
                        </span>
                        <span className="text-[10px] font-mono-code font-bold text-[#65574B]">
                          ≤5.0s • 2 MB
                        </span>
                      </div>

                      {audioUrl ? (
                        <div className="space-y-2">
                          <div className="h-28 rounded-xl border-2 border-[#1F1712] bg-[#FFFDF8] p-3 flex flex-col items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handlePlayAudioPreview(eventType)}
                              className="btn-tactile px-4 py-2 rounded-full bg-[#FF6B2C] text-[#FFFDF8] font-display font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {isPlaying ? (
                                <>
                                  <Square className="w-3.5 h-3.5 fill-current" />
                                  Stop
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  Play Clip
                                </>
                              )}
                            </button>
                            <p className="text-[11px] font-mono-code font-bold text-[#65574B] truncate max-w-full">
                              {cfg.audioName || 'Audio clip'}
                              {cfg.audioDurationMs
                                ? ` • ${(cfg.audioDurationMs / 1000).toFixed(1)}s`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="flex-1 text-center btn-tactile px-2.5 py-1.5 rounded-xl bg-[#FFFDF8] text-[#1F1712] font-display font-bold text-xs cursor-pointer">
                              {isAudioBusy ? 'Checking…' : 'Replace'}
                              <input
                                type="file"
                                accept={AUDIO_ACCEPT}
                                disabled={isAudioBusy}
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0] ?? null;
                                  e.target.value = '';
                                  void handleUploadAudio(eventType, f);
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              disabled={isAudioBusy}
                              onClick={() => void handleRemoveSlot(eventType, 'audio')}
                              className="btn-tactile h-8 w-8 rounded-xl bg-[#FDE8EA] text-[#A61B26] flex items-center justify-center cursor-pointer shrink-0"
                              aria-label={`Remove ${meta.label} audio`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label className="h-28 rounded-xl border-2 border-dashed border-[#1F1712]/40 bg-[#FFFDF8] flex flex-col items-center justify-center gap-1.5 text-center px-2 cursor-pointer hover:bg-[#FFF6D6] transition-colors">
                          {isAudioBusy ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin text-[#FF6B2C]" />
                              <span className="text-xs font-bold text-[#65574B]">
                                Checking duration…
                              </span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-5 h-5 text-[#FF6B2C]" />
                              <span className="font-display font-bold text-xs text-[#1F1712]">
                                Choose audio clip
                              </span>
                              <span className="text-[10px] font-mono-code text-[#65574B]">
                                MP3 • WAV • OGG • WebM
                              </span>
                            </>
                          )}
                          <input
                            type="file"
                            accept={AUDIO_ACCEPT}
                            disabled={isAudioBusy}
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0] ?? null;
                              e.target.value = '';
                              void handleUploadAudio(eventType, f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {errMsg && (
                    <p className="text-xs font-bold text-[#A61B26] bg-[#FDE8EA] border-2 border-[#A61B26] rounded-xl px-3 py-2">
                      {errMsg}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <div className="pt-1 pb-2 flex justify-center">
          <button
            type="button"
            onClick={onBack}
            className="btn-tactile w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-[#1F9D55] text-[#FFFDF8] font-display font-bold text-lg cursor-pointer"
          >
            Done — Back to {mode === 'online' ? 'Lobby' : 'Setup'}
          </button>
        </div>
      </main>

      <TrollReactionOverlay
        incomingQueue={previewQueue}
        onConsumed={() => setPreviewQueue([])}
      />
    </div>
  );
}
