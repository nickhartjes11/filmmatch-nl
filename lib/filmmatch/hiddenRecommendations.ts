// Vroeger werd een weggeklikte film alleen op het apparaat zelf onthouden. Nieuwe keuzes ("Niks voor mij") staan
// bij het account; deze oude lijst lezen we nog, zodat die films verborgen blijven tot je ze terugzet.
export const hiddenRecommendationsKey = (userId: string) => 'filmmatch:hidden-recommendations:' + userId;

export function readHiddenRecommendations(userId: string | null | undefined): number[] {
  if (!userId || typeof localStorage === 'undefined') return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(hiddenRecommendationsKey(userId)) ?? '[]');
    return Array.isArray(stored) ? stored.filter((id): id is number => Number.isSafeInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
}
