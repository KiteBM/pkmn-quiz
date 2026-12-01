import { ref } from 'vue';
import type { Mode } from '../types';
import type { Selection } from './generations';
import { selectionKey } from './generations';

export type Outcome = 'completed' | 'timedOut' | 'gaveUp' | 'finished';

export interface HighscoreEntry {
  outcome: Outcome;
  timeMs?: number;
  solvedCount?: number;
  total: number;
  achievedAt: string;
}

export type HighscoreMap = Record<string, HighscoreEntry>;

const GUEST_STORAGE_KEY = 'pokequiz:highscores';

// Guests use the plain key; every account gets its own local cache so scores of
// different accounts never mix on a shared device.
let activeUserId: string | null = null;

// Bumped on every change so templates that call getHighscore() re-render.
const version = ref(0);

type SaveListener = (userId: string, key: string, entry: HighscoreEntry) => void | Promise<void>;
let saveListener: SaveListener | null = null;

export function setSaveListener(listener: SaveListener | null): void {
  saveListener = listener;
}

export function setHighscoreScope(userId: string | null): void {
  activeUserId = userId;
  version.value++;
}

function storageKeyFor(userId: string | null): string {
  return userId ? `${GUEST_STORAGE_KEY}:${userId}` : GUEST_STORAGE_KEY;
}

export function highscoreKey(
  selection: Selection,
  mode: Mode,
  hardmode: boolean,
  fuzzy: boolean
): string {
  return `${selectionKey(selection)}:${mode}:${hardmode ? 'hard' : 'normal'}:${fuzzy ? 'fuzzy' : 'exact'}`;
}

function migrateKey(key: string): string {
  // Pre-fuzzy-mode keys had only 3 segments (selection:mode:hardmode); they were
  // all "exact" matching since fuzzy mode didn't exist yet.
  return key.split(':').length === 3 ? `${key}:exact` : key;
}

export function loadMap(userId: string | null): HighscoreMap {
  const storageKey = storageKeyFor(userId);
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as HighscoreMap;

    let didMigrate = false;
    const migrated: HighscoreMap = {};
    for (const [key, entry] of Object.entries(parsed)) {
      const newKey = migrateKey(key);
      if (newKey !== key) didMigrate = true;
      if (isBetter(entry, migrated[newKey])) {
        migrated[newKey] = entry;
      }
    }

    if (didMigrate) saveMap(userId, migrated);
    return migrated;
  } catch {
    return {};
  }
}

export function saveMap(userId: string | null, map: HighscoreMap): void {
  try {
    localStorage.setItem(storageKeyFor(userId), JSON.stringify(map));
  } catch {
    // localStorage unavailable (private mode, quota, etc.) — highscores just won't persist
  }
  version.value++;
}

/** Remove the local cache of an account (used after the account was deleted). */
export function clearLocalScores(userId: string): void {
  try {
    localStorage.removeItem(storageKeyFor(userId));
  } catch {
    // ignore
  }
  version.value++;
}

export function getHighscore(key: string): HighscoreEntry | undefined {
  void version.value; // reactive dependency
  return loadMap(activeUserId)[key];
}

export function isBetter(candidate: HighscoreEntry, current?: HighscoreEntry): boolean {
  if (!current) return true;
  const candidateDone = candidate.outcome === 'completed';
  const currentDone = current.outcome === 'completed';
  if (candidateDone && !currentDone) return true;
  if (!candidateDone && currentDone) return false;
  if (candidateDone) return candidate.timeMs! < current.timeMs!;
  return candidate.solvedCount! > current.solvedCount!;
}

export function saveIfBetter(
  key: string,
  candidate: Omit<HighscoreEntry, 'achievedAt'>
): boolean {
  const all = loadMap(activeUserId);
  const current = all[key];
  const entry: HighscoreEntry = { ...candidate, achievedAt: new Date().toISOString() };
  if (isBetter(entry, current)) {
    all[key] = entry;
    saveMap(activeUserId, all);
    if (activeUserId && saveListener) void saveListener(activeUserId, key, entry);
    return true;
  }
  return false;
}
