import { useState } from 'react';
import { useClean } from '../../app/cleanStore';
import type { MusicFrom } from '../../app/musicFrom';
import { PRESET_GROUPS, PRESETS, presetSize, type Preset, type PresetGroup } from '../../core/presets';
import { categoryCapacity } from '../../game/findSongs';

/** Grouped quick categories. `mode="pick"` = one-click buttons; `mode="multi"` = checkboxes. Counts follow where the songs come from. */
export function PresetPicker({ mode, selected = [], onPick, disabled, source = 'spotify' }: {
  mode: 'pick' | 'multi'; selected?: string[]; onPick(p: Preset): void; disabled?: boolean; source?: MusicFrom;
}) {
  const [group, setGroup] = useState<PresetGroup>('Decades');
  const clean = useClean((s) => s.on);
  const count = (p: Preset) => categoryCapacity(source, p, clean);
  const tip = (p: Preset) => source === 'yourself' ? `${count(p)} songs built into the app`
    : source === 'youtube' ? 'YouTube playlist search' : presetSize(p) ? `${presetSize(p)} hand-picked songs` : 'Spotify search';
  return (
    <div>
      <div role="tablist" aria-label="Category groups" className="mb-2 flex flex-wrap gap-1">
        {PRESET_GROUPS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={group === g} className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>
            {g}{mode === 'multi' && PRESETS.some((p) => p.group === g && selected.includes(p.id)) ? ' •' : ''}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.filter((p) => p.group === group).map((p) => mode === 'pick' ? (
          <button key={p.id} type="button" className={`chip hover:border-deck-a ${selected.includes(p.id) ? 'border-deck-b text-deck-b' : ''}`} aria-pressed={selected.length ? selected.includes(p.id) : undefined} disabled={disabled} onClick={() => onPick(p)}
            title={tip(p)}>{p.name}</button>
        ) : (
          <label key={p.id} className={`chip cursor-pointer ${selected.includes(p.id) ? 'border-deck-b text-deck-b' : ''}`}>
            <input type="checkbox" className="sr-only" aria-label={p.name} checked={selected.includes(p.id)} disabled={disabled} onChange={() => onPick(p)} />
            {selected.includes(p.id) ? '✓ ' : ''}{count(p) ? `${p.name} · ${count(p)}` : p.name}
          </label>
        ))}
      </div>
    </div>
  );
}
