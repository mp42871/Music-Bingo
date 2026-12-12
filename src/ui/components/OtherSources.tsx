import { useState } from 'react';
import { useOnline } from '../../app/online';
import { useYouTubeKey } from '../../app/youtubeKey';
import { manualSong } from '../../core/manualSongs';
import type { Song } from '../../core/types';
import { searchYouTube } from '../../youtube/api';
import { PreviewButton } from './PreviewButton';

/** Ways to add songs without Spotify: search YouTube (with a key) or type a song you'll play yourself. */
export function OtherSources({ inPool, onAdd }: { inPool: Set<string>; onAdd: (s: Song) => void }) {
  const key = useYouTubeKey((s) => s.key);
  const online = useOnline();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');

  const search = async () => {
    setBusy(true); setErr(null);
    try { setResults(await searchYouTube(key, q)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-4 border-t border-rail pt-4">
      {key && (
        <div className="flex flex-col gap-2">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void search(); }}>
            <input aria-label="Search YouTube" placeholder="Search YouTube: song and artist" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
            <button className="btn" disabled={busy || !online || !q.trim()}>{busy ? 'Searching…' : 'Search YouTube'}</button>
          </form>
          <p className="text-xs text-dim">Each YouTube search uses about 1% of your free daily allowance — importing a playlist link costs far less.</p>
          {err && <p role="alert" className="text-sm text-deck-b">{err}</p>}
          {results.length > 0 && (
            <ul className="flex max-h-[45vh] flex-col gap-1 overflow-auto pr-1" aria-label="YouTube results">
              {results.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-lg border border-transparent px-2 py-1.5 hover:border-rail">
                  <PreviewButton song={s} />
                  {s.artUrl ? <img src={s.artUrl} alt="" className="h-10 w-14 rounded object-cover" /> : <div className="h-10 w-14 rounded bg-rail" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{s.title}</div>
                    <div className="truncate text-sm text-dim">{s.artist}</div>
                  </div>
                  <button type="button" aria-label={`Add ${s.title}`} disabled={inPool.has(s.id)}
                    className={`btn px-3 ${inPool.has(s.id) ? '' : 'btn-b'}`} onClick={() => onAdd(s)}>
                    {inPool.has(s.id) ? 'Added' : 'Add'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <form className="flex flex-col gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd(manualSong({ title, artist }));
        setTitle(''); setArtist('');
      }}>
        <span className="label">Add a song you’ll play yourself</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input aria-label="Title of song to add" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input aria-label="Artist of song to add" placeholder="Artist" value={artist} onChange={(e) => setArtist(e.target.value)} />
          <button className="btn" disabled={!title.trim()}>Add song</button>
        </div>
        <p className="text-xs text-dim">No music service needed: play it from any app (Apple Music, YouTube Music, a CD…) when it comes up, then press Played.</p>
      </form>
    </div>
  );
}
