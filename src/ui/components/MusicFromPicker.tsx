import { MUSIC_FROM_LABEL, type MusicFrom } from '../../app/musicFrom';
import { useOnline } from '../../app/online';

const NOTE: Record<MusicFrom, string> = {
  spotify: '',
  youtube: 'Finds matching public playlists on YouTube with your key — about 1% of its daily allowance each time.',
  yourself: 'Songs from lists built into the app. The DJ screen shows each song — play it from your music folder or any music app, then press Played.',
};

/** "Music from" chips: only the sources this host has right now. */
export function MusicFromPicker({ avail, source, onChoose, disabled }: { avail: MusicFrom[]; source: MusicFrom; onChoose(m: MusicFrom): void; disabled?: boolean }) {
  const online = useOnline();
  const more = avail.length > 1 ? '' : online ? 'Connect Spotify or add your YouTube key in Settings for more choices.' : 'You’re offline, so songs come from the app’s own lists.';
  const note = [NOTE[source], more].filter(Boolean).join(' ');
  return (
    <div className="mb-3">
      <div role="group" aria-label="Music from" className="flex flex-wrap items-center gap-1.5">
        <span className="label mr-1" aria-hidden="true">Music from</span>
        {avail.map((m) => (
          <button key={m} type="button" className="chip" aria-pressed={source === m} disabled={disabled} onClick={() => onChoose(m)}>{MUSIC_FROM_LABEL[m]}</button>
        ))}
      </div>
      {note && <p className="mt-1 text-xs text-dim">{note}</p>}
    </div>
  );
}
