import type { PublicShelf, Review, Session } from '../src/backend/types';
export const MIN_RATINGS: number;
export function publicShelf(sessions: Session[], reviews: Review[], now?: number): PublicShelf;
