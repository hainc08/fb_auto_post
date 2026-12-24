/** Does the hosting cron job still call /cron/tick? In memory: a restart forgets the last call, so it gets a grace period. */
export const cronStatus: { lastTickAt: Date | null } = { lastTickAt: null };

const GRACE_MS = 3 * 60_000;
/** Two missed calls of the slowest cron the guide accepts (every 5 minutes) */
const SILENT_MS = 11 * 60_000;

export function cronMissing(now: Date, startedAt: Date | null, lastTickAt: Date | null): boolean {
  if (!startedAt || now.getTime() - startedAt.getTime() <= GRACE_MS) return false;
  return !lastTickAt || now.getTime() - lastTickAt.getTime() > SILENT_MS;
}
