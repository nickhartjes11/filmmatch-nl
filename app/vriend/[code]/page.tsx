import { cache } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import FilmAvatar from '../../../components/FilmAvatar';
import SiteFooter from '../../../components/SiteFooter';
import { userIdFromInviteCode, type Invite } from '../../../lib/friends/invite';
import { createAdminClient } from '../../../lib/push/send';
import InviteActions from './InviteActions';

type Props = { params: Promise<{ code: string }> };

// Alleen de gebruikersnaam en avatar, en alleen voor wie de link kreeg.
const findInviter = cache(async (code: string): Promise<(Invite & { avatarId: string | null }) | null> => {
  const id = userIdFromInviteCode(code);
  if (!id) return null;
  const admin = createAdminClient();
  if (!admin) return { id, name: '', avatarId: null };
  const { data, error } = await admin.from('profiles').select('display_name, avatar_id').eq('id', id).maybeSingle();
  // Database even niet bereikbaar? Dan werkt de uitnodiging nog, alleen zonder naam.
  if (error) return { id, name: '', avatarId: null };
  return data ? { id, name: String(data.display_name ?? '').trim().slice(0, 40), avatarId: data.avatar_id ?? null } : null;
});

// Dit ziet je vriend als voorbeeld in WhatsApp.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const inviter = await findInviter((await params).code);
  const title = `${inviter?.name || 'Een vriend'} nodigt je uit voor FilmMatch`;
  const description = 'Maak een gratis account en kies samen een film die bij jullie allebei past.';
  const images = [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'FilmMatch.nl' }];
  return {
    title, description,
    robots: { index: false, follow: false },
    openGraph: { type: 'website', locale: 'nl_NL', siteName: 'FilmMatch.nl', title, description, images },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image.jpg'] },
  };
}

const STEPS = [
  { title: 'Vertel wat je leuk vindt', text: 'Kies je streamingdiensten en geef een paar films een hartje of een kruis.' },
  { title: 'Word vrienden', text: 'Je vriendverzoek gaat vanzelf de deur uit als je klaar bent.' },
  { title: 'Kies samen een film', text: 'FilmMatch zoekt films die bij jullie allebei passen.' },
];

export default async function InvitePage({ params }: Props) {
  const inviter = await findInviter((await params).code);
  if (!inviter) redirect('/');
  const name = inviter.name || 'Een vriend';
  return (
    <div className="relative isolate flex min-h-screen flex-col bg-[#173553] text-sky-50">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <picture className="block h-full w-full">
          <source media="(max-width: 639px)" srcSet="/auth/cinema-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/cinema-desktop.webp" alt="" fetchPriority="high" decoding="async" className="h-full w-full object-cover object-center" />
        </picture>
        <div className="absolute inset-0 bg-[#0f2a41]/55" />
      </div>
      <p className="flex items-center justify-center gap-2 px-4 pt-7 text-xl font-black tracking-tight text-white">
        <span aria-hidden="true" className="text-3xl leading-none">🍿</span>
        <span>Film<span className="text-rose-400">Match</span>.nl</span>
      </p>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8">
        <section className="space-y-7 rounded-[1.75rem] bg-[#1b4163]/90 p-6 text-center shadow-[0_20px_70px_rgba(5,24,42,.3)] backdrop-blur-md sm:p-10">
          <div className="space-y-4">
            <FilmAvatar avatarId={inviter.avatarId} name={name} seed={inviter.id} className="mx-auto h-20 w-20 text-3xl" />
            <h1 className="break-words text-3xl font-black leading-tight tracking-[-0.035em] text-white sm:text-4xl">{name} wil samen met jou films kiezen</h1>
            <p className="mx-auto max-w-md text-sky-100">Nooit meer eindeloos scrollen. FilmMatch zoekt films die bij jullie allebei passen, op de diensten die jullie al hebben.</p>
          </div>
          <InviteActions invite={{ id: inviter.id, name: inviter.name }} />
          <ol className="grid gap-5 border-t border-white/10 pt-6 text-left sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <p className="text-sm font-semibold text-rose-300">Stap {index + 1}</p>
                <h2 className="mt-0.5 font-bold text-white">{step.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-sky-50/85">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
