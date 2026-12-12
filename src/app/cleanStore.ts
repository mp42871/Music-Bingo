import { create } from 'zustand';
import { getSetting, setSetting } from '../db/repo';

/** "Clean songs only": skip songs Spotify marks explicit when finding songs, and leave them out of cards. */
export const useClean = create<{ on: boolean; set(on: boolean): Promise<void> }>((set) => ({
  on: false,
  async set(on) { set({ on }); await setSetting('cleanOnly', on); },
}));

export async function loadCleanSetting() { useClean.setState({ on: await getSetting('cleanOnly', false) }); }
