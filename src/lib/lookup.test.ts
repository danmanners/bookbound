import { describe, expect, it, vi, afterEach } from 'vitest';
import { archiveOrgProvider, lookupISBN, type BookMetadata } from './lookup';

// The mocked fetch helper — lets tests assert the URL and simulate responses.
function mockFetch(payload: unknown, ok = true) {
  return vi.fn(async () => {
    return {
      ok,
      json: async () => payload
    } as Response;
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('archiveOrgProvider.fetchByISBN', () => {
  it('queries advancedsearch.php with the ISBN and parses the first doc', async () => {
    const fetch = mockFetch({
      responseHeader: { status: 0 },
      response: {
        numFound: 2,
        docs: [
          { creator: 'Fitzgerald, F. Scott (Francis Scott), 1896-1940', title: 'The great Gatsby', year: 2004 },
          { creator: 'Someone Else', title: 'Other', year: 1900 }
        ]
      }
    });
    vi.stubGlobal('fetch', fetch);

    const meta = await archiveOrgProvider.fetchByISBN('9780743273565');

    expect(fetch).toHaveBeenCalledTimes(1);
    const url = (fetch.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain('https://archive.org/advancedsearch.php');
    expect(url).toContain('isbn:9780743273565');
    expect(meta).toEqual<BookMetadata>({
      title: 'The great Gatsby',
      author: 'Fitzgerald, F. Scott',
      year: 2004,
      isbn: '9780743273565'
    });
  });

  it('normalizes hyphenated input before querying and returns digits only', async () => {
    const fetch = mockFetch({ response: { docs: [{ title: 'T', creator: 'A', year: 2020 }] } });
    vi.stubGlobal('fetch', fetch);

    const meta = await archiveOrgProvider.fetchByISBN('978-0-7432-7356-5');

    const url = (fetch.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain('isbn:9780743273565');
    expect(meta?.isbn).toBe('9780743273565');
  });

  it('returns null when the ISBN looks too short', async () => {
    const fetch = mockFetch({});
    vi.stubGlobal('fetch', fetch);

    expect(await archiveOrgProvider.fetchByISBN('123')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns null when the response has no docs', async () => {
    vi.stubGlobal('fetch', mockFetch({ response: { docs: [] } }));
    expect(await archiveOrgProvider.fetchByISBN('9780743273565')).toBeNull();
  });

  it('returns null on a non-ok response', async () => {
    vi.stubGlobal('fetch', mockFetch({}, false));
    expect(await archiveOrgProvider.fetchByISBN('9780743273565')).toBeNull();
  });

  it('returns null when fetch throws (offline)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    expect(await archiveOrgProvider.fetchByISBN('9780743273565')).toBeNull();
  });

  it('handles string creator arrays', async () => {
    vi.stubGlobal('fetch', mockFetch({
      response: { docs: [{ title: 'T', creator: ['Author A', 'Author B'], year: 2021 }] }
    }));
    const meta = await archiveOrgProvider.fetchByISBN('9780743273565');
    expect(meta?.author).toBe('Author A');
  });
});

describe('lookupISBN', () => {
  it('returns the provider result', async () => {
    const fake = { fetchByISBN: async () => ({ title: 'T', author: 'A', year: 2020, isbn: 'x' }) };
    const meta = await lookupISBN('isbn', fake);
    expect(meta).toEqual({ title: 'T', author: 'A', year: 2020, isbn: 'x' });
  });

  it('returns null when the provider finds nothing', async () => {
    const fake = { fetchByISBN: async () => null };
    expect(await lookupISBN('isbn', fake)).toBeNull();
  });
});
