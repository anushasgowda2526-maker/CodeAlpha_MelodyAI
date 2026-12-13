import type {
  GenerateMusicRequest,
  GenerationProgressEvent,
  TrackRecord,
} from '../types/music';

export interface ApiHealthStatus {
  ok: boolean;
  apiKeyConfigured: boolean;
}

export async function fetchHealthStatus(): Promise<ApiHealthStatus> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error('Unable to reach MelodyAI backend service.');
  }
  return response.json();
}

export async function fetchTracks(): Promise<TrackRecord[]> {
  const response = await fetch('/api/tracks');
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Failed to load your saved tracks.');
  }
  return Array.isArray(data.tracks) ? data.tracks : [];
}

export async function deleteTrackById(id: string): Promise<void> {
  const response = await fetch(`/api/tracks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Failed to delete track.');
  }
}

export async function generateMusicStream(
  payload: GenerateMusicRequest,
  onProgress: (event: GenerationProgressEvent) => void,
  signal?: AbortSignal
): Promise<TrackRecord> {
  const response = await fetch('/api/music/generate?stream=1', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error || `Music generation request failed (HTTP ${response.status}).`
    );
  }

  if (!response.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let generatedTrack: TrackRecord | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const lines = part.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;

        let event: GenerationProgressEvent;
        try {
          event = JSON.parse(jsonStr) as GenerationProgressEvent;
        } catch {
          continue;
        }

        if (event.type === 'progress') {
          onProgress(event);
        } else if (event.type === 'error') {
          throw new Error(event.message || 'AI music generation failed.');
        } else if (event.type === 'complete' && event.track) {
          onProgress(event);
          generatedTrack = event.track;
        }
      }
    }
  }

  if (!generatedTrack) {
    throw new Error('The AI service ended the stream without returning a generated track.');
  }

  return generatedTrack;
}
