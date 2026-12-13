import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  Pause,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import { GENRES, type TrackRecord } from '../types/music';

interface MyMusicLibraryProps {
  tracks: TrackRecord[];
  isLoading: boolean;
  loadError: string | null;
  activeTrackId: string | null;
  isPlaying: boolean;
  onPlayToggle: (track: TrackRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onCreateFirstClick: () => void;
}

function formatTrackDate(iso: string): string {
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

export function MyMusicLibrary({
  tracks,
  isLoading,
  loadError,
  activeTrackId,
  isPlaying,
  onPlayToggle,
  onDelete,
  onCreateFirstClick,
}: MyMusicLibraryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filteredTracks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tracks.filter((track) => {
      const matchesGenre = genreFilter === 'All' || track.genre === genreFilter;
      const matchesQuery =
        !query ||
        track.title.toLowerCase().includes(query) ||
        track.prompt.toLowerCase().includes(query) ||
        track.mood.toLowerCase().includes(query);
      return matchesGenre && matchesQuery;
    });
  }, [tracks, searchQuery, genreFilter]);

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete track.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      id="my-music"
      aria-labelledby="my-music-heading"
      className="rounded-xl border border-white/[0.08] bg-[#0F1424] p-6 sm:p-8"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-white/[0.07] pb-5">
        <div>
          <h2
            id="my-music-heading"
            className="font-display text-xl font-semibold tracking-tight text-slate-50"
          >
            My Music
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Previously generated AI tracks stored in your workspace library.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tracks or moods..."
            aria-label="Search saved tracks"
            className="w-full rounded-lg border border-white/[0.08] bg-[#080B14] pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      {/* Genre Filter Bar */}
      <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-2">
        {['All', ...GENRES].map((genre) => {
          const active = genreFilter === genre;
          return (
            <button
              key={genre}
              type="button"
              onClick={() => setGenreFilter(genre)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[#151B2E] text-slate-300 hover:text-white'
              }`}
            >
              {genre}
            </button>
          );
        })}
      </div>

      {(loadError || deleteError) && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3.5 text-sm text-rose-100"
        >
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
          <span>{loadError || deleteError}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="mt-6 space-y-3" aria-busy="true">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-[72px] rounded-lg border border-white/[0.06] bg-[#151B2E]/50 animate-pulse"
            />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        /* Empty State */
        <div className="mt-6 rounded-lg border border-dashed border-white/[0.1] bg-[#080B14]/60 px-6 py-10 text-center">
          <p className="text-base font-medium text-slate-200">
            Your music library is empty
          </p>
          <p className="mt-1.5 text-sm text-slate-400 max-w-md mx-auto">
            Tracks you generate with MelodyAI will appear here so you can replay,
            download, or manage them anytime.
          </p>
          <button
            type="button"
            onClick={onCreateFirstClick}
            className="mt-5 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Compose Your First Track
          </button>
        </div>
      ) : filteredTracks.length === 0 ? (
        /* No Search Matches */
        <div className="mt-6 rounded-lg border border-white/[0.06] bg-[#080B14]/60 px-6 py-8 text-center">
          <p className="text-sm font-medium text-slate-300">
            No tracks match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setGenreFilter('All');
            }}
            className="mt-3 text-xs font-medium text-indigo-300 hover:text-indigo-200 underline underline-offset-4 cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        /* Track List */
        <div className="mt-5 divide-y divide-white/[0.07] border-t border-white/[0.07]">
          {filteredTracks.map((track) => {
            const isActive = track.id === activeTrackId;
            const isTrackPlaying = isActive && isPlaying;
            const isConfirming = confirmDeleteId === track.id;
            const isDeleting = deletingId === track.id;

            return (
              <div
                key={track.id}
                className={`flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                  isActive ? 'bg-indigo-500/[0.06] -mx-3 px-3 rounded-lg' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onPlayToggle(track)}
                    aria-label={
                      isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                    }
                    className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      isActive
                        ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                        : 'bg-[#151B2E] text-slate-200 hover:bg-indigo-600/30 hover:text-white border border-white/[0.08]'
                    }`}
                  >
                    {isTrackPlaying ? (
                      <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-slate-100 truncate">
                      {track.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span className="text-indigo-300 font-medium">{track.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span>{track.mood}</span>
                      <span aria-hidden="true">·</span>
                      <span>{track.vocalPreference}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {track.durationSeconds}s
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTrackDate(track.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <a
                    href={`${track.audioUrl}?download=1`}
                    download
                    aria-label={`Download ${track.title}`}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#151B2E] hover:bg-slate-800 border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                    <span>Download</span>
                  </a>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(track.id)}
                        className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#151B2E] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(track.id)}
                      aria-label={`Delete ${track.title}`}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-rose-200 bg-[#151B2E] hover:bg-rose-950/50 border border-white/[0.08] hover:border-rose-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
