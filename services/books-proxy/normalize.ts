/**
 * Pure normalizer — Google Books volume → the shape the app consumes.
 * No network, no Bun — importable by tests and by index.ts.
 */

export interface BookItem {
  title: string;
  author: string;
  year: number | null;
  isbn: string | null;
  coverUrl: string | null;
  description: string | null;
  /** First Google Books category — the closest honest genre signal Google gives. */
  genre: string | null;
}

/** Minimal shape of the Google Books volume response we rely on. */
export interface GoogleBooksVolume {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    industryIdentifiers?: { type?: string; identifier?: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    categories?: string[];
    description?: string;
  };
}

export function normalize(raw: GoogleBooksVolume): BookItem | null {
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
  const genre = Array.isArray(v.categories) && v.categories.length > 0 ? v.categories.find((c) => typeof c === 'string' && c.trim().length > 0)?.trim() ?? null : null;
  return { title: String(v.title), author, year, isbn, coverUrl, description, genre: genre ?? null };
}
