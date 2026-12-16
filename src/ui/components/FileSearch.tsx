import { useId, useMemo, useState } from 'react';
import type { AudioFile } from '../../core/types';

export const fileLabel = (f: AudioFile) => `${f.title}${f.artist ? ` — ${f.artist}` : ''} (${f.path ?? f.name})`;

export interface FileIndex { listId: string; files: AudioFile[]; byLabel: Map<string, string>; label(id: string | null | undefined): string }

/**
 * One list of every music file for a whole dialog. A dropdown per song with every file in it
 * gets very slow with a big music folder, so songs share this list and search it instead.
 */
export function useFileIndex(files: AudioFile[]): FileIndex {
  const listId = useId();
  return useMemo(() => {
    const byId = new Map(files.map((f) => [f.id, fileLabel(f)]));
    const byLabel = new Map<string, string>();
    for (const f of [...files].reverse()) byLabel.set(fileLabel(f), f.id);
    const sorted = [...files].sort((a, b) => fileLabel(a).localeCompare(fileLabel(b)));
    return { listId, files: sorted, byLabel, label: (id) => (id && byId.get(id)) || '' };
  }, [files, listId]);
}

export function FileOptions({ index }: { index: FileIndex }) {
  return <datalist id={index.listId}>{index.files.map((f) => <option key={f.id} value={fileLabel(f)} />)}</datalist>;
}

/** Type to find a file; blank means no file. */
export function FileSearch({ index, label, value, blank, onChange }: {
  index: FileIndex; label: string; value: string | null | undefined; blank: string; onChange(fileId: string | null): void;
}) {
  const [text, setText] = useState(() => index.label(value));
  const unknown = !!text.trim() && !index.byLabel.has(text);
  return (
    <span className="grid w-full gap-0.5 sm:w-auto">
      <input type="text" list={index.listId} aria-label={label} placeholder={blank} value={text} autoComplete="off"
        aria-invalid={unknown || undefined} className="w-full sm:w-96"
        onChange={(e) => { setText(e.target.value); onChange(index.byLabel.get(e.target.value) ?? null); }} />
      {unknown && <span className="text-xs text-peak">Pick a file from the list as you type.</span>}
    </span>
  );
}
