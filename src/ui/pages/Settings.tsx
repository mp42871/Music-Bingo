import { useEffect, useState } from 'react';
import { YouTubeSection } from '../components/YouTubeSection';
import { ExtrasSection } from '../components/ExtrasSection';
import { Switch } from '../components/Switch';
import { useClean } from '../../app/cleanStore';
import { useSpotify } from '../../app/spotifyStore';
import { DEFAULT_CLIP } from '../../core/clip';
import { download } from '../../core/io';
import type { ClipSettings } from '../../core/types';
import { exportBackup, getSetting, importBackup, setSetting } from '../../db/repo';
import { redirectUri } from '../../spotify/config';
import { daysUntilReconnect } from '../../spotify/auth';
import { ClipSettingsPanel } from '../components/ClipSettingsPanel';
import { Field, PageHeader, Section } from '../components/Field';
import { DriveSection } from '../components/DriveSection';
import { LiveSection } from '../components/LiveSection';
import { ThemeSection } from '../components/ThemeSection';
import { clearRestoreNote, finishRestore, restoreNote } from '../../app/restore';

export default function Settings() {
  const cleanOn = useClean((x) => x.on);
  const setClean = useClean((x) => x.set);
  const [cleanMsg, setCleanMsg] = useState<string | null>(null);
  const sp = useSpotify();
  const [clientId, setClientId] = useState(sp.clientId);
  const [clip, setClip] = useState<ClipSettings>(DEFAULT_CLIP);
  const [msg, setMsg] = useState<string | null>(null);
  // Shown once after a restore restarts the app.
  const [restored] = useState(restoreNote);
  useEffect(clearRestoreNote, []);

  useEffect(() => {
    getSetting('clientId', sp.clientId).then(setClientId);
    getSetting('clip', DEFAULT_CLIP).then((c) => setClip({ ...DEFAULT_CLIP, ...c }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The store may load a saved ID a moment after this page opens.
  useEffect(() => { if (sp.clientId) setClientId((c) => c || sp.clientId); }, [sp.clientId]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3000); };

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <PageHeader title="Settings" />
      {restored && <p role="status" className="mb-4 rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-ok">✓ {restored}</p>}
      {msg && <p role="status" className="mb-4 rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-ok">{msg}</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <ThemeSection />
        <Section
          title="Spotify"
          aside={sp.connected
            ? <span className="chip text-ok">Connected{sp.profile ? ` as ${sp.profile.name}` : ''}</span>
            : <span className="chip text-dim">Not connected</span>}
        >
          {sp.profile && sp.profile.product !== 'premium' && (
            <p className="mb-3 text-peak">This account isn’t Premium — Spotify only allows in-app playback for Premium accounts.</p>
          )}
          {sp.error && <p className="mb-3 text-deck-b">{sp.error}</p>}
          {sp.connected && <ReconnectNote />}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <Field label="Spotify Client ID" hint="Your own app’s ID from developer.spotify.com/dashboard (needs Spotify Premium). This browser remembers it.">
              <div className="flex flex-wrap gap-2">
                <input id="client-id" aria-label="Spotify Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-0 min-w-[10rem] flex-1 font-mono" />
                <button type="button" className="btn" onClick={async () => { await sp.setClientId(clientId); flash('Client ID saved.'); }}>Save Client ID</button>
              </div>
            </Field>
            <div>
              <span className="label">Redirect URI to add in your Spotify app</span>
              <p className="mt-1 select-all break-all rounded-lg border border-rail bg-night px-3 py-2 font-mono text-sm text-deck-a">{redirectUri()}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {sp.connected
                ? <button type="button" className="btn" onClick={() => sp.logout()}>Disconnect</button>
                : null}
              <button type="button" className="btn btn-a" disabled={!clientId.trim()}
                onClick={async () => { await sp.setClientId(clientId); await sp.login(); }}>
                {sp.connected ? 'Reconnect Spotify' : 'Connect Spotify'}
              </button>
            </div>
            <details open={!sp.clientId} className="rounded-lg border border-rail p-3 text-sm text-dim">
              <summary className="cursor-pointer font-semibold text-ink">First-time Spotify setup</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Go to developer.spotify.com/dashboard and sign in with your Premium account.</li>
                <li>Create an app. Tick “Web API” and “Web Playback SDK”.</li>
                <li>Add the redirect URI shown above (and http://127.0.0.1:5173/ if you run it locally).</li>
                <li>Copy the Client ID here, save, then press Connect Spotify.</li>
              </ol>
            </details>
          </div>
        </Section>

        <YouTubeSection />

        <Section title="Clean songs only" aside={<Switch on={cleanOn} onChange={(v) => { void setClean(v); setCleanMsg(v ? 'Clean songs only is ON — explicit songs will be skipped.' : 'Clean songs only is OFF.'); }} label="Clean songs only" />}>
          <p className="text-sm"><strong>Skip songs with explicit lyrics</strong> — good for work events and family parties.</p>
          {cleanMsg && <p role="status" className={`mt-2 rounded-lg border px-3 py-2 text-sm ${cleanOn ? 'border-ok/40 bg-ok/10 text-ok' : 'border-rail text-dim'}`}>{cleanMsg}</p>}
          <p className="mt-2 text-sm text-dim">When it’s on: searches, instant playlists and quick games skip songs Spotify marks explicit (and pick the clean version of hand-picked songs). Explicit songs already in a playlist are marked <strong className="text-deck-b">E</strong> and left out of new cards — tick “Use” on one in the playlist to keep it anyway. Cards you already made and games already started don’t change. YouTube songs and songs you add yourself can’t be checked — look over those by hand.</p>
        </Section>

        <ExtrasSection />

        <Section title="Even volume">
          <p className="text-sm text-dim">Music files you add are levelled automatically. For Spotify songs, turn on <strong className="text-ink">Normalize volume</strong> in your Spotify app (Settings → Audio quality / Playback) — Spotify does its own levelling where it supports it. Any song that still sounds too loud or quiet: set its <strong className="text-ink">Vol</strong> adjustment in the playlist.</p>
        </Section>

        <Section title="Game defaults">
          <ClipSettingsPanel value={clip} onChange={setClip} />
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-a" onClick={async () => { await setSetting('clip', clip); flash('Game defaults saved.'); }}>Save game defaults</button>
            <button type="button" className="btn" onClick={() => setClip(DEFAULT_CLIP)}>Reset</button>
          </div>
        </Section>

        <LiveSection />

        <DriveSection />

        <Section title="Backup file">
          <p className="mb-3 text-sm text-dim">Everything lives in this browser. A backup file holds the same as a Google Drive backup — playlists, card sets, games and every setting — so download one now and then, or before changing computers. When restoring, <strong>Replace</strong> brings back everything including settings; <strong>Merge</strong> adds what’s missing and keeps this computer’s settings.</p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" onClick={async () => download(`music-bingo-backup-${new Date().toISOString().slice(0, 10)}.json`, await exportBackup())}>Download backup</button>
            <label className="btn cursor-pointer">
              Restore…
              <input aria-label="Restore from backup file" type="file" accept="application/json,.json" className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const replace = window.confirm('Replace everything in this browser with the backup? Press Cancel to merge instead.');
                  try {
                    await importBackup(await f.text(), replace ? 'replace' : 'merge');
                    await finishRestore(replace ? 'Backup restored — everything, including all settings, now comes from the backup.' : 'Backup restored — merged with what was here (this computer kept its own settings).');
                  }
                  catch (err) { flash(err instanceof Error ? err.message : 'Restore failed.'); }
                  e.target.value = '';
                }} />
            </label>
          </div>
        </Section>
      </div>
    </main>
  );
}

export function ReconnectNote() {
  const days = daysUntilReconnect();
  if (days === null) return <p className="mb-3 text-sm text-dim">Your sign-in renews itself. Spotify asks every app to reconnect every 6 months.</p>;
  const when = new Date(Date.now() + days * 86_400_000).toLocaleDateString(undefined, { dateStyle: 'medium' });
  if (days <= 14)
    return <p className="mb-3 rounded-lg border border-peak/50 bg-peak/10 px-3 py-2 text-peak">{`Spotify will ask you to reconnect in ${Math.max(0, days)} days (${when}). Press Reconnect Spotify now so it doesn’t happen during a game.`}</p>;
  return <p className="mb-3 text-sm text-dim">Your sign-in renews itself. Spotify asks every app to reconnect every 6 months — next by {when}.</p>;
}
