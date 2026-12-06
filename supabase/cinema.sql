-- Nachtelijke bioscooplijsten: "Nu te zien" en "Binnenkort", elke nacht klaargezet door /api/cron/cinema.
-- Overdag leest de bioscooppagina hieruit, zodat hij niet per film bij TMDB hoeft te vragen.
-- Uitvoeren in Supabase > SQL Editor. Kan veilig vaker worden uitgevoerd.

create table if not exists public.cinema_lists (
  -- 'now' = nu te zien, 'upcoming' = binnenkort.
  mode text not null check (mode in ('now', 'upcoming')),
  page integer not null check (page between 1 and 10),
  -- Precies het antwoord van /api/movies voor deze pagina (films met premièredatum, cijfers, enz.).
  movies jsonb not null default '[]'::jsonb,
  total_pages integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (mode, page)
);

-- Filmgegevens zijn openbaar: iedereen mag lezen, alleen de server (service role) schrijft.
alter table public.cinema_lists enable row level security;
drop policy if exists "Bioscooplijsten zijn openbaar" on public.cinema_lists;
create policy "Bioscooplijsten zijn openbaar" on public.cinema_lists for select using (true);
