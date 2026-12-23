
// Node 20 safety: vitest's error reporter calls Map.groupBy (Node 21+).
// Test-only — never bundled into the app.
if (typeof (Map as unknown as { groupBy?: unknown }).groupBy !== 'function') {
  (Map as unknown as { groupBy: (iterable: Iterable<unknown>, callback: (item: unknown) => unknown) => Map<unknown, unknown[]> }).groupBy = (
    iterable,
    callback
  ) => {
    const result = new Map<unknown, unknown[]>();
    for (const item of iterable) {
      const key = callback(item);
      if (!result.has(key)) result.set(key, []);
      result.get(key)!.push(item);
    }
    return result;
  };
}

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
