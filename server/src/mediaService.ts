import { Readable } from 'node:stream';
import { ObjectId } from 'mongodb';
import type { GameEngineEvent, TrollEventType } from '../../src/engine/types.ts';
import { getMediaBucket, getPlayerMediaCollection } from './db.ts';
import { RoomError } from './roomService.ts';
import {
  TROLL_EVENT_TYPES,
  type PublicPlayerMediaConfig,
  type StoredPlayerMedia,
  type StoredRoomPlayer,
  type TrollReactionPayload,
} from './types.ts';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_AUDIO_DURATION_MS = 5000; // Strict 5.0s PRD cap

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'application/ogg',
  'audio/webm',
]);

const TROLL_EVENT_SET = new Set<string>(TROLL_EVENT_TYPES);

export function isValidTrollEventType(raw: string): raw is TrollEventType {
  return TROLL_EVENT_SET.has(raw);
}

/**
 * Lightweight magic-byte sniffing to reject disguised executables/files
 * even when the client claims a valid MIME type.
 */
function sniffImageMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  if (buf.subarray(0, 6).toString('ascii').startsWith('GIF8')) return 'image/gif';
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function sniffAudioMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // WAV: RIFF....WAVE
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return 'audio/wav';
  }
  // OGG: OggS
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
  // WebM/Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'audio/webm';
  }
  // MP3: ID3 tag or MPEG frame sync
  if (buf.subarray(0, 3).toString('ascii') === 'ID3') return 'audio/mpeg';
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'audio/mpeg';
  return null;
}

function toPublicConfig(doc: StoredPlayerMedia): PublicPlayerMediaConfig {
  const imageUrl = doc.imageFileId ? `/api/media/${doc.imageFileId}` : null;
  const audioUrl = doc.audioFileId ? `/api/media/${doc.audioFileId}` : null;
  // Display duration matches audio duration (clamped nicely) or 3.5s for image-only memes
  const durationMs = audioUrl
    ? Math.max(1800, Math.min(MAX_AUDIO_DURATION_MS + 400, doc.audioDurationMs ?? 3500))
    : 3500;

  return {
    eventType: doc.eventType,
    imageUrl,
    imageName: doc.imageName,
    audioUrl,
    audioName: doc.audioName,
    audioDurationMs: doc.audioDurationMs,
    durationMs,
  };
}

async function deleteGridFsFileSafe(fileId: string | null): Promise<void> {
  if (!fileId) return;
  try {
    const bucket = getMediaBucket();
    await bucket.delete(new ObjectId(fileId));
  } catch {
    // Already removed or invalid id — safe to ignore
  }
}

async function storeBufferInGridFs(params: {
  buffer: Buffer;
  filename: string;
  contentType: string;
  metadata: Record<string, unknown>;
}): Promise<string> {
  const bucket = getMediaBucket();
  return new Promise<string>((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(params.filename, {
      metadata: {
        ...params.metadata,
        contentType: params.contentType,
      },
    });

    Readable.from(params.buffer)
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => {
        resolve(uploadStream.id.toString());
      });
  });
}

export async function getPlayerMediaConfigs(
  roomCode: string,
  playerId: string
): Promise<PublicPlayerMediaConfig[]> {
  const col = getPlayerMediaCollection();
  const docs = await col.find({ roomCode, playerId }).toArray();
  const byEvent = new Map(docs.map((d) => [d.eventType, d]));

  return TROLL_EVENT_TYPES.map((eventType) => {
    const doc = byEvent.get(eventType);
    if (doc) return toPublicConfig(doc);
    return {
      eventType,
      imageUrl: null,
      imageName: null,
      audioUrl: null,
      audioName: null,
      audioDurationMs: null,
      durationMs: 3500,
    };
  });
}

export async function getRoomMediaSummary(
  roomCode: string
): Promise<{
  byPlayer: Record<string, number>;
  preloadUrls: string[];
}> {
  const col = getPlayerMediaCollection();
  const docs = await col.find({ roomCode }).toArray();
  const byPlayer: Record<string, number> = {};
  const preloadUrls: string[] = [];

  for (const doc of docs) {
    if (doc.imageFileId || doc.audioFileId) {
      byPlayer[doc.playerId] = (byPlayer[doc.playerId] ?? 0) + 1;
    }
    if (doc.imageFileId) preloadUrls.push(`/api/media/${doc.imageFileId}`);
    if (doc.audioFileId) preloadUrls.push(`/api/media/${doc.audioFileId}`);
  }

  return { byPlayer, preloadUrls };
}

export async function upsertPlayerMediaSlot(params: {
  roomCode: string;
  playerId: string;
  eventType: TrollEventType;
  kind: 'image' | 'audio';
  buffer: Buffer;
  originalName: string;
  claimedMime: string;
  durationMs?: number;
}): Promise<PublicPlayerMediaConfig> {
  const { roomCode, playerId, eventType, kind, buffer, originalName, claimedMime } = params;

  let verifiedMime: string | null = null;
  if (kind === 'image') {
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new RoomError('Image/GIF must be 4 MB or smaller.', 413);
    }
    if (!ALLOWED_IMAGE_TYPES.has(claimedMime)) {
      throw new RoomError('Only JPG, PNG, WebP, or GIF images are allowed.', 400);
    }
    verifiedMime = sniffImageMime(buffer);
    if (!verifiedMime) {
      throw new RoomError('File content does not match a valid image/GIF.', 400);
    }
  } else {
    if (buffer.length > MAX_AUDIO_BYTES) {
      throw new RoomError('Audio file must be 2 MB or smaller.', 413);
    }
    if (!ALLOWED_AUDIO_TYPES.has(claimedMime)) {
      throw new RoomError('Only MP3, WAV, OGG, or WebM audio files are allowed.', 400);
    }
    verifiedMime = sniffAudioMime(buffer);
    if (!verifiedMime) {
      throw new RoomError('File content does not match a valid audio clip.', 400);
    }
    const dur = Number(params.durationMs);
    if (!Number.isFinite(dur) || dur <= 0) {
      throw new RoomError('Could not verify audio duration. Please choose another clip.', 400);
    }
    if (dur > MAX_AUDIO_DURATION_MS + 120) {
      throw new RoomError(
        `Audio is ${(dur / 1000).toFixed(1)}s long — max allowed is 5.0 seconds.`,
        400
      );
    }
  }

  const col = getPlayerMediaCollection();
  const existing = await col.findOne({ roomCode, playerId, eventType });
  const safeName = originalName.replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 60) || `${kind}_file`;

  const newFileId = await storeBufferInGridFs({
    buffer,
    filename: safeName,
    contentType: verifiedMime,
    metadata: { roomCode, playerId, eventType, kind },
  });

  const now = new Date();
  const nextDoc: StoredPlayerMedia = existing
    ? { ...existing, updatedAt: now }
    : {
        roomCode,
        playerId,
        eventType,
        imageFileId: null,
        imageContentType: null,
        imageName: null,
        audioFileId: null,
        audioContentType: null,
        audioName: null,
        audioDurationMs: null,
        updatedAt: now,
      };

  const oldFileToDelete = kind === 'image' ? nextDoc.imageFileId : nextDoc.audioFileId;

  if (kind === 'image') {
    nextDoc.imageFileId = newFileId;
    nextDoc.imageContentType = verifiedMime;
    nextDoc.imageName = safeName;
  } else {
    nextDoc.audioFileId = newFileId;
    nextDoc.audioContentType = verifiedMime;
    nextDoc.audioName = safeName;
    nextDoc.audioDurationMs = Math.min(
      MAX_AUDIO_DURATION_MS,
      Math.max(100, Math.round(Number(params.durationMs)))
    );
  }

  await col.updateOne(
    { roomCode, playerId, eventType },
    {
      $set: {
        imageFileId: nextDoc.imageFileId,
        imageContentType: nextDoc.imageContentType,
        imageName: nextDoc.imageName,
        audioFileId: nextDoc.audioFileId,
        audioContentType: nextDoc.audioContentType,
        audioName: nextDoc.audioName,
        audioDurationMs: nextDoc.audioDurationMs,
        updatedAt: now,
      },
    },
    { upsert: true }
  );

  // Clean up replaced blob asynchronously
  if (oldFileToDelete) {
    await deleteGridFsFileSafe(oldFileToDelete);
  }

  return toPublicConfig(nextDoc);
}

export async function removePlayerMediaSlot(params: {
  roomCode: string;
  playerId: string;
  eventType: TrollEventType;
  kind: 'image' | 'audio' | 'all';
}): Promise<PublicPlayerMediaConfig> {
  const col = getPlayerMediaCollection();
  const existing = await col.findOne({
    roomCode: params.roomCode,
    playerId: params.playerId,
    eventType: params.eventType,
  });

  if (!existing) {
    return {
      eventType: params.eventType,
      imageUrl: null,
      imageName: null,
      audioUrl: null,
      audioName: null,
      audioDurationMs: null,
      durationMs: 3500,
    };
  }

  const nextDoc: StoredPlayerMedia = { ...existing, updatedAt: new Date() };
  if (params.kind === 'image' || params.kind === 'all') {
    await deleteGridFsFileSafe(existing.imageFileId);
    nextDoc.imageFileId = null;
    nextDoc.imageContentType = null;
    nextDoc.imageName = null;
  }
  if (params.kind === 'audio' || params.kind === 'all') {
    await deleteGridFsFileSafe(existing.audioFileId);
    nextDoc.audioFileId = null;
    nextDoc.audioContentType = null;
    nextDoc.audioName = null;
    nextDoc.audioDurationMs = null;
  }

  if (!nextDoc.imageFileId && !nextDoc.audioFileId) {
    await col.deleteOne({
      roomCode: params.roomCode,
      playerId: params.playerId,
      eventType: params.eventType,
    });
  } else {
    await col.updateOne(
      {
        roomCode: params.roomCode,
        playerId: params.playerId,
        eventType: params.eventType,
      },
      {
        $set: {
          imageFileId: nextDoc.imageFileId,
          imageContentType: nextDoc.imageContentType,
          imageName: nextDoc.imageName,
          audioFileId: nextDoc.audioFileId,
          audioContentType: nextDoc.audioContentType,
          audioName: nextDoc.audioName,
          audioDurationMs: nextDoc.audioDurationMs,
          updatedAt: nextDoc.updatedAt,
        },
      }
    );
  }

  return toPublicConfig(nextDoc);
}

/**
 * Deletes every GridFS blob and config belonging to a room when the room closes.
 */
export async function deleteAllRoomMedia(roomCode: string): Promise<void> {
  const col = getPlayerMediaCollection();
  const docs = await col.find({ roomCode }).toArray();
  for (const doc of docs) {
    await deleteGridFsFileSafe(doc.imageFileId);
    await deleteGridFsFileSafe(doc.audioFileId);
  }
  await col.deleteMany({ roomCode });
}

/**
 * CENTRALIZED SINGLE-REACTION RESOLVER (PRD Section 4 & 5):
 * - WHOEVER PERFORMS THE ACTION OWNS THE REACTION.
 * - Never looks up victims.
 * - Never emits a fallback/default reaction when the actor's slot is empty.
 * - Emits strictly AT MOST ONE TrollReactionPayload per canonical event.
 */
export async function resolveTrollReactions(
  roomCode: string,
  events: GameEngineEvent[],
  players: StoredRoomPlayer[]
): Promise<TrollReactionPayload[]> {
  const canonicalEvents = events.filter((ev) => isValidTrollEventType(ev.type));
  if (canonicalEvents.length === 0) return [];

  const col = getPlayerMediaCollection();
  const actorIds = Array.from(new Set(canonicalEvents.map((ev) => ev.actorId)));
  const docs = await col
    .find({
      roomCode,
      playerId: { $in: actorIds },
    })
    .toArray();

  const mediaMap = new Map<string, StoredPlayerMedia>();
  for (const doc of docs) {
    mediaMap.set(`${doc.playerId}:${doc.eventType}`, doc);
  }

  const playerMap = new Map(players.map((p) => [p.playerId, p]));
  const reactions: TrollReactionPayload[] = [];
  const seenEventIds = new Set<string>();

  for (const ev of canonicalEvents) {
    if (seenEventIds.has(ev.eventId)) continue;
    seenEventIds.add(ev.eventId);

    // Strictly actor-owned lookup — never victim!
    const config = mediaMap.get(`${ev.actorId}:${ev.type}`);
    if (!config || (!config.imageFileId && !config.audioFileId)) {
      continue;
    }

    const actor = playerMap.get(ev.actorId);
    const pub = toPublicConfig(config);

    reactions.push({
      type: 'TROLL_EVENT',
      eventId: ev.eventId,
      roomCode,
      eventType: ev.type as TrollEventType,
      actorId: ev.actorId,
      actorColor: ev.actorColor,
      actorNickname: actor?.nickname ?? ev.actorColor,
      imageUrl: pub.imageUrl,
      audioUrl: pub.audioUrl,
      durationMs: pub.durationMs,
    });
  }

  return reactions;
}

export async function getGridFsFileInfo(fileIdRaw: string) {
  if (!ObjectId.isValid(fileIdRaw)) return null;
  const _id = new ObjectId(fileIdRaw);
  const bucket = getMediaBucket();
  const files = await bucket.find({ _id }).limit(1).toArray();
  return files[0] ?? null;
}
