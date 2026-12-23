/**
 * Tiny zustand store for the sync status shown in the shell — decoupled from
 * both the auth context and the remote adapter so the shell can stay light.
 */
import { create } from 'zustand';

export type SyncPhase = 'unconfigured' | 'local' | 'connecting' | 'synced' | 'error';

interface SyncStatusState {
  phase: SyncPhase;
  message: string | null;
  setPhase: (phase: SyncPhase, message?: string | null) => void;
}

export const useSyncStatus = create<SyncStatusState>()((set) => ({
  phase: 'unconfigured',
  message: null,
  setPhase: (phase, message = null) => set({ phase, message })
}));
