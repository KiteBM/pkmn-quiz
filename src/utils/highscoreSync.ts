import { supabase } from '../lib/supabase';
import {
  isBetter,
  loadMap,
  saveMap,
  setSaveListener,
  type HighscoreEntry,
  type HighscoreMap,
  type Outcome,
} from './highscore';

interface HighscoreRow {
  user_id: string;
  key: string;
  outcome: Outcome;
  time_ms: number | null;
  solved_count: number;
  total: number;
  achieved_at: string;
}

function toRow(userId: string, key: string, entry: HighscoreEntry): HighscoreRow {
  return {
    user_id: userId,
    key,
    outcome: entry.outcome,
    time_ms: entry.timeMs ?? null,
    solved_count: entry.outcome === 'completed' ? entry.total : (entry.solvedCount ?? 0),
    total: entry.total,
    achieved_at: entry.achievedAt,
  };
}

function fromRow(row: HighscoreRow): HighscoreEntry {
  return {
    outcome: row.outcome,
    timeMs: row.time_ms ?? undefined,
    solvedCount: row.solved_count,
    total: row.total,
    achievedAt: row.achieved_at,
  };
}

// Push a freshly saved highscore to the server. Failures are ignored on purpose:
// the local copy stays, and the next login/app start uploads anything missing.
// Note: supabase query builders are lazy — the request is only sent once awaited.
setSaveListener(async (userId, key, entry) => {
  try {
    console.info('[highscores] upload after round:', key);
    const { error } = await supabase.from('highscores').upsert(toRow(userId, key, entry));
    if (error) console.warn('Highscore upload failed:', error.message);
  } catch (err) {
    console.warn('Highscore upload failed:', err);
  }
});

/**
 * Merge this account's local cache and the server copy into the best result
 * per key, store it locally and upload whatever the server lacks. Guest scores
 * are NOT touched here — they are only offered to the user (see findGuestCandidates).
 * Returns false when the server could not be reached (local data is untouched).
 */
export async function syncHighscores(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('highscores').select('*').eq('user_id', userId);
  if (error || !data) return false;

  const remote: HighscoreMap = {};
  for (const row of data as HighscoreRow[]) remote[row.key] = fromRow(row);

  const merged: HighscoreMap = { ...remote };
  for (const source of [loadMap(userId)]) {
    for (const [key, entry] of Object.entries(source)) {
      if (isBetter(entry, merged[key])) merged[key] = entry;
    }
  }

  const uploads: HighscoreRow[] = [];
  for (const [key, entry] of Object.entries(merged)) {
    if (isBetter(entry, remote[key])) uploads.push(toRow(userId, key, entry));
  }

  saveMap(userId, merged);

  if (uploads.length > 0) {
    console.info('[highscores] sync upload:', uploads.map((r) => r.key));
    const { error: uploadError } = await supabase.from('highscores').upsert(uploads);
    if (uploadError) return false;
  }
  return true;
}

export interface GuestCandidate {
  key: string;
  guest: HighscoreEntry;
  /** The account's current result for this configuration, if any. */
  current?: HighscoreEntry;
}

/** Guest highscores that are new or better than what the account already has. */
export function findGuestCandidates(userId: string): GuestCandidate[] {
  const account = loadMap(userId);
  const guest = loadMap(null);
  return Object.entries(guest)
    .filter(([key, entry]) => isBetter(entry, account[key]))
    .map(([key, entry]) => ({ key, guest: entry, current: account[key] }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

function declinedKey(userId: string): string {
  return `pokequiz:guestDeclined:${userId}`;
}

function signature(candidates: GuestCandidate[]): string {
  return JSON.stringify(
    candidates.map((c) => [c.key, c.guest.outcome, c.guest.timeMs ?? null, c.guest.solvedCount ?? null, c.guest.total])
  );
}

/** True if the user already said "no" to exactly this set of guest scores. */
export function wasDeclined(userId: string, candidates: GuestCandidate[]): boolean {
  try {
    return localStorage.getItem(declinedKey(userId)) === signature(candidates);
  } catch {
    return false;
  }
}

/** Remember the "no" so the question only returns when the guest scores change. */
export function rememberDeclined(userId: string, candidates: GuestCandidate[]): void {
  try {
    localStorage.setItem(declinedKey(userId), signature(candidates));
  } catch {
    // ignore
  }
}

/** Copy the offered guest scores into the account (and upload them). */
export async function applyGuestCandidates(userId: string, candidates: GuestCandidate[]): Promise<boolean> {
  const account = loadMap(userId);
  const rows: HighscoreRow[] = [];
  for (const c of candidates) {
    if (isBetter(c.guest, account[c.key])) {
      account[c.key] = c.guest;
      rows.push(toRow(userId, c.key, c.guest));
    }
  }
  saveMap(userId, account);
  if (rows.length === 0) return true;
  console.info('[highscores] guest scores accepted, upload:', rows.map((r) => r.key));
  const { error } = await supabase.from('highscores').upsert(rows);
  return !error; // on failure the next sync uploads them
}
