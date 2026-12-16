# Host Remote Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone that scans a QR code on the DJ screen becomes a remote for that game. It controls the music, gives hints, and checks and records winning cards.

**Architecture:**
- The DJ screen and the remotes share a Supabase Realtime broadcast channel, `remote-<secret>`, on the live-play project.
- The DJ screen (`src/game/remoteHost.ts`) runs the commands it receives against the game store. It sends back a small state snapshot and answers to checks.
- The phone page (`src/ui/pages/Remote.tsx`) only sends commands and draws what it receives.

**Tech Stack:** React 19, TypeScript, zustand, supabase-js Realtime broadcast, vitest, and Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-host-remote-design.md`

## Global Constraints

- No database or setup-script changes. Use broadcast only.
- No new `localStorage` or `sessionStorage` use, because of the allowlist test in `src/db/backupContents.test.ts`.
- The secret is 16 random bytes, base64url-encoded (22 characters), kept in `Game.remoteKey`.
- Seek is ±10 000 ms only. Volume steps are ±5 only. Clamp or reject anything else.
- The QR code is never sent to the players' screen.
- The remote warns after 10 s without a message from the DJ screen.
- The DJ screen sends a heartbeat every 4 s. The remote says hello every 15 s. "Remote connected" means a hello arrived within the last 40 s.

## Review Focus

1. **A malformed or hostile message** on the channel, such as `{t:'seek', ms: 1e9}` or an unknown `t`, is ignored. → Task 1, `parseCmd` tests.
2. **A remote recording a card that isn't valid yet** gets "not yet" back, and nothing is recorded. → Task 2.
3. **A hidden title** is sent with `hidden: true`, and the remote covers it until tapped. → Tasks 2 and 3.
4. **A DJ screen reload** keeps the same link, because the key is on the game. → Task 2 (the key is read from the game when listening starts).
5. **A game that finishes**: remotes are told it has ended and stop showing controls. → Tasks 2 and 3.

---

### Task 1: Message format and relay

**Files:**
- Create: `src/live/remote.ts` and `src/live/remote.test.ts`
- Modify: `src/live/types.ts` (`LiveBackend.remote`), `src/live/fake.ts`, `src/live/supabase.ts`

**Interfaces (Produces):**
- Types `RemoteCmd`, `RemoteState`, `RemoteReply` and `RemoteMsg` in `src/live/remote.ts`. `RemoteMsg` is one of:
  - `{k:'cmd',cmd}`
  - `{k:'state',state}`
  - `{k:'reply',reply}`
  - `{k:'ended',why:'finished'|'replaced'}`
- `parseCmd(x: unknown): RemoteCmd | null`
- `newRemoteKey(): string`
- `remoteLink(base: string, secret: string, p: string): string`, which returns `${base}#/remote/${secret}?p=${p}`
- `LiveBackend.remote(secret, onMsg: (m: RemoteMsg) => void, onStatus?: (ok: boolean) => void): RemoteLink`, where `RemoteLink = { send(m: RemoteMsg): void; close(): void }`.
  - The fake delivers to every other link in the same room, synchronously, and never echoes to the sender.

**Steps:**
- [ ] Write the tests:
  - `parseCmd` accepts each command and rejects an unknown `t`, `seek` with `ms` other than ±10000, `volume` with a delta other than ±5, and `check` with a missing or non-integer card.
  - `newRemoteKey` gives 22 base64url characters and differs between calls.
  - The fake relay reaches the other links in the same room only, with no echo, and stops delivering after `close`.
- [ ] Implement, and run `npx vitest run src/live`. Expect PASS.
- [ ] Commit.

### Task 2: DJ screen runs the commands

**Files:**
- Create: `src/game/remoteHost.ts` and `src/game/remoteHost.test.ts`
- Modify:
  - `src/core/types.ts` (`Game.remoteKey?: string`)
  - `src/game/store.ts`:
    - add `setRemoteKey(key?: string): Promise<void>`;
    - add the export `hintProgress(game, cs, cur, hintLevel): {shown:number; max:number}`, moved out of Console;
    - make `finish()` call `endRemote('finished')`.

**Interfaces (Produces):**
- `remoteState(): RemoteState | null` (pure, read from `useGame`).
- `runRemote(cmd: RemoteCmd): RemoteReply | null`.
- `listenRemote(secret: string): Promise<() => void>`. It opens the link, answers hellos with state, sends state on visible change and every 4 s, and records `lastSeen`.
- `endRemote(why)`: sends `{k:'ended',why}` on the open link and closes it.
- `useRemote` (zustand): `{ lastSeen: number; error: string | null }`.

**Steps:**
- [ ] Write the tests, using the fake backend, the store and a fake port, as in `Console.test.tsx`:
  - `toggle` pauses while playing, and `toggle` while manual marks the song played;
  - `volume` +5 and `seek` −10000 reach the controller;
  - `hint` stops at the maximum;
  - `check` pauses and answers valid, with the completing song;
  - `record` of a card that isn't valid doesn't record and answers `ok:false`; a valid one records and dismisses its phone claim;
  - state has `hidden:true` when titles are hidden;
  - finishing sends `ended`.
- [ ] Implement, and run `npx vitest run src/game/remoteHost.test.ts`. Expect PASS.
- [ ] Commit.

### Task 3: The phone page

**Files:**
- Create: `src/ui/pages/Remote.tsx` and `src/ui/pages/Remote.test.tsx`
- Modify: `src/App.tsx` (the route `/remote/:secret`, and add `/remote` to `BARE`)

**Steps:**
- [ ] Write the tests, using a fake host link in the same fake room:
  - the page says hello and shows the title, song N of M, and now playing;
  - the buttons send the right commands;
  - a hidden title shows "Tap to show" until it is tapped;
  - Played replaces Pause in the manual phase;
  - Check shows VALID with the song, and Record sends a name;
  - after 10 s with no message it warns;
  - `ended` shows "This game has ended."
- [ ] Implement, and run `npx vitest run src/ui/pages/Remote.test.tsx`. Expect PASS.
- [ ] Commit.

### Task 4: DJ screen button and dialog, help, ship

**Files:**
- Create: `src/ui/console/RemoteDialog.tsx`
- Modify:
  - `src/ui/pages/Console.tsx`: the 📱 Remote button and dialog; use `hintProgress`; an effect that calls `listenRemote(game.remoteKey)` while the game is open and not finished;
  - `src/ui/pages/Console.test.tsx`;
  - `src/help/topics.ts` (a new `remote` topic and a mention in `dj-screen`);
  - `src/ui/pages/Tutorial.tsx` if it lists DJ-screen tools;
  - `README.md`.

**Steps:**
- [ ] Write the test: the Remote button opens a dialog with a QR code and a link containing `#/remote/`; New link changes the link; a remote's command, sent through the fake, pauses the game.
- [ ] Implement, then run `npx tsc -b`, `npx vitest run` and `npx vite build`. All must pass.
- [ ] Do a browser check with two pages, the DJ screen and the remote, using the fake backend. Then commit, push, merge to main and schedule the deploy check.
