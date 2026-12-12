import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HELP_GROUPS, HELP_TOPICS } from '../../help/topics';
import { PageHeader } from '../components/Field';
import { plainText, Rich } from '../components/Rich';

const searchable = HELP_TOPICS.map((t) => ({ id: t.id, text: `${t.title} ${t.group} ${plainText(t.body)}`.toLowerCase() }));
const groupId = (g: string) => `help-${g.toLowerCase().replace(/[^a-z]+/g, '-')}`;

export default function Help() {
  const [params, setParams] = useSearchParams();
  const target = params.get('t');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Set<string>>(() => new Set(target ? [target] : []));

  // Following a link to a topic opens it and brings it into view.
  useEffect(() => {
    if (!target) return;
    setQ('');
    setOpen((o) => new Set(o).add(target));
    requestAnimationFrame(() => document.getElementById(`topic-${target}`)?.scrollIntoView?.({ block: 'start' }));
  }, [target]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = useMemo(() => new Set(searchable.filter((t) => words.every((w) => t.text.includes(w))).map((t) => t.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q]);
  const searching = words.length > 0;
  const shown = HELP_TOPICS.filter((t) => matches.has(t.id));

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <PageHeader title="Help">
        <Link to="/tutorial" className="btn btn-b">Start the tutorial</Link>
      </PageHeader>
      <div className="mb-5 grid gap-3">
        <input type="search" aria-label="Search help" placeholder="Search help — e.g. print, YouTube, phones, offline" value={q}
          onChange={(e) => { setQ(e.target.value); if (target) setParams({}, { replace: true }); }} className="w-full text-lg" />
        {!searching && (
          <nav aria-label="Help sections" className="flex flex-wrap gap-1.5">
            {HELP_GROUPS.map((g) => <a key={g} href={`#${groupId(g)}`} className="chip" onClick={(e) => { e.preventDefault(); document.getElementById(groupId(g))?.scrollIntoView?.({ block: 'start' }); }}>{g}</a>)}
          </nav>
        )}
        {searching && <p role="status" className="text-sm text-dim">{shown.length ? `${shown.length} topic${shown.length === 1 ? '' : 's'} found` : 'Nothing found — try another word, or browse the sections.'}</p>}
      </div>

      {HELP_GROUPS.map((g) => {
        const topics = shown.filter((t) => t.group === g);
        if (!topics.length) return null;
        return (
          <section key={g} id={groupId(g)} aria-label={g} className="mb-6 scroll-mt-20">
            <h2 className="mb-2 font-display text-xl text-deck-a">{g}</h2>
            <div className="flex flex-col gap-2">
              {topics.map((t) => (
                <details key={t.id} id={`topic-${t.id}`} className="panel scroll-mt-20 px-4 py-3" open={searching || open.has(t.id)}
                  onToggle={(e) => {
                    const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                    if (searching) return;
                    setOpen((o) => { const n = new Set(o); if (isOpen) n.add(t.id); else n.delete(t.id); return n; });
                  }}>
                  <summary className="cursor-pointer text-lg font-semibold">{t.title}</summary>
                  <div className="mt-3"><Rich text={t.body} /></div>
                </details>
              ))}
            </div>
          </section>
        );
      })}
      <p className="mt-8 text-sm text-dim">Still stuck? Everything you make is kept in this browser — <Link to="/settings" className="text-deck-a underline">download a backup</Link> before trying anything drastic like clearing browser data.</p>
    </main>
  );
}
