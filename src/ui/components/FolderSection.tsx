import { useEffect, useState } from 'react';
import { allowFolder, folderAccess, folderFiles, folderSupported, getFolder, linkFolder, pickFolder, scanFolder, unlinkFolder } from '../../audio/folder';
import { getSetting } from '../../db/repo';

const n = (k: number, one: string, many = `${one}s`) => `${k.toLocaleString()} ${k === 1 ? one : many}`;

/** Music files page: link the folder that holds the host's music (Chrome and Edge on a computer). */
export function FolderSection({ onChanged }: { onChanged(): void }) {
  const [linked, setLinked] = useState<{ name: string; linkedAt: number } | null>(null);
  const [access, setAccess] = useState<'none' | PermissionState>('none');
  const [listed, setListed] = useState(0);
  const [savedName, setSavedName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const supported = folderSupported();

  const refresh = async () => {
    const f = await getFolder();
    setLinked(f ? { name: f.name, linkedAt: f.linkedAt } : null);
    setAccess(await folderAccess());
    setListed((await folderFiles()).length);
    setSavedName(await getSetting('musicFolderName', ''));
  };
  useEffect(() => { void refresh(); }, []);

  const scan = async (first: boolean, name: string) => {
    setErr(null); setMsg(null);
    setBusy('Reading your music folder…');
    try {
      const r = await scanFolder((d, t) => setBusy(`Reading your music folder… ${d.toLocaleString()} / ${t.toLocaleString()}`));
      const changes = [r.added && `${r.added} new`, r.updated && `${r.updated} changed or moved`, r.removed && `${r.removed} gone`].filter(Boolean).join(', ');
      setMsg(first ? `Linked “${name}”: ${n(r.total, 'song')}.` : `Rescanned “${name}”: ${n(r.total, 'song')}${changes ? ` — ${changes}` : ', nothing changed'}.`);
    } catch (e) {
      setErr(`Couldn’t read the folder: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
      await refresh();
      onChanged();
    }
  };
  const link = async () => {
    setErr(null);
    try {
      const h = await pickFolder();
      if (!h) return;
      await linkFolder(h);
      await scan(true, h.name);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const rescan = async () => {
    // Chrome may want the host's OK again on a new visit (this click counts).
    if (access !== 'granted' && !(await allowFolder())) { setErr('Chrome didn’t allow reading the folder. Press Rescan again and choose Allow.'); await refresh(); return; }
    await scan(false, linked?.name ?? '');
  };
  const unlink = async () => {
    if (!confirm(`Unlink “${linked?.name}”? Its songs leave this list and playlists stop using them. Nothing in the folder is touched.`)) return;
    await unlinkFolder();
    setMsg(null);
    await refresh();
    onChanged();
  };

  return (
    <section aria-label="Music folder" className="panel mb-5 p-4">
      <h2 className="mb-1 text-lg font-bold">📁 Music folder</h2>
      {linked ? (
        <>
          <p><strong>“{linked.name}”</strong> · {n(listed, 'song')} · linked {new Date(linked.linkedAt).toLocaleDateString()}</p>
          {access === 'prompt' && (
            <p className="mt-2 text-peak">Chrome needs your OK to read this folder again (no internet needed).{' '}
              <button type="button" className="btn btn-a ml-1" onClick={async () => { await allowFolder(); await refresh(); }}>Allow</button></p>
          )}
          {access === 'denied' && <p className="mt-2 text-deck-b">Chrome is blocking this folder. Allow it in this site’s settings (the icon left of the web address), or link it again.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={!!busy} onClick={rescan}>Rescan folder</button>
            <button type="button" className="btn" disabled={!!busy} onClick={link}>Link a different folder</button>
            <button type="button" className="btn" disabled={!!busy} onClick={unlink}>Unlink</button>
          </div>
        </>
      ) : (
        <>
          {listed > 0 && (
            <p className="mb-2 text-peak">
              Your backup lists {n(listed, 'song')} from a folder called “{savedName || 'your music folder'}”.{' '}
              {supported ? 'Link that folder to reconnect them.' : 'Open Music Bingo in Chrome or Edge on a computer and link that folder to reconnect them.'}
            </p>
          )}
          <p className="max-w-2xl text-dim">
            {supported
              ? 'Play songs straight from the folder where you keep your music — nothing is copied into the browser, and subfolders are included. Then use “Get ready for offline” on a game.'
              : 'Linking a folder works in Chrome or Edge on a computer. In this browser, use Add files to copy songs in.'}
          </p>
          {supported && <button type="button" className="btn btn-a mt-3" disabled={!!busy} onClick={link}>Link a folder</button>}
        </>
      )}
      {busy && <p role="status" className="mt-2 text-deck-a">{busy}</p>}
      {msg && <p role="status" className="mt-2 text-ok">{msg}</p>}
      {err && <p role="alert" className="mt-2 text-deck-b">{err}</p>}
    </section>
  );
}
