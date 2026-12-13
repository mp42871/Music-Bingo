import { useState } from 'react';
import { chooseTheme, savedThemeId, THEMES, type AppTheme } from '../../app/themes';
import { Section } from './Field';

const GROUPS: AppTheme['group'][] = ['Decades', 'Parties & holidays', 'Moods'];

/** Pick the look of the whole app (and the players' screen and phones in live play). */
export function ThemeSection() {
  const [current, setCurrent] = useState(savedThemeId());
  const pick = (id: string) => { void chooseTheme(id); setCurrent(id); };
  return (
    <Section title="App theme" aside={<span className="chip">{THEMES.find((x) => x.id === current)?.name}</span>}>
      <p className="mb-3 text-sm text-dim">Changes the colors and heading font everywhere — the DJ screen, the players’ screen and players’ phones in live play. Printed cards keep their own look.</p>
      {GROUPS.map((g) => (
        <div key={g} className="mb-4">
          <h3 className="label mb-2">{g}</h3>
          <div role="radiogroup" aria-label={`${g} themes`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEMES.filter((x) => x.group === g).map((th) => {
              const c = th.colors;
              return (
                <button key={th.id} type="button" role="radio" aria-checked={current === th.id} aria-label={th.name} onClick={() => pick(th.id)}
                  className="overflow-hidden rounded-xl border-2 text-left transition-transform active:translate-y-px"
                  style={{ background: c.night, borderColor: current === th.id ? c.a : c.rail, color: c.ink }}>
                  <div className="flex h-10 items-end gap-1 px-3 pt-2" style={{ background: `linear-gradient(135deg, ${c.booth}, ${c.booth2})` }}>
                    {[c.a, c.b, c.peak].map((col) => <span key={col} className="h-5 flex-1 rounded-t" style={{ background: col }} />)}
                  </div>
                  <div className="px-3 py-2">
                    <div className="truncate text-lg leading-tight" style={{ fontFamily: `"${th.font}", system-ui, sans-serif`, color: c.a }}>{th.name}</div>
                    <div className="text-xs" style={{ color: c.dim }}>{current === th.id ? '✓ In use' : 'Tap to use'}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </Section>
  );
}
