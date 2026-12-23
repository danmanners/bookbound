/**
 * Minimal global UI state — presentational, never persisted.
 * Keeps the Add Book sheet reachable from anywhere in the shell.
 */
import { create } from 'zustand';
import type { Book } from '../lib/model';

interface UIState {
  sheetOpen: boolean;
  /** the book being edited, or null for Add */
  editing: Book | null;
  openAddBook: (book?: Book) => void;
  closeSheet: () => void;
}

export const useUI = create<UIState>((set) => ({
  sheetOpen: false,
  editing: null,
  openAddBook: (book) => set({ sheetOpen: true, editing: book ?? null }),
  closeSheet: () => set({ sheetOpen: false, editing: null })
}));
