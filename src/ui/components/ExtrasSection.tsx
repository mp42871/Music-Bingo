import { useExtras, type Extras } from '../../app/extrasStore';
import { Section } from './Field';
import { Switch } from './Switch';

const ITEMS: { key: keyof Extras; title: string; text: string; group: string }[] = [
  { group: 'Players’ screen', key: 'celebrate', title: 'Celebrate winners', text: 'Confetti and “BINGO! Card #0012 — Sam” on the players’ screen when you record a winner.' },
  { group: 'Players’ screen', key: 'fanfare', title: 'Winner fanfare', text: 'A short fanfare from this computer when you record a winner.' },
  { group: 'Players’ screen', key: 'prizes', title: 'Prizes per round', text: 'A prize box for each round on the DJ screen; the prize shows on the players’ screen and is given to that round’s winners.' },
  { group: 'Players’ screen', key: 'recentScreen', title: 'Recently played', text: 'The last 5 songs on the players’ screen, for anyone who missed one.' },
  { group: 'Players’ screen', key: 'tieBreaker', title: 'Tie-breaker draw', text: 'When a round has several winners, a “Tie-breaker” button draws one at random on the players’ screen.' },
  { group: 'Phones (live play)', key: 'phoneInfo', title: 'Info on phones', text: 'Phones show the hints, the artist/title you chose to show, and recently played songs — for players who can’t see the screen.' },
  { group: 'Phones (live play)', key: 'easyMode', title: 'Easy mode', text: 'Phones highlight squares for songs already played. Players still tap to daub — good for kids and casual players.' },
  { group: 'Phones (live play)', key: 'fastestEar', title: 'Fastest Ear', text: 'Phones time how fast players daub each song. Between songs the players’ screen shows who spotted it first (“⚡ Jordan spotted it in 1.6s!”) and each phone shows its own time. Only while nothing gives the song away: not after a hint, and not while the players’ screen shows the title or artist.' },
  { group: 'At the end', key: 'takeHome', title: 'Tonight’s playlist', text: 'When you end a game, the songs played are saved as a playlist in your Spotify, and a QR on the players’ screen (and a link on phones) lets guests save it. Only Spotify songs are included.' },
];

/** Optional extras for games — all off until you turn them on. */
export function ExtrasSection() {
  const extras = useExtras((s) => s.extras);
  const set = useExtras((s) => s.set);
  const groups = [...new Set(ITEMS.map((i) => i.group))];
  return (
    <Section title="Game extras (optional)">
      <p className="mb-3 text-sm text-dim">Turn on any you like — they apply to every game from now on. All are off to start.</p>
      {groups.map((g) => (
        <div key={g} className="mb-3">
          <h3 className="label mb-1">{g}</h3>
          <ul className="grid gap-2">
            {ITEMS.filter((i) => i.group === g).map((i) => (
              <li key={i.key} className="flex items-start gap-3 rounded-xl border border-rail p-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{i.title}</div>
                  <div className="text-sm text-dim">{i.text}</div>
                </div>
                <Switch on={extras[i.key]} onChange={(v) => void set({ [i.key]: v })} label={i.title} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}
