# Delete Google Drive backups — short design

**Approved by the host on 2026-12-16** (first of seven projects, in the agreed order).

## Intent
Hosts can delete Playlists, Card sets and History games already. Google Drive backups are the one kind of save they can't remove: the app only keeps the newest 20 on its own. The host wants to delete the ones they don't need.

## Design
- In Settings → Google Drive → **Restore from Drive**, each backup in the list gets a **Delete** button next to **Merge** and **Replace**.
- Pressing it asks first (“Delete “name” from your Google Drive? It goes to your Drive trash, where you can get it back for 30 days.”).
- On yes, the file is moved to the Drive trash (`PATCH files/{id}` with `trashed: true`), not deleted forever, and disappears from the list. A message confirms it.
- The automatic tidy-up (keep the newest 20) is unchanged.

## Approaches
1. **Move to Drive trash (picked).** Recoverable for 30 days; a mistaken tap isn't fatal. Works with the app's `drive.file` permission because the app made the file.
2. Delete forever (`DELETE files/{id}`). Simpler but unrecoverable — rejected.
3. Multi-select / “delete all but newest N”. More UI for little gain at ≤20 backups — left out.

## Non-goals
Deleting backups the app didn't make, or anything outside the “Music Bingo Backups” folder.

## Left to the builder
Button wording and placement in the existing row; error text if Drive refuses.
