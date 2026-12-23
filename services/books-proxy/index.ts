/**
 * bookbound-books — the internal Google Books proxy.
 *
 * The Bookbound PWA talks to this service (same origin, via the app's nginx
 * reverse proxy) so the Google Books API key never ships to the browser.
 *
 * Endpoints:
 *   GET /healthz                 → "ok" (liveness/readiness)
 *   GET /api/books?q=<query>&max=<n>
 *       → { query, items: [ { title, author, year, isbn, coverUrl, description } ] }
 *       → { error: '...' }      → 400/502 with a JSON message
 *
 * Never expose this service publicly (no HTTPRoute, ClusterIP-only).
 */

const PORT = Number(process.env.PORT ?? 8080);
const API_KEY = process.env.GOOGLE_BOOKS_API_KEY ?? '';
const BOOKS_ENDPOINT = 'https://www.googleapis.com/books/v1/volumes';
const MAX_RESULTS = 20;

interface BookItem {
  title: string;
  author: string;
  year: number | null;
  isbn: string | null;
  coverUrl: string | null;
  description: string | null;
}

/** Minimal shape of the Google Books volume response we rely on. */
interface GoogleBooksVolume {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    industryIdentifiers?: { type?: string; identifier?: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    description?: string;
  };
}

interface GoogleBooksResponse {
  items?: GoogleBooksVolume[];
}

function normalize(raw: GoogleBooksVolume): BookItem | null {
  const v = raw?.volumeInfo;
  if (!v?.title) return null;
  const authors = Array.isArray(v.authors) ? v.authors : v.authors ? [v.authors] : [];
  const author = authors.join(', ') || '';
  const published = typeof v.publishedDate === 'string' ? v.publishedDate : '';
  const yearMatch = published.match(/^(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  const isbn =
    (v.industryIdentifiers ?? []).find((i) => i?.type === 'ISBN_13')?.identifier ??
    (v.industryIdentifiers ?? []).find((i) => i?.type === 'ISBN_10')?.identifier ??
    null;
  // Google Books serves HTTPS thumbnails with a lh4/lh3 suffix — keep the
  // full URL (the app renders <img> tags; Google's image host is CORS-open
  // for images and plain <img> doesn't need CORS anyway).
  let coverUrl = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null;
  if (coverUrl) coverUrl = coverUrl.replace(/^http:\/\//, 'https://');
  const description = typeof v.description === 'string' && v.description.length > 0 ? v.description : null;
  return { title: String(v.title), author, year, isbn, coverUrl, description };
}

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-cache', ...(init.headers ?? {}) }
  });
}

const server = Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/healthz') {
      return new Response('ok\n', { headers: { 'content-type': 'text/plain' } });
    }

    if (path === '/api/books' && request.method === 'GET') {
      const query = (url.searchParams.get('q') ?? '').trim();
      if (!query) {
        return json({ error: 'Missing required query parameter: q' }, { status: 400 });
      }
      if (!API_KEY) {
        return json({ error: 'Google Books API key is not configured on this service.' }, { status: 503 });
      }
      const max = Math.min(MAX_RESULTS, Math.max(1, Number(url.searchParams.get('max') ?? 10) || 10));

      const target = `${BOOKS_ENDPOINT}?q=${encodeURIComponent(query)}&maxResults=${max}&key=${encodeURIComponent(API_KEY)}`;
      let upstream: Response;
      try {
        upstream = await fetch(target, { headers: { accept: 'application/json' } });
      } catch (err) {
        return json({ error: 'Upstream search failed', detail: String(err).slice(0, 200) }, { status: 502 });
      }
      if (!upstream.ok) {
        const detail = await upstream.text().catch(() => '');
        return json({ error: `Google Books returned ${upstream.status}`, detail: detail.slice(0, 300) }, { status: 502 });
      }
      let data: GoogleBooksResponse;
      try {
        data = (await upstream.json()) as GoogleBooksResponse;
      } catch {
        // Google returns an HTML interstitial/block page in some states —
        // report it honestly instead of serving a fake success.
        return json({ error: 'Google Books returned a non-JSON response' }, { status: 502 });
      }
      const items = (data.items ?? []).map(normalize).filter((i): i is BookItem => i !== null);
      return json({ query, total: items.length, items });
    }

    return json({ error: 'Not found' }, { status: 404 });
  }
});

console.log(`bookbound-books listening on :${server.port}`);
