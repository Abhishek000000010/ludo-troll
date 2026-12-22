import type { GameEngineEvent, Player, PlayerColor, TrollEventType } from '../engine/types';
import {
  TROLL_EVENT_ORDER,
  type TrollMediaConfig,
  type TrollReactionPayload,
} from '../types/app';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_AUDIO_DURATION_MS = 5000; // Strict 5.0 seconds

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/webm',
]);

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
export const AUDIO_ACCEPT = 'audio/mpeg,audio/wav,audio/ogg,audio/webm,.mp3,.wav,.ogg,.webm';

export function emptyTrollConfig(eventType: TrollEventType): TrollMediaConfig {
  return {
    eventType,
    imageUrl: null,
    imageName: null,
    audioUrl: null,
    audioName: null,
    audioDurationMs: null,
    durationMs: 3500,
  };
}

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return 'Please pick a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `Image is ${(file.size / (1024 * 1024)).toFixed(1)} MB — max allowed is 4 MB.`;
  }
  return null;
}

/**
 * Validates actual decoded audio duration (never trusts filename/extension).
 * Uses Web Audio API decodeAudioData with an <audio> metadata fallback for Safari/OGG.
 */
export async function validateAndMeasureAudioFile(
  file: File
): Promise<{ durationMs: number; error?: string }> {
  const mime = file.type || '';
  if (mime && !ALLOWED_AUDIO_MIME_TYPES.has(mime)) {
    return { durationMs: 0, error: 'Please pick an MP3, WAV, OGG, or WebM audio clip.' };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return {
      durationMs: 0,
      error: `Audio is ${(file.size / (1024 * 1024)).toFixed(1)} MB — max allowed is 2 MB.`,
    };
  }

  let durationSec: number | null = null;

  // Primary: decode real audio PCM buffer length
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
          durationSec = decoded.duration;
        }
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fall back to <audio> element metadata probe below
  }

  // Fallback: probe via HTMLAudioElement metadata
  if (durationSec === null) {
    durationSec = await new Promise<number | null>((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      const cleanup = () => {
        URL.revokeObjectURL(objectUrl);
        audio.src = '';
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve(null);
      }, 4000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
        cleanup();
        resolve(dur);
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        cleanup();
        resolve(null);
      };
      audio.src = objectUrl;
    });
  }

  if (durationSec === null) {
    return {
      durationMs: 0,
      error: 'Could not read audio duration. Please try a standard MP3, WAV, or OGG file.',
    };
  }

  const durationMs = Math.round(durationSec * 1000);
  if (durationMs > MAX_AUDIO_DURATION_MS + 100) {
    return {
      durationMs,
      error: `Audio is ${durationSec.toFixed(1)}s long — max allowed is 5.0 seconds.`,
    };
  }

  return { durationMs: Math.min(MAX_AUDIO_DURATION_MS, Math.max(100, durationMs)) };
}

/* -------------------------------------------------------------------------- */
/* Local Pass & Play IndexedDB Storage (persists GIFs & audio across reloads) */
/* -------------------------------------------------------------------------- */

const IDB_NAME = 'ludo_kalesh_local_troll_media';
const IDB_VERSION = 1;
const IDB_STORE = 'slots';

interface StoredLocalBlob {
  key: string;
  color: PlayerColor;
  eventType: TrollEventType;
  kind: 'image' | 'audio';
  name: string;
  mimeType: string;
  durationMs?: number;
  blob: Blob;
}

function openLocalMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function slotKey(color: PlayerColor, eventType: TrollEventType, kind: 'image' | 'audio'): string {
  return `${color}:${eventType}:${kind}`;
}

export async function saveLocalMediaSlot(params: {
  color: PlayerColor;
  eventType: TrollEventType;
  kind: 'image' | 'audio';
  file: File;
  durationMs?: number;
}): Promise<void> {
  const db = await openLocalMediaDb();
  const record: StoredLocalBlob = {
    key: slotKey(params.color, params.eventType, params.kind),
    color: params.color,
    eventType: params.eventType,
    kind: params.kind,
    name: params.file.name,
    mimeType: params.file.type,
    durationMs: params.durationMs,
    blob: params.file,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function deleteLocalMediaSlot(params: {
  color: PlayerColor;
  eventType: TrollEventType;
  kind: 'image' | 'audio' | 'all';
}): Promise<void> {
  const db = await openLocalMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    if (params.kind === 'image' || params.kind === 'all') {
      store.delete(slotKey(params.color, params.eventType, 'image'));
    }
    if (params.kind === 'audio' || params.kind === 'all') {
      store.delete(slotKey(params.color, params.eventType, 'audio'));
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadLocalMediaConfigsForColor(
  color: PlayerColor
): Promise<{ configs: TrollMediaConfig[]; objectUrls: string[] }> {
  const db = await openLocalMediaDb();
  const allRecords = await new Promise<StoredLocalBlob[]>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).getAll();
    req.onsuccess = () => resolve((req.result as StoredLocalBlob[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();

  const objectUrls: string[] = [];
  const map = new Map<TrollEventType, TrollMediaConfig>();
  for (const eventType of TROLL_EVENT_ORDER) {
    map.set(eventType, emptyTrollConfig(eventType));
  }

  for (const rec of allRecords) {
    if (rec.color !== color) continue;
    const cfg = map.get(rec.eventType);
    if (!cfg) continue;
    const url = URL.createObjectURL(rec.blob);
    objectUrls.push(url);
    if (rec.kind === 'image') {
      cfg.imageUrl = url;
      cfg.imageName = rec.name;
    } else {
      cfg.audioUrl = url;
      cfg.audioName = rec.name;
      cfg.audioDurationMs = rec.durationMs ?? 3500;
      cfg.durationMs = Math.max(1800, Math.min(MAX_AUDIO_DURATION_MS + 400, cfg.audioDurationMs));
    }
  }

  return {
    configs: TROLL_EVENT_ORDER.map((e) => map.get(e)!),
    objectUrls,
  };
}

export async function loadAllLocalMediaByColor(): Promise<{
  byColor: Record<PlayerColor, Record<TrollEventType, TrollMediaConfig>>;
  counts: Record<PlayerColor, number>;
  objectUrls: string[];
}> {
  const colors: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];
  const objectUrls: string[] = [];
  const byColor = {} as Record<PlayerColor, Record<TrollEventType, TrollMediaConfig>>;
  const counts: Record<PlayerColor, number> = { red: 0, green: 0, yellow: 0, blue: 0 };

  for (const color of colors) {
    const res = await loadLocalMediaConfigsForColor(color);
    objectUrls.push(...res.objectUrls);
    const eventMap = {} as Record<TrollEventType, TrollMediaConfig>;
    for (const cfg of res.configs) {
      eventMap[cfg.eventType] = cfg;
      if (cfg.imageUrl || cfg.audioUrl) counts[color] += 1;
    }
    byColor[color] = eventMap;
  }

  return { byColor, counts, objectUrls };
}

/**
 * Local equivalent of the server's centralized single-reaction resolver.
 * Strictly actor-owned — never victim, never fallback/default, max 1 reaction per event.
 */
export function resolveLocalTrollReactions(
  events: GameEngineEvent[],
  players: Player[],
  mediaByColor: Record<PlayerColor, Record<TrollEventType, TrollMediaConfig>>
): TrollReactionPayload[] {
  const validSet = new Set<string>(TROLL_EVENT_ORDER);
  const playerMap = new Map(players.map((p) => [p.color, p]));
  const reactions: TrollReactionPayload[] = [];
  const seen = new Set<string>();

  for (const ev of events) {
    if (!validSet.has(ev.type)) continue;
    if (seen.has(ev.eventId)) continue;
    seen.add(ev.eventId);

    const cfg = mediaByColor[ev.actorColor]?.[ev.type as TrollEventType];
    if (!cfg || (!cfg.imageUrl && !cfg.audioUrl)) {
      continue;
    }
    const actor = playerMap.get(ev.actorColor);
    reactions.push({
      type: 'TROLL_EVENT',
      eventId: ev.eventId,
      eventType: ev.type as TrollEventType,
      actorId: ev.actorId,
      actorColor: ev.actorColor,
      actorNickname: actor?.nickname ?? ev.actorColor,
      imageUrl: cfg.imageUrl,
      audioUrl: cfg.audioUrl,
      durationMs: cfg.durationMs,
    });
  }

  return reactions;
}
