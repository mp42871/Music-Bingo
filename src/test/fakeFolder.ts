import { db, type FolderRow } from '../db/db';
import type { FolderHandle } from '../core/types';

export type Tree = { [name: string]: File | Tree };

/** A pretend music folder (File System Access API) with a switchable permission. */
export function fakeFolder(name: string, tree: Tree, perm: { state: PermissionState } = { state: 'granted' }): FolderHandle {
  const file = (n: string, f: File) => ({ kind: 'file' as const, name: n, getFile: async () => f });
  return {
    kind: 'directory', name,
    async *values() { for (const [n, v] of Object.entries(tree)) yield v instanceof File ? file(n, v) : fakeFolder(n, v, perm); },
    async getDirectoryHandle(n: string) { const v = tree[n]; if (!v || v instanceof File) throw new DOMException('missing', 'NotFoundError'); return fakeFolder(n, v, perm); },
    async getFileHandle(n: string) { const v = tree[n]; if (!(v instanceof File)) throw new DOMException('missing', 'NotFoundError'); return file(n, v); },
    async queryPermission() { return perm.state; },
    async requestPermission() { perm.state = 'granted'; return perm.state; },
  } as FolderHandle;
}

export const mp3 = (name: string, bytes = 'abc', modified = 1) => new File([bytes], name, { type: 'audio/mpeg', lastModified: modified });

/** Real folder handles can be kept in IndexedDB; fakes have functions, so keep the record in memory. */
export function memoryFolderTable() {
  let record: FolderRow | undefined;
  vi.spyOn(db.folders, 'get').mockImplementation((async () => record) as never);
  vi.spyOn(db.folders, 'put').mockImplementation((async (r: FolderRow) => { record = r; return r.id; }) as never);
  vi.spyOn(db.folders, 'delete').mockImplementation((async () => { record = undefined; }) as never);
  return { get: () => record };
}
