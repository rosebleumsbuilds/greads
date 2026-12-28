// Finds books and their covers. Open Library comes first because it is free and needs no key;
// Google Books fills in what it lacks. Only a short reference to a cover is ever saved, never the picture.
import type { Book } from './types';

/** A title or name without its capitals, spaces and punctuation, for comparing. */
export const plain = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const ask = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`Book search: ${r.status}`); return r.json(); };

async function openLibrary(title: string, author: string): Promise<Book[]> {
  const q = new URLSearchParams({ title: title.replace(/[’']/g, "'"), ...(author && { author }), fields: 'title,author_name,first_publish_year,cover_i', limit: '10' });
  const url = `https://openlibrary.org/search.json?${q}`;
  const { docs = [] } = await ask(url).catch(() => ask(url)); // it drops the odd request
  return docs.filter((d: { cover_i?: number }) => d.cover_i && d.cover_i > 0)
    .map((d: { title: string; author_name?: string[]; first_publish_year?: number; cover_i: number }) =>
      ({ title: d.title, author: d.author_name?.[0] ?? '', year: d.first_publish_year ?? null, cover: `ol:${d.cover_i}` }));
}

async function googleBooks(title: string, author: string): Promise<Book[]> {
  const key = import.meta.env.VITE_GOOGLE_MAPS_KEY;
  if (!key) return [];
  const q = new URLSearchParams({ q: `intitle:"${title}"${author ? ` inauthor:"${author}"` : ''}`, printType: 'books', maxResults: '10', fields: 'items(id,volumeInfo(title,authors,publishedDate,imageLinks/thumbnail))', key });
  const { items = [] } = await ask(`https://www.googleapis.com/books/v1/volumes?${q}`);
  return items.filter((i: { volumeInfo: { imageLinks?: object } }) => i.volumeInfo.imageLinks)
    .map((i: { id: string; volumeInfo: { title: string; authors?: string[]; publishedDate?: string } }) =>
      ({ title: i.volumeInfo.title, author: i.volumeInfo.authors?.[0] ?? '', year: Number(i.volumeInfo.publishedDate?.slice(0, 4)) || null, cover: `gb:${i.id}` }));
}

const found = new Map<string, Promise<Book[]>>();

/** Up to six matches that have a cover, best first. */
export function findBooks(title: string, author: string): Promise<Book[]> {
  const key = `${plain(title)}|${plain(author)}`;
  if (!plain(title)) return Promise.resolve([]);
  if (!found.has(key)) {
    const search = (async () => {
      const first = await openLibrary(title, author).catch((e: Error) => e);
      const all = first instanceof Error || !first.length ? await googleBooks(title, author).catch((e: Error) => { if (first instanceof Error) throw e; return []; }) : first;
      // The same title goes ahead of study guides and box sets.
      const same = (b: Book) => (plain(b.title) === plain(title) ? 0 : plain(b.title).startsWith(plain(title)) ? 1 : 2);
      return all.sort((a, b) => same(a) - same(b)).slice(0, 6);
    })();
    found.set(key, search);
    search.catch(() => found.delete(key));
  }
  return found.get(key)!;
}

export function coverUrl(cover: string): string {
  const id = encodeURIComponent(cover.slice(3));
  return cover.startsWith('ol:') ? `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`
    : `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=1&w=400&source=gbs_api`;
}
