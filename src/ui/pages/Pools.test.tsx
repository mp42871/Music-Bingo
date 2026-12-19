import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useNet } from '../../app/online';
import { db } from '../../db/db';
import Pools from './Pools';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });
afterEach(() => useNet.setState({ online: true }));

test('offline, Instant playlist still opens (Play it yourself needs no internet) while imports wait for internet', async () => {
  useNet.setState({ online: false });
  render(<MemoryRouter><Pools /></MemoryRouter>);
  expect(await screen.findByRole('button', { name: 'Instant playlist' })).toBeEnabled();
  expect(await screen.findByRole('button', { name: 'Instant playlist from categories' })).toBeEnabled();
  expect(screen.getAllByRole('button', { name: 'Import from Spotify' })[0]).toBeDisabled();
});
