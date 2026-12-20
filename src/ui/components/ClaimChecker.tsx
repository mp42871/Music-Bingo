import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkClaim, compareMarks, missingCount } from '../../core/claim';
import { absoluteCall, liveCalls } from '../../core/rounds';
import { DEFAULT_STYLE } from '../../core/style';
import type { CardSet, Game } from '../../core/types';
import { getGame, saveGame } from '../../db/repo';
import { withWinner } from '../../core/winners';
import { announceGameChange } from '../../game/store';
import { CardGrid, cardNo } from './CardGrid';
import { QrScanner } from './QrScanner';

export function ClaimChecker({ game, cardSet, initial, marks, onGameChange, onRecord, names }: {
  game: Game; cardSet: CardSet; initial?: number | null;
  /** Table vs Table: each table's name by its number (fills in Winner name). */
  names?: Record<number, string>;
  /** A phone claim's marked squares (null when the phone didn't send them); left out for a typed card. */
  marks?: number[] | null;
  onGameChange?: (g: Game) => void;
  /** On the DJ console the game's own store records winners; elsewhere (the Check page) this saves safely. */
  onRecord?: (w: Game['rounds'][number]['winners'][number]) => Promise<void>;
}) {
  const [text, setText] = useState(initial ? String(initial) : '');
  const [num, setNum] = useState<number | null>(initial ?? null);
  const [name, setName] = useState(initial && names?.[initial] ? names[initial] : '');
  const [prize, setPrize] = useState('');
  const [saved, setSaved] = useState(false);
  const [scanning, setScanning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!initial) inputRef.current?.focus(); }, [initial]);

  const res = useMemo(() => (num !== null ? checkClaim(cardSet, game, num) : null), [num, cardSet, game]);
  const songs = useMemo(() => new Map(game.pool.songs.map((s) => [s.id, s])), [game]);
  const round = game.rounds.at(-1);
  const already = round?.winners.some((w) => w.cardNumber === num);
  // Only songs since the latest clear-card round count; numbers are shown from there.
  const played = liveCalls(game).length;
  // The phone's marks belong to the claimed card, not to another number typed in afterwards.
  const claimMarks = num !== null && num === initial ? marks : undefined;
  const cmp = res && Array.isArray(claimMarks) ? compareMarks(res.card, res.result.marked, claimMarks) : null;

  const submit = (v: string) => {
    const n = parseInt(v.replace(/\D/g, ''), 10);
    setNum(Number.isNaN(n) ? null : n); setSaved(false);
    if (names && !Number.isNaN(n)) setName(names[n] ?? '');
  };

  const record = async () => {
    if (!res || !round) return;
    const w = { cardNumber: num!, ...(name ? { name } : {}), ...(prize ? { prize } : {}), atCall: res.result.firstValidAtCall !== null ? absoluteCall(game, res.result.firstValidAtCall) : game.calls.length };
    if (onRecord) await onRecord(w);
    else {
      // Another tab may be running this game on the DJ console: start from the latest saved copy, then tell it.
      const next = withWinner((await getGame(game.id)) ?? game, w);
      await saveGame(next);
      announceGameChange(game.id);
      onGameChange?.(next);
    }
    setSaved(true);
  };

  /** A printed card's small QR code holds its number. */
  const onScan = useCallback((t: string) => {
    setScanning(false); setText(t);
    const n = parseInt(t.replace(/\D/g, ''), 10); setNum(Number.isNaN(n) ? null : n); setSaved(false);
  }, []);

  // With a phone's marks, the card looks like the player's phone: the squares they marked glow (✓ ✗ ○ compare them with the songs played).
  // Without, the songs played glow.
  const shown = res ? (cmp ? res.card.cells.map((c, i) => c.kind === 'free' || claimMarks!.includes(i)) : res.result.marked) : undefined;
  const uncalled = res ? res.card.cells.map((c, i) => !res.result.marked[i] && !shown![i] && c.kind !== 'free') : undefined;

  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
        <label className="flex flex-col gap-1">
          <span className="label">Card number</span>
          <input ref={inputRef} aria-label="Card number" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)}
            className="w-40 font-display text-3xl tracking-widest" placeholder="0042" />
        </label>
        <button className="btn btn-a h-12">Check</button>
        <button type="button" className="btn h-12" onClick={() => setScanning(true)}>📷 Scan card QR</button>
      </form>

      {num !== null && !res && <p className="text-deck-b">No card {cardNo(num)} in this game’s card set.</p>}
      {res && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="grid w-full max-w-xl gap-2 self-start">
            <div className="aspect-square w-full">
              <CardGrid card={res.card} layout={cardSet.layout} songsById={songs} style={{ ...DEFAULT_STYLE, ...cardSet.style, inkSaver: false, showArt: false, theme: 'neon', accent: '', background: '' }}
                marked={shown} highlightMask={res.result.winningMask} uncalled={uncalled} compare={cmp?.cells} />
            </div>
            {cmp && (
              <div className="panel grid gap-1 p-3" data-testid="claim-marks">
                <p className="font-bold">{`Marked ${cmp.marked} · ${cmp.wrong} not played · ${cmp.missed} missed`}</p>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="text-ok">✓ marked and played</span>
                  <span className="text-deck-b">✗ marked but not played</span>
                  <span>○ played but not marked</span>
                </p>
              </div>
            )}
            {claimMarks === null && <p className="text-sm text-dim">This phone didn’t send its marks.</p>}
          </div>
          <div className="flex flex-col gap-3">
            <div className={`rounded-2xl border-2 p-4 text-center ${res.result.valid ? 'border-ok bg-ok/10' : 'border-deck-b bg-deck-b/10'}`}>
              <div className={`font-display text-4xl ${res.result.valid ? 'text-ok' : 'text-deck-b'}`}>{res.result.valid ? 'VALID' : 'NOT YET'}</div>
              <div className="mt-1 text-sm">
                {res.result.valid
                  ? <>Bingo on song {res.result.firstValidAtCall} of {played}</>
                  : <>Needs {missingCount(res.result.marked, res.masks)} more squares</>}
              </div>
              <div className="mt-1 text-xs text-dim">{res.source === 'phone' ? (game.tables ? 'Table' : 'Phone card') : 'Printed card'} {cardNo(num!)}</div>
            </div>
            {res.result.valid && (
              <div className="panel grid gap-2 p-3">
                <input aria-label="Winner name" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                <input aria-label="Prize" placeholder="Prize (optional)" value={prize} onChange={(e) => setPrize(e.target.value)} />
                <button type="button" className="btn btn-b" onClick={record}>Record winner</button>
                {(saved || already) && <p className="text-sm text-ok" role="status">Recorded for round {game.rounds.length}.</p>}
              </div>
            )}
            <p className="text-xs text-dim">{cmp
              ? `Glowing squares are the ones ${(num !== null && names?.[num]) || 'the player'} marked, as on their phone.`
              : 'Glowing squares were called. Faded squares haven’t played yet.'}</p>
          </div>
        </div>
      )}
      {scanning && <QrScanner onResult={onScan} onClose={() => setScanning(false)} />}
    </div>
  );
}
