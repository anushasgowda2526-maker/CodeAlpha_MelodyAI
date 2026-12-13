import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TrackRecord } from '../types/music';

interface MusicPlayerProps {
  track: TrackRecord | null;
  isPlaying: boolean;
  onPlayingChange: (playing: boolean) => void;
  onRegenerate: (track: TrackRecord) => void;
  isGenerating: boolean;
  playCommand: { trackId: string; shouldPlay: boolean; seq: number } | null;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function MusicPlayer({
  track,
  isPlaying,
  onPlayingChange,
  onRegenerate,
  isGenerating,
  playCommand,
}: MusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [showLyrics, setShowLyrics] = useState(false);

  // Reset state when track changes
  useEffect(() => {
    setCurrentTime(0);
    setDuration(track?.durationSeconds ?? 0);
    setAudioError(null);
    setShowLyrics(false);
  }, [track?.id, track?.durationSeconds]);

  // Sync volume and mute to audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // Handle explicit play/pause commands from parent or library list
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || !playCommand || playCommand.trackId !== track.id) {
      return;
    }

    if (playCommand.shouldPlay) {
      const startPlayback = async () => {
        ensureAnalyser();
        try {
          if (audioCtxRef.current?.state === 'suspended') {
            await audioCtxRef.current.resume();
          }
          await audio.play();
          onPlayingChange(true);
        } catch {
          onPlayingChange(false);
        }
      };
      void startPlayback();
    } else {
      audio.pause();
      onPlayingChange(false);
    }
  }, [playCommand?.seq, track?.id]);

  // Initialize Web Audio Analyser lazily on first play
  const ensureAnalyser = () => {
    const audio = audioRef.current;
    if (!audio || sourceRef.current) return;
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextCtor) return;
      const ctx = new AudioContextCtor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceRef.current = source;
    } catch {
      // Fallback gracefully if Web Audio API cannot bind
    }
  };

  // Render spectrum bars onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const barCount = 32;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const gap = 4;
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount);

      let freqData: Uint8Array<ArrayBuffer> | null = null;
      if (isPlaying && analyserRef.current && !prefersReducedMotion) {
        freqData = new Uint8Array(
          new ArrayBuffer(analyserRef.current.frequencyBinCount)
        );
        analyserRef.current.getByteFrequencyData(freqData);
      }

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.16;
        if (freqData && i < freqData.length) {
          ratio = Math.max(0.12, freqData[i] / 255);
        } else if (track) {
          // Static harmonic profile when paused
          ratio = 0.14 + Math.abs(Math.sin(i * 0.45 + 0.6)) * 0.34;
        } else {
          ratio = 0.1 + Math.abs(Math.sin(i * 0.35)) * 0.12;
        }

        const barHeight = Math.max(4, ratio * (height - 8));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        const gradient = ctx.createLinearGradient(0, y, 0, y + barHeight);
        if (track) {
          gradient.addColorStop(0, isPlaying ? '#818CF8' : '#4F46E5');
          gradient.addColorStop(1, isPlaying ? '#3B82F6' : '#312E81');
        } else {
          gradient.addColorStop(0, '#1E293B');
          gradient.addColorStop(1, '#1E293B');
        }

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      if (isPlaying && !prefersReducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, track?.id]);

  const togglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio || !track) return;

    if (isPlaying) {
      audio.pause();
      onPlayingChange(false);
    } else {
      ensureAnalyser();
      try {
        if (audioCtxRef.current?.state === 'suspended') {
          await audioCtxRef.current.resume();
        }
        await audio.play();
        onPlayingChange(true);
      } catch {
        setAudioError('Playback could not be started in this browser session.');
        onPlayingChange(false);
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVol = Number(e.target.value);
    setVolume(nextVol);
    if (nextVol > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <aside
      id="player"
      aria-labelledby="player-heading"
      className="rounded-xl border border-white/[0.08] bg-[#0F1424] p-6 sm:p-8 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div>
            <h2
              id="player-heading"
              className="font-display text-xl font-semibold tracking-tight text-slate-50"
            >
              Studio Player
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {track
                ? 'Stream, inspect, download, or regenerate this composition.'
                : 'Your generated track will load here for playback and export.'}
            </p>
          </div>
        </div>

        {/* Visualizer Window */}
        <div className="mt-6 rounded-lg border border-white/[0.07] bg-[#080B14] px-4 py-5">
          <canvas
            ref={canvasRef}
            width={420}
            height={84}
            aria-hidden="true"
            className="w-full h-[84px] block"
          />
        </div>

        {track ? (
          <div className="mt-6 space-y-5">
            {/* Track Title & Unboxed Metadata */}
            <div>
              <h3 className="font-display text-lg font-semibold text-white truncate">
                {track.title}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                <span className="text-indigo-300 font-medium">{track.genre}</span>
                <span aria-hidden="true">·</span>
                <span>{track.mood}</span>
                <span aria-hidden="true">·</span>
                <span>{track.vocalPreference}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{track.durationSeconds}s</span>
                <span aria-hidden="true">·</span>
                <span>{formatDateShort(track.createdAt)}</span>
              </div>
              <p className="mt-3 text-xs text-slate-400 leading-relaxed line-clamp-2">
                {track.prompt}
              </p>
            </div>

            {/* Real Audio Element */}
            <audio
              ref={audioRef}
              src={track.audioUrl}
              preload="metadata"
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                if (Number.isFinite(el.duration) && el.duration > 0) {
                  setDuration(el.duration);
                }
              }}
              onTimeUpdate={(e) => {
                setCurrentTime(e.currentTarget.currentTime);
              }}
              onEnded={() => {
                onPlayingChange(false);
                setCurrentTime(0);
              }}
              onPause={() => onPlayingChange(false)}
              onPlay={() => onPlayingChange(true)}
              onError={() => {
                setAudioError('Unable to stream the audio file for this track.');
                onPlayingChange(false);
              }}
            />

            {audioError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
              >
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                <span>{audioError}</span>
              </div>
            )}

            {/* Progress Scrubber */}
            <div>
              <input
                type="range"
                aria-label="Track playback position"
                min={0}
                max={duration || 1}
                step={0.1}
                value={Math.min(currentTime, duration || 1)}
                onChange={handleSeek}
                className="studio-slider w-full"
                style={{
                  background: `linear-gradient(to right, #6366F1 ${progressPercent}%, #1E293B ${progressPercent}%)`,
                  height: '6px',
                  borderRadius: '9999px',
                }}
              />
              <div className="mt-2 flex items-center justify-between font-mono-tabular text-xs text-slate-400">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Transport + Volume Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Pause track' : 'Play track'}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2.5 flex-1 max-w-[190px]">
                <button
                  type="button"
                  onClick={() => setIsMuted((prev) => !prev)}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Audio volume"
                  min={0}
                  max={1}
                  step={0.02}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="studio-slider w-full"
                  style={{
                    background: `linear-gradient(to right, #3B82F6 ${(isMuted ? 0 : volume) * 100}%, #1E293B ${(isMuted ? 0 : volume) * 100}%)`,
                    height: '5px',
                    borderRadius: '9999px',
                  }}
                />
              </div>
            </div>

            {/* Secondary Actions: Download & Regenerate */}
            <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-5">
              <a
                href={`${track.audioUrl}?download=1`}
                download
                className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-100 bg-[#151B2E] hover:bg-slate-800 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Download className="h-4 w-4 text-blue-400" aria-hidden="true" />
                <span>Download Audio</span>
              </a>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onRegenerate(track)}
                className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-100 bg-[#151B2E] hover:bg-slate-800 border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <RefreshCw className="h-4 w-4 text-violet-400" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            </div>

            {/* Optional Lyrics / AI Notes */}
            {track.lyrics && (
              <div className="border-t border-white/[0.07] pt-4">
                <button
                  type="button"
                  onClick={() => setShowLyrics((prev) => !prev)}
                  className="text-xs font-medium text-indigo-300 hover:text-indigo-200 underline underline-offset-4 cursor-pointer"
                >
                  {showLyrics ? 'Hide generated lyrics & notes' : 'Show generated lyrics & notes'}
                </button>
                {showLyrics && (
                  <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#080B14] border border-white/[0.06] p-3 text-xs text-slate-300 font-sans leading-relaxed">
                    {track.lyrics}
                  </pre>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-8 rounded-lg border border-dashed border-white/[0.1] bg-[#080B14]/60 p-6 text-center">
            <p className="text-sm font-medium text-slate-200">
              No active track loaded
            </p>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed max-w-xs mx-auto">
              Describe a composition on the left and click Generate Music, or
              select any saved track from My Music below.
            </p>
          </div>
        )}
      </div>

      {/* Subtle Model Attribution Footer inside player */}
      {track && (
        <div className="mt-6 border-t border-white/[0.07] pt-4 flex items-center justify-between text-xs text-slate-500">
          <span>Instruments: {track.instruments.join(', ')}</span>
          <span className="font-mono-tabular">{track.modelUsed}</span>
        </div>
      )}
    </aside>
  );
}
