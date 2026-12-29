import type { Answers } from './backend/types';

/** The same rule as `cleanUsername` in functions/index.js. Usernames from before this rule keep working until they're changed. */
export const USERNAME = { pattern: '[A-Za-z_][A-Za-z0-9_]{4,19}', hint: '5 to 20 letters, numbers or underscores. It can’t start with a number.' };

/** What the leader reads before approving someone. The keys and lengths match `cleanAnswers` in functions/index.js. */
export const QUESTIONS: { key: keyof Answers; ask: string; max: number }[] = [
  { key: 'genre', ask: 'What’s your favorite genre?', max: 60 },
  { key: 'book', ask: 'What’s one book that’s influenced your thinking?', max: 300 },
  { key: 'hope', ask: 'What do you expect to gain from joining GReads?', max: 500 },
];
