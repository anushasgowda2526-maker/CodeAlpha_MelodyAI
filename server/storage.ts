import fs from 'fs/promises';
import path from 'path';
import type { TrackRecord } from '../src/types/music.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUDIO_DIR = path.resolve(DATA_DIR, 'audio');
const INDEX_FILE = path.resolve(DATA_DIR, 'tracks.json');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let writeQueue: Promise<void> = Promise.resolve();

async function ensureStorage(): Promise<void> {
  await fs.mkdir(AUDIO_DIR, { recursive: true });
  try {
    await fs.access(INDEX_FILE);
  } catch {
    await fs.writeFile(INDEX_FILE, '[]', 'utf-8');
  }
}

function assertValidTrackId(id: string): void {
  if (!UUID_REGEX.test(id)) {
    throw new Error('Invalid track identifier');
  }
}

export function extensionForMimeType(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('flac')) return 'flac';
  if (lower.includes('aac') || lower.includes('mp4')) return 'm4a';
  return 'mp3';
}

function resolveAudioPath(filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(AUDIO_DIR, safeName);
  if (!resolved.startsWith(AUDIO_DIR + path.sep)) {
    throw new Error('Invalid audio file path');
  }
  return resolved;
}

interface StoredTrackEntry extends TrackRecord {
  fileName: string;
}

async function readIndex(): Promise<StoredTrackEntry[]> {
  await ensureStorage();
  try {
    const raw = await fs.readFile(INDEX_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeIndex(entries: StoredTrackEntry[]): Promise<void> {
  await ensureStorage();
  const tempFile = path.resolve(DATA_DIR, `tracks.${Date.now()}.tmp.json`);
  await fs.writeFile(tempFile, JSON.stringify(entries, null, 2), 'utf-8');
  await fs.rename(tempFile, INDEX_FILE);
}

function toPublicTrack(entry: StoredTrackEntry): TrackRecord {
  const { fileName: _ignored, ...track } = entry;
  return track;
}

export async function listTracks(): Promise<TrackRecord[]> {
  const entries = await readIndex();
  return entries
    .map(toPublicTrack)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function saveTrack(
  meta: Omit<TrackRecord, 'audioUrl' | 'fileSizeBytes'>,
  audioBuffer: Buffer
): Promise<TrackRecord> {
  assertValidTrackId(meta.id);
  await ensureStorage();

  const ext = extensionForMimeType(meta.mimeType);
  const fileName = `${meta.id}.${ext}`;
  const audioPath = resolveAudioPath(fileName);

  await fs.writeFile(audioPath, audioBuffer);

  const entry: StoredTrackEntry = {
    ...meta,
    fileSizeBytes: audioBuffer.byteLength,
    audioUrl: `/api/tracks/${meta.id}/audio`,
    fileName,
  };

  writeQueue = writeQueue.then(async () => {
    const current = await readIndex();
    current.unshift(entry);
    await writeIndex(current);
  });
  await writeQueue;

  return toPublicTrack(entry);
}

export async function getTrackAudioInfo(
  id: string
): Promise<{ track: TrackRecord; audioPath: string; fileName: string } | null> {
  assertValidTrackId(id);
  const entries = await readIndex();
  const found = entries.find((item) => item.id === id);
  if (!found) return null;

  const audioPath = resolveAudioPath(found.fileName);
  try {
    await fs.access(audioPath);
  } catch {
    return null;
  }

  return {
    track: toPublicTrack(found),
    audioPath,
    fileName: found.fileName,
  };
}

export async function deleteTrack(id: string): Promise<boolean> {
  assertValidTrackId(id);
  let removedEntry: StoredTrackEntry | undefined;

  writeQueue = writeQueue.then(async () => {
    const entries = await readIndex();
    const index = entries.findIndex((item) => item.id === id);
    if (index === -1) return;
    [removedEntry] = entries.splice(index, 1);
    await writeIndex(entries);
  });
  await writeQueue;

  if (!removedEntry) {
    return false;
  }

  const audioPath = resolveAudioPath(removedEntry.fileName);
  try {
    await fs.unlink(audioPath);
  } catch {
    // Ignore if file was already removed from disk
  }

  return true;
}
