// Na "Nu niet" vragen we een maand lang niet opnieuw om meldingen.
export const ASK_AGAIN_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

export function mayAskAgain(lastDismissed: string | null, now: number): boolean {
  const dismissedAt = Number(lastDismissed);
  if (!lastDismissed || !Number.isFinite(dismissedAt)) return true;
  return now - dismissedAt >= ASK_AGAIN_AFTER_MS;
}
