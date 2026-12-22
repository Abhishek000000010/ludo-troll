import { io, type Socket } from 'socket.io-client';
import type { PlayerColor, TrollEventType } from '../engine/types';
import type {
  OnlineSession,
  PublicRoomSnapshot,
  RoomMediaSummary,
  TrollMediaConfig,
} from '../types/app';

const SESSION_STORAGE_KEY = 'ludo_kalesh_online_session';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.hostname) {
    const { protocol, hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return `http://${hostname}:4000`;
    }
    return `${protocol}//${hostname}:4000`;
  }
  return 'http://localhost:4000';
}

export function saveOnlineSession(session: OnlineSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadOnlineSession(): OnlineSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OnlineSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.sessionToken === 'string' &&
      typeof parsed.nickname === 'string'
    ) {
      return parsed as OnlineSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOnlineSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status}).`);
  }
  return body;
}

export async function createOnlineRoom(params: {
  nickname: string;
  preferredColor: PlayerColor;
  maxPlayers: 2 | 3 | 4;
  fairStartDice: boolean;
}): Promise<{ room: PublicRoomSnapshot; playerId: string; sessionToken: string }> {
  return requestJson('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function joinOnlineRoom(params: {
  roomCode: string;
  nickname: string;
  preferredColor: PlayerColor;
  sessionToken?: string;
}): Promise<{ room: PublicRoomSnapshot; playerId: string; sessionToken: string }> {
  return requestJson('/api/rooms/join', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchRoomSnapshot(
  roomCode: string
): Promise<{ room: PublicRoomSnapshot }> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomCode)}`);
}

export function createRoomSocket(): Socket {
  return io(getApiBaseUrl(), {
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 800,
    transports: ['websocket', 'polling'],
  });
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) {
    return url;
  }
  return `${getApiBaseUrl()}${url.startsWith('/') ? '' : '/'}${url}`;
}

export async function fetchRoomMediaSummary(roomCode: string): Promise<RoomMediaSummary> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomCode)}/media/summary`);
}

export async function fetchMyMediaConfigs(
  roomCode: string,
  sessionToken: string
): Promise<{ configs: TrollMediaConfig[] }> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomCode)}/media/me`, {
    headers: { 'x-session-token': sessionToken },
  });
}

export async function uploadRoomMediaSlot(params: {
  roomCode: string;
  sessionToken: string;
  eventType: TrollEventType;
  kind: 'image' | 'audio';
  file: File;
  durationMs?: number;
}): Promise<{ config: TrollMediaConfig; summary: RoomMediaSummary }> {
  const formData = new FormData();
  formData.append('file', params.file);
  if (typeof params.durationMs === 'number') {
    formData.append('durationMs', String(Math.round(params.durationMs)));
  }

  const res = await fetch(
    `${getApiBaseUrl()}/api/rooms/${encodeURIComponent(params.roomCode)}/media/${
      params.eventType
    }/${params.kind}`,
    {
      method: 'POST',
      headers: { 'x-session-token': params.sessionToken },
      body: formData,
    }
  );
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    config: TrollMediaConfig;
    summary: RoomMediaSummary;
  };
  if (!res.ok) {
    throw new Error(body.error || `Upload failed (${res.status}).`);
  }
  return body;
}

export async function deleteRoomMediaSlot(params: {
  roomCode: string;
  sessionToken: string;
  eventType: TrollEventType;
  kind: 'image' | 'audio' | 'all';
}): Promise<{ config: TrollMediaConfig; summary: RoomMediaSummary }> {
  return requestJson(
    `/api/rooms/${encodeURIComponent(params.roomCode)}/media/${params.eventType}/${params.kind}`,
    {
      method: 'DELETE',
      headers: { 'x-session-token': params.sessionToken },
    }
  );
}
