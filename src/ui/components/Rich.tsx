import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * A very small text format for help pages: blank lines split paragraphs; "- " lines make a list, "1. " lines a numbered
 * list, "> " starts a tip. Inline: **bold**, `keys`, [label](/route), [label](?t=topic) for another help topic,
 * [label](https://…) for an outside page.
 */
const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = out.length;
    if (m[1] !== undefined) out.push(<strong key={k} className="text-ink">{inline(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<kbd key={k} className="rounded border border-rail bg-booth-2 px-1.5 py-0.5 font-mono text-[0.85em] text-ink">{m[2]}</kbd>);
    else {
      const [label, href] = [m[3], m[4]];
      const to = href.startsWith('?') ? `/help${href}` : href;
      out.push(to.startsWith('/')
        ? <Link key={k} to={to} className="text-deck-a underline">{label}</Link>
        : <a key={k} href={to} target="_blank" rel="noopener noreferrer" className="text-deck-a underline">{label}</a>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Rich({ text, className = 'text-dim' }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean));
  return (
    <div className={`flex flex-col gap-3 leading-relaxed ${className}`}>
      {blocks.map((lines, i) => {
        if (lines.every((l) => l.startsWith('- ')))
          return <ul key={i} className="flex list-disc flex-col gap-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        if (lines.every((l) => /^\d+\.\s/.test(l)))
          return <ol key={i} className="flex list-decimal flex-col gap-1 pl-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\d+\.\s/, ''))}</li>)}</ol>;
        if (lines[0].startsWith('> '))
          return <p key={i} className="rounded-lg border-l-4 border-deck-a bg-deck-a/10 px-3 py-2 text-ink">{inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</p>;
        return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && ' '}{inline(l)}</Fragment>)}</p>;
      })}
    </div>
  );
}

/** The words a reader sees (for searching). */
export const plainText = (text: string) => text.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^\s*(?:-|\d+\.|>)\s/gm, '');
