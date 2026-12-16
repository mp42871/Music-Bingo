import { useEffect, useMemo, useState } from 'react';
import type { AudioFile, CardSet } from '../../core/types';
import { cacheArt, checkSet, levelVolumes, saveLinks, type SetCheck } from '../../offline/prepare';
import { allowFolder, folderAccess, folderSupported, getFolder, linkFolder, pickFolder, scanFolder } from '../../audio/folder';
import { useOnline } from '../../app/online';
import { songLabel } from '../../game/store';
import { FileOptions, FileSearch, fileLabel, useFileIndex } from './FileSearch';

/**
 * "Get ready for offline", for one card set: link its songs to music files, level their volume,
 * keep their album art, and say plainly what will and won't play with no internet.
 */
export function OfflinePrepDialog({ set, onClose, onLinked }: { set: CardSet; onClose(): void; onLinked?(): void }) {
  const online = useOnline();
  const [check, setCheck] = useState<SetCheck | null>(null);
  const [busy, setBusy] = useState<string | null>('Matching songs to your music…');
  const [err, setErr] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [levelled, setLevelled] = useState<string | null>(null);
  const [art, setArt] = useState<number | null>(null);
  const [folder, setFolder] = useState<{ name: string; access: 'none' | PermissionState }>({ name: '', access: 'none' });
  const appSaved = typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;

  const run = async () => {
    setErr(null);
    setBusy('Matching songs to your music…');
    try {
      const r = await checkSet(set);
      setCheck(r);
      setChoices({});
      setFolder({ name: (await getFolder())?.name ?? '', access: await folderAccess() });
      if (r.autoLinked) onLinked?.();
      // Even out the volume of the files these songs use.
      const used = [...new Set(r.songs.map((s) => s.fileId).filter((id): id is string => !!id && r.files.some((f) => f.id === id)))];
      if (used.length) {
        const n = await levelVolumes(used, (d, t) => setBusy(`Levelling volume… ${d} / ${t}`));
        setLevelled(n ? `Volume levelled for ${n} new song${n === 1 ? '' : 's'}.` : 'Volume already levelled.');
      }
      if (online) {
        setBusy('Saving album art…');
        setArt(await cacheArt(r.songs.map((s) => s.artUrl ?? '')));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => { void run(); }, [set.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map((check?.songs ?? []).map((s) => [s.id, s])), [check]);
  const index = useFileIndex(useMemo(() => check?.files ?? [], [check]));
  // Songs that could be one of a few files pick from those; the rest search every file (if there are any).
  const toPick: { id: string; options?: AudioFile[] }[] = check ? [
    ...check.ambiguous.map((a) => ({ id: a.songId, options: check.files.filter((f) => a.fileIds.includes(f.id)) })),
    ...(check.files.length ? check.unmatched.map((id) => ({ id })) : []),
  ] : [];
  const chosen = Object.values(choices).filter(Boolean).length;
  const usesFolder = !!check?.songs.some((s) => check.files.find((f) => f.id === s.fileId)?.path);
  const total = check?.songs.length ?? 0;
  const yourself = total - (check?.playable ?? 0);

  const saveChoices = async () => {
    if (!check) return;
    const links = Object.fromEntries(Object.entries(choices).filter(([, f]) => f));
    setBusy('Saving…');
    await saveLinks(set, links, check.files);
    onLinked?.();
    await run();
  };
  const linkNow = async () => {
    try {
      const h = await pickFolder();
      if (!h) return;
      await linkFolder(h);
      setBusy('Reading your music folder…');
      await scanFolder((d, t) => setBusy(`Reading your music folder… ${d} / ${t}`));
      await run();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(null); }
  };
  const allow = async () => { if (await allowFolder()) await run(); };

  return (
    <div role="dialog" aria-modal="true" aria-label="Get ready for offline" className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/70 p-4" onClick={onClose}>
      <div className="panel mt-8 flex w-full max-w-3xl flex-col gap-4 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Get ready for offline</h2>
          <button type="button" className="btn px-3" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <p className="text-sm text-dim">Do this at home with the internet on, on the computer you’ll take to the event. At the venue, songs play from your music; anything else you play yourself.</p>
        {busy && <p role="status" className="text-deck-a">{busy}</p>}
        {err && <p role="alert" className="text-deck-b">{err}</p>}

        {check && (
          <ul className="grid gap-1.5">
            <li className={yourself === 0 ? 'text-ok' : ''}>
              <strong>{yourself === 0 ? '✓ ' : ''}{`${check.playable} of ${total} songs play from your music.`}</strong>
              {yourself > 0 && ` ${yourself} you’ll play yourself (the DJ screen says which, and you press Played).`}
            </li>
            {check.autoLinked > 0 && <li className="text-sm text-dim">Just linked {check.autoLinked} song{check.autoLinked === 1 ? '' : 's'} to your files.</li>}
            {levelled && <li className="text-sm text-ok">✓ {levelled}</li>}
            {art !== null && <li className={`text-sm ${art ? 'text-ok' : 'text-dim'}`}>{art ? `✓ Album art saved (${art} picture${art === 1 ? '' : 's'}).` : 'Album art: nothing to save, or the app isn’t saved on this computer yet.'}</li>}
            {!online && <li className="text-sm text-peak">You’re offline, so album art wasn’t saved. Run this again with the internet on.</li>}
            <li className={`text-sm ${appSaved ? 'text-ok' : 'text-peak'}`}>{appSaved ? '✓ The app is saved on this computer.' : 'The app isn’t saved on this computer yet — reload this page once with the internet on.'}</li>
          </ul>
        )}

        {check && folder.access === 'none' && folderSupported() && (
          <div className="rounded-xl border border-rail p-3">
            <p className="text-sm">No music folder linked yet. Link the folder with your songs — nothing is copied, they play straight from it.</p>
            <button type="button" className="btn btn-a mt-2" disabled={!!busy} onClick={linkNow}>Link a folder</button>
          </div>
        )}
        {check && (folder.access === 'prompt' || folder.access === 'denied') && (
          <div className="rounded-xl border border-peak/60 bg-peak/10 p-3">
            <p className="text-sm">Chrome needs your OK to read your music folder{folder.name ? ` “${folder.name}”` : ''}.</p>
            <button type="button" className="btn btn-a mt-2" disabled={!!busy} onClick={allow}>Allow</button>
          </div>
        )}

        {toPick.length > 0 && (
          <div className="rounded-xl border border-rail p-3">
            <h3 className="font-bold">Songs to sort out ({toPick.length})</h3>
            <p className="mb-2 text-sm text-dim">Pick the file for each song, or type to find it. Leave it as “I’ll play it myself” and you play that song yourself.</p>
            <FileOptions index={index} />
            <ul className="grid max-h-80 gap-1.5 overflow-auto text-sm">
              {toPick.map(({ id, options }) => {
                const s = byId.get(id);
                if (!s) return null;
                return (
                  <li key={id} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-[12rem] flex-1"><span className="font-semibold">{songLabel(s)}</span> <span className="text-dim">· {s.artist}</span></span>
                    {options ? (
                      <select aria-label={`File for ${songLabel(s)}`} value={choices[id] ?? ''} className="max-w-full sm:max-w-sm"
                        onChange={(e) => setChoices({ ...choices, [id]: e.target.value })}>
                        <option value="">I’ll play it myself</option>
                        {options.map((f) => <option key={f.id} value={f.id}>{fileLabel(f)}</option>)}
                      </select>
                    ) : (
                      <FileSearch index={index} label={`File for ${songLabel(s)}`} value={choices[id]} blank="I’ll play it myself — type to find a file"
                        onChange={(f) => setChoices((c) => ({ ...c, [id]: f ?? '' }))} />
                    )}
                  </li>
                );
              })}
            </ul>
            <button type="button" className="btn btn-b mt-3" disabled={!chosen || !!busy} onClick={saveChoices}>Link {chosen} song{chosen === 1 ? '' : 's'}</button>
          </div>
        )}

        {check && (
          <div className="text-sm text-dim">
            <h3 className="mb-1 font-bold text-ink">At the venue</h3>
            <ul className="grid list-disc gap-1 pl-5">
              {usesFolder && <li>Chrome may ask to read your music folder again. Press <strong>Allow</strong> at the top of the DJ screen — no internet needed.</li>}
              <li>Use paper cards. Phones and the phone remote need the internet, so the phone QR code is hidden on the players’ screen while you’re offline.</li>
              <li>The players’ screen still works: it’s a second window on this computer.</li>
              <li>Check cards by typing the number, or scan the card’s QR code with this computer’s camera.</li>
            </ul>
          </div>
        )}
        <div className="flex justify-end"><button type="button" className="btn btn-a" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
