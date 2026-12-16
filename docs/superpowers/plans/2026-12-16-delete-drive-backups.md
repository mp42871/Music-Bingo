# Delete Google Drive Backups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Delete button on each backup in Settings → Google Drive → Restore from Drive that moves it to the Drive trash.

**Architecture:** `DriveBackups.trash(id)` patches the file with `trashed: true`; `DriveSection` adds the button, asks first, removes the row and shows a message.

**Tech Stack:** React 19, TypeScript, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-delete-drive-backups-design.md`

## Global Constraints
- Move to trash (`PATCH https://www.googleapis.com/drive/v3/files/{id}` body `{"trashed":true}`), never delete forever.
- Confirm text: `Delete “{name}” from your Google Drive? It goes to your Drive trash, where you can get it back for 30 days.`
- Success message: `Moved “{name}” to your Google Drive trash.`
- Auto-prune (keep newest 20) unchanged.

## Review Focus
1. Pressing Cancel on the confirm → nothing sent to Drive, row stays (test in Task 2).
2. Drive refuses (expired sign-in, network) → error shown via the existing `run()` error path, row stays (test in Task 2).
3. Deleting the last backup → list shows “No backups in your Drive yet.” (test in Task 2).
4. Other actions disabled while deleting (`busy`) → reuse `run()`, which sets busy.
5. `DriveService` type (`src/drive/service.ts`) must expose `trash` so the UI can call it (Task 1).

---

### Task 1: `DriveBackups.trash`

**Files:** Modify `src/drive/drive.ts`, `src/drive/service.ts` (if it narrows the type). Test: `src/drive/drive.test.ts`.

**Interfaces:** Produces `DriveBackups.trash(id: string): Promise<void>`.

- [ ] Step 1: failing test `trash moves a backup to the Drive trash` — fetch mock; assert one call to `…/drive/v3/files/b1` with `method: 'PATCH'`, JSON body `{ trashed: true }`, `Content-Type: application/json`, Bearer header.
- [ ] Step 2: run `npx vitest run src/drive/drive.test.ts` → FAIL (`trash is not a function`).
- [ ] Step 3: implement `trash` using `this.req`.
- [ ] Step 4: run again → PASS.

### Task 2: Delete button in Restore from Drive

**Files:** Modify `src/ui/components/DriveSection.tsx`. Test: `src/ui/components/DriveSection.test.tsx` (fake gains `trash: vi.fn(async () => {})`).

- [ ] Step 1: failing tests:
  - `deleting a backup asks, moves it to the Drive trash and takes it off the list` — confirm → true; click `Delete Music Bingo backup 2026-11-26 21-05.json`; expect `fake.trash` called with `'b2'`, status text `Moved “Music Bingo backup 2026-11-26 21-05.json” to your Google Drive trash.`, then `No backups in your Drive yet.`
  - `Cancel keeps the backup` — confirm → false; `fake.trash` not called; Merge button still there.
  - `a refused delete shows the error and keeps the backup` — `fake.trash` rejects `new Error('Google Drive: Insufficient permissions')`; alert shows that text; row still there.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: add the button (`aria-label={`Delete ${b.name}`}`, text `Delete`, class `btn px-2 py-1 text-xs text-dim`) after Replace; handler: confirm (copy above) → `run('Deleting…', …)` → `driveService().trash(b.id)` → `setBackups(list without it)` → `setMsg(success)`.
- [ ] Step 4: run → PASS; `npx tsc -b`; full `npx vitest run`; `npx vite build`.
- [ ] Step 5: help topic `backups` gains one line: “To remove a backup, press **Delete** next to it in Restore from Drive — it goes to your Drive trash.” Commit, merge to main, push, check the deploy.
