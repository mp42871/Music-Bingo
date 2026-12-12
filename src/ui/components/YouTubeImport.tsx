import { useState } from 'react';
import { useYouTubeKey } from '../../app/youtubeKey';
import { uid } from '../../core/rng';
import type { Pool } from '../../core/types';
import { youtubePlaylist } from '../../youtube/api';

/** Makes a new bingo playlist from a YouTube or YouTube Music playlist link. */
export function YouTubeImport({ onDone, onClose }: { onDone(pool: Pool): void; onClose(): void }) {
  const key = useYouTubeKey((s) => s.key);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setErr(null); setBusy(true);
    try {
      const r = await youtubePlaylist(key, link);
      if (!r.songs.length) throw new Error(r.skipped ? 'None of the videos in that playlist can play here — they’re private, removed, or not allowed on other websites.' : 'That playlist is empty.');
      const now = Date.now();
      onDone({ id: uid(), name: r.name, songs: r.songs, categories: [], createdAt: now, updatedAt: now });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Import from YouTube" className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-4">
      <div className="panel mt-8 w-full max-w-xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">Import from YouTube</h2>
          <button type="button" className="btn px-3" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {!key ? (
          <p className="text-peak">Add a free YouTube API key in Settings → YouTube &amp; YouTube Music first.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-dim">Works with YouTube and YouTube Music playlists (open the playlist → Share → Copy link). The playlist must be public or unlisted. Songs play in a YouTube player on the DJ screen.</p>
            <input aria-label="YouTube playlist link" placeholder="https://music.youtube.com/playlist?list=…" value={link}
              onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && link.trim() && !busy) void run(); }} className="mb-3 w-full" />
            {err && <p role="alert" className="mb-3 text-deck-b">{err}</p>}
            {busy && <p role="status" className="mb-3 text-deck-a">Loading the playlist…</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn btn-b" disabled={!link.trim() || busy} onClick={run}>Import</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
