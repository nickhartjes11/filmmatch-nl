// Registratie: je smaak wordt eerst op dit apparaat bewaard. Zodra je account bestaat
// (ook als je eerst je e-mail moet bevestigen) slaan we hem op in je profiel.
import { ALTERNATIVE_MOVIES, ONBOARDING_MOVIES, canFinishTasteSelection } from '../recommendations/onboardingCatalog.ts';

const ONBOARDING_DRAFT_KEY = 'filmmatch:onboarding-draft';
const ONBOARDING_DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export interface OnboardingDraft {
  savedAt: number;
  displayName: string;
  // Ontbreekt bij een registratie van vóór deze keuze, of als je hem oversloeg.
  avatarId?: string | null;
  services: string[];
  favorites: number[];
  dislikes: number[];
  unseen: number[];
  dislikedGenres: string[];
  metadata: Record<string, unknown>;
}

// Dezelfde keuzes, maar dan klein en bij je login zelf. Alleen nummers en namen, geen filmgegevens: deze gegevens
// reizen bij elk verzoek mee in de logincookie en moeten dus kort blijven.
export const ACCOUNT_DRAFT_KEY = 'onboarding_draft';
const ACCOUNT_DRAFT_MAX_MOVIES = 80;

export function packAccountDraft(draft: OnboardingDraft) {
  return {
    avatarId: draft.avatarId ?? null,
    services: draft.services,
    favorites: draft.favorites.slice(0, ACCOUNT_DRAFT_MAX_MOVIES),
    dislikes: draft.dislikes.slice(0, ACCOUNT_DRAFT_MAX_MOVIES),
    unseen: draft.unseen.slice(0, ACCOUNT_DRAFT_MAX_MOVIES),
    dislikedGenres: draft.dislikedGenres,
  };
}

export function readAccountDraft(userMetadata: Record<string, unknown> | null | undefined): OnboardingDraft | null {
  const value = userMetadata?.[ACCOUNT_DRAFT_KEY];
  if (!value || typeof value !== 'object') return null;
  const stored = value as Record<string, unknown>;
  const ids = (list: unknown) => Array.isArray(list) ? [...new Set(list.map(Number))].filter((id) => Number.isSafeInteger(id) && id > 0) : [];
  const names = (list: unknown) => Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
  const favorites = ids(stored.favorites);
  const dislikes = ids(stored.dislikes).filter((id) => !favorites.includes(id));
  const unseen = ids(stored.unseen).filter((id) => !favorites.includes(id) && !dislikes.includes(id));
  const services = names(stored.services);
  if (!services.length || !canFinishTasteSelection(favorites, dislikes)) return null;
  const chosen = new Set([...favorites, ...dislikes, ...unseen]);
  return {
    savedAt: Date.now(),
    displayName: typeof userMetadata?.display_name === 'string' ? userMetadata.display_name.trim() : '',
    avatarId: typeof stored.avatarId === 'string' ? stored.avatarId : null,
    services, favorites, dislikes, unseen,
    dislikedGenres: names(stored.dislikedGenres),
    metadata: Object.fromEntries([...ONBOARDING_MOVIES, ...ALTERNATIVE_MOVIES].filter((movie) => chosen.has(movie.id)).map((movie) => [movie.id, movie])),
  };
}

export function storeOnboardingDraft(draft: OnboardingDraft) {
  try { localStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(draft)); } catch { /* geen opslag beschikbaar */ }
}

export function readOnboardingDraft(): OnboardingDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(ONBOARDING_DRAFT_KEY) || 'null');
    if (!value || typeof value !== 'object' || !Array.isArray(value.services) || !Array.isArray(value.favorites)) return null;
    if (Date.now() - Number(value.savedAt || 0) > ONBOARDING_DRAFT_MAX_AGE_MS) return null;
    if (!value.services.length || !canFinishTasteSelection(value.favorites, value.dislikes || [])) return null;
    return value as OnboardingDraft;
  } catch {
    return null;
  }
}

export function clearOnboardingDraft() {
  try { localStorage.removeItem(ONBOARDING_DRAFT_KEY); } catch { /* geen opslag beschikbaar */ }
}
