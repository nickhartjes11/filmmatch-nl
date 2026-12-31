'use client';

import { useEffect, useRef, useState } from 'react';
import { createSupabaseBrowserClient } from '../supabase/client';
import { ACCOUNT_INVITE_KEY, clearInvite, parseInvite, readInvite } from './invite';

// Kwam je binnen via de link van een vriend? Stuur die dan één keer een vriendverzoek zodra je klaar bent met aanmelden.
// Geeft de zin terug die je op Aanbevolen te zien krijgt.
export function useInvite(userId: string | null, ready: boolean) {
  const [message, setMessage] = useState('');
  const handledFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId || !ready || handledFor.current === userId) return;
    handledFor.current = userId;
    void (async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      const inAccount = data.session?.user.id === userId ? data.session.user.user_metadata?.[ACCOUNT_INVITE_KEY] : null;
      const invite = readInvite() ?? parseInvite(inAccount);
      if (invite && invite.id !== userId) {
        const { data: result, error } = await supabase.rpc('fm_send_friend_request', { p_recipient: invite.id });
        // Geen verbinding: volgende keer opnieuw. Bestaat het account niet meer, dan ruimen we de uitnodiging op.
        if (error && !error.code) return;
        const name = invite.name || 'Je vriend';
        if (!error && result === 'incoming') setMessage(`${name} heeft jou al een vriendverzoek gestuurd. Je vindt het bij Vrienden.`);
        else if (!error && result !== 'friends') {
          setMessage(`${name} heeft je vriendverzoek gekregen. Zodra dat is geaccepteerd, zie je elkaars films.`);
          void fetch('/api/push/friend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'request', otherId: invite.id }) }).catch(() => {});
        }
      }
      clearInvite();
      if (inAccount) await supabase.auth.updateUser({ data: { [ACCOUNT_INVITE_KEY]: null } });
    })().catch(() => { /* volgende keer opnieuw */ });
  }, [userId, ready]);

  return { message, dismiss: () => setMessage('') };
}
