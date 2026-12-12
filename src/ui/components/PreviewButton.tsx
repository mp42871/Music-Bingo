import { usePreview } from '../../app/preview';
import { songKind, youtubeId } from '../../core/offline';
import type { Song } from '../../core/types';

export function PreviewButton({ song, from = 'default', label }: { song: Song; from?: 'default' | 'marker'; label?: string }) {
  const playing = usePreview((s) => s.current?.id === song.id);
  const toggle = usePreview((s) => s.toggle);
  const kind = songKind(song);
  const name = label ?? `Preview ${song.title}`;
  // YouTube songs preview on YouTube itself (its player only runs on the DJ screen); songs you play yourself have nothing to preview.
  if (!song.fileId && kind === 'youtube') {
    const at = from === 'marker' && song.startMs ? `&t=${Math.floor(song.startMs / 1000)}s` : '';
    return (
      <a href={`https://www.youtube.com/watch?v=${youtubeId(song)}${at}`} target="_blank" rel="noopener noreferrer" aria-label={`${name} on YouTube`} title={`${name} on YouTube`}
        className="grid size-9 shrink-0 place-items-center rounded-full border border-rail text-dim hover:border-deck-a hover:text-ink">
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path d="M14 4h6v6h-2V7.4l-7.3 7.3-1.4-1.4L16.6 6H14zM5 6h6v2H6v10h10v-5h2v7H4V6z" fill="currentColor" /></svg>
      </a>
    );
  }
  if (!song.fileId && kind === 'manual') return <span className="size-9 shrink-0" aria-hidden />;
  return (
    <button type="button" aria-label={playing ? `Stop ${song.title}` : name} title={playing ? 'Stop preview' : name}
      onClick={() => void toggle(song, from)}
      className={`grid size-9 shrink-0 place-items-center rounded-full border ${playing ? 'border-deck-b text-deck-b' : 'border-rail text-dim hover:border-deck-a hover:text-ink'}`}>
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path d={playing ? 'M6 6h12v12H6z' : 'M8 5v14l11-7z'} fill="currentColor" /></svg>
    </button>
  );
}
