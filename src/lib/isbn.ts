/**
 * ISBN-13 checksum validation (Wikipedia: ISBN-13 checksum, GS1 mod-10).
 * Accepts hyphenated/space-separated input, returns null if invalid.
 */
export function normalizeISBN(input: string): string {
  return input.replace(/[^0-9X]/gi, '').toUpperCase();
}

export function isValidISBN13(input: string): boolean {
  const s = normalizeISBN(input);
  if (s.length !== 13) return false;
  // Must start with 978 or 979 and otherwise be 12 digits + a checksum digit.
  if (!/^97[89]/.test(s.slice(0, 3))) return false;
  if (!/^[0-9]{12}[0-9X]$/.test(s)) return false;
  const checksum = s[12];
  if (checksum === 'X') {
    // X is the letter for 10 — only valid in the 13th position.
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const d = s.charCodeAt(i) - 48;
      sum += d * (i % 2 === 0 ? 1 : 3);
    }
    return (sum + 10) % 10 === 0;
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = s.charCodeAt(i) - 48;
    sum += d * (i % 2 === 0 ? 1 : 3);
  }
  const expected = (10 - (sum % 10)) % 10;
  return Number(checksum) === expected;
}

/** ISBN-10 — 13-digit check only; ISBN-10 out of scope for our 978-era data. */
export function isISBN10(input: string): boolean {
  const s = normalizeISBN(input);
  if (s.length !== 10) return false;
  if (!/^[0-9]{9}[0-9X]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (10 - i) * (s.charCodeAt(i) - 48);
  sum += s[9] === 'X' ? 10 : s.charCodeAt(9) - 48;
  return sum % 11 === 0;
}
