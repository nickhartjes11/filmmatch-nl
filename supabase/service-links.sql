-- Nummers van films bij de streamingdiensten zelf (bijv. het Netflix-nummer), zodat een logo direct
-- naar de film gaat. Elke nacht gevuld door /api/cron/service-links.
-- Uitvoeren in Supabase > SQL Editor. Kan veilig vaker worden uitgevoerd.

create table if not exists public.movie_service_links (
  movie_id bigint not null,            -- TMDB-id
  service text not null,               -- naam van de dienst, zoals in FilmMatch ('Netflix')
  external_id text not null,           -- het nummer (of adres) van de film bij die dienst
  updated_at timestamptz not null default now(),
  primary key (movie_id, service)
);

-- Filmgegevens zijn openbaar: iedereen mag lezen, alleen de server (service role) schrijft.
alter table public.movie_service_links enable row level security;
drop policy if exists "Filmnummers zijn openbaar" on public.movie_service_links;
create policy "Filmnummers zijn openbaar" on public.movie_service_links for select using (true);
