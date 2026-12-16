import { useEffect, useState } from 'react';
import { useGame } from '../../game/store';
import { ensureRemoteKey, renewRemote, useRemote } from '../../game/remoteHost';
import { encodeProject, hostProject } from '../../live/config';
import { CONNECTED_MS, remoteLink } from '../../live/remote';
import { useOnline } from '../../app/online';
import { QR } from '../components/QR';

/** Whether a remote checked in recently (re-checked every few seconds). */
export function useRemoteConnected(): boolean {
  const lastSeen = useRemote((r) => r.lastSeen);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  return lastSeen > 0 && Math.max(now, lastSeen) - lastSeen < CONNECTED_MS;
}

/** DJ screen only: the QR code that turns the host's phone into a remote. Never shown on the players' screen. */
export function RemoteDialog({ onClose }: { onClose(): void }) {
  const key = useGame((s) => s.game?.remoteKey);
  const error = useRemote((r) => r.error);
  const connected = useRemoteConnected();
  const online = useOnline();
  const [project, setProject] = useState<{ url: string; key: string } | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    void ensureRemoteKey();
    void hostProject().then((p) => setProject(p ? { url: p.url, key: p.key } : null)).catch(() => setProject(null));
  }, []);
  const base = window.location.href.split('#')[0].split('?')[0];
  const link = key && project ? remoteLink(base, key, encodeProject(project.url, project.key)) : null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Phone remote" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="panel flex max-h-full w-full max-w-lg flex-col gap-3 overflow-auto p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-2xl">📱 Use your phone as a remote</h2>
        {!online ? (
          <p className="text-deck-b">This computer is offline. The remote needs the internet on this computer and on the phone.</p>
        ) : project === null ? (
          <p className="text-deck-b">The remote uses live play’s internet service, which isn’t set up here. Set it up in Settings → Live play.</p>
        ) : !link ? (
          <p className="text-dim">Making the link…</p>
        ) : (
          <>
            <p>Scan with your phone’s camera. Play, pause, skip, change the volume, give hints and check cards from anywhere in the room.</p>
            <div className="self-center rounded-xl bg-white p-3">
              <QR text={link} size={600} className="aspect-square h-auto w-[min(60vh,70vw,18rem)] [image-rendering:pixelated]" />
            </div>
            <p className="text-sm text-peak">Anyone with this code can control the music — don’t show it on the players’ screen.</p>
            <p className={`text-sm ${connected ? 'text-ok' : 'text-dim'}`} role="status">{connected ? '✓ Remote connected' : 'No remote connected yet.'}</p>
            {error && <p className="text-sm text-deck-b">{error}</p>}
            <input aria-label="Remote link" readOnly value={link} className="w-full text-xs" onFocus={(e) => e.target.select()} />
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {link && (
            <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* select the box instead */ } }}>
              {copied ? 'Copied ✓' : 'Copy link'}
            </button>
          )}
          {link && (
            <button type="button" className="btn" title="Makes a new code and switches off every phone using the old one"
              onClick={() => { if (confirm('Make a new remote link? Phones using the old one stop working.')) { setCopied(false); void renewRemote(); } }}>New link</button>
          )}
          <button type="button" className="btn btn-a ml-auto" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
