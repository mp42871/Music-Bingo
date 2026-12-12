import { useEffect, useState } from 'react';
import { useYouTubeKey } from '../../app/youtubeKey';
import { searchYouTube } from '../../youtube/api';
import { Field, Section } from './Field';

/** YouTube / YouTube Music: an API key for importing playlists and searching (playing needs none). */
export function YouTubeSection() {
  const saved = useYouTubeKey((s) => s.key);
  const setKey = useYouTubeKey((s) => s.set);
  const [key, setLocal] = useState(saved);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => setLocal(saved), [saved]);
  return (
    <Section title="YouTube & YouTube Music" aside={saved ? <span className="chip text-ok">Set up</span> : <span className="chip text-dim">Not set up</span>}>
      <p className="mb-3 text-sm text-dim">For hosts without Spotify: import a YouTube or YouTube Music playlist, or search YouTube, and the DJ screen plays the videos. The video shows on your DJ screen while it plays (YouTube’s rule); ads may play unless you have YouTube Premium in that browser.</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <Field label="YouTube API key" hint="Free. Used only to read playlists and search — playing videos needs no key.">
          <div className="flex flex-wrap gap-2">
            <input aria-label="YouTube API key" value={key} onChange={(e) => setLocal(e.target.value)} className="w-0 min-w-[10rem] flex-1 font-mono" placeholder="AIza…" />
            <button type="button" className="btn" onClick={async () => { await setKey(key); setMsg({ ok: true, text: key.trim() ? 'Saved.' : 'Removed.' }); }}>Save key</button>
            <button type="button" className="btn" disabled={!saved} onClick={async () => {
              setMsg({ ok: true, text: 'Checking…' });
              try { await searchYouTube(saved, 'Dancing Queen ABBA'); setMsg({ ok: true, text: 'Works — YouTube is ready.' }); }
              catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
            }}>Test key</button>
          </div>
        </Field>
        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-deck-b'}`}>{msg.text}</p>}
        <details className="rounded-lg border border-rail p-3 text-sm text-dim" open={!saved}>
          <summary className="cursor-pointer font-semibold text-ink">Get a free key (about 5 minutes)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Open console.cloud.google.com — you can use the same project as Google Drive backup.</li>
            <li>APIs &amp; Services → Library → search <strong>YouTube Data API v3</strong> → Enable.</li>
            <li>APIs &amp; Services → Credentials → Create credentials → <strong>API key</strong>.</li>
            <li>Edit the key: under Application restrictions pick <strong>Websites</strong> and add <code>{window.location.origin}/*</code>; under API restrictions pick <strong>YouTube Data API v3</strong>. Save.</li>
            <li>Copy the key into the box above and press Save key.</li>
          </ol>
          <p className="mt-2">The free daily allowance is plenty: importing a 100-song playlist uses well under 1% of it. Each search uses about 1% (so about 100 searches a day), so importing a playlist link is the cheaper way.</p>
        </details>
      </div>
    </Section>
  );
}
