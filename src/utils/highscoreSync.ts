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
    const { error } = await supabase.from('highscores').upsert(toRow(userId, key, entry));
    if (error) console.warn('Highscore upload failed:', error.message);
  } catch (err) {
    console.warn('Highscore upload failed:', err);
  }
});

/**
 * Merge guest scores, this account's local cache and the server copy into the
 * best result per key, store it locally and upload whatever the server lacks.
 * Returns false when the server could not be reached (local data is untouched).
 */
export async function syncHighscores(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('highscores').select('*').eq('user_id', userId);
  if (error || !data) return false;

  const remote: HighscoreMap = {};
  for (const row of data as HighscoreRow[]) remote[row.key] = fromRow(row);

  const merged: HighscoreMap = { ...remote };
  for (const source of [loadMap(userId), loadMap(null)]) {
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
    const { error: uploadError } = await supabase.from('highscores').upsert(uploads);
    if (uploadError) return false;
  }
  return true;
}
