'use client';

import { useEffect } from 'react';
import { createSupabaseBrowserClient } from '../../lib/supabase/client';

// Ingelogd? Dan de vragen binnen de app tonen, met het menu en de balk onderin.
export default function OpenInApp() {
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      const question = window.location.hash.slice(1);
      window.location.replace(`/?open=help${question ? `&vraag=${encodeURIComponent(question)}` : ''}`);
    });
  }, []);
  return null;
}
