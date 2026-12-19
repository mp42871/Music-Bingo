import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSpotify } from '../../app/spotifyStore';
import { useYouTubeKey } from '../../app/youtubeKey';
import { getSetting, listCardSets, listGames, listPools, savePool, setSetting } from '../../db/repo';
import { listAudio } from '../../db/audio';
import { practiceGame, PRACTICE_NAME, starterPool, STARTER_NAME } from '../../game/practiceGame';
import { PageHeader } from '../components/Field';
import { Rich } from '../components/Rich';

export type MusicPath = 'spotify' | 'youtube' | 'yourself' | 'files';
interface Progress { path?: MusicPath; ticked: string[] }
const KEY = 'tutorial';

const PATHS: { id: MusicPath; label: string; hint: string }[] = [
  { id: 'spotify', label: 'Spotify Premium', hint: 'Clips play automatically, with every control.' },
  { id: 'youtube', label: 'YouTube or YouTube Music', hint: 'Free. Videos play on the DJ screen.' },
  { id: 'yourself', label: 'Any music app — I’ll play songs myself', hint: 'Apple Music, Amazon Music, a CD… Nothing to set up.' },
  { id: 'files', label: 'Music files on this computer', hint: 'A folder of MP3s and similar you own. Works with no internet.' },
];

interface Counts { pools: number; sets: number; games: number; files: number }

export default function Tutorial() {
  const nav = useNavigate();
  const spotify = useSpotify((s) => s.connected);
  const ytKey = useYouTubeKey((s) => s.key);
  const [p, setP] = useState<Progress | null>(null);
  const [n, setN] = useState<Counts | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const refresh = async () => {
    const [pools, sets, games, files] = await Promise.all([listPools(), listCardSets(), listGames(), listAudio().catch(() => [])]);
    // The practice game is for looking around; it doesn't count as getting your own game ready.
    const real = <T extends { name: string }>(xs: T[]) => xs.filter((x) => x.name !== PRACTICE_NAME).length;
    setN({ pools: real(pools), sets: real(sets), games: real(games), files: files.length });
  };
  useEffect(() => {
    getSetting<Partial<Progress>>(KEY, {}).then((x) => setP({ ...x, ticked: x.ticked ?? [] }));
    void refresh();
  }, []);

  const save = (next: Progress) => { setP(next); void setSetting(KEY, next); };
  const tick = (id: string, on = true) => p && save({ ...p, ticked: on ? [...new Set([...p.ticked, id])] : p.ticked.filter((x) => x !== id) });

  const practice = async () => {
    setBusy('Making a practice game…'); setErr(null);
    try { const g = await practiceGame(); nav(`/console/${g.id}`); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(null); }
  };
  const starter = async () => {
    setBusy('Adding the starter playlist…'); setErr(null);
    const pool = starterPool();
    await savePool(pool);
    nav(`/pools/${pool.id}`);
  };

  if (!p || !n) return <main className="mx-auto max-w-3xl px-4 py-6 text-dim">Loading…</main>;
  const path = p.path;
  const musicReady = path === 'spotify' ? spotify : path === 'youtube' ? !!ytKey : path === 'files' ? n.files > 0 : path === 'yourself';

  const steps: { id: string; title: string; done: boolean; body: ReactNode; manual?: boolean }[] = [
    {
      id: 'music', title: 'Choose how the music plays', done: !!path && musicReady,
      body: (
        <>
          <div role="radiogroup" aria-label="How will you play the music?" className="grid gap-2 sm:grid-cols-2">
            {PATHS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={path === x.id} onClick={() => save({ ...p, path: x.id })}
                className={`rounded-xl border p-3 text-left ${path === x.id ? 'border-deck-b bg-deck-b/10' : 'border-rail hover:border-dim'}`}>
                <div className="font-semibold">{x.label}</div><div className="text-xs text-dim">{x.hint}</div>
              </button>
            ))}
          </div>
          {path === 'spotify' && (spotify ? <Ok>Spotify is connected.</Ok> : (
            <Todo text="You’ll need Spotify **Premium** and about 5 minutes to make a free Spotify developer app — the steps are on the Settings page." link={['/settings', 'Set up Spotify']} help="spotify" />
          ))}
          {path === 'youtube' && (ytKey ? <Ok>YouTube is set up.</Ok> : (
            <Todo text="Get a free YouTube key (about 5 minutes) — the steps are on the Settings page under **YouTube & YouTube Music**." link={['/settings', 'Set up YouTube']} help="youtube" />
          ))}
          {path === 'yourself' && <Ok>Nothing to set up. When each song comes up, the DJ screen tells you which one to play, and you press **Played**.</Ok>}
          {path === 'files' && (n.files ? <Ok>{`${n.files} music file${n.files === 1 ? '' : 's'} added.`}</Ok> : (
            <Todo text="On Music files, **Link a folder** where you keep your music (Chrome or Edge on a computer) — songs play straight from it. Or **Add files** (MP3, M4A, WAV, OGG or FLAC) to copy them into this browser." link={['/library', 'Go to Music files']} help="music-files" />
          ))}
        </>
      ),
    },
    {
      id: 'playlist', title: 'Make a playlist', done: n.pools > 0,
      body: (
        <>
          <Rich text={'A playlist is the pool of songs your cards are made from. Aim for **40–75 songs** (a 5×5 card needs at least 24).'} />
          {path === 'spotify' && <Todo text="On Playlists, **Import from Spotify** (pick one or several of your playlists — each becomes a card column) or make an **Instant playlist** from quick categories like 80s or Country." link={['/pools', 'Go to Playlists']} help="playlists" />}
          {path === 'youtube' && <Todo text="On Playlists, press **Import from YouTube** and paste a YouTube or YouTube Music playlist link (Share → Copy link), or make an **Instant playlist** from quick categories with **YouTube** chosen under **Music from**." link={['/pools', 'Go to Playlists']} help="youtube" />}
          {path === 'files' && <Todo text="On Music files, select your files and make a playlist from them — or link files to songs from a playlist’s **Link music files** button." link={['/library', 'Go to Music files']} help="music-files" />}
          {(path === 'yourself' || !path) && <Todo text="On Playlists press **Start empty**, then **Import** → **Paste a list** and paste “Artist - Title” lines; press **Add without looking them up**. Or make an **Instant playlist** from quick categories like 80s or Country with **Play it yourself** chosen — the app has its own song lists. Or start with our list of 40 sing-along classics." link={['/pools', 'Go to Playlists']} help="play-yourself" />}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn" disabled={!!busy} onClick={starter}>Use the starter list</button>
            <span className="text-xs text-dim">“{STARTER_NAME}” — 40 songs everyone knows, played yourself from any app.</span>
          </div>
        </>
      ),
    },
    {
      id: 'cards', title: 'Make the cards', done: n.sets > 0,
      body: <Todo text="On Cards, pick your playlist, a card size (5×5 is classic), what goes across the top, and a style. Choose how many cards — one per player plus a few spare — then **Save cards**." link={['/designer', 'Go to Cards']} help="design" />,
    },
    {
      id: 'print', title: 'Print them, or use phones', done: p.ticked.includes('print'), manual: true,
      body: <Rich text={`
- **Printed cards:** from **Saved card sets**, press print. In the print dialog turn on **Background graphics** and set **Margins** to **None**. [Printing help](?t=print)
- **Phones:** nothing to print — players scan the QR code on the players’ screen once the game is open. [Phone help](?t=phones)
- Mix both: print a few, and put up the **Phone QR poster** for everyone else.
- Teams? Pick **Table vs Table** when you start the game — no printing at all. [Table vs Table help](?t=tables)
`} />,
    },
    {
      id: 'start', title: 'Start the game', done: n.games > 0,
      body: <Todo text="On Play, under **Start a game**, choose your card set and plan your rounds (Single line is a good first round — add more with **Add a round**), then **Open the DJ console**. Press **Open screen for players** and put that window on the TV or projector." link={['/', 'Go to Play']} help="start-game" />,
    },
    {
      id: 'run', title: 'Run it and check winners', done: p.ticked.includes('run'), manual: true,
      body: <Rich text={`
1. Press **Play** (or \`Space\`). Each clip plays, then a short break, then the next song.${path === 'yourself' ? ' Play each song in your music app and press **Played** when the countdown ends.' : ''}
2. Players mark the songs they hear. **Cards with bingo** lists winning card numbers before anyone shouts.
3. When someone shouts, press **Check a card**, type their card number (or scan its QR), and **Record winner**.
4. When a round has a winner, **Start round 2** goes straight to the next planned round (or **End round** to pick one), and **End game** when you’re done.
5. Away from the computer? Press **📱 Remote** and scan the code to run the music and check cards from your phone.

[DJ screen help](?t=dj-screen) · [Phone remote](?t=remote) · [Keyboard shortcuts](?t=shortcuts) · [Checking cards](?t=check)
`} />,
    },
    {
      id: 'backup', title: 'Keep it safe', done: p.ticked.includes('backup'), manual: true,
      body: <Rich text={`Everything you make lives in this browser. In [Settings](/settings), **Download backup** now and then, or connect **Google Drive backup** to save one automatically after each game. [Backup help](?t=backups)`} />,
    },
  ];
  const done = steps.filter((s) => s.done).length;
  const current = steps.find((s) => !s.done)?.id;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <PageHeader title="Tutorial: your first game">
        <Link to="/help" className="btn">Help</Link>
      </PageHeader>
      <div className="mb-5">
        <div className="mb-1 flex justify-between text-sm text-dim"><span>{done === steps.length ? 'All done — have a great game!' : `About 10 minutes · step ${steps.findIndex((s) => s.id === current) + 1} of ${steps.length}`}</span><span>{done} of {steps.length} done</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-rail" role="progressbar" aria-label="Tutorial progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
          <div className="h-full rounded-full bg-gradient-to-r from-deck-a to-deck-b" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
      </div>

      <section className="panel mb-6 flex flex-wrap items-center gap-3 border-deck-a/40 p-4" aria-label="Practice game">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Want to look around first?</h2>
          <p className="text-sm text-dim">Make a practice game — 30 well-known songs you play yourself and 10 cards — and go straight to the DJ screen. Nothing to set up. Everything it makes is called “Practice game”, so it’s easy to delete afterwards.</p>
        </div>
        <button type="button" className="btn btn-b" disabled={!!busy} onClick={practice}>Make a practice game</button>
      </section>
      {busy && <p role="status" className="mb-4 text-deck-a">{busy}</p>}
      {err && <p role="alert" className="mb-4 text-deck-b">{err}</p>}

      <ol className="flex flex-col gap-3">
        {steps.map((s, i) => {
          const isCurrent = s.id === current;
          return (
            <li key={s.id} className={`panel p-4 ${isCurrent ? 'border-deck-b' : ''}`} aria-current={isCurrent ? 'step' : undefined} data-testid={`step-${s.id}`}>
              <details open={isCurrent || (s.id === 'music' && !path)}>
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full font-bold ${s.done ? 'bg-ok text-night' : isCurrent ? 'bg-deck-b text-night' : 'bg-rail text-dim'}`} aria-hidden>{s.done ? '✓' : i + 1}</span>
                  <span className={`flex-1 text-lg font-semibold ${s.done && !isCurrent ? 'text-dim' : ''}`}>{s.title}</span>
                  <span className="sr-only">{s.done ? '(done)' : '(to do)'}</span>
                </summary>
                <div className="mt-3 flex flex-col gap-3 pl-11">
                  {s.body}
                  {s.manual && (
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={s.done} onChange={(e) => tick(s.id, e.target.checked)} /> Got it
                    </label>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-sm text-dim">Your progress here is saved. Steps tick themselves off as you make playlists, cards and games. Come back any time from <Link to="/help" className="text-deck-a underline">Help</Link> or the Play page.</p>
    </main>
  );
}

function Ok({ children }: { children: string }) {
  return <div className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2"><Rich text={`✓ ${children}`} className="text-ok" /></div>;
}

function Todo({ text, link, help }: { text: string; link: [string, string]; help: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Rich text={text} />
      <div className="flex flex-wrap items-center gap-3">
        <Link to={link[0]} className="btn btn-a">{link[1]}</Link>
        <Link to={`/help?t=${help}`} className="text-sm text-deck-a underline">More help</Link>
      </div>
    </div>
  );
}
