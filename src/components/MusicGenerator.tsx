import type { RefObject } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw, X } from 'lucide-react';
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
} from '../types/music';

interface MusicGeneratorProps {
  formState: GenerateMusicRequest;
  onChange: (next: GenerateMusicRequest) => void;
  onGenerate: () => void;
  onCancel: () => void;
  isGenerating: boolean;
  progressPercent: number;
  progressMessage: string;
  errorMessage: string | null;
  onDismissError: () => void;
  promptInputRef: RefObject<HTMLTextAreaElement | null>;
}

interface PromptPreset {
  label: string;
  values: GenerateMusicRequest;
}

const PROMPT_PRESETS: PromptPreset[] = [
  {
    label: 'Midnight Lo-fi Beat',
    values: {
      prompt:
        'Warm dusty electric piano chords over vinyl crackle, soft mellow bassline, and relaxed late-night study groove.',
      genre: 'Lo-fi',
      mood: 'Relaxing',
      instruments: ['Piano', 'Drums', 'Synthesizer'],
      duration: 30,
      vocalPreference: 'Instrumental',
    },
  },
  {
    label: 'Cinematic Sunrise',
    values: {
      prompt:
        'Sweeping strings building gradually with resonant piano arpeggios and deep orchestral percussion into an inspiring climax.',
      genre: 'Cinematic',
      mood: 'Dramatic',
      instruments: ['Violin', 'Piano', 'Drums'],
      duration: 60,
      vocalPreference: 'Instrumental',
    },
  },
  {
    label: 'Neon Synth Pop',
    values: {
      prompt:
        'Upbeat modern synth-pop anthem with shimmering analog arpeggios, crisp electronic drums, and uplifting chorus melodies.',
      genre: 'Pop',
      mood: 'Energetic',
      instruments: ['Synthesizer', 'Drums', 'Guitar'],
      duration: 30,
      vocalPreference: 'With Vocals',
    },
  },
];

export function MusicGenerator({
  formState,
  onChange,
  onGenerate,
  onCancel,
  isGenerating,
  progressPercent,
  progressMessage,
  errorMessage,
  onDismissError,
  promptInputRef,
}: MusicGeneratorProps) {
  const updateField = <K extends keyof GenerateMusicRequest>(
    key: K,
    value: GenerateMusicRequest[K]
  ) => {
    onChange({ ...formState, [key]: value });
  };

  const toggleInstrument = (instrument: Instrument) => {
    const exists = formState.instruments.includes(instrument);
    if (exists) {
      if (formState.instruments.length === 1) return;
      updateField(
        'instruments',
        formState.instruments.filter((item) => item !== instrument)
      );
    } else {
      updateField('instruments', [...formState.instruments, instrument]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate();
  };

  return (
    <section
      id="studio"
      aria-labelledby="studio-heading"
      className="rounded-xl border border-white/[0.08] bg-[#0F1424] p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <h2
            id="studio-heading"
            className="font-display text-xl font-semibold tracking-tight text-slate-50"
          >
            Composition Studio
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Configure your prompt, instrumentation, and length for AI synthesis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 mr-1">Quick fill:</span>
          {PROMPT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGenerating}
              onClick={() => onChange(preset.values)}
              className="px-2.5 py-1 text-xs font-medium text-slate-300 bg-[#151B2E] hover:bg-indigo-500/15 hover:text-indigo-200 border border-white/[0.08] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* Text Prompt */}
        <div>
          <div className="flex items-center justify-between gap-4 mb-2">
            <label
              htmlFor="music-prompt"
              className="text-sm font-medium text-slate-200"
            >
              Describe the music you want
            </label>
            <span className="font-mono-tabular text-xs text-slate-400">
              {formState.prompt.length} / 600
            </span>
          </div>
          <textarea
            ref={promptInputRef}
            id="music-prompt"
            rows={3}
            maxLength={600}
            required
            disabled={isGenerating}
            value={formState.prompt}
            onChange={(e) => updateField('prompt', e.target.value)}
            placeholder="Example: A warm ambient piano piece with soft strings, gentle rain texture, and a hopeful acoustic progression..."
            className="w-full rounded-lg border border-white/[0.1] bg-[#080B14] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-60 resize-y"
          />
        </div>

        {/* Genre */}
        <div>
          <span className="block text-sm font-medium text-slate-200 mb-2.5">
            Genre
          </span>
          <div
            role="radiogroup"
            aria-label="Music genre"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
          >
            {GENRES.map((genre: Genre) => {
              const active = formState.genre === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isGenerating}
                  onClick={() => updateField('genre', genre)}
                  className={`min-h-[40px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${
                    active
                      ? 'border-indigo-500 bg-indigo-600/20 text-white'
                      : 'border-white/[0.08] bg-[#151B2E]/70 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mood */}
        <div>
          <span className="block text-sm font-medium text-slate-200 mb-2.5">
            Mood
          </span>
          <div
            role="radiogroup"
            aria-label="Music mood"
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
          >
            {MOODS.map((mood: Mood) => {
              const active = formState.mood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isGenerating}
                  onClick={() => updateField('mood', mood)}
                  className={`min-h-[40px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${
                    active
                      ? 'border-violet-500 bg-violet-600/20 text-white'
                      : 'border-white/[0.08] bg-[#151B2E]/70 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        {/* Instruments */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2.5">
            <span className="text-sm font-medium text-slate-200">
              Instruments
            </span>
            <span className="text-xs text-slate-400">
              Select one or more ({formState.instruments.length} active)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {INSTRUMENTS.map((instrument: Instrument) => {
              const selected = formState.instruments.includes(instrument);
              return (
                <button
                  key={instrument}
                  type="button"
                  aria-pressed={selected}
                  disabled={isGenerating}
                  onClick={() => toggleInstrument(instrument)}
                  className={`min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${
                    selected
                      ? 'border-blue-500 bg-blue-600/20 text-white'
                      : 'border-white/[0.08] bg-[#151B2E]/70 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <span>{instrument}</span>
                  {selected && (
                    <Check className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration & Vocal Preference */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <span className="block text-sm font-medium text-slate-200 mb-2.5">
              Duration
            </span>
            <div
              role="radiogroup"
              aria-label="Track duration"
              className="grid grid-cols-3 gap-2"
            >
              {DURATIONS.map((sec: DurationOption) => {
                const active = formState.duration === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isGenerating}
                    onClick={() => updateField('duration', sec)}
                    className={`min-h-[40px] px-3 py-2 font-mono-tabular text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${
                      active
                        ? 'border-indigo-500 bg-indigo-600/20 text-white'
                        : 'border-white/[0.08] bg-[#151B2E]/70 text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Uses Stability AI <span className="font-mono-tabular text-slate-300">stable-audio-3</span> (MP3). Duration ({formState.duration}s) is sent directly to the API; genre, mood, instruments, and vocal cues act as prompt guidance.
            </p>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-200 mb-2.5">
              Vocal Preference
            </span>
            <div
              role="radiogroup"
              aria-label="Vocal preference"
              className="grid grid-cols-2 gap-2"
            >
              {VOCAL_PREFERENCES.map((pref: VocalPreference) => {
                const active = formState.vocalPreference === pref;
                return (
                  <button
                    key={pref}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isGenerating}
                    onClick={() => updateField('vocalPreference', pref)}
                    className={`min-h-[40px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${
                      active
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-white/[0.08] bg-[#151B2E]/70 text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {pref}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-100"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="h-5 w-5 text-rose-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-rose-200">
                  Unable to generate music
                </p>
                <p className="mt-1 text-rose-100/90 leading-relaxed">
                  {errorMessage}
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onGenerate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry Generation</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissError}
                    className="text-xs font-medium text-rose-200 hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Progress Indicator */}
        {isGenerating && (
          <div
            aria-live="polite"
            className="rounded-lg border border-indigo-500/30 bg-indigo-950/30 p-4"
          >
            <div className="flex items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-2.5 text-indigo-100 min-w-0">
                <Loader2
                  className="h-4 w-4 text-indigo-400 animate-spin shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{progressMessage}</span>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-indigo-300 shrink-0">
                {progressPercent}%
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-blue-500 transition-[width] duration-300"
                style={{ width: `${Math.max(6, Math.min(100, progressPercent))}%` }}
              />
            </div>
          </div>
        )}

        {/* Submit & Cancel Actions */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={isGenerating || formState.prompt.trim().length < 3}
            className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating Audio...</span>
              </>
            ) : (
              <span>Generate Music</span>
            )}
          </button>

          {isGenerating && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-300 bg-[#151B2E] hover:bg-slate-800 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
