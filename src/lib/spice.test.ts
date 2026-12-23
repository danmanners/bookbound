import { describe, it, expect, vi, beforeEach } from 'vitest';
import { spiceCacheKey, lookupSpice, type SpiceData, type SpiceCache } from './spice';

const makeData = (overrides: Partial<SpiceData> = {}): SpiceData => ({
  slug: 'the-poison-daughter',
  title: 'The Poison Daughter',
  author: 'Sheila Masterson',
  spice: 2,
  darkness: 3,
  permalink: 'https://readark.app/product/the-poison-daughter/',
  fetchedAt: '2026-12-23T00:00:00.000Z',
  ...overrides
});

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('spiceCacheKey', () => {
  it('slugs a title', () => {
    expect(spiceCacheKey('The Poison Daughter')).toBe('the-poison-daughter');
  });

  it('normalizes accents and punctuation', () => {
    expect(spiceCacheKey('A Côté de l’Abbaye!')).toBe('a-cote-de-l-abbaye');
  });

  it('returns empty for empty/junk input', () => {
    expect(spiceCacheKey('')).toBe('');
    expect(spiceCacheKey('!!!')).toBe('');
  });
});

describe('lookupSpice', () => {
  it('serves a cache hit without touching the API', async () => {
    const fetchBook = vi.fn().mockResolvedValue(makeData());
    const cache: SpiceCache = {
      read: vi.fn().mockResolvedValue(makeData()),
      write: vi.fn().mockResolvedValue(undefined)
    };
    const result = await lookupSpice('The Poison Daughter', null, { cache, fetchBook });
    expect(result?.slug).toBe('the-poison-daughter');
    expect(fetchBook).not.toHaveBeenCalled();
    expect(cache.write).not.toHaveBeenCalled();
  });

  it('fetches the API on a miss and caches the result', async () => {
    const data = makeData();
    const fetchBook = vi.fn().mockResolvedValue(data);
    const cache: SpiceCache = {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockResolvedValue(undefined)
    };
    const result = await lookupSpice('The Poison Daughter', null, { cache, fetchBook });
    expect(result?.slug).toBe('the-poison-daughter');
    expect(fetchBook).toHaveBeenCalledWith('The Poison Daughter');
    expect(cache.write).toHaveBeenCalledOnce();
    expect(cache.write).toHaveBeenCalledWith('the-poison-daughter', data);
  });

  it('returns null when the API finds nothing and does not cache', async () => {
    const fetchBook = vi.fn().mockResolvedValue(null);
    const cache: SpiceCache = {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockResolvedValue(undefined)
    };
    const result = await lookupSpice('Nonexistent Title', null, { cache, fetchBook });
    expect(result).toBeNull();
    expect(cache.write).not.toHaveBeenCalled();
  });

  it('returns null for an empty title without a cache read or a fetch', async () => {
    const fetchBook = vi.fn();
    const cache: SpiceCache = {
      read: vi.fn(),
      write: vi.fn()
    };
    const result = await lookupSpice('!!!', null, { cache, fetchBook });
    expect(result).toBeNull();
    expect(cache.read).not.toHaveBeenCalled();
    expect(fetchBook).not.toHaveBeenCalled();
  });

  it('does not throw when the cache write fails — the lookup still succeeds', async () => {
    const data = makeData();
    const fetchBook = vi.fn().mockResolvedValue(data);
    const cache: SpiceCache = {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockRejectedValue(new Error('permission denied'))
    };
    const result = await lookupSpice('The Poison Daughter', null, { cache, fetchBook });
    expect(result?.slug).toBe('the-poison-daughter');
  });
});
