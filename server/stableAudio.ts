import type { GenerateMusicRequest } from '../src/types/music.js';

const STABLE_AUDIO_ENDPOINT =
  'https://api.stability.ai/v2beta/audio/stable-audio/text-to-audio';
const STABLE_AUDIO_RESULTS_BASE = 'https://api.stability.ai/v2beta/audio/results';
const STABLE_AUDIO_MODEL = 'stable-audio-3';

const REQUEST_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 3_000;
const MAX_POLL_ATTEMPTS = 60;

export class MusicGenerationError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'GENERATION_FAILED') {
    super(message);
    this.name = 'MusicGenerationError';
    this.status = status;
    this.code = code;
  }
}

export interface GeneratedAudioResult {
  audioBuffer: Buffer;
  mimeType: string;
  modelUsed: string;
  title: string;
}

export type ProgressCallback = (progress: {
  stage: string;
  percent: number;
  message: string;
}) => void;

export type ApiKeyStatus =
  | 'configured'
  | 'missing'
  | 'contains_whitespace'
  | 'placeholder_value'
  | 'aistudio_placeholder';

function normalizeStabilityApiKey(raw: string | undefined): string | null {
  if (typeof raw !== 'string') return null;

  let key = raw.trim();
  if (!key) return null;

  // Strip accidental surrounding quotes from .env or secret paste
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }

  // Strip accidental env var assignment prefix (e.g., "STABILITY_API_KEY=sk-...")
  if (/^STABILITY_API_KEY\s*=/i.test(key)) {
    key = key.replace(/^STABILITY_API_KEY\s*=\s*/i, '').trim();
    if (
      (key.startsWith('"') && key.endsWith('"')) ||
      (key.startsWith("'") && key.endsWith("'"))
    ) {
      key = key.slice(1, -1).trim();
    }
  }

  // Strip accidental "Authorization:" and/or "Bearer " prefix so we never send "Bearer Bearer <key>"
  if (/^authorization\s*:/i.test(key)) {
    key = key.replace(/^authorization\s*:\s*/i, '').trim();
  }
  if (/^bearer\s+/i.test(key)) {
    key = key.replace(/^bearer\s+/i, '').trim();
  }

  return key.length > 0 ? key : null;
}

function classifyInvalidKey(key: string): ApiKeyStatus {
  if (/\s/.test(key)) return 'contains_whitespace';
  const upper = key.toUpperCase();
  if (upper.startsWith('__AISTUDIO')) {
    return 'aistudio_placeholder';
  }
  if (
    upper === 'MY_STABILITY_API_KEY' ||
    upper === 'YOUR_STABILITY_API_KEY' ||
    upper === 'STABILITY_API_KEY'
  ) {
    return 'placeholder_value';
  }
  return 'configured';
}

export function getStabilityApiKeyStatus(): ApiKeyStatus {
  const normalized = normalizeStabilityApiKey(process.env.STABILITY_API_KEY);
  if (!normalized) return 'missing';
  return classifyInvalidKey(normalized);
}

export function isStabilityApiKeyConfigured(): boolean {
  return getStabilityApiKeyStatus() === 'configured';
}

function getApiKey(): string {
  const raw = process.env.STABILITY_API_KEY;
  if (raw === undefined || raw.trim().length === 0) {
    throw new MusicGenerationError(
      'Server configuration error: STABILITY_API_KEY is missing or empty. Set STABILITY_API_KEY in AI Studio Settings > Secrets (or in your local .env file).',
      503,
      'API_KEY_MISSING'
    );
  }

  const normalized = normalizeStabilityApiKey(raw);
  if (!normalized) {
    throw new MusicGenerationError(
      'Server configuration error: STABILITY_API_KEY is empty or whitespace-only.',
      503,
      'API_KEY_MISSING'
    );
  }

  const status = classifyInvalidKey(normalized);
  if (status === 'contains_whitespace') {
    throw new MusicGenerationError(
      'Server configuration error: STABILITY_API_KEY contains unexpected whitespace or line breaks. Re-paste your Stability AI key cleanly without spaces.',
      503,
      'API_KEY_MISCONFIGURED'
    );
  }
  if (status === 'aistudio_placeholder') {
    throw new MusicGenerationError(
      'Server configuration error: STABILITY_API_KEY has not been set to a real Stability AI key yet (AI Studio injected an unconfigured placeholder token). Add your actual Stability AI key in Settings > Secrets under STABILITY_API_KEY, or run locally with a .env file.',
      503,
      'API_KEY_MISSING'
    );
  }
  if (status === 'placeholder_value') {
    throw new MusicGenerationError(
      'Server configuration error: STABILITY_API_KEY is still set to a template placeholder string. Replace it with your actual Stability AI API key.',
      503,
      'API_KEY_MISCONFIGURED'
    );
  }

  return normalized;
}

export function buildStableAudioPrompt(input: GenerateMusicRequest): string {
  const styleNotes: string[] = [
    `${input.genre} style`,
    `${input.mood.toLowerCase()} mood`,
  ];

  if (input.instruments.length > 0) {
    styleNotes.push(`featuring ${input.instruments.join(', ').toLowerCase()}`);
  }

  if (input.vocalPreference === 'Instrumental') {
    styleNotes.push('instrumental only, no vocals');
  } else {
    styleNotes.push('with melodic vocals');
  }

  const combined = `${input.prompt.trim()}. Musical direction: ${styleNotes.join(', ')}.`;
  return combined.slice(0, 10000);
}

export function deriveTrackTitle(input: GenerateMusicRequest): string {
  const cleaned = input.prompt
    .trim()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\w\s,'-]/g, '')
    .trim();

  if (cleaned.length >= 4) {
    const words = cleaned.split(/\s+/).slice(0, 5);
    const candidate = words.join(' ');
    const title = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    return title.length > 48 ? `${title.slice(0, 45).trim()}...` : title;
  }

  return `${input.mood} ${input.genre} Session`;
}

function extractApiErrorMessage(rawBody: string, status: number): string {
  try {
    const parsed = JSON.parse(rawBody) as {
      message?: string;
      name?: string;
      errors?: string[];
      detail?: string;
    };
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
      return parsed.errors.join('; ');
    }
    if (parsed.message) return parsed.message;
    if (parsed.detail) return parsed.detail;
    if (parsed.name) return parsed.name;
  } catch {
    // Non-JSON response body
  }
  return rawBody.trim() || `Stability AI API returned HTTP ${status}.`;
}

function classifyStabilityHttpError(status: number, rawBody: string): MusicGenerationError {
  const detail = extractApiErrorMessage(rawBody, status);
  const normalized = detail.toUpperCase();

  if (status === 401) {
    return new MusicGenerationError(
      `Invalid or unauthorized STABILITY_API_KEY: ${detail}`,
      401,
      'API_KEY_INVALID'
    );
  }

  if (
    status === 402 ||
    normalized.includes('INSUFFICIENT') ||
    normalized.includes('CREDIT') ||
    normalized.includes('BALANCE') ||
    normalized.includes('PAYMENT')
  ) {
    return new MusicGenerationError(
      `Insufficient Stability AI credits to generate audio (Stable Audio 3 requires 8 credits per generation): ${detail}`,
      402,
      'INSUFFICIENT_CREDITS'
    );
  }

  if (
    status === 403 ||
    status === 422 ||
    normalized.includes('MODERATION') ||
    normalized.includes('CONTENT') ||
    normalized.includes('FLAGGED')
  ) {
    return new MusicGenerationError(
      `Prompt rejected by Stability AI content moderation or permissions: ${detail}`,
      status,
      'CONTENT_FILTERED'
    );
  }

  if (status === 404) {
    return new MusicGenerationError(
      `Stability AI resource or model (${STABLE_AUDIO_MODEL}) not found: ${detail}`,
      404,
      'MODEL_UNAVAILABLE'
    );
  }

  if (status === 429 || normalized.includes('RATE LIMIT')) {
    return new MusicGenerationError(
      `Stability AI rate limit exceeded. Please wait briefly and try again. (${detail})`,
      429,
      'RATE_LIMITED'
    );
  }

  if (status === 400 || status === 413) {
    return new MusicGenerationError(
      `Invalid Stable Audio request parameters: ${detail}`,
      400,
      'INVALID_REQUEST'
    );
  }

  return new MusicGenerationError(
    `Stability AI Stable Audio generation failed (HTTP ${status}): ${detail}`,
    status >= 500 ? 502 : status,
    'UPSTREAM_ERROR'
  );
}

function classifyRuntimeError(err: unknown): MusicGenerationError {
  if (err instanceof MusicGenerationError) {
    return err;
  }

  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown error';
  const normalized = message.toUpperCase();

  if (normalized.includes('ABORT') || normalized.includes('CANCELLED')) {
    return new MusicGenerationError('Music generation request was cancelled.', 499, 'ABORTED');
  }

  if (normalized.includes('TIMEOUT') || normalized.includes('TIMED OUT')) {
    return new MusicGenerationError(
      'Stability AI audio generation timed out. Try a shorter duration or retry.',
      504,
      'TIMEOUT'
    );
  }

  return new MusicGenerationError(
    `Network error while contacting Stability AI: ${message}`,
    502,
    'NETWORK_ERROR'
  );
}

async function parseAudioSuccessResponse(response: Response): Promise<{
  audioBuffer: Buffer;
  mimeType: string;
}> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    const json = (await response.json()) as {
      audio?: string;
      audio_base64?: string;
      mime_type?: string;
    };
    const b64 = json.audio || json.audio_base64;
    if (!b64) {
      throw new MusicGenerationError(
        'Stability AI returned a JSON response without audio data.',
        502,
        'EMPTY_AUDIO_RESPONSE'
      );
    }
    const audioBuffer = Buffer.from(b64, 'base64');
    if (audioBuffer.byteLength === 0) {
      throw new MusicGenerationError(
        'Stability AI returned empty base64 audio data.',
        502,
        'EMPTY_AUDIO_RESPONSE'
      );
    }
    return {
      audioBuffer,
      mimeType: json.mime_type || 'audio/mpeg',
    };
  }

  const arrayBuf = await response.arrayBuffer();
  const audioBuffer = Buffer.from(arrayBuf);
  if (audioBuffer.byteLength === 0) {
    throw new MusicGenerationError(
      'Stability AI returned an empty audio file.',
      502,
      'EMPTY_AUDIO_RESPONSE'
    );
  }

  return {
    audioBuffer,
    mimeType: contentType.includes('audio/') ? contentType.split(';')[0] : 'audio/mpeg',
  };
}

function makeCombinedSignal(abortSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return abortSignal ? AbortSignal.any([abortSignal, timeoutSignal]) : timeoutSignal;
}

export async function generateMusicWithStableAudio(
  input: GenerateMusicRequest,
  onProgress?: ProgressCallback,
  abortSignal?: AbortSignal
): Promise<GeneratedAudioResult> {
  const apiKey = getApiKey();
  const fullPrompt = buildStableAudioPrompt(input);

  // Send only officially supported Stable Audio 3 parameters
  const formData = new FormData();
  formData.append('prompt', fullPrompt);
  formData.append('model', STABLE_AUDIO_MODEL);
  formData.append('duration', String(input.duration));
  formData.append('output_format', 'mp3');

  onProgress?.({
    stage: 'connecting',
    percent: 15,
    message: 'Submitting composition request to Stability AI (stable-audio-3)...',
  });

  try {
    const initResponse = await fetch(STABLE_AUDIO_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'audio/*',
      },
      body: formData,
      signal: makeCombinedSignal(abortSignal),
    });

    // Synchronous completion (if API returns 200 OK directly with audio)
    if (initResponse.status === 200) {
      onProgress?.({
        stage: 'saving',
        percent: 92,
        message: 'Downloading generated MP3 audio...',
      });
      const parsed = await parseAudioSuccessResponse(initResponse);
      return {
        ...parsed,
        modelUsed: STABLE_AUDIO_MODEL,
        title: deriveTrackTitle(input),
      };
    }

    // Asynchronous task queued (standard 202 Accepted response)
    if (initResponse.status === 202) {
      const queued = (await initResponse.json()) as { id?: string };
      const generationId = queued.id?.trim();
      if (!generationId) {
        throw new MusicGenerationError(
          'Stability AI queued the audio job without returning a generation ID.',
          502,
          'UPSTREAM_ERROR'
        );
      }

      onProgress?.({
        stage: 'synthesizing',
        percent: 28,
        message: 'Generation queued. Synthesizing stereo MP3 with Stable Audio 3...',
      });

      const pollUrl = `${STABLE_AUDIO_RESULTS_BASE}/${encodeURIComponent(generationId)}`;

      for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt += 1) {
        if (abortSignal?.aborted) {
          throw new MusicGenerationError('Music generation request was cancelled.', 499, 'ABORTED');
        }

        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

        const pollResponse = await fetch(pollUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: 'audio/*',
          },
          signal: makeCombinedSignal(abortSignal),
        });

        if (pollResponse.status === 202) {
          const pct = Math.min(88, 30 + attempt * 3);
          onProgress?.({
            stage: 'streaming',
            percent: pct,
            message: 'Rendering stereo audio waveform on Stability AI...',
          });
          continue;
        }

        if (pollResponse.status === 200) {
          onProgress?.({
            stage: 'saving',
            percent: 94,
            message: 'Saving generated MP3 track to library...',
          });
          const parsed = await parseAudioSuccessResponse(pollResponse);
          return {
            ...parsed,
            modelUsed: STABLE_AUDIO_MODEL,
            title: deriveTrackTitle(input),
          };
        }

        const errBody = await pollResponse.text();
        throw classifyStabilityHttpError(pollResponse.status, errBody);
      }

      throw new MusicGenerationError(
        'Stability AI Stable Audio generation timed out while waiting for the audio result.',
        504,
        'TIMEOUT'
      );
    }

    const errBody = await initResponse.text();
    throw classifyStabilityHttpError(initResponse.status, errBody);
  } catch (error) {
    throw classifyRuntimeError(error);
  }
}
