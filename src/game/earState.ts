import { create } from 'zustand';
import type { EarResult } from '../core/ear';

/** Fastest Ear on the DJ screen: the race running now, the latest result, and the first problem (if any). */
export interface EarState {
  open: { songId: string; index: number; manual: boolean; paused: boolean } | null;
  last: { songId: string; results: EarResult[]; at: number } | null;
  error: string | null;
}
export const useEar = create<EarState>(() => ({ open: null, last: null, error: null }));
