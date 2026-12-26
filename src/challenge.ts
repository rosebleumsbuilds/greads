import type { Book } from './backend/types';

export const YEAR = 2027;
export interface Prompt { id: string; label: string; about: string; ask: string[]; books: Book[] }

// Title, author, year first published, cover. Books with no cover yet are looked up when they are shown.
type Row = [title: string, author: string, year: number, cover?: string];
const prompt = (id: string, label: string, about: string, ask: string[], rows: Row[]): Prompt =>
  ({ id, label, about, ask, books: rows.map(([title, author, year, cover]) => ({ title, author, year, cover: cover ?? null })) });

/** The ids are saved with members' books and listed in firestore.rules, so change a label freely but never an id. */
export const PROMPTS: Prompt[] = [
  prompt('creativity', 'That inspires creativity',
    'A book that leaves you wanting to make something. It could be about how artists work, or a story so inventive that you reach for a pen, a pan or a paintbrush when it ends.',
    ['What did you want to make, or make again, after reading it?', 'What does it say about getting stuck, and getting going?', 'Which idea would you steal for your own work or home?'],
    [['The Creative Act', 'Rick Rubin', 2023], ['Big Magic', 'Elizabeth Gilbert', 2015], ['Bird by Bird', 'Anne Lamott', 1994], ['The Artist’s Way', 'Julia Cameron', 1992], ['Steal Like an Artist', 'Austin Kleon', 2012], ['Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 2022]]),
  prompt('feelings', 'Exploring feelings and sensations',
    'A book you feel in your body as much as your head. Look for grief, desire, joy or longing up close, or writing that makes you smell, taste and hear the scene.',
    ['Which feeling stayed with you the longest?', 'Was there a passage you could almost taste, smell or hear?', 'Did it put words to something you hadn’t been able to name?'],
    [['Crying in H Mart', 'Michelle Zauner', 2021], ['Perfume', 'Patrick Süskind', 1985], ['Normal People', 'Sally Rooney', 2018], ['Never Let Me Go', 'Kazuo Ishiguro', 2005], ['Atlas of the Heart', 'Brené Brown', 2021], ['Before the Coffee Gets Cold', 'Toshikazu Kawaguchi', 2015]]),
  prompt('earth', 'About planet Earth',
    'A book where the natural world takes the lead. Forests, oceans, fungi, animals and climate all count, in science writing or in fiction.',
    ['What did you notice outdoors after reading it?', 'What surprised you most about how nature works?', 'Did it leave you hopeful, worried or both?'],
    [['Braiding Sweetgrass', 'Robin Wall Kimmerer', 2013], ['The Overstory', 'Richard Powers', 2018], ['An Immense World', 'Ed Yong', 2022], ['Silent Spring', 'Rachel Carson', 1962], ['Entangled Life', 'Merlin Sheldrake', 2020], ['Migrations', 'Charlotte McConaghy', 2020]]),
  prompt('society', 'About society and people',
    'A book about how we live together: who holds power, who gets left out, and why people do what they do.',
    ['Whose point of view was new to you?', 'What does it say is broken, and who could fix it?', 'Where do you see the same thing around you?'],
    [['Sapiens', 'Yuval Noah Harari', 2011], ['Evicted', 'Matthew Desmond', 2016], ['Invisible Women', 'Caroline Criado Perez', 2019], ['Caste', 'Isabel Wilkerson', 2020], ['Behind the Beautiful Forevers', 'Katherine Boo', 2012], ['Yellowface', 'R. F. Kuang', 2023]]),
  prompt('genre', 'From a genre you don’t usually read',
    'Step away from your usual shelf. If you live in novels, try poetry or a graphic memoir. If you only read nonfiction, try a mystery or a romance. Each title below is a friendly way into a different genre.',
    ['Why had you been avoiding this genre?', 'What does it do better than the books you usually pick?', 'Would you read another one? Who in the club could suggest it?'],
    [['And Then There Were None', 'Agatha Christie', 1939], ['Persepolis', 'Marjane Satrapi', 2000], ['Beach Read', 'Emily Henry', 2020], ['Mexican Gothic', 'Silvia Moreno-Garcia', 2020], ['Project Hail Mary', 'Andy Weir', 2021], ['Devotions', 'Mary Oliver', 2017]]),
  prompt('history', 'Featuring historical events',
    'A book set against something that really happened, whether it’s history told straight or a novel that puts you in the middle of it.',
    ['What did you know about this event before, and what changed?', 'Whose side of history does it tell?', 'If it’s fiction, what do you think the author invented, and why?'],
    [['The Book Thief', 'Markus Zusak', 2005], ['All the Light We Cannot See', 'Anthony Doerr', 2014], ['Homegoing', 'Yaa Gyasi', 2016], ['Insurrecto', 'Gina Apostol', 2018], ['Wolf Hall', 'Hilary Mantel', 2009], ['The Nightingale', 'Kristin Hannah', 2015]]),
  prompt('humanity', 'To restore your faith in humanity',
    'A book for a hard week. Think unlikely friendships, small kindnesses and people showing up for each other.',
    ['Which act of kindness got to you?', 'Did the hope feel earned?', 'Who would you give this book to?'],
    [['A Man Called Ove', 'Fredrik Backman', 2012], ['The House in the Cerulean Sea', 'TJ Klune', 2020], ['Humankind', 'Rutger Bregman', 2019], ['Remarkably Bright Creatures', 'Shelby Van Pelt', 2022], ['Tuesdays with Morrie', 'Mitch Albom', 1997], ['A Psalm for the Wild-Built', 'Becky Chambers', 2021]]),
  prompt('skill', 'That teaches you a skill',
    'A book you can use. Learn to cook, draw, write, negotiate or tidy, and try at least one thing from it before you count it as read.',
    ['What did you try, and how did it go?', 'What’s the one tip you’ll still use next year?', 'Was a book a good way to learn this?'],
    [['Salt, Fat, Acid, Heat', 'Samin Nosrat', 2017], ['Atomic Habits', 'James Clear', 2018], ['On Writing', 'Stephen King', 2000], ['Never Split the Difference', 'Chris Voss', 2016], ['The Life-Changing Magic of Tidying Up', 'Marie Kondo', 2011], ['Drawing on the Right Side of the Brain', 'Betty Edwards', 1979]]),
  prompt('new', `Published in ${YEAR}`,
    `Something brand new. Any book first published in ${YEAR} counts, so watch the new releases table. The titles below are announced for the first half of the year, and dates can move.`,
    ['Did it live up to what you’d heard?', 'Does it feel like a book of its moment?', 'Do you think people will still read it in ten years?'],
    [['Serious Music', 'Percival Everett', 2027], ['The Last Days of Vic & Coco', 'Taylor Jenkins Reid', 2027], ['Miss Lambert Steps Aboard Danger', 'Kazuo Ishiguro', 2027], ['Modern Classic', 'Emily Henry', 2027], ['Life Beyond Measure', 'Ed Yong', 2027], ['The Fire', 'Kristin Hannah', 2027]]),
  prompt('adulting', 'To aid you in adulting',
    'A book for the parts of grown-up life nobody explained: money, chores, boundaries, work and time.',
    ['What do you wish you’d known at eighteen?', 'What will you do differently this month?', 'Which advice did you disagree with?'],
    [['The Psychology of Money', 'Morgan Housel', 2020], ['Adulting', 'Kelly Williams Brown', 2013], ['How to Keep House While Drowning', 'KC Davis', 2022], ['Set Boundaries, Find Peace', 'Nedra Glover Tawwab', 2021], ['The Defining Decade', 'Meg Jay', 2012], ['Four Thousand Weeks', 'Oliver Burkeman', 2021]]),
  prompt('culture', 'That broadens your cultural understanding',
    'A book that takes you inside a culture that isn’t your own, ideally written by someone who knows it from the inside.',
    ['What did you have to look up?', 'Which custom or belief made more sense by the end?', 'What would someone from that culture want you to notice?'],
    [['Things Fall Apart', 'Chinua Achebe', 1958], ['Half of a Yellow Sun', 'Chimamanda Ngozi Adichie', 2006], ['The Namesake', 'Jhumpa Lahiri', 2003], ['Convenience Store Woman', 'Sayaka Murata', 2016], ['America Is Not the Heart', 'Elaine Castillo', 2018], ['The Spirit Catches You and You Fall Down', 'Anne Fadiman', 1997]]),
  prompt('future', 'That imagines the future',
    'A book set in a time that hasn’t happened yet. It can be near or far, bleak or bright.',
    ['Which part feels closest to coming true?', 'Would you want to live there?', 'What is the author really saying about today?'],
    [['Station Eleven', 'Emily St. John Mandel', 2014], ['Klara and the Sun', 'Kazuo Ishiguro', 2021], ['Parable of the Sower', 'Octavia E. Butler', 1993], ['The Ministry for the Future', 'Kim Stanley Robinson', 2020], ['The Handmaid’s Tale', 'Margaret Atwood', 1985], ['The Dispossessed', 'Ursula K. Le Guin', 1974]]),
];
