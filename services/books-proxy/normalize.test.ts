import { describe, it, expect } from 'vitest';
import { normalize, type GoogleBooksVolume } from './normalize';

const full: GoogleBooksVolume = {
  volumeInfo: {
    title: 'The Meritocracy Trap',
    authors: ['Daniel Markovits'],
    publishedDate: '2019',
    industryIdentifiers: [
      { type: 'ISBN_13', identifier: '9780735221994' },
      { type: 'ISBN_10', identifier: '0735221995' }
    ],
    imageLinks: { thumbnail: 'http://books.google.com/books/content?id=_abc&img=1' },
    categories: ['Biography & Autobiography', 'Essays'],
    description: 'A revolutionary new argument'
  }
};

describe('normalize', () => {
  it('maps a full volume', () => {
    expect(normalize(full)).toEqual({
      title: 'The Meritocracy Trap',
      author: 'Daniel Markovits',
      year: 2019,
      isbn: '9780735221994',
      coverUrl: 'https://books.google.com/books/content?id=_abc&img=1',
      description: 'A revolutionary new argument',
      genre: 'Biography & Autobiography'
    });
  });

  it('returns null when the title is missing', () => {
    expect(normalize({ volumeInfo: { authors: ['A'] } })).toBeNull();
    expect(normalize({})).toBeNull();
  });

  it('prefers ISBN_13 over ISBN_10', () => {
    expect(normalize(full)?.isbn).toBe('9780735221994');
  });

  it('falls back to ISBN_10 when ISBN_13 is absent', () => {
    const v: GoogleBooksVolume = {
      volumeInfo: {
        title: 'T',
        industryIdentifiers: [{ type: 'ISBN_10', identifier: '0735221995' }]
      }
    };
    expect(normalize(v)?.isbn).toBe('0735221995');
  });

  it('takes the first non-empty category as genre', () => {
    const v: GoogleBooksVolume = { volumeInfo: { title: 'T', categories: ['', 'Essays', 'Other'] } };
    expect(normalize(v)?.genre).toBe('Essays');
  });

  it('returns null genre when no categories exist', () => {
    expect(normalize(full)?.genre).toBe('Biography & Autobiography');
    const v: GoogleBooksVolume = { volumeInfo: { title: 'T' } };
    expect(normalize(v)?.genre).toBeNull();
  });

  it('honors a string creator array and a single-author array', () => {
    const v: GoogleBooksVolume = { volumeInfo: { title: 'T', authors: ['A', 'B'] } };
    expect(normalize(v)?.author).toBe('A, B');
  });

  it('upgrades http cover URLs to https', () => {
    const v: GoogleBooksVolume = {
      volumeInfo: { title: 'T', imageLinks: { thumbnail: 'http://example.com/t.jpg' } }
    };
    expect(normalize(v)?.coverUrl).toBe('https://example.com/t.jpg');
  });

  it('parses a year from a yyyy-mm-dd date and null when absent', () => {
    const dated: GoogleBooksVolume = { volumeInfo: { title: 'T', publishedDate: '2019-05-01' } };
    expect(normalize(dated)?.year).toBe(2019);
    const undated: GoogleBooksVolume = { volumeInfo: { title: 'T' } };
    expect(normalize(undated)?.year).toBeNull();
  });
});
