import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { joinRoute } from './joinLink';
import { QrScanner } from './QrScanner';

/** Join a game: scan the QR code on the big screen, or type the game code. */
export function JoinAnother({ p, autoFocus = false }: { p?: string | null; autoFocus?: boolean }) {
  const nav = useNavigate();
  const [typed, setTyped] = useState('');
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const onScan = useCallback((text: string) => {
    setScanning(false);
    const to = joinRoute(text);
    if (to) nav(to); else setErr('That QR code isn’t a Music Bingo game. Scan the code on the big screen, or type the game code.');
  }, [nav]);

  return (
    <div className="grid gap-3">
      <button type="button" className="btn btn-a py-3 text-lg" onClick={() => { setErr(null); setScanning(true); }}>📷 Scan the QR code</button>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) nav(`/join/${typed.trim()}${p ? `?p=${p}` : ''}`); }}>
        <label className="grid gap-1"><span className="label">or type the game code</span>
          <input aria-label="Game code" inputMode="numeric" autoFocus={autoFocus} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 6))} className="font-display text-4xl tracking-widest" placeholder="4821" />
        </label>
        <button className="btn btn-b py-3 text-lg" disabled={!typed}>Join</button>
      </form>
      {err && <p role="alert" className="text-deck-b">{err}</p>}
      {scanning && <QrScanner onResult={onScan} onClose={() => setScanning(false)} />}
    </div>
  );
}
