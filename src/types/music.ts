export const GENRES = [
  'Pop',
  'Classical',
  'Jazz',
  'Rock',
  'Electronic',
  'Lo-fi',
  'Cinematic',
] as const;

export type Genre = (typeof GENRES)[number];

export const MOODS = [
  'Happy',
  'Sad',
  'Relaxing',
  'Energetic',
  'Romantic',
  'Dramatic',
] as const;

export type Mood = (typeof MOODS)[number];

export const INSTRUMENTS = [
  'Piano',
  'Guitar',
  'Violin',
  'Drums',
  'Flute',
  'Synthesizer',
] as const;

export type Instrument = (typeof INSTRUMENTS)[number];

export const DURATIONS = [30, 60, 120] as const;

export type DurationOption = (typeof DURATIONS)[number];

export const VOCAL_PREFERENCES = ['Instrumental', 'With Vocals'] as const;

export type VocalPreference = (typeof VOCAL_PREFERENCES)[number];

export interface GenerateMusicRequest {
  prompt: string;
  genre: Genre;
  mood: Mood;
  instruments: Instrument[];
  duration: DurationOption;
  vocalPreference: VocalPreference;
}

export interface TrackRecord {
  id: string;
  title: string;
  prompt: string;
  genre: Genre;
  mood: Mood;
  instruments: Instrument[];
  durationSeconds: DurationOption;
  vocalPreference: VocalPreference;
  modelUsed: string;
  mimeType: string;
  fileSizeBytes: number;
  lyrics?: string;
  createdAt: string;
  audioUrl: string;
}

export interface GenerationProgressEvent {
  type: 'progress' | 'complete' | 'error';
  stage?: string;
  percent?: number;
  message?: string;
  track?: TrackRecord;
  code?: string;
}
