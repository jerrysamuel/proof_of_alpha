/** Cosmetic-only values for the presentation layer. Nothing here is persisted. */
export type CosmeticCall = { status: 'open' | 'resolved'; won: boolean; returnBps?: number };

export function cosmeticXp(calls: readonly CosmeticCall[]): number {
  return 50 * calls.length + 100 * calls.filter(call => call.status === 'resolved' && call.won).length;
}

export function cosmeticLevel(xp: number): { level: number; xpIntoLevel: number } {
  return { level: 1 + Math.floor(xp / 100), xpIntoLevel: xp % 100 };
}

export function cosmeticBestStreak(calls: readonly CosmeticCall[]): number {
  let best = 0;
  let current = 0;
  for (const call of [...calls].reverse()) {
    if (call.status === 'resolved' && call.won) { current += 1; best = Math.max(best, current); }
    else if (call.status === 'resolved') current = 0;
  }
  return best;
}

export function cosmeticBadges(calls: readonly CosmeticCall[]): string[] {
  const resolved = calls.filter(call => call.status === 'resolved');
  const badges: string[] = [];
  if (calls.length >= 1) badges.push('GENESIS');
  if (resolved.length >= 5) badges.push('RANKED');
  if (cosmeticBestStreak(calls) >= 3) badges.push('STREAK 3');
  if (resolved.length >= 25) badges.push('ORACLE');
  return badges;
}
