import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Help from './Help';

const renderAt = (url = '/help') => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/help" element={<Help />} /></Routes></MemoryRouter>);
const topic = (title: string) => screen.getByText(title, { selector: 'summary' }).closest('details')!;

test('help lists every section, with topics closed until opened', async () => {
  renderAt();
  const sections = screen.getByRole('navigation', { name: 'Help sections' });
  expect(within(sections).getByText('Troubleshooting')).toBeInTheDocument();
  expect(topic('YouTube and YouTube Music')).not.toHaveAttribute('open');
  await userEvent.click(screen.getByText('YouTube and YouTube Music', { selector: 'summary' }));
  expect(topic('YouTube and YouTube Music')).toHaveAttribute('open');
  expect(screen.getByRole('link', { name: 'Start the tutorial' })).toHaveAttribute('href', '/tutorial');
});

test('search finds topics by any words in them', async () => {
  renderAt();
  await userEvent.type(screen.getByLabelText('Search help'), 'background graphics');
  expect(screen.getByRole('status')).toHaveTextContent(/topics? found/);
  expect(topic('Saving and printing cards')).toHaveAttribute('open');
  expect(screen.queryByText('Setting up Spotify', { selector: 'summary' })).not.toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Search help'));
  await userEvent.type(screen.getByLabelText('Search help'), 'zzqqxx');
  expect(screen.getByRole('status')).toHaveTextContent('Nothing found');
});

test('a link to a topic opens it, and links between topics work', async () => {
  renderAt('/help?t=play-yourself');
  expect(topic('Play it yourself (no music service, Apple Music…)')).toHaveAttribute('open');
  const music = topic('Choosing how the music plays');
  expect(music).not.toHaveAttribute('open');
  // following "[Set up YouTube](?t=youtube)" from another topic opens it
  await userEvent.click(screen.getByText('Choosing how the music plays', { selector: 'summary' }));
  await userEvent.click(within(music).getByRole('link', { name: 'Set up YouTube' }));
  expect(topic('YouTube and YouTube Music')).toHaveAttribute('open');
});
