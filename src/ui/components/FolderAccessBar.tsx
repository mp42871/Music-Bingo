import { useEffect, useState } from 'react';
import { allowFolder, folderAccess, getFolder } from '../../audio/folder';

/**
 * DJ screen: when this game uses songs from the linked music folder and Chrome wants the
 * host's OK to read it again (a new visit), say so with a one-click Allow. No internet needed.
 */
export function FolderAccessBar({ needed }: { needed: boolean }) {
  const [access, setAccess] = useState<'none' | PermissionState>('granted');
  const [name, setName] = useState('');
  const check = async () => { setAccess(await folderAccess()); setName((await getFolder())?.name ?? ''); };
  useEffect(() => {
    if (!needed) return;
    void check();
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [needed]);
  if (!needed || access === 'granted' || access === 'none') return null;
  return (
    <div role="alert" aria-label="Music folder" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-peak/60 bg-peak/10 px-4 py-3">
      {access === 'prompt' ? (
        <>
          <p className="flex-1"><strong>Allow your music folder{name ? ` “${name}”` : ''}.</strong> Songs from it can’t play until you do. No internet needed.</p>
          <button type="button" className="btn btn-a" onClick={async () => { await allowFolder(); await check(); }}>Allow</button>
        </>
      ) : (
        <p className="flex-1"><strong>Your music folder{name ? ` “${name}”` : ''} is blocked.</strong> Allow it in this site’s settings (the icon left of the web address), or link it again on the Music files page. Until then those songs are yours to play.</p>
      )}
    </div>
  );
}
