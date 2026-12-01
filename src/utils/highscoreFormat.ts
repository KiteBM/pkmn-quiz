import type { HighscoreEntry } from './highscore';

const MODE_LABELS: Record<string, string> = {
  casual: 'Casual',
  timeTrial: 'Time Trial',
  training: 'Training',
};

/** "gen1:casual:hard:fuzzy" -> "Gen 1 · Casual · Hardmode · Tippfehler" */
export function describeKey(key: string): string {
  const [sel, mode, difficulty, matching] = key.split(':');
  const parts = [sel === 'all' ? 'Alle' : `Gen ${sel?.replace('gen', '')}`, MODE_LABELS[mode] ?? mode];
  if (difficulty === 'hard') parts.push('Hardmode');
  if (matching === 'fuzzy') parts.push('Tippfehler');
  return parts.join(' · ');
}

/** Short result text: "5:36", "Completed" or "3/151". */
export function formatEntry(entry: HighscoreEntry): string {
  if (entry.outcome === 'completed') {
    if (entry.timeMs === undefined) return 'Completed';
    const totalSeconds = Math.floor(entry.timeMs / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  return `${entry.solvedCount ?? 0}/${entry.total}`;
}
