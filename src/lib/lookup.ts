/**
 * Metadata lookup for a scanned ISBN — Archive.org's keyless, CORS-open
 * search (advancedsearch.php — the legacy /services/search/v1/books.json
 * endpoint is dead and returns 404).
 *
 * Mockable behind a provider interface so tests never touch the network.
 *
 * Offline / failure is fine (spec R6): callers get null and the form continues
 * with manual fields pre-filled with the ISBN only.
 */
export interface BookMetadata {
  title: string;
  author: string;
  year: number | null;
  isbn: string;
}

const ARCHIVE_URL = 'https://archive.org/advancedsearch.php';

export interface LookupProvider {
  fetchByISBN(isbn: string): Promise<BookMetadata | null>;
}

/**
 * Archive.org creators look like "Fitzgerald, F. Scott (Francis Scott), 1896-1940".
 * Keep the name, drop the parenthetical and the trailing dates — we're a book
 * manager, not a library catalog.
 */
function cleanAuthor(creator: unknown): string {
  const raw = Array.isArray(creator) ? creator[0] : creator;
  if (typeof raw !== 'string') return '';
  // Drop a trailing date range / qualifier (", 1896-1940" or ", author")
  let author = raw
    .replace(/,\s*\d{4}(\s*-\s*\d{4})?\s*$/, '')
    .replace(/,\s*author\s*$/i, '')
    .trim();
  // Drop parentheticals ("(Francis Scott)")
  author = author.replace(/\s*\([^)]*\)/g, '').trim();
  // Clean a trailing comma left by the date/qualifier strip
  author = author.replace(/,\s*$/, '').trim();
  return author;
}

export const archiveOrgProvider: LookupProvider = {
  async fetchByISBN(isbn) {
    const clean = isbn.replace(/[^0-9]/g, '');
    if (clean.length < 10) return null;
    try {
      const url = `${ARCHIVE_URL}?q=isbn:${encodeURIComponent(clean)}&fl[]=title&fl[]=creator&fl[]=year&output=json&rows=5`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        response?: { docs?: Array<Record<string, unknown>> };
      };
      const docs = json.response?.docs;
      if (!docs || docs.length === 0) return null;
      const doc = docs[0];
      const title = typeof doc.title === 'string' ? doc.title : '';
      if (!title) return null;
      const author = cleanAuthor(doc.creator);
      const yearRaw = doc.year as number | string | undefined;
      const year = typeof yearRaw === 'number' ? yearRaw : yearRaw ? Number(yearRaw) : null;
      return {
        title,
        author,
        year: Number.isFinite(year) ? (year as number) : null,
        isbn: clean
      };
    } catch {
      return null;
    }
  }
};

/** Default provider — no network in tests (swap via dependency injection). */
export const defaultLookupProvider: LookupProvider = archiveOrgProvider;

export async function lookupISBN(
  isbn: string,
  provider: LookupProvider = defaultLookupProvider
): Promise<BookMetadata | null> {
  return provider.fetchByISBN(isbn);
}
