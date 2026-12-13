import { randomUUID } from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  generateMusicWithStableAudio,
  getStabilityApiKeyStatus,
  isStabilityApiKeyConfigured,
  MusicGenerationError,
} from './server/stableAudio.js';
import {
  deleteTrack,
  extensionForMimeType,
  getTrackAudioInfo,
  listTracks,
  saveTrack,
} from './server/storage.js';
import {
  DURATIONS,
  GENRES,
  INSTRUMENTS,
  MOODS,
  VOCAL_PREFERENCES,
  type DurationOption,
  type GenerateMusicRequest,
  type Genre,
  type Instrument,
  type Mood,
  type VocalPreference,
} from './src/types/music.js';

dotenv.config({ path: ['.env.local', '.env'] });

const PORT = Number(process.env.PORT) || 3000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateGeneratePayload(body: unknown): GenerateMusicRequest {
  if (!body || typeof body !== 'object') {
    throw new MusicGenerationError('Request body must be a JSON object.', 400, 'INVALID_REQUEST');
  }

  const record = body as Record<string, unknown>;
  const prompt = typeof record.prompt === 'string' ? record.prompt.trim() : '';

  if (prompt.length < 3 || prompt.length > 600) {
    throw new MusicGenerationError(
      'Please enter a music description between 3 and 600 characters.',
      400,
      'INVALID_PROMPT'
    );
  }

  const genre = record.genre as Genre;
  if (!GENRES.includes(genre)) {
    throw new MusicGenerationError('Please select a valid music genre.', 400, 'INVALID_GENRE');
  }

  const mood = record.mood as Mood;
  if (!MOODS.includes(mood)) {
    throw new MusicGenerationError('Please select a valid mood.', 400, 'INVALID_MOOD');
  }

  if (!Array.isArray(record.instruments) || record.instruments.length === 0) {
    throw new MusicGenerationError(
      'Please select at least one instrument.',
      400,
      'INVALID_INSTRUMENTS'
    );
  }

  const instruments = Array.from(new Set(record.instruments)).filter((item): item is Instrument =>
    INSTRUMENTS.includes(item as Instrument)
  );
  if (instruments.length === 0) {
    throw new MusicGenerationError(
      'Please select valid instruments.',
      400,
      'INVALID_INSTRUMENTS'
    );
  }

  const duration = Number(record.duration) as DurationOption;
  if (!DURATIONS.includes(duration)) {
    throw new MusicGenerationError(
      'Duration must be 30, 60, or 120 seconds.',
      400,
      'INVALID_DURATION'
    );
  }

  const vocalPreference = record.vocalPreference as VocalPreference;
  if (!VOCAL_PREFERENCES.includes(vocalPreference)) {
    throw new MusicGenerationError(
      'Please choose Instrumental or With Vocals.',
      400,
      'INVALID_VOCAL_PREFERENCE'
    );
  }

  return {
    prompt,
    genre,
    mood,
    instruments,
    duration,
    vocalPreference,
  };
}

function sanitizeDownloadName(title: string, ext: string): string {
  const safeBase =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'melodyai-track';
  return `${safeBase}.${ext}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      provider: 'stability-ai',
      model: 'stable-audio-3',
      apiKeyConfigured: isStabilityApiKeyConfigured(),
      apiKeyStatus: getStabilityApiKeyStatus(),
    });
  });

  app.get('/api/tracks', async (_req, res) => {
    try {
      const tracks = await listTracks();
      res.json({ tracks });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load saved tracks.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/music/generate', async (req, res) => {
    const wantsStream =
      req.query.stream === '1' || req.headers.accept?.includes('text/event-stream');

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const sendSseEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const validated = validateGeneratePayload(req.body);

      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        sendSseEvent({
          type: 'progress',
          stage: 'preparing',
          percent: 8,
          message: 'Validating parameters and preparing musical prompt...',
        });
      }

      const generated = await generateMusicWithStableAudio(
        validated,
        (progress) => {
          if (wantsStream) {
            sendSseEvent({ type: 'progress', ...progress });
          }
        },
        abortController.signal
      );

      const track = await saveTrack(
        {
          id: randomUUID(),
          title: generated.title,
          prompt: validated.prompt,
          genre: validated.genre,
          mood: validated.mood,
          instruments: validated.instruments,
          durationSeconds: validated.duration,
          vocalPreference: validated.vocalPreference,
          modelUsed: generated.modelUsed,
          mimeType: generated.mimeType,
          createdAt: new Date().toISOString(),
        },
        generated.audioBuffer
      );

      if (wantsStream) {
        sendSseEvent({
          type: 'complete',
          percent: 100,
          message: 'Track generated successfully.',
          track,
        });
        res.end();
      } else {
        res.status(201).json({ track });
      }
    } catch (error) {
      const status = error instanceof MusicGenerationError ? error.status : 500;
      const code = error instanceof MusicGenerationError ? error.code : 'INTERNAL_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while generating music.';

      if (wantsStream) {
        if (!res.headersSent) {
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
        }
        sendSseEvent({
          type: 'error',
          message,
          code,
        });
        res.end();
      } else {
        res.status(status).json({ error: message, code });
      }
    }
  });

  app.get('/api/tracks/:id/audio', async (req, res) => {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid track ID.' });
      return;
    }

    try {
      const info = await getTrackAudioInfo(id);
      if (!info) {
        res.status(404).json({ error: 'Audio track not found.' });
        return;
      }

      const stat = await fsp.stat(info.audioPath);
      const totalSize = stat.size;
      const ext = extensionForMimeType(info.track.mimeType);
      const downloadName = sanitizeDownloadName(info.track.title, ext);

      res.setHeader('Content-Type', info.track.mimeType || 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');

      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      } else {
        res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
      }

      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
        if (!match) {
          res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
          return;
        }

        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Number.parseInt(match[2], 10) : totalSize - 1;

        if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= totalSize) {
          res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
          return;
        }

        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', end - start + 1);
        fs.createReadStream(info.audioPath, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Length', totalSize);
      fs.createReadStream(info.audioPath).pipe(res);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to stream audio track.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/tracks/:id', async (req, res) => {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid track ID.' });
      return;
    }

    try {
      const deleted = await deleteTrack(id);
      if (!deleted) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to delete track.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MelodyAI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MelodyAI server:', err);
  process.exit(1);
});
