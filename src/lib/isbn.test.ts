import { describe, expect, it } from 'vitest';
import { isValidISBN13, normalizeISBN, isISBN10 } from './isbn';

describe('isbn', () => {
  it('validates 978 with checksum', () => {
    expect(isValidISBN13('978-0-13-468599-1')).toBe(true);
    expect(isValidISBN13('9780134685991')).toBe(true);
    expect(isValidISBN13('978-3-16-148410-0')).toBe(true);
  });

  it('rejects bad checksums', () => {
    expect(isValidISBN13('978-0-13-468599-2')).toBe(false);
    expect(isValidISBN13('9780000000000')).toBe(false); // too short
    expect(isValidISBN13('1234567890123')).toBe(false); // not 978/979
    expect(isValidISBN13('978-0-13')).toBe(false); // too short
  });

  it('accepts non-hyphenated/whitespace-tolerant input', () => {
    expect(isValidISBN13('9780134685991')).toBe(true);
  });

  it('normalizeISBN strips hyphens and uppercases', () => {
    expect(normalizeISBN('978-0-13-468599-1 ')).toBe('9780134685991');
  });

  it('isISBN10 validates checksum (trailing X)', () => {
    expect(isISBN10('0-306-40615-2')).toBe(true);
    expect(isISBN10('0-306-40615-3')).toBe(false);
  });
});
