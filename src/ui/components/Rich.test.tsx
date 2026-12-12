import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { plainText, Rich } from './Rich';

test('Rich renders paragraphs, lists, tips, bold, keys and links', () => {
  render(<MemoryRouter><Rich text={`
Hello **world** and \`Space\`.

- one [Cards](/designer)
- two [topic](?t=print)

1. first
2. second [Spotify](https://developer.spotify.com/dashboard)

> A tip.
`} /></MemoryRouter>);
  expect(screen.getByText('world').tagName).toBe('STRONG');
  expect(screen.getByText('Space').tagName).toBe('KBD');
  expect(screen.getAllByRole('list')).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'Cards' })).toHaveAttribute('href', '/designer');
  expect(screen.getByRole('link', { name: 'topic' })).toHaveAttribute('href', '/help?t=print');
  const ext = screen.getByRole('link', { name: 'Spotify' });
  expect(ext).toHaveAttribute('target', '_blank');
  expect(ext).toHaveAttribute('rel', expect.stringContaining('noopener'));
  expect(screen.getByText('A tip.')).toBeInTheDocument();
});

test('plainText strips the markup for searching', () => {
  expect(plainText('- **Bold** [link](/x) `Key`\n> tip')).toBe('Bold link Key\ntip');
});
