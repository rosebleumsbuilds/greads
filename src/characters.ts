/** The profile characters made by art/genres.py: a girl, a guy and a creature for each genre. */
const files = import.meta.glob<string>('./assets/characters/*.webp', { eager: true, import: 'default', query: '?url' });

const GENRES: [genre: string, characters: [file: string, name: string][]][] = [
  ['Science fiction', [['scifi-girl', 'Star pilot'], ['scifi-guy', 'Astronaut'], ['scifi-alien', 'Alien']]],
  ['Fantasy', [['fantasy-girl', 'Elf'], ['fantasy-guy', 'Wizard'], ['fantasy-dragon', 'Dragon']]],
  ['Poetry', [['poetry-girl', 'Lyric poet'], ['poetry-guy', 'Laurel poet'], ['poetry-raven', 'Raven']]],
  ['Mystery', [['mystery-girl', 'Private eye'], ['mystery-guy', 'Detective'], ['mystery-hound', 'Bloodhound']]],
  ['Horror', [['horror-girl', 'Gothic heroine'], ['horror-guy', 'Vampire'], ['horror-ghost', 'Ghost']]],
  ['Memoir, essays & biography', [['memoir-girl', 'Essayist'], ['memoir-guy', 'Biographer'], ['memoir-typewriter', 'Typewriter']]],
  ['Thriller', [['thriller-girl', 'Spy'], ['thriller-guy', 'Secret agent'], ['thriller-shark', 'Shark']]],
  ['Nonfiction', [['nonfiction-girl', 'Scientist'], ['nonfiction-guy', 'Explorer'], ['nonfiction-owl', 'Wise owl']]],
  ['Historical fiction', [['historical-girl', '1920s flapper'], ['historical-guy', 'Naval captain'], ['historical-horse', 'War horse']]],
  ['Romance', [['romance-girl', 'Sweetheart'], ['romance-guy', 'Heartthrob'], ['romance-heart', 'Cupid heart']]],
  ['Young adult', [['ya-girl', 'Rebel archer'], ['ya-guy', 'Academy student'], ['ya-werewolf', 'Werewolf']]],
  ['Graphic novels', [['comic-girl', 'Superheroine'], ['comic-guy', 'Manga hero'], ['comic-pow', 'POW! burst']]],
  ['Literary fiction', [['literary-girl', 'Cafe novelist'], ['literary-guy', 'Indie bookseller'], ['literary-cat', 'Bookish cat']]],
  ['Classics', [['classics-girl', 'Shakespearean lady'], ['classics-guy', 'Victorian gent'], ['classics-rabbit', 'White rabbit']]],
];

export const CHARACTERS = GENRES.map(([genre, list]) => ({ genre, list: list.map(([file, name]) => ({ id: file, name, src: files[`./assets/characters/${file}.webp`] })) }));

/** Every picture in one list. Anyone who hasn't chosen a picture gets one of these. */
export const CAST = CHARACTERS.flatMap((g) => g.list.map((c) => c.src));
