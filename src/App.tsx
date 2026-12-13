/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { MusicGenerator } from './components/MusicGenerator';
import { MusicPlayer } from './components/MusicPlayer';
import { MyMusicLibrary } from './components/MyMusicLibrary';
import {
  deleteTrackById,
  fetchTracks,
  generateMusicStream,
} from './services/musicApi';
import type { GenerateMusicRequest, TrackRecord } from './types/music';

const INITIAL_FORM: GenerateMusicRequest = {
  prompt: '',
  genre: 'Electronic',
  mood: 'Energetic',
  instruments: ['Synthesizer', 'Drums'],
  duration: 30,
  vocalPreference: 'Instrumental',
};

export default function App() {
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const commandSeqRef = useRef(0);

  const [formState, setFormState] = useState<GenerateMusicRequest>(INITIAL_FORM);
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(true);
  const [tracksError, setTracksError] = useState<string | null>(null);

  const [activeTrack, setActiveTrack] = useState<TrackRecord | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playCommand, setPlayCommand] = useState<{
    trackId: string;
    shouldPlay: boolean;
    seq: number;
  } | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMessage, setProgressMessage] = useState(
    'Preparing music composition...'
  );
  const [generationError, setGenerationError] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setIsLoadingTracks(true);
    setTracksError(null);
    try {
      const saved = await fetchTracks();
      setTracks(saved);
      setActiveTrack((prev) => prev ?? (saved.length > 0 ? saved[0] : null));
    } catch (err) {
      setTracksError(
        err instanceof Error ? err.message : 'Unable to load saved tracks.'
      );
    } finally {
      setIsLoadingTracks(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadLibrary]);

  const focusComposer = () => {
    const studioEl = document.getElementById('studio');
    studioEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      promptInputRef.current?.focus();
    }, 250);
  };

  const issuePlayCommand = (trackId: string, shouldPlay: boolean) => {
    commandSeqRef.current += 1;
    setPlayCommand({
      trackId,
      shouldPlay,
      seq: commandSeqRef.current,
    });
  };

  const runGeneration = async (requestPayload: GenerateMusicRequest) => {
    if (requestPayload.prompt.trim().length < 3) {
      setGenerationError('Please enter a short description of the music you want.');
      promptInputRef.current?.focus();
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsGenerating(true);
    setGenerationError(null);
    setProgressPercent(6);
    setProgressMessage('Initializing AI composition request...');

    try {
      const newTrack = await generateMusicStream(
        requestPayload,
        (event) => {
          if (typeof event.percent === 'number') {
            setProgressPercent(event.percent);
          }
          if (event.message) {
            setProgressMessage(event.message);
          }
        },
        controller.signal
      );

      setTracks((prev) => [newTrack, ...prev]);
      setActiveTrack(newTrack);
      issuePlayCommand(newTrack.id, true);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setGenerationError('Music generation was cancelled.');
      } else {
        setGenerationError(
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred during music generation.'
        );
      }
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = null;
    }
  };

  const handleGenerate = () => {
    void runGeneration(formState);
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
  };

  const handleRegenerate = (track: TrackRecord) => {
    const nextRequest: GenerateMusicRequest = {
      prompt: track.prompt,
      genre: track.genre,
      mood: track.mood,
      instruments: track.instruments,
      duration: track.durationSeconds,
      vocalPreference: track.vocalPreference,
    };
    setFormState(nextRequest);
    void runGeneration(nextRequest);
  };

  const handlePlayToggleFromLibrary = (track: TrackRecord) => {
    if (activeTrack?.id === track.id) {
      issuePlayCommand(track.id, !isPlaying);
    } else {
      setActiveTrack(track);
      issuePlayCommand(track.id, true);
    }
  };

  const handleDeleteTrack = async (id: string) => {
    await deleteTrackById(id);
    setTracks((prev) => prev.filter((item) => item.id !== id));
    if (activeTrack?.id === id) {
      setIsPlaying(false);
      setActiveTrack(null);
    }
  };

  return (
    <div id="top" className="min-h-screen bg-[#080B14] text-slate-100 flex flex-col">
      <Header onCreateMusicClick={focusComposer} />

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-6 py-10 sm:py-12 space-y-10">
        {/* Hero Banner */}
        <section
          aria-labelledby="hero-heading"
          className="rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#0F1424] via-[#0F1424] to-[#151936] px-6 py-9 sm:px-10 sm:py-11"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-indigo-300 uppercase">
                AI Music Production Studio
              </p>
              <h1
                id="hero-heading"
                className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12]"
              >
                Create Music with AI
              </h1>
              <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-xl">
                Turn text descriptions into original, studio-ready compositions.
                Select your genre, mood, instruments, vocal preference, and
                duration—then stream, download, and manage every track in one
                workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={focusComposer}
                className="min-h-[48px] px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                Generate Music
              </button>
              <a
                href="#my-music"
                className="min-h-[48px] inline-flex items-center px-5 py-3 text-sm font-medium text-slate-200 bg-[#151B2E] hover:bg-slate-800 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                Browse My Music ({tracks.length})
              </a>
            </div>
          </div>
        </section>

        {/* Primary 2-Column Studio Workspace: Generator + Player */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7">
            <MusicGenerator
              formState={formState}
              onChange={setFormState}
              onGenerate={handleGenerate}
              onCancel={handleCancelGeneration}
              isGenerating={isGenerating}
              progressPercent={progressPercent}
              progressMessage={progressMessage}
              errorMessage={generationError}
              onDismissError={() => setGenerationError(null)}
              promptInputRef={promptInputRef}
            />
          </div>

          <div className="lg:col-span-5 flex">
            <div className="w-full flex flex-col">
              <div className="flex-1 flex flex-col [&>aside]:flex-1">
                <MusicPlayer
                  track={activeTrack}
                  isPlaying={isPlaying}
                  onPlayingChange={setIsPlaying}
                  onRegenerate={handleRegenerate}
                  isGenerating={isGenerating}
                  playCommand={playCommand}
                />
              </div>
            </div>
          </div>
        </div>

        {/* My Music Library */}
        <MyMusicLibrary
          tracks={tracks}
          isLoading={isLoadingTracks}
          loadError={tracksError}
          activeTrackId={activeTrack?.id ?? null}
          isPlaying={isPlaying}
          onPlayToggle={handlePlayToggleFromLibrary}
          onDelete={handleDeleteTrack}
          onCreateFirstClick={focusComposer}
        />

        {/* Workflow Summary */}
        <section
          id="workflow"
          aria-labelledby="workflow-heading"
          className="rounded-xl border border-white/[0.08] bg-[#0F1424] p-6 sm:p-8"
        >
          <h2
            id="workflow-heading"
            className="font-display text-lg font-semibold text-slate-50"
          >
            How MelodyAI Works
          </h2>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border-t border-white/[0.08] pt-4">
              <h3 className="font-display text-sm font-semibold text-indigo-300">
                01. Describe Your Vision
              </h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                Combine natural language prompts with genre, mood, instruments,
                duration, and vocal controls to guide the arrangement.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-4">
              <h3 className="font-display text-sm font-semibold text-violet-300">
                02. AI Audio Synthesis
              </h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                Requests are sent securely from the Node.js backend to Stability
                AI&apos;s Stable Audio 3 model to generate original MP3 audio.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-4">
              <h3 className="font-display text-sm font-semibold text-blue-300">
                03. Stream, Export & Manage
              </h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                Preview waveforms in the studio player, download audio files for
                projects, or revisit your saved library anytime.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07] py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-[1280px] px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>MelodyAI · AI Music Generator</span>
          <span>CodeAlpha Internship · Task 3</span>
        </div>
      </footer>
    </div>
  );
}
