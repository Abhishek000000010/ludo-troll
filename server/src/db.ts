import { GridFSBucket, MongoClient, type Collection, type Db } from 'mongodb';
import type { RoomDocument, StoredGameEvent, StoredPlayerMedia } from './types.ts';

let client: MongoClient | null = null;
let db: Db | null = null;
let mediaBucket: GridFSBucket | null = null;
let connected = false;

export async function connectToDatabase(uri: string, dbName: string): Promise<Db> {
  if (db && connected) {
    return db;
  }

  client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  });

  await client.connect();
  await client.db(dbName).command({ ping: 1 });

  db = client.db(dbName);
  mediaBucket = new GridFSBucket(db, { bucketName: 'troll_media' });
  connected = true;

  // Ensure indexes for fast lookups and automatic cleanup of abandoned rooms (24h).
  const rooms = db.collection<RoomDocument>('rooms');
  await rooms.createIndex({ roomCode: 1 }, { unique: true });
  await rooms.createIndex({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });

  const events = db.collection<StoredGameEvent>('game_events');
  await events.createIndex({ roomCode: 1, timestamp: -1 });
  await events.createIndex({ eventId: 1 }, { unique: true });
  await events.createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });

  const playerMedia = db.collection<StoredPlayerMedia>('player_media');
  await playerMedia.createIndex(
    { roomCode: 1, playerId: 1, eventType: 1 },
    { unique: true }
  );
  await playerMedia.createIndex({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 2 });

  return db;
}

export function getMediaBucket(): GridFSBucket {
  if (!mediaBucket) {
    throw new Error('MongoDB GridFS bucket is not initialized.');
  }
  return mediaBucket;
}

export function getPlayerMediaCollection(): Collection<StoredPlayerMedia> {
  if (!db) {
    throw new Error('MongoDB is not connected.');
  }
  return db.collection<StoredPlayerMedia>('player_media');
}

export function isDbConnected(): boolean {
  return connected && db !== null;
}

export function getRoomsCollection(): Collection<RoomDocument> {
  if (!db) {
    throw new Error('MongoDB is not connected.');
  }
  return db.collection<RoomDocument>('rooms');
}

export function getEventsCollection(): Collection<StoredGameEvent> {
  if (!db) {
    throw new Error('MongoDB is not connected.');
  }
  return db.collection<StoredGameEvent>('game_events');
}

export async function closeDatabase(): Promise<void> {
  if (client) {
    await client.close();
  }
  client = null;
  db = null;
  mediaBucket = null;
  connected = false;
}
