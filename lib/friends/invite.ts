// Persoonlijke uitnodigingslink: www.filmmatch.nl/vriend/<code>. De code is je gebruikers-id, maar dan korter.
// Wie via die link een account maakt (of inlogt), stuurt jou vanzelf een vriendverzoek.
const SITE_URL = 'https://www.filmmatch.nl';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function inviteCode(userId: string): string | null {
  if (!UUID.test(userId)) return null;
  const bytes = userId.replaceAll('-', '').match(/../g)!.map((pair) => Number.parseInt(pair, 16));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function userIdFromInviteCode(code: string): string | null {
  if (!/^[\w-]{22}$/.test(code)) return null;
  try {
    const hex = [...atob(code.replaceAll('-', '+').replaceAll('_', '/'))].map((char) => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    return UUID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function inviteUrl(userId: string): string {
  const code = inviteCode(userId);
  return code ? `${SITE_URL}/vriend/${code}` : SITE_URL;
}

export const inviteMessage = (userId: string) =>
  `Hé! Ik kies mijn films met FilmMatch 🍿 Maak via mijn link een gratis account, dan kunnen we samen een film uitzoeken: ${inviteUrl(userId)}`;
export const whatsAppUrl = (message: string) => `https://wa.me/?text=${encodeURIComponent(message)}`;

export interface Invite { id: string; name: string }

// Bij het aanmelden gaat de uitnodiging mee in je account, zodat hij ook werkt als je de
// bevestigingsmail op een ander apparaat opent.
export const ACCOUNT_INVITE_KEY = 'invited_by';
const STORAGE_KEY = 'filmmatch:uitnodiging';
const MAX_AGE = 14 * 24 * 60 * 60 * 1000;

export function parseInvite(value: unknown): Invite | null {
  if (!value || typeof value !== 'object') return null;
  const { id, name } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  return { id: id.toLowerCase(), name: typeof name === 'string' ? name.trim().slice(0, 40) : '' };
}

export function storeInvite(invite: Invite, now = Date.now()) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...invite, savedAt: now })); } catch { /* dan zoek je je vriend zelf op */ }
}

export function readInvite(now = Date.now()): Invite | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return stored && now - Number(stored.savedAt) < MAX_AGE ? parseInvite(stored) : null;
  } catch {
    return null;
  }
}

export function clearInvite() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* verloopt vanzelf */ }
}
