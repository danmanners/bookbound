import { describe, expect, it, vi, afterEach } from 'vitest';
import { archiveOrgProvider, defaultLookupProvider, googleBooksProvider, lookupISBN, isbn13To10, isbn10To13, type BookMetadata } from './lookup';

function mockFetch(payload: unknown, ok = true) {
  return vi.fn(async () => ({ ok, json: async () => payload }) as Response);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ISBN conversion', () => {
  it('converts 978 ISBN-13 → ISBN-10', () => {
    expect(isbn13To10('9780743273565')).toBe('0743273567');
  });
  it('converts ISBN-10 → 978 ISBN-13', () => {
    expect(isbn10To13('0743273567')).toBe('9780743273565');
  });
  it('returns null for non-978/979 input', () => {
    expect(isbn13To10('1234567890123')).toBeNull();
  });
});

describe('archiveOrgProvider.fetchByISBN', () => {
  it('queries advancedsearch.php with the ISBN-10 form and parses docs', async () => {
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
    expect(url).toContain('advancedsearch.php');
    expect(decodeURIComponent(url)).toContain('isbn:0743273567');
    expect(meta).toEqual<BookMetadata>({
      title: 'The great Gatsby',
      author: 'Fitzgerald, F. Scott',
      year: 2004,
      isbn: '9780743273565',
      genre: null,
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780743273565-M.jpg'
    });
  });

  it('normalizes hyphenated input before querying', async () => {
    const fetch = mockFetch({ response: { docs: [{ title: 'T', creator: 'A', year: 2020 }] } });
    vi.stubGlobal('fetch', fetch);

    const meta = await archiveOrgProvider.fetchByISBN('978-0-7432-7356-5');

    const url = (fetch.mock.calls[0] as unknown as [string])[0];
    expect(decodeURIComponent(url)).toContain('isbn:0743273567');
    expect(meta?.isbn).toBe('9780743273565');
  });

  it('falls back to the 13-digit query when the 10-digit query finds nothing', async () => {
    const fetch = vi.fn(async (url: string) => {
      // first call (10-digit) finds nothing, second (13-digit) finds a doc
      const decoded = decodeURIComponent(url);
      if (decoded.includes('isbn:0743273567')) {
        return { ok: true, json: async () => ({ response: { numFound: 0, docs: [] } }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ response: { numFound: 1, docs: [{ title: 'T', creator: 'A', year: 2020 }] } })
      } as Response;
    });
    vi.stubGlobal('fetch', fetch);

    const meta = await archiveOrgProvider.fetchByISBN('9780743273565');
    expect(meta?.title).toBe('T');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('picks the doc whose own isbn array lists our ISBN', async () => {
    const fetch = mockFetch({
      response: {
        numFound: 2,
        docs: [
          { title: 'Wrong reprint', creator: 'X', year: 2020, isbn: ['0099999999'] },
          { title: 'The right book', creator: 'Y', year: 2021, isbn: ['0743273567'] }
        ]
      }
    });
    vi.stubGlobal('fetch', fetch);

    const meta = await archiveOrgProvider.fetchByISBN('9780743273565');
    expect(meta?.title).toBe('The right book');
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

describe('googleBooksProvider.fetchByISBN', () => {
  it('parses a proxy response into book metadata', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ items: [{ title: 'The Meritocracy Trap', author: 'Daniel Markovits', year: 2019, isbn: '9780735221994', genre: 'Biography & Autobiography' }] })
    } as Response)));
    const meta = await googleBooksProvider.fetchByISBN('9780735221994');
    expect(meta).toEqual<BookMetadata>({
      title: 'The Meritocracy Trap',
      author: 'Daniel Markovits',
      year: 2019,
      isbn: '9780735221994',
      genre: 'Biography & Autobiography',
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780735221994-M.jpg'
    });
  });

  it('requests /api/books with the ISBN-13 query', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ items: [{ title: 'T', author: 'A', year: 2020 }] }) } as Response));
    vi.stubGlobal('fetch', fetch);
    await googleBooksProvider.fetchByISBN('9780743273565');
    const url = (fetch.mock.calls[0] as unknown as [string])[0];
    expect(url).toContain('/api/books?q=isbn:');
    expect(decodeURIComponent(url)).toContain('isbn:9780743273565');
  });

  it('returns null when the proxy has no items', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ items: [] }) } as Response)));
    expect(await googleBooksProvider.fetchByISBN('9780743273565')).toBeNull();
  });

  it('returns null on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 502, json: async () => ({ error: 'x' }) } as Response)));
    expect(await googleBooksProvider.fetchByISBN('9780743273565')).toBeNull();
  });

  it('returns null on fetch throw (service down)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    expect(await googleBooksProvider.fetchByISBN('9780743273565')).toBeNull();
  });
});

describe('defaultLookupProvider', () => {
  it('falls back to the proxy when archive.org finds nothing', async () => {
    // archive.org finds nothing (empty docs) — proxy returns the book
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('advancedsearch.php')) {
        return { ok: true, json: async () => ({ response: { numFound: 0, docs: [] } }) } as Response;
      }
      return {
        ok: true,
        json: async () => ({ items: [{ title: 'Meritocracy', author: 'A', year: 2019, genre: 'Essays' }] })
      } as Response;
    });
    vi.stubGlobal('fetch', fetch);
    const meta = await defaultLookupProvider.fetchByISBN('9780743273565');
    expect(meta?.title).toBe('Meritocracy');
    expect(meta?.genre).toBe('Essays');
    // archive.org tried the 10-digit and 13-digit forms (both empty), then the proxy
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('does not call the proxy when archive.org succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('advancedsearch.php')) {
        return { ok: true, json: async () => ({ response: { numFound: 1, docs: [{ title: 'Gatsby', creator: 'Fitzgerald', year: 2020 }] } }) } as Response;
      }
      return { ok: true, json: async () => ({ items: [{ title: 'Should not reach', author: 'X', year: 2020 }] }) } as Response;
    }));
    const meta = await defaultLookupProvider.fetchByISBN('9780743273565');
    expect(meta?.title).toBe('Gatsby');
  });

  it('returns null when both sources find nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ response: { docs: [] }, items: [] }) } as Response)));
    expect(await defaultLookupProvider.fetchByISBN('9780743273565')).toBeNull();
  });
});

describe('lookupISBN', () => {
  it('returns the provider result', async () => {
    const fake = {
      fetchByISBN: async () => ({
        title: 'T', author: 'A', year: 2020, isbn: 'x', genre: null,
        coverUrl: 'https://covers.openlibrary.org/b/isbn/x-M.jpg'
      })
    };
    const meta = await lookupISBN('isbn', fake);
    expect(meta?.isbn).toBe('x');
  });

  it('returns null when the provider finds nothing', async () => {
    const fake = { fetchByISBN: async () => null };
    expect(await lookupISBN('isbn', fake)).toBeNull();
  });
});
