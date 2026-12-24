// Registratie: je smaak wordt eerst op dit apparaat bewaard. Zodra je account bestaat
// (ook als je eerst je e-mail moet bevestigen) slaan we hem op in je profiel.
import { canFinishTasteSelection } from '../recommendations/onboardingCatalog';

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
