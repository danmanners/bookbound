// Global test setup — JSDOM for component/logic tests.
// (jest-dom matchers intentionally omitted: we test behavior, not DOM snapshots.)
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Deterministic ids in tests; real code gets real ids.
// (No global Math.random stub — see lib/model.ts.)
