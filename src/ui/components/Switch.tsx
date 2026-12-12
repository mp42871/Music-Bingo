/** A clear on/off switch: a big pill you tap, that slides and says On or Off. */
export function Switch({ on, onChange, label, id }: { on: boolean; onChange(on: boolean): void; label: string; id?: string }) {
  return (
    <button type="button" role="switch" id={id} aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative inline-flex h-9 w-[5.5rem] shrink-0 cursor-pointer items-center rounded-full border-2 px-1 text-sm font-bold transition-colors focus-visible:outline-2 ${
        on ? 'border-ok bg-ok/25 text-ok' : 'border-rail bg-night text-dim'}`}>
      <span className={`absolute top-1/2 size-6 -translate-y-1/2 rounded-full shadow transition-all ${on ? 'left-[calc(100%-1.75rem)] bg-ok' : 'left-1 bg-dim'}`} />
      <span className={`w-full ${on ? 'pr-7 text-left pl-1.5' : 'pl-7 text-right pr-1.5'}`}>{on ? 'On' : 'Off'}</span>
    </button>
  );
}
