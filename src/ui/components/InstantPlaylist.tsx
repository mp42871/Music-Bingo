import { useState } from 'react';
import { useClean } from '../../app/cleanStore';
import { MUSIC_FROM_LABEL, useMusicSource } from '../../app/musicFrom';
import { useSpotify } from '../../app/spotifyStore';
import { useYouTubeKey } from '../../app/youtubeKey';
import { PRESETS, type Preset } from '../../core/presets';
import { uid } from '../../core/rng';
import type { Pool, Song } from '../../core/types';
import { categoryCapacity, findCategorySongs } from '../../game/findSongs';
import { MusicFromPicker } from './MusicFromPicker';
import { PresetPicker } from './PresetPicker';

const SIZES = [50, 75, 100, 150];

/** Builds a bingo playlist from quick categories — each picked category becomes a card column. */
export function InstantPlaylist({ onDone, onClose }: { onDone(p: Pool): void; onClose(): void }) {
  const api = useSpotify((s) => s.api);
  const { avail, source, choose } = useMusicSource();
  const clean = useClean((s) => s.on);
  const cap = (p: Preset) => categoryCapacity(source, p, clean);
  const [picked, setPicked] = useState<string[]>([]);
  const [size, setSize] = useState(75);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const chosen = picked.map((id) => PRESETS.find((p) => p.id === id)!).filter(Boolean);
  // Hand-picked and built-in lists hold a fixed number of songs; searches have no fixed limit.
  const available = chosen.some((p) => cap(p) === null) ? Infinity : chosen.reduce((a, p) => a + (cap(p) ?? 0), 0);
  const willGet = Math.min(size, available);
  const toggle = (p: Preset) => setPicked((ids) => (ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]));

  const build = async () => {
    setErr(null);
    // Share the songs evenly; a hand-picked category that holds fewer gives its share to the others.
    const target = new Map<string, number>();
    let remaining = size;
    const byCapacity = [...chosen].sort((a, b) => (cap(a) ?? Infinity) - (cap(b) ?? Infinity));
    byCapacity.forEach((p, i) => {
      const t = Math.min(cap(p) ?? Infinity, Math.ceil(remaining / (byCapacity.length - i)));
      target.set(p.id, t);
      remaining -= t;
    });
    const seen = new Set<string>();
    const songs: Song[] = [];
    const deps = { spotify: api, youtubeKey: useYouTubeKey.getState().key, clean };
    try {
      for (const [i, p] of chosen.entries()) {
        setBusy(`Finding ${p.name} songs (${i + 1} of ${chosen.length})…`);
        const want = Math.min(target.get(p.id)!, size - songs.length);
        const found = await findCategorySongs(source, p, want, seen, deps);
        songs.push(...found.map((s) => ({ ...s, categories: chosen.length > 1 ? [p.name] : [] })));
      }
    } catch (e) {
      setBusy(null);
      return setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
    if (!songs.length) return setErr(`${MUSIC_FROM_LABEL[source]} didn’t return any songs for those categories.`);
    const now = Date.now();
    onDone({ id: uid(), name: name.trim() || chosen.map((p) => p.name).join(' + '), songs, categories: chosen.length > 1 ? chosen.map((p) => p.name) : [], createdAt: now, updatedAt: now });
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Instant playlist" className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-4">
      <div className="panel mt-8 w-full max-w-2xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">Instant playlist</h2>
          <button type="button" className="btn px-3" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <>
            <p className="mb-3 text-sm text-dim">{source === 'spotify'
              ? 'Pick one or more categories. Each one becomes a card column, with songs split evenly. Themes and Occasions are hand-picked song lists (the number shows how many songs each holds); Decades and Genres search Spotify. You can trim the list afterwards.'
              : 'Pick one or more categories. Each one becomes a card column, with songs split evenly. You can trim the list afterwards.'}</p>
            <MusicFromPicker avail={avail} source={source} onChoose={choose} disabled={!!busy} />
            <PresetPicker mode="multi" source={source} selected={picked} onPick={toggle} disabled={!!busy} />
            {chosen.length > 0 && <p className="mt-3 text-sm">Picked: <span className="text-deck-b">{chosen.map((p) => p.name).join(' · ')}</span></p>}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1"><span className="label">How many songs</span>
                <select aria-label="How many songs" value={size} onChange={(e) => setSize(Number(e.target.value))}>
                  {SIZES.map((n) => <option key={n} value={n}>{n} songs</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1"><span className="label">Playlist name</span>
                <input aria-label="Playlist name" value={name} placeholder={chosen.map((p) => p.name).join(' + ') || 'My instant playlist'} onChange={(e) => setName(e.target.value)} />
              </label>
            </div>
            {chosen.length > 0 && available < size && (
              <p className="mt-3 rounded-lg border border-peak/50 bg-peak/10 px-3 py-2 text-sm">
                {`Your picks hold ${available} songs, so the playlist will have ${available}. Add another category to reach ${size}.`}
              </p>
            )}
            {err && <p role="alert" className="mt-3 text-deck-b">{err}</p>}
            {busy && <p role="status" className="mt-3 text-deck-a">{busy}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn btn-b" disabled={!chosen.length || !!busy} onClick={build}>Build playlist{chosen.length ? ` (${willGet} songs)` : ''}</button>
            </div>
        </>
      </div>
    </div>
  );
}
