/**
 * Seed data — fictional, original content (spec R4).
 * ~16 books + 25 copies + 4 locations + a spice-rated discovery pool.
 * All titles/authors are invented; no real book metadata is copied.
 */
import type { Book, Copy, DiscoverCard, ShelfLocation } from './model';
import { newId } from './model';

const ORNAMENTS: Book['cover']['ornament'][] = ['wave', 'leaf', 'star', 'dots', 'band', 'ring'];

function cover(initials: string, palette: string, i: number): Book['cover'] {
  return { palette, ornament: ORNAMENTS[i % ORNAMENTS.length], initials };
}

const now = Date.now();
const isoDaysAgo = (n: number): string => new Date(now - n * 86_400_000).toISOString();

function book(partial: Omit<Book, 'id' | 'createdAt'> & { id?: string }, i: number): Book {
  return {
    id: partial.id ?? newId('bk'),
    createdAt: isoDaysAgo(30 - i * 3),
    ...partial
  };
}

export function buildSeed(): {
  books: Book[];
  copies: Copy[];
  locations: ShelfLocation[];
  discoverPool: DiscoverCard[];
} {
  const books: Book[] = [
    book({
      title: 'The Marginal Notes Atelier',
      author: 'Rosalind Quill',
      genre: 'Literary fiction',
      year: 2026, pages: 312, tropes: [],
      cover: cover('MN', 'forest', 0),
      status: 'reading', rating: 4, review: 'Beautiful pacing, the editor of this manuscript reads with the marginal notes.',
      notes: 'Think about re-reading after finishing.', progress: 0.6,
      startedAt: isoDaysAgo(4), finishedAt: null, timesRead: 1, spice: null,
      contentWarnings: [], isbn: null
    }, 0),
    book({
      title: 'A Second Cup at Dawn',
      author: 'Wren Marlowe',
      genre: 'Romance',
      year: 2024, pages: 368, tropes: ['Slow Burn'],
      cover: cover('SC', 'sunset', 1),
      status: 'read', rating: 5, review: 'Every chapter was a warm-up. Held my breath on the last page.',
      notes: '', progress: 1, startedAt: isoDaysAgo(18), finishedAt: isoDaysAgo(9), timesRead: 1,
      spice: 3, contentWarnings: [], isbn: null
    }, 1),
    book({
      title: 'The Paper Archive',
      author: 'Josiah Hart',
      genre: 'Mystery',
      year: 2025, pages: 402, tropes: [],
      cover: cover('PA', 'ocean', 2),
      status: 'want', rating: null, review: '', notes: '', progress: 0,
      startedAt: null, finishedAt: null, timesRead: 0, spice: null,
      contentWarnings: [], isbn: null
    }, 2),
    book({
      title: 'Salt on the Sleeve',
      author: 'Ines Aguilar',
      genre: 'Romance',
      year: 2023, pages: 296, tropes: ['Enemies to Lovers', 'Grumpy / Sunshine'],
      cover: cover('SO', 'amber', 3),
      status: 'reread', rating: 4, review: 'I keep coming back to it. The argument was always the romance.',
      notes: 'Finish by March.', progress: 1, startedAt: isoDaysAgo(240), finishedAt: isoDaysAgo(180),
      timesRead: 2, spice: 2, contentWarnings: [], isbn: null
    }, 3),
    book({
      title: 'The Cartographer’s Daughter',
      author: 'Elio Brand',
      genre: 'Adventure',
      year: 2024, pages: 428, tropes: [],
      cover: cover('CD', 'coal', 4),
      status: 'read', rating: 4, review: 'Gorgeous map sequences. Reads like a tide pooling in your hands.',
      notes: '', progress: 1, startedAt: isoDaysAgo(70), finishedAt: isoDaysAgo(50), timesRead: 1,
      spice: null, contentWarnings: [], isbn: null
    }, 4),
    book({
      title: 'Embers and Ink',
      author: 'Julian Pierce',
      genre: 'Romance',
      year: 2022, pages: 340, tropes: ['Forced Proximity', 'Business'],
      cover: cover('EI', 'wine', 5),
      status: 'read', rating: 3, review: 'Strong engine, but the ending rushes the payoff.',
      notes: '', progress: 1, startedAt: isoDaysAgo(150), finishedAt: isoDaysAgo(120), timesRead: 1,
      spice: 4, contentWarnings: [], isbn: null
    }, 5),
    book({
      title: 'The Night Florist',
      author: 'Marta Egan',
      genre: 'Romance',
      year: 2021, pages: 304, tropes: ['Slow Burn', 'Academic'],
      cover: cover('NF', 'plum', 6),
      status: 'want', rating: null, review: '', notes: 'Start on the train.', progress: 0,
      startedAt: null, finishedAt: null, timesRead: 0, spice: 2, contentWarnings: [], isbn: null
    }, 6),
    book({
      title: 'A Brief History of Quiet Rain',
      author: 'Ingrid Falk',
      genre: 'Literary fiction',
      year: 2020, pages: 248, tropes: [],
      cover: cover('QR', 'sage', 7),
      status: 'read', rating: 5, review: 'The prose is surgical. Every page felt like weather.',
      notes: '', progress: 1, startedAt: isoDaysAgo(200), finishedAt: isoDaysAgo(170), timesRead: 1,
      spice: null, contentWarnings: [], isbn: null
    }, 7),
    book({
      title: 'The Locksmith’s Ledger',
      author: 'Theodore Wren',
      genre: 'Mystery',
      year: 2019, pages: 386, tropes: [],
      cover: cover('LL', 'ocean', 1),
      status: 'want', rating: null, review: '', notes: '', progress: 0,
      startedAt: null, finishedAt: null, timesRead: 0, spice: null, contentWarnings: [], isbn: null
    }, 8),
    book({
      title: 'The Beekeeper’s Dilemma',
      author: 'Astrid Lenz',
      genre: 'Romance',
      year: 2025, pages: 282, tropes: ['Grumpy / Sunshine', 'Forbidden'],
      cover: cover('BD', 'forest', 2),
      status: 'reading', rating: 5, review: '', notes: '', progress: 0.35,
      startedAt: isoDaysAgo(12), finishedAt: null, timesRead: 1, spice: 3,
      contentWarnings: [], isbn: null
    }, 9),
    book({
      title: 'Cartography of Small Towns',
      author: 'Amos Reef',
      genre: 'Memoir',
      year: 2018, pages: 224, tropes: [],
      cover: cover('CS', 'coal', 3),
      status: 'read', rating: 4, review: '', notes: '', progress: 1,
      startedAt: isoDaysAgo(300), finishedAt: isoDaysAgo(260), timesRead: 1,
      spice: null, contentWarnings: [], isbn: null
    }, 10),
    book({
      title: 'The Lantern Keeper',
      author: 'Zara Cole',
      genre: 'Fantasy',
      year: 2023, pages: 512, tropes: [],
      cover: cover('LK', 'sunset', 4),
      status: 'read', rating: 4, review: 'Dense and lovely. The world runs on amber light.',
      notes: 'Re-read for the lullaby chapter.', progress: 1,
      startedAt: isoDaysAgo(140), finishedAt: isoDaysAgo(105), timesRead: 1,
      spice: null, contentWarnings: [], isbn: null
    }, 11)
  ];

  const locations: ShelfLocation[] = [
    { id: newId('loc'), name: 'Living Room Shelf', room: 'Living Room', capacity: 60 },
    { id: newId('loc'), name: 'Reading Nook', room: 'Bedroom', capacity: 24 },
    { id: newId('loc'), name: 'Storage Box', room: 'Basement', capacity: 40 },
    { id: newId('loc'), name: 'Window Sill', room: 'Office', capacity: 12 }
  ];

  // Copies: ~25 across locations and the library
  const copies: Copy[] = [];
  const conditions: Copy['condition'][] = ['mint', 'good', 'fair', 'poor'];
  for (let i = 0; i < 26; i++) {
    const location = locations[i % locations.length];
    const bookIdx = i % books.length;
    const borrowState = i === 3 || i === 5; // two out right now
    const copy: Copy = {
      id: newId('cp'),
      bookId: books[bookIdx].id,
      locationId: location.id,
      condition: conditions[i % conditions.length],
      status: borrowState ? 'checked-out' : 'owned',
      borrower: borrowState ? (i === 3 ? 'Mara' : 'Theo') : null,
      dueDate: borrowState ? isoDaysAgo(-2).slice(0, 10) : null,
      createdAt: isoDaysAgo(20)
    };
    copies.push(copy);
  }

  const discoverPool: DiscoverCard[] = [
    {
      id: newId('disc'),
      title: 'The Honey Jar',
      author: 'Nadia Verhoeven',
      tropes: ['Grumpy / Sunshine', 'Slow Burn'],
      spice: 2,
      year: 2024,
      ratingAvg: 4.6,
      pairNote: 'Pairs with A Second Cup at Dawn'
    },
    {
      id: newId('disc'),
      title: 'The Cartographer’s Return',
      author: 'Elena Marchetti',
      tropes: ['Second Chance', 'Business'],
      spice: 3,
      year: 2025,
      ratingAvg: 4.4,
      pairNote: 'Pairs with The Paper Archive'
    },
    {
      id: newId('disc'),
      title: 'A Winter of Thorns',
      author: 'Caspian Wren',
      tropes: ['Enemies to Lovers', 'Forbidden'],
      spice: 4,
      year: 2025,
      ratingAvg: 4.2,
      pairNote: 'Pairs with Salt on the Sleeve'
    },
    {
      id: newId('disc'),
      title: 'The Lonely Librarian',
      author: 'Josephine Avery',
      tropes: ['Slow Burn', 'Academic'],
      spice: 1,
      year: 2024,
      ratingAvg: 4.5,
      pairNote: 'Pairs with The Marginal Notes Atelier'
    },
    {
      id: newId('disc'),
      title: 'The Harbor Edit',
      author: 'Lennox Ashby',
      tropes: ['Family / Mafia', 'Business'],
      spice: 2,
      year: 2023,
      ratingAvg: 4.1,
      pairNote: 'Pairs with Embers and Ink'
    },
    {
      id: newId('disc'),
      title: 'The Sunday Table',
      author: 'Greta Hollow',
      tropes: ['Redemption', 'Slow Burn'],
      spice: 2,
      year: 2024,
      ratingAvg: 4.7,
      pairNote: 'Pairs with The Lantern Keeper'
    }
  ];

  return { books, copies, locations, discoverPool };
}
