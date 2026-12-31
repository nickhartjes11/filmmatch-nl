'use client';

import { storeInvite, type Invite } from '../../../lib/friends/invite';
import { primaryButton, softButton } from '../../../components/ui';

// Pas onthouden als je echt verdergaat: alleen de link openen stuurt nog geen vriendverzoek.
export default function InviteActions({ invite }: { invite: Invite }) {
  const remember = () => storeInvite(invite);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
      <a href="/aanmelden" onClick={remember} className={`${primaryButton} min-h-12 px-6 text-base`}>Gratis account aanmaken</a>
      <a href="/inloggen" onClick={remember} className={`${softButton} min-h-12 px-6 text-base`}>Ik heb al een account</a>
    </div>
  );
}
